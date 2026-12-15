import { useEffect, useState } from "react";
import { api, type AdminAd, type AdInput } from "../api";

const MAX_IMG = 200_000; // ~200KB (igual ao servidor)

const PLACEMENT_LABELS: Record<string, string> = {
  landing: "Landing (tela de login)",
  cadastro: "Cadastro (criar conta)",
  game: "Dentro do jogo",
  round: "Tela de round (escolha de raça)",
  todas: "Em todos os lugares",
};

const EMPTY: AdInput = { title: "", imageUrl: "", linkUrl: "", caption: "", placement: "game", active: true, sortOrder: 0 };

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

// Redimensiona/comprime o banner pra caber no limite do servidor, SEM rejeitar
// (antes: imagem > 200KB era recusada e o form dizia "preencha imagem"). Reduz a
// largura pra no máx `maxW` e baixa a qualidade até caber em `maxBytes`.
async function shrinkImage(dataUrl: string, maxW = 1000, maxBytes = MAX_IMG): Promise<string> {
  if (dataUrl.length <= maxBytes) return dataUrl; // já cabe
  const img = new Image();
  await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error("imagem inválida")); img.src = dataUrl; });
  const scale = Math.min(1, maxW / img.width);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, w, h);
  // Tenta webp (menor); cai pra jpeg se o navegador não suportar. Baixa a qualidade até caber.
  for (const type of ["image/webp", "image/jpeg"]) {
    let q = 0.9;
    let out = canvas.toDataURL(type, q);
    while (out.length > maxBytes && q > 0.3) { q -= 0.1; out = canvas.toDataURL(type, q); }
    if (out.startsWith(`data:${type}`) && out.length <= maxBytes) return out;
  }
  return canvas.toDataURL("image/jpeg", 0.3); // último recurso
}

export function Admin() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [ads, setAds] = useState<AdminAd[]>([]);
  const [form, setForm] = useState<AdInput>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [contacts, setContacts] = useState<Awaited<ReturnType<typeof api.adminContacts>>["contacts"]>([]);
  const [showContacts, setShowContacts] = useState(false);

  async function load() {
    try { setAds((await api.adminAds()).ads); } catch (e: any) { setErr(e.message ?? "Falha"); }
    try { setContacts((await api.adminContacts()).contacts); } catch { /* sem contatos */ }
  }
  useEffect(() => {
    api.me().then((v) => {
      setAllowed(v.admin);
      if (v.admin) load();
    }).catch(() => setAllowed(false));
  }, []);

  // Exporta os contatos como CSV (abre no Excel). Escapa aspas/; pra não quebrar colunas.
  function exportContactsCSV() {
    const esc = (s: any) => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const header = ["Nome", "Lider", "Email", "Telefone", "Raca", "Ultimo acesso", "Cadastro"];
    const lines = contacts.map((c) => [c.fullName, c.username, c.email, c.whatsapp, c.race,
      new Date(c.lastSeen).toLocaleString("pt-BR"), new Date(c.createdAt).toLocaleDateString("pt-BR")].map(esc).join(";"));
    const csv = "﻿" + [header.join(";"), ...lines].join("\r\n"); // BOM p/ Excel abrir UTF-8
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `contatos-galacticwar-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  // Novos celulares incluem o código do país. Números locais antigos podem ter DDD 55.
  function waLink(phone: string | null, name: string | null) {
    if (!phone) return null;
    let d = phone.replace(/\D/g, "");
    if (d.length < 8) return null;
    if (!phone.trim().startsWith("+") && (d.length===11 || !d.startsWith("55"))) d = "55" + d;
    const msg = encodeURIComponent(`Olá${name ? " " + name.split(" ")[0] : ""}! O Galactic War está com round novo — bora voltar a jogar? 🚀 https://galacticwar.com.br`);
    return `https://wa.me/${d}?text=${msg}`;
  }
  function daysAgo(iso: string) {
    const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    return d <= 0 ? "hoje" : d === 1 ? "ontem" : `${d}d atrás`;
  }

  function reset() { setForm(EMPTY); setEditingId(null); setErr(""); }
  function edit(ad: AdminAd) {
    setEditingId(ad.id);
    setForm({ title: ad.title, imageUrl: ad.imageUrl, linkUrl: ad.linkUrl, caption: ad.caption ?? "", placement: ad.placement, active: ad.active, sortOrder: ad.sortOrder });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setErr("");
    try {
      const raw = await fileToDataUrl(f);
      const url = await shrinkImage(raw); // redimensiona/comprime automaticamente
      if (url.length > MAX_IMG) { setErr("Não consegui comprimir essa imagem o suficiente — tente outra."); return; }
      setForm((s) => ({ ...s, imageUrl: url }));
    } catch { setErr("Não foi possível ler a imagem."); }
  }

  async function save() {
    setErr(""); setBusy(true);
    try {
      if (!form.title.trim() || !form.imageUrl || !form.linkUrl.trim()) throw new Error("Preencha título, imagem e link.");
      if (editingId) await api.adminAdUpdate(editingId, form);
      else await api.adminAdCreate(form);
      reset(); await load();
    } catch (e: any) { setErr(e.message ?? "Falha ao salvar"); }
    finally { setBusy(false); }
  }

  async function toggle(ad: AdminAd) { await api.adminAdUpdate(ad.id, { active: !ad.active }).catch(() => {}); load(); }
  async function remove(ad: AdminAd) {
    if (!confirm(`Remover o anúncio "${ad.title}"?`)) return;
    await api.adminAdDelete(ad.id).catch(() => {}); load();
  }

  if (allowed === null) return <div className="app" style={{ padding: 24 }}><div className="roid-count">Carregando…</div></div>;
  if (!allowed) return (
    <div className="app" style={{ padding: 24 }}>
      <div className="panel"><h2>Acesso restrito</h2><div className="cost">Esta área é só para administradores. (Configure <code>ADMIN_USERS</code> no servidor com o seu nome de líder.)</div></div>
    </div>
  );

  return (
    <div className="app admin-command">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 style={{ margin: 0 }}>Administração</h1>
        <a className="link" href="/">← voltar ao jogo</a>
      </div>

      {/* Contatos dos jogadores — pra chamar o pessoal de volta pro jogo. */}
      <div className="panel" style={{ marginTop: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h2 style={{ margin: 0 }}>📇 Contatos dos jogadores ({contacts.length})</h2>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setShowContacts((v) => !v)} style={{ fontSize: 13 }}>{showContacts ? "Esconder lista" : "Ver lista"}</button>
            <button onClick={exportContactsCSV} disabled={contacts.length === 0} style={{ fontSize: 13 }}>⬇️ Exportar CSV</button>
          </div>
        </div>
        <div className="cost" style={{ fontSize: 12, marginTop: 4 }}>Ordenado por quem está sumido há mais tempo. Clique em 💬 pra chamar no WhatsApp.</div>
        {showContacts && (
          <div style={{ overflowX: "auto", marginTop: 10 }}>
            <table>
              <thead><tr><th>Nome</th><th>Líder</th><th className="hide-sm">Email</th><th>Telefone</th><th>Últ. acesso</th><th>WA</th></tr></thead>
              <tbody>
                {contacts.map((c) => {
                  const wa = waLink(c.whatsapp, c.fullName);
                  return (
                    <tr key={c.username}>
                      <td>{c.fullName ?? <span className="roid-count">—</span>}</td>
                      <td><b>{c.username}</b></td>
                      <td className="hide-sm roid-count">{c.email}</td>
                      <td className="roid-count">{c.whatsapp ?? <span style={{ opacity: 0.5 }}>—</span>}</td>
                      <td className="roid-count" title={new Date(c.lastSeen).toLocaleString("pt-BR")}>{daysAgo(c.lastSeen)}</td>
                      <td>{wa ? <a className="link" href={wa} target="_blank" rel="noreferrer" title="chamar no WhatsApp">💬</a> : <span style={{ opacity: 0.4 }}>—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>{editingId ? "Editar anúncio" : "Novo anúncio"}</h2>
        <label className="sub">Título (nome do anunciante)</label>
        <input value={form.title} onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))} placeholder="Ex.: Pizzaria do Zé" />

        <label className="sub">Banner (imagem)</label>
        <input type="file" accept="image/*" onChange={pickFile} />
        <div className="roid-count">Ou cole uma URL de imagem:</div>
        <input value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl} onChange={(e) => setForm((s) => ({ ...s, imageUrl: e.target.value }))} placeholder="https://…/banner.png" />
        {form.imageUrl && (
          <div style={{ margin: "8px 0" }}>
            <img src={form.imageUrl} alt="prévia" style={{ maxWidth: "100%", maxHeight: 120, borderRadius: 8, border: "1px solid var(--border)" }} />
          </div>
        )}

        <label className="sub">Link (ao clicar)</label>
        <input value={form.linkUrl} onChange={(e) => setForm((s) => ({ ...s, linkUrl: e.target.value }))} placeholder="https://…" />

        <label className="sub">Legenda (opcional)</label>
        <input value={form.caption ?? ""} onChange={(e) => setForm((s) => ({ ...s, caption: e.target.value }))} placeholder="Texto curto sob o banner" />

        <label className="sub">Onde aparece</label>
        <select value={form.placement ?? "game"} onChange={(e) => setForm((s) => ({ ...s, placement: e.target.value as any }))}
          style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px", width: "100%" }}>
          {Object.entries(PLACEMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>

        <div style={{ display: "flex", gap: 16, alignItems: "center", margin: "8px 0", flexWrap: "wrap" }}>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={form.active ?? true} onChange={(e) => setForm((s) => ({ ...s, active: e.target.checked }))} style={{ width: "auto" }} /> Ativo
          </label>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            Ordem <input type="number" value={form.sortOrder ?? 0} onChange={(e) => setForm((s) => ({ ...s, sortOrder: Number(e.target.value) }))} style={{ width: 70, margin: 0 }} />
          </label>
        </div>

        {err && <div className="error">{err}</div>}
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <button disabled={busy} onClick={save}>{busy ? "..." : editingId ? "Salvar alterações" : "Criar anúncio"}</button>
          {editingId && <button className="link" onClick={reset}>cancelar edição</button>}
        </div>
      </div>

      <div className="panel">
        <h2 style={{ marginTop: 0 }}>Anúncios ({ads.length})</h2>
        {ads.length === 0 ? <div className="roid-count">Nenhum anúncio ainda.</div> : (
          <table>
            <thead><tr><th>Banner</th><th>Título</th><th>Local</th><th>Ordem</th><th>Cliques</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {ads.map((ad) => (
                <tr key={ad.id} style={{ opacity: ad.active ? 1 : 0.5 }}>
                  <td><img src={ad.imageUrl} alt={ad.title} style={{ height: 36, borderRadius: 4 }} /></td>
                  <td><b>{ad.title}</b><div className="roid-count">{ad.linkUrl}</div></td>
                  <td className="roid-count">{PLACEMENT_LABELS[ad.placement] ?? ad.placement}</td>
                  <td>{ad.sortOrder}</td>
                  <td>{ad.clicks}</td>
                  <td><button className="link" onClick={() => toggle(ad)}>{ad.active ? "🟢 ativo" : "⚫ inativo"}</button></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button onClick={() => edit(ad)}>editar</button>{" "}
                    <button className="link" style={{ color: "var(--danger)" }} onClick={() => remove(ad)}>remover</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
