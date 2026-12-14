import "./diplomacia.css";
import { useEffect, useState } from "react";
import { api, REFRESH_MS, type GovView, type MgPlanet, type WarInfoPlanet, type WarMove } from "../api";
import { CoordLink } from "../components/CoordLink";
import { PlanetTag } from "../components/PlanetTag";
import { shipLabel } from "../shipClass";

// "Caça ×10 · Hela ×5" a partir do mapa de naves.
function fmtUnits(u: Record<string, number>): string {
  const s = Object.entries(u).filter(([, c]) => c > 0).map(([n, c]) => `${shipLabel(n)} ×${c}`).join(" · ");
  return s || "—";
}

function fmt(n: number) {
  return n.toLocaleString("pt-BR");
}

// Estado claro de uma frota pro MG: diz se está atacando, defendendo, recuando,
// em combate, guarnecendo ou agendada (pedido do lythorf — o TEC sozinho não dizia).
function fleetEstado(mission: string, status: string): { label: string; color: string } {
  if (status === "returning") return { label: "↩️ recuando", color: "var(--muted)" };
  if (status === "engaged") return { label: "⚔️ em combate", color: "var(--danger)" };
  if (status === "garrison") return { label: "🛡️ defendendo", color: "var(--carbonum)" };
  if (status === "scheduled") return { label: "🕓 agendada", color: "var(--accent)" };
  // outbound: depende da missão
  if (mission === "attack") return { label: "⚔️ atacando", color: "var(--danger)" };
  return { label: "🛡️ defendendo", color: "var(--carbonum)" };
}

// Hook compartilhado: carrega o governo + expõe `act` (executa uma ação e atualiza).
function useGov() {
  const [gov, setGov] = useState<GovView | null>(null);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  async function load() {
    try { setGov(await api.gov()); } catch (e: any) { setError(e.message ?? "Falha"); }
  }
  useEffect(() => { load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, []);
  // `ok` (opcional): mensagem de sucesso a exibir quando a ação não lança erro.
  // Sem feedback, o jogador não sabia se a doação/ação funcionou (ficava sem aviso).
  async function act(fn: () => Promise<GovView>, ok?: string) {
    setError(""); setOkMsg("");
    try { setGov(await fn()); if (ok) setOkMsg(ok); } catch (e: any) { setError(e.message ?? "Falha"); }
  }
  return { gov, error, setError, okMsg, setOkMsg, act, reload: load };
}

const LOADING = <div className="panel"><div className="roid-count">Carregando governo...</div></div>;

// ===================================================================
// VOTAÇÃO — item próprio do menu (todos veem): quem são os ministros +
// votar para Comandante Geral.
// ===================================================================
export function Votacao() {
  const { gov, error, act } = useGov();
  if (!gov) return LOADING;
  return (
    <>
      <div className="panel">
        <h2>Governo do Sistema {gov.galaxyCoord ?? gov.galaxy}</h2>
        <div className="status-row"><span>👑 Comandante Geral (CG)</span><b>{gov.cg ?? "— vago —"}</b></div>
        <div className="status-row"><span>💰 Min. da Economia</span><b>{gov.me ?? "— vago —"}</b></div>
        <div className="status-row"><span>⚔️ Min. da Guerra</span><b>{gov.mg ?? "— vago —"}</b></div>
        <div className="status-row"><span>🕊️ Min. da Diplomacia</span><b>{gov.md ?? "— vago —"}</b></div>
        <div className="status-row"><span>Imposto</span><b>{gov.taxMode === "perResource"
          ? <span><span style={{ color: "var(--metalium)" }}>{gov.taxPerResource.metalium}%</span> · <span style={{ color: "var(--carbonum)" }}>{gov.taxPerResource.carbonum}%</span> · <span style={{ color: "var(--plutonium)" }}>{gov.taxPerResource.plutonium}%</span></span>
          : `${gov.taxRate}%`}</b></div>
        <div className="status-row"><span>Taxa do mercado</span><b>{gov.marketFee}%</b></div>
      </div>

      <div className="panel">
        <h2>📜 O que cada cargo faz</h2>
        <div className="cost" style={{ lineHeight: 1.8 }}>
          <div><b style={{ color: "#ffd23f" }}>👑 Comandante Geral (CG)</b> — o mais votado do sistema. Nomeia e troca os ministros e define o nome e a bandeira do sistema.</div>
          <div><b style={{ color: "#3aa0ff" }}>💰 Ministro da Economia (ME)</b> — define o <b>imposto</b> (% da produção que vai pro fundo), a <b>taxa do mercado</b> do sistema e <b>doa</b> recursos do fundo aos planetas.</div>
          <div><b style={{ color: "#ff5050" }}>⚔️ Ministro da Guerra (MG)</b> — enxerga a <b>força militar</b> de todos os planetas do sistema: naves na base e em frotas (até as invisíveis).</div>
          <div><b style={{ color: "#ff9a2b" }}>🕊️ Ministro da Diplomacia (MD)</b> — propõe e aceita <b>tratados</b> de não-agressão com outros sistemas.</div>
        </div>
        <div className="cost" style={{ marginTop: 8, opacity: 0.85 }}>
          Quando você for eleito ou nomeado, aparece um item próprio no menu (👑 Comandante Geral, 💰 Economia, ⚔️ Guerra, 🕊️ Diplomacia) com as ações do seu cargo.
        </div>
      </div>

      <div className="panel">
        <h2>Votação para Comandante Geral (CG)</h2>
        <div className="cost">Vote em um planeta do seu sistema. O mais votado vira CG.</div>
        <table>
          <thead><tr><th>Planeta</th><th>Comandante</th><th>Coord.</th><th>Votos</th><th></th></tr></thead>
          <tbody>
            {gov.members.map((m) => (
              <tr key={m.id} style={{ background: gov.myVote === m.id ? "rgba(111,227,176,0.1)" : undefined }}>
                <td><b>{m.name}</b>{gov.cgId === m.id && " 👑"}</td>
                <td>{m.commander}</td>
                <td><CoordLink c={m.coords} /></td>
                <td>{m.votes}</td>
                <td>
                  {gov.myVote === m.id
                    ? <span className="roid-count">seu voto</span>
                    : <button onClick={() => act(() => api.govVote(m.id))}>votar</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {error && <div className="error" style={{ marginTop: 8 }}>{error}</div>}
      </div>

      <div className="panel">
        <h2>🚫 Votação de Banimento</h2>
        <div className="cost">
          Vote para <b>expulsar</b> um membro do sistema. Quando um planeta junta <b>mais da metade</b> dos votos dos outros membros
          {typeof gov.banNeeded === "number" && <> (<b style={{ color: "var(--danger)" }}>{gov.banNeeded}</b> voto(s) agora)</>}, ele é <b>banido</b> e realocado para um sistema público aleatório.
          {gov.banEnabled === false && <div style={{ marginTop: 4, color: "var(--muted)" }}>⚠️ O sistema precisa de pelo menos {gov.banMinMembers ?? 3} membros para banir alguém.</div>}
        </div>
        <table style={{ marginTop: 8 }}>
          <thead><tr><th>Planeta</th><th>Comandante</th><th>Coord.</th><th>Votos p/ banir</th><th></th></tr></thead>
          <tbody>
            {gov.members.map((m) => {
              const meuAlvo = gov.myBanVote === m.id;
              const souEu = gov.myPlanetId === m.id; // não dá pra votar em si mesmo
              return (
                <tr key={m.id} style={{ background: meuAlvo ? "rgba(255,80,80,0.1)" : undefined }}>
                  <td><b>{m.name}</b></td>
                  <td>{m.commander}</td>
                  <td><CoordLink c={m.coords} /></td>
                  <td style={{ color: (m.banVotes ?? 0) > 0 ? "var(--danger)" : undefined }}>
                    <b>{m.banVotes ?? 0}</b>{typeof gov.banNeeded === "number" ? <span className="roid-count"> / {gov.banNeeded}</span> : null}
                  </td>
                  <td>
                    {souEu ? <span className="roid-count">—</span>
                      : meuAlvo
                        ? <button onClick={() => act(() => api.govBanUnvote())} style={{ borderColor: "var(--danger)" }}>desistir</button>
                        : <button disabled={gov.banEnabled === false} onClick={() => act(() => api.govBanVote(m.id))}>votar banir</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {gov.myBanVote && <div className="cost" style={{ marginTop: 6 }}>Seu voto de banimento está em <b>{gov.members.find((m) => m.id === gov.myBanVote)?.name ?? "?"}</b>. Você pode trocar votando em outro ou desistir.</div>}
        {error && <div className="error" style={{ marginTop: 8 }}>{error}</div>}
      </div>
    </>
  );
}

// ===================================================================
// RESUMO DO FUNDO — vai na aba RECURSOS: fundo, livro-caixa e doar PRA
// o fundo (qualquer membro). O mercado do fundo já está em Recursos.
// ===================================================================
export function FundoGalaxia() {
  const { gov, error, okMsg, act } = useGov();
  const [contrib, setContrib] = useState({ metalium: 0, carbonum: 0, plutonium: 0 });
  if (!gov) return LOADING;
  return (
    <div className="panel">
      <h2>🏦 Fundo do Sistema {gov.galaxyCoord ?? gov.galaxy}</h2>
      <div style={{ padding: "10px 14px", border: "1px solid var(--border-strong)", borderRadius: 8, background: "rgba(37,211,255,0.06)" }}>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontFamily: "var(--mono)" }}>
          <span><span className="dot metalium" /> <b>{fmt(gov.fund.metalium)}</b> M</span>
          <span><span className="dot carbonum" /> <b>{fmt(gov.fund.carbonum)}</b> C</span>
          <span><span className="dot plutonium" /> <b>{fmt(gov.fund.plutonium)}</b> P</span>
        </div>
      </div>
      <div className="cost" style={{ marginTop: 8 }}>
        O <b>imposto</b> do sistema ({gov.taxMode === "perResource"
          ? `${gov.taxPerResource.metalium}% M · ${gov.taxPerResource.carbonum}% C · ${gov.taxPerResource.plutonium}% P`
          : `${gov.taxRate}% da produção`}) e as trocas no mercado abastecem este fundo. O <b>Ministro da Economia</b> distribui aos planetas.
      </div>

      {/* Doar PRA o fundo — qualquer planeta do sistema pode contribuir. */}
      <div style={{ marginTop: 10 }}>
        <div className="cost" style={{ marginBottom: 4 }}>🤝 Doar recursos PARA o fundo (o ME distribui depois):</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <input type="number" min={0} placeholder="M" value={contrib.metalium || ""} onChange={(e) => setContrib({ ...contrib, metalium: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 90, margin: 0, padding: "4px 6px" }} />
          <input type="number" min={0} placeholder="C" value={contrib.carbonum || ""} onChange={(e) => setContrib({ ...contrib, carbonum: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 90, margin: 0, padding: "4px 6px" }} />
          <input type="number" min={0} placeholder="P" value={contrib.plutonium || ""} onChange={(e) => setContrib({ ...contrib, plutonium: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 90, margin: 0, padding: "4px 6px" }} />
          <button onClick={() => {
            const partes = [
              contrib.metalium ? `${fmt(contrib.metalium)} M` : "",
              contrib.carbonum ? `${fmt(contrib.carbonum)} C` : "",
              contrib.plutonium ? `${fmt(contrib.plutonium)} P` : "",
            ].filter(Boolean).join(" · ");
            act(async () => { const r = await api.govContribute(contrib.metalium, contrib.carbonum, contrib.plutonium); setContrib({ metalium: 0, carbonum: 0, plutonium: 0 }); return r; }, `✅ Você doou ao fundo: ${partes || "0"}.`);
          }}>doar ao fundo</button>
        </div>
      </div>
      {okMsg && <div className="success">{okMsg}</div>}

      {/* Livro caixa: histórico das doações do fundo (transparência p/ a galáxia). */}
      {gov.donations && gov.donations.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="cost" style={{ marginBottom: 4 }}>📒 Livro caixa — últimas doações do fundo:</div>
          <div style={{ maxHeight: 180, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 6 }}>
            <table style={{ width: "100%", fontSize: 12 }}>
              <thead><tr><th>Tick</th><th>De (ME)</th><th>Para</th><th>M / C / P</th></tr></thead>
              <tbody>
                {gov.donations.map((d, i) => (
                  <tr key={i}>
                    <td className="roid-count">#{d.tick}</td>
                    <td>{d.from}</td>
                    <td><b>{d.to}</b></td>
                    <td className="roid-count">{fmt(d.metalium)} / {fmt(d.carbonum)} / {fmt(d.plutonium)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {error && <div className="error" style={{ marginTop: 8 }}>{error}</div>}
    </div>
  );
}

// ===================================================================
// 👑 COMANDANTE (CG) — nome/bandeira do sistema + nomear ministros.
// ===================================================================
export function CargoCG() {
  const { gov, error, act } = useGov();
  const [galName, setGalName] = useState("");

  function onFlagFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const max = 256;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      let out = canvas.toDataURL("image/webp", 0.9);
      const webpOk = out.startsWith("data:image/webp");
      const type = webpOk ? "image/webp" : "image/jpeg";
      let q = 0.9;
      out = canvas.toDataURL(type, q);
      while (out.length > 55000 && q > 0.3) { q -= 0.1; out = canvas.toDataURL(type, q); }
      if (out.length > 55000) return;
      act(() => api.govFlag(out));
    };
    img.src = url;
  }

  if (!gov) return LOADING;
  if (!gov.iAmCG) return <div className="panel"><div className="roid-count">Você não é o Comandante Geral. (Este menu só aparece pra quem ocupa o cargo.)</div></div>;

  return (
    <>
      <div className="panel">
        <h2>👑 Comandante Geral (CG)</h2>
        <div className="cost" style={{ marginBottom: 8 }}>Você é o CG de <b>{gov.galaxyName || gov.galaxyCoord}</b>. Defina a identidade do sistema e nomeie seus ministros.</div>
        <div className="roid-row">
          <div>Nome do sistema</div>
          <div style={{ display: "flex", gap: 6 }}>
            <input value={galName} onChange={(e) => setGalName(e.target.value)} placeholder={gov.galaxyName || "nome..."} style={{ width: 160, margin: 0, padding: "4px 8px" }} />
            <button disabled={!galName.trim()} onClick={() => act(() => api.govName(galName.trim()))}>definir</button>
          </div>
        </div>
        <div className="roid-row">
          <div>
            Bandeira do sistema <span className="roid-count">(qualquer imagem — redimensiono automaticamente)</span>
            {gov.flag && <div style={{ marginTop: 6 }}><img src={gov.flag} alt="bandeira" style={{ height: 48, borderRadius: 4, border: "1px solid var(--border)" }} /></div>}
          </div>
          <input type="file" accept="image/*" onChange={onFlagFile} style={{ maxWidth: 200 }} />
        </div>
      </div>

      <div className="panel">
        <h2>👑 Nomear ministros</h2>
        <div className="cost" style={{ marginBottom: 6 }}>Atuais: 💰 {gov.me ?? "vago"} · ⚔️ {gov.mg ?? "vago"} · 🕊️ {gov.md ?? "vago"}</div>
        {(["me", "mg", "md"] as const).map((role) => (
          <div className="roid-row" key={role}>
            <div>{role === "me" ? "💰 Ministro da Economia" : role === "mg" ? "⚔️ Ministro da Guerra" : "🕊️ Ministro da Diplomacia"}</div>
            <select
              defaultValue=""
              onChange={(e) => e.target.value && act(() => api.govAppoint(role, e.target.value))}
              style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "4px 8px" }}
            >
              <option value="">nomear...</option>
              {gov.members.filter((m) => m.id !== gov.cgId).map((m) => <option key={m.id} value={m.id}>{m.name} ({m.commander})</option>)}
            </select>
          </div>
        ))}
      </div>
      {error && <div className="error">{error}</div>}
    </>
  );
}

// ===================================================================
// 💰 MINISTRO DA ECONOMIA (ME) — imposto, taxa/trava do mercado e doar
// do fundo aos planetas (com teto por janela visível).
// ===================================================================
export function CargoME() {
  const { gov, error, okMsg, act } = useGov();
  const [taxInput, setTaxInput] = useState<number | null>(null);
  const [feeInput, setFeeInput] = useState<number | null>(null);
  const [perMode, setPerMode] = useState<boolean | null>(null);
  const [perTax, setPerTax] = useState<{ metalium: number; carbonum: number; plutonium: number } | null>(null);
  const [donTo, setDonTo] = useState("");
  const [don, setDon] = useState({ metalium: 0, carbonum: 0, plutonium: 0 });

  if (!gov) return LOADING;
  if (!gov.iAmME) return <div className="panel"><div className="roid-count">Você não é o Ministro da Economia. (Este menu só aparece pra quem ocupa o cargo.)</div></div>;
  const tax = taxInput ?? gov.taxRate;
  const fee = feeInput ?? gov.marketFee;
  const perRes = perMode ?? (gov.taxMode === "perResource");
  const per = perTax ?? gov.taxPerResource;
  const clamp25 = (v: number) => Math.max(0, Math.min(25, Math.floor(Number(v) || 0)));
  const sel = gov.members.find((m) => m.id === donTo);

  return (
    <>
      <div className="panel">
        <h2>💰 Ministro da Economia</h2>
        <div className="roid-row">
          <div>Imposto do sistema (% da produção → fundo)</div>
          <div style={{ display: "flex", gap: 10, fontSize: 12 }}>
            <label style={{ display: "flex", gap: 4, alignItems: "center", cursor: "pointer" }}>
              <input type="radio" checked={!perRes} onChange={() => setPerMode(false)} style={{ margin: 0 }} /> alíquota única
            </label>
            <label style={{ display: "flex", gap: 4, alignItems: "center", cursor: "pointer" }}>
              <input type="radio" checked={perRes} onChange={() => setPerMode(true)} style={{ margin: 0 }} /> uma por recurso
            </label>
          </div>
        </div>
        {!perRes ? (
          <div className="roid-row">
            <div>Mesma alíquota pros 3 recursos</div>
            <div style={{ display: "flex", gap: 6 }}>
              <input type="number" min={0} max={25} value={tax} onChange={(e) => setTaxInput(clamp25(Number(e.target.value)))} style={{ width: 70, margin: 0, padding: "4px 6px" }} />
              <button onClick={() => act(() => api.govTax(tax))}>aplicar</button>
            </div>
          </div>
        ) : (
          <div className="roid-row">
            <div>Alíquota por recurso (%)</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <label style={{ display: "flex", gap: 3, alignItems: "center", fontSize: 12 }}>
                <span style={{ color: "var(--metalium)" }}>M</span>
                <input type="number" min={0} max={25} value={per.metalium} onChange={(e) => setPerTax({ ...per, metalium: clamp25(Number(e.target.value)) })} style={{ width: 56, margin: 0, padding: "4px 6px" }} />
              </label>
              <label style={{ display: "flex", gap: 3, alignItems: "center", fontSize: 12 }}>
                <span style={{ color: "var(--carbonum)" }}>C</span>
                <input type="number" min={0} max={25} value={per.carbonum} onChange={(e) => setPerTax({ ...per, carbonum: clamp25(Number(e.target.value)) })} style={{ width: 56, margin: 0, padding: "4px 6px" }} />
              </label>
              <label style={{ display: "flex", gap: 3, alignItems: "center", fontSize: 12 }}>
                <span style={{ color: "var(--plutonium)" }}>P</span>
                <input type="number" min={0} max={25} value={per.plutonium} onChange={(e) => setPerTax({ ...per, plutonium: clamp25(Number(e.target.value)) })} style={{ width: 56, margin: 0, padding: "4px 6px" }} />
              </label>
              <button onClick={() => act(() => api.govTaxPerResource(per))}>aplicar</button>
            </div>
          </div>
        )}
        <div className="roid-row">
          <div>Taxa do mercado (% que fica no fundo nas trocas)</div>
          <div style={{ display: "flex", gap: 6 }}>
            <input type="number" min={0} max={25} value={fee} onChange={(e) => setFeeInput(Math.max(0, Math.min(25, Math.floor(Number(e.target.value) || 0))))} style={{ width: 70, margin: 0, padding: "4px 6px" }} />
            <button onClick={() => act(() => api.govMarketFee(fee))}>aplicar</button>
          </div>
        </div>
        <div className="roid-row">
          <div>Mercado do sistema: <b style={{ color: gov.marketLocked ? "#ff6b6b" : "#37e07a" }}>{gov.marketLocked ? "🔒 trancado" : "🔓 aberto"}</b></div>
          <button onClick={() => act(() => api.govMarketLock(!gov.marketLocked))}>{gov.marketLocked ? "destrancar" : "trancar"}</button>
        </div>
      </div>

      <div className="panel">
        <h2>💰 Doar do fundo aos planetas</h2>
        <div className="cost">
          Cada planeta pode <b>receber até 50% do fundo por janela</b> (somando as doações, livre entre M/C/P). Quando a janela passa, pode receber mais 50%.
          <div style={{ marginTop: 4, fontSize: 12 }}>
            Fundo: <b>{fmt(gov.fund.metalium)}</b> M · <b>{fmt(gov.fund.carbonum)}</b> C · <b>{fmt(gov.fund.plutonium)}</b> P
          </div>
          {sel?.donation && (
            <div style={{ marginTop: 6, fontSize: 12 }}>
              <b>{sel.name}</b> nesta janela: recebeu <b style={{ color: "var(--carbonum)" }}>{fmt(sel.donation.recv)}</b> de <b>{fmt(sel.donation.cap)}</b> ·
              {" "}pode receber mais <b style={{ color: "#3aa0ff" }}>{fmt(sel.donation.canReceive)}</b>
              {sel.donation.resetIn > 0 && <span className="roid-count"> (janela zera em {sel.donation.resetIn}t)</span>}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
          <select value={donTo} onChange={(e) => setDonTo(e.target.value)} style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "4px 8px" }}>
            <option value="">planeta...</option>
            {gov.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <input type="number" min={0} placeholder="M" value={don.metalium || ""} onChange={(e) => setDon({ ...don, metalium: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 80, margin: 0, padding: "4px 6px" }} />
          <input type="number" min={0} placeholder="C" value={don.carbonum || ""} onChange={(e) => setDon({ ...don, carbonum: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 80, margin: 0, padding: "4px 6px" }} />
          <input type="number" min={0} placeholder="P" value={don.plutonium || ""} onChange={(e) => setDon({ ...don, plutonium: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 80, margin: 0, padding: "4px 6px" }} />
          <button disabled={!donTo} onClick={() => {
            const alvo = gov.members.find((m) => m.id === donTo)?.name ?? "planeta";
            const partes = [
              don.metalium ? `${fmt(don.metalium)} M` : "",
              don.carbonum ? `${fmt(don.carbonum)} C` : "",
              don.plutonium ? `${fmt(don.plutonium)} P` : "",
            ].filter(Boolean).join(" · ");
            act(async () => {
              const r = await api.govDonate(donTo, don.metalium, don.carbonum, don.plutonium);
              setDon({ metalium: 0, carbonum: 0, plutonium: 0 });
              return r;
            }, `✅ Doação enviada a ${alvo}: ${partes || "0"}.`);
          }}>doar</button>
        </div>
      </div>
      {okMsg && <div className="success">{okMsg}</div>}
      {error && <div className="error">{error}</div>}
    </>
  );
}

// ===================================================================
// ⚔️ MINISTRO DA GUERRA (MG) — força militar de todos os planetas.
// ===================================================================
export function CargoMG() {
  const { gov } = useGov();
  const [mgFleets, setMgFleets] = useState<MgPlanet[]>([]);
  const [error, setError] = useState("");
  const isMG = gov?.iAmMG ?? false;
  useEffect(() => {
    if (!isMG) return; // só o MG vê a força militar (o CG só vê a Informação de Guerra acima)
    let alive = true;
    async function loadF() { try { const r = await api.mgFleets(); if (alive) setMgFleets(r.planets); } catch (e: any) { if (alive) setError(e.message ?? ""); } }
    loadF(); const t = setInterval(loadF, REFRESH_MS); return () => { alive = false; clearInterval(t); };
  }, [isMG]);
  if (!gov) return LOADING;
  // Aba única "Ministério da Guerra" (pedido do Lythorf: juntar tudo num lugar só).
  // MG + CG veem a Informação de Guerra (ataques/defesas/produção/combates por planeta);
  // só o MG vê a força militar completa (naves de cada planeta, inclusive invisíveis).
  if (!gov.iAmMG && !gov.iAmCG) return <div className="panel"><div className="roid-count">Só o Ministro da Guerra ou o Comandante Geral veem este menu.</div></div>;
  return (
    <>
    <InfoGuerra />
    {gov.iAmMG && (
    <div className="panel">
      <h2>⚔️ Força militar do sistema</h2>
      <div className="cost" style={{ marginBottom: 10 }}>Naves de cada planeta — na base (hangar) e em frotas. Inteligência interna: mostra até as naves invisíveis.</div>
      {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}
      {mgFleets.length === 0 ? (
        <div className="roid-count">Nenhum planeta no sistema.</div>
      ) : mgFleets.map((p, i) => (
        <div key={i} className="roid-row" style={{ display: "block" }}>
          <div><b>{p.planet}</b> <span className="roid-count">({p.commander}) · <b style={{ color: "var(--accent)" }}>{p.race}</b> · <CoordLink c={p.coords} /></span></div>
          <div className="roid-count fleet-base-row" style={{ marginTop: 2 }}>
            🏠 Base ({p.baseTotal} naves): <span style={{ color: "var(--text)" }}>{fmtUnits(p.base)}</span>
          </div>
          {p.fleets.length === 0 ? (
            <div className="roid-count">Sem frotas montadas.</div>
          ) : p.fleets.map((f, j) => (
            <div key={j} className="roid-count" style={{ marginTop: 2 }}>
              🚀 {f.name} <span style={{ opacity: 0.85 }}>[{f.status === "idle" ? "na base" : (() => { const est = fleetEstado(f.mission, f.status); return <><b style={{ color: est.color }}>{est.label}</b> → <CoordLink c={f.target} />{f.status === "engaged" ? "" : f.ticks > 0 ? <> · <b style={{ color: "var(--accent)" }}>TEC {f.ticks}t</b></> : ""}</>; })()}]</span> ({f.total}): <span style={{ color: "var(--text)" }}>{fmtUnits(f.units)}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
    )}
    </>
  );
}

// ===================================================================
// 🗺️ INFORMAÇÃO DE GUERRA (MG + CG) — ataques e defesas por planeta, por TEC.
// ===================================================================
function WarRow({ m, kind }: { m: WarMove; kind: "atk" | "def" }) {
  return (
    <div className="roid-count" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "baseline", marginTop: 2 }}>
      <span style={{ minWidth: 54, fontFamily: "var(--mono)", color: m.engaged ? "var(--danger)" : "var(--accent)" }}>
        {m.engaged ? "em combate" : `TEC ${m.tec}t`}
      </span>
      <span style={{ color: kind === "atk" ? "var(--danger)" : "var(--carbonum)" }}>{kind === "atk" ? "⚔️" : "🛡️"}</span>
      <span><PlanetTag planet={m.fromPlanet} commander={m.fromCommander} /> <span style={{ opacity: 0.7 }}>(<CoordLink c={m.from} />)</span></span>
      {m.ships != null && <span style={{ opacity: 0.8 }}>· {fmt(m.ships)} nave(s)</span>}
    </div>
  );
}

export function InfoGuerra() {
  const { gov } = useGov();
  const [planets, setPlanets] = useState<WarInfoPlanet[]>([]);
  const [canSeeShips, setCanSeeShips] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    async function load() { try { const r = await api.warInfo(); if (alive) { setPlanets(r.planets); setCanSeeShips(r.canSeeShips); setError(""); } } catch (e: any) { if (alive) setError(e.message ?? ""); } }
    load(); const t = setInterval(load, REFRESH_MS); return () => { alive = false; clearInterval(t); };
  }, []);
  if (!gov) return LOADING;
  if (!gov.iAmMG && !gov.iAmCG) return <div className="panel"><div className="roid-count">Só o Ministro da Guerra ou o Comandante Geral veem a Informação de Guerra.</div></div>;
  // Mostra o planeta se tem movimento, produção de naves (MG) ou combate recente (MG).
  const comInfo = planets.filter((p) => p.attacks.length > 0 || p.defenses.length > 0 || (p.production?.length ?? 0) > 0 || (p.combats?.length ?? 0) > 0);
  return (
    <div className="panel">
      <h2>🗺️ Informação de Guerra</h2>
      <div className="cost" style={{ marginBottom: 10 }}>
        Por planeta do sistema: os <b style={{ color: "var(--danger)" }}>⚔️ ataques</b> chegando (ordem de TEC) e, embaixo, as <b style={{ color: "var(--carbonum)" }}>🛡️ defesas</b> (reforços) — também por TEC.
        {canSeeShips
          ? <> O MG também vê a <b>🏭 produção de naves</b> e os <b>⚔️ combates recentes</b> de cada planeta.</>
          : <> <span className="roid-count">A <b>força (nº de naves)</b>, a <b>produção</b> e os <b>combates</b> são inteligência do <b>Ministro da Guerra</b> — como CG você vê os movimentos e o TEC, mas não a quantidade.</span></>}
      </div>
      {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}
      {comInfo.length === 0 ? (
        <div className="roid-count">Nenhum movimento, produção ou combate no sistema agora. ✌️</div>
      ) : comInfo.map((p) => (
        <div key={p.coords} className="roid-row" style={{ display: "block", borderTop: "1px solid var(--border)", paddingTop: 8 }}>
          <div style={{ marginBottom: 2 }}><b>{p.planet}</b> <span className="roid-count">({p.commander}) · <CoordLink c={p.coords} /></span></div>
          {(p.attacks.length > 0 || p.defenses.length > 0) && (
            <>
              {p.attacks.length > 0 ? p.attacks.map((m, i) => <WarRow key={`a${i}`} m={m} kind="atk" />)
                : <div className="roid-count" style={{ opacity: 0.6 }}>⚔️ sem ataques</div>}
              {p.defenses.map((m, i) => <WarRow key={`d${i}`} m={m} kind="def" />)}
            </>
          )}
          {/* Produção de naves (só MG) */}
          {(p.production?.length ?? 0) > 0 && (
            <div className="roid-count" style={{ marginTop: 3 }}>
              🏭 <b>Produção:</b> {p.production.map((pr, i) => (
                <span key={i}>{i > 0 ? " · " : " "}{fmt(pr.quantity)}× {pr.ship} <span style={{ color: "var(--accent)" }}>({pr.ticks}t)</span></span>
              ))}
            </div>
          )}
          {/* Combates recentes (só MG) */}
          {(p.combats?.length ?? 0) > 0 && (
            <div className="roid-count" style={{ marginTop: 3 }}>
              ⚔️ <b>Combates:</b> {p.combats.map((c, i) => (
                <span key={i}>{i > 0 ? " · " : " "}tick #{c.tick} vs <b>{c.attacker}</b> (<CoordLink c={c.attackerCoords} />){c.winner === "attack" ? " 🔴" : c.winner === "defense" || c.winner === "ally-defense" ? " 🟢" : ""}</span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ===================================================================
// 💰 INFORMAÇÃO DE ECONOMIA (ME + CG) — recursos e roids de cada planeta.
// ===================================================================
export function InfoEconomia() {
  const { gov } = useGov();
  const [data, setData] = useState<Awaited<ReturnType<typeof api.economyInfo>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    async function load() { try { const r = await api.economyInfo(); if (alive) { setData(r); setError(""); } } catch (e: any) { if (alive) setError(e.message ?? ""); } }
    load(); const t = setInterval(load, REFRESH_MS); return () => { alive = false; clearInterval(t); };
  }, []);
  if (!gov) return LOADING;
  if (!gov.iAmME && !gov.iAmCG) return <div className="panel"><div className="roid-count">Só o Ministro da Economia ou o Comandante Geral veem a Informação de Economia.</div></div>;
  return (
    <div className="panel">
      <h2>💰 Informação de Economia</h2>
      <div className="cost" style={{ marginBottom: 10 }}>
        Recursos em estoque e <b>roids</b> de cada recurso, por planeta do sistema — pra planejar imposto e doações.
      </div>
      {error && <div className="error" style={{ marginBottom: 8 }}>{error}</div>}
      {!data ? LOADING : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Planeta</th><th title="Metalium / Carbonum / Plutonium em estoque">Recursos (M/C/P)</th><th title="Roids de cada recurso">Roids (M/C/P)</th><th>Total roids</th></tr></thead>
            <tbody>
              {data.planets.map((p) => (
                <tr key={p.coords}>
                  <td><b>{p.planet}</b> <span className="roid-count">({p.commander}) <CoordLink c={p.coords} /></span></td>
                  <td className="roid-count">{fmt(p.resources.metalium)} / {fmt(p.resources.carbonum)} / {fmt(p.resources.plutonium)}</td>
                  <td className="roid-count">{fmt(p.roids.metalium)} / {fmt(p.roids.carbonum)} / {fmt(p.roids.plutonium)}</td>
                  <td><b style={{ color: "var(--accent)" }}>{fmt(p.roidTotal)}</b></td>
                </tr>
              ))}
              <tr className="fg-meta">
                <td><b>Total do sistema</b></td>
                <td className="roid-count">{fmt(data.totals.metalium)} / {fmt(data.totals.carbonum)} / {fmt(data.totals.plutonium)}</td>
                <td className="roid-count">—</td>
                <td><b style={{ color: "var(--accent)" }}>{fmt(data.totals.roids)}</b></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ===================================================================
// 🕊️ MINISTRO DA DIPLOMACIA (MD) — tratados de não-agressão.
// ===================================================================
type Treaty = GovView["treaties"][number];
const phases = {
  all: "Todos", received: "Recebidas", sent: "Enviadas",
  active: "Vigentes", scheduled: "Agendados", ended: "Encerrados"
};
function phaseOf(t: Treaty) {
  return t.phase === "pending" ? (t.proposedByMe ? "sent" : "received") : t.phase;
}
const phaseLabel = {
  received: "Aguardando sua assinatura", sent: "Aguardando resposta",
  active: "Vigente", scheduled: "Agendado", ended: "Encerrado"
};
function fmtDT(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function CargoMD() {
  const { gov, error, act, okMsg, reload, setError, setOkMsg } = useGov();
  const [filter, setFilter] = useState<keyof typeof phases>("all");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [systems, setSystems] = useState<Awaited<ReturnType<typeof api.universe>>["galaxies"] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [target, setTarget] = useState("");
  const [indefinido, setIndefinido] = useState(false);
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");

  useEffect(() => {
    if (!open || !gov?.iAmMD) return;
    let cancelled = false;
    setFailed(false);
    setSystems(null);
    api.universe().then(({ galaxies }) => {
      if (!cancelled) setSystems(galaxies.filter(g => !g.isMine && g.paralelo <= 6)
        .sort((a,b) => a.setor - b.setor || a.paralelo - b.paralelo));
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [open, gov?.iAmMD, attempt]);

  if (!gov) return error ? <div role="alert">{error} <button onClick={() => { setError(""); reload(); }}>Tentar novamente</button></div> : LOADING;
  if (!gov.iAmMD) return <p>Acesso reservado ao Ministro da Diplomacia.</p>;

  const treaties = gov.treaties ?? [];
  const available = systems?.filter(g => !treaties.some(t => t.phase !== "ended" && t.other === (g.setor - 1) * 6 + g.paralelo));
  const selected = available?.find(g => g.coord === target);
  const visible = treaties.filter(t => filter === "all" || phaseOf(t) === filter)
    .sort((a,b) => Number(phaseOf(b) === "received") - Number(phaseOf(a) === "received") || a.other - b.other);

  async function submit(action: "accept" | "cancel" | "propose", id: number, message: string) {
    if (busy) return;
    setBusy(true);
    await act(async () => {
      const result = action === "propose" ? await api.treatyAction(action, id, {
        startISO: inicio ? new Date(inicio).toISOString() : null,
        endISO: indefinido ? null : new Date(fim).toISOString()
      }) : await api.treatyAction(action, id);
      if (action === "propose") {
        setOpen(false); setTarget(""); setInicio(""); setFim(""); setIndefinido(false);
      }
      setFilter("all");
      return result;
    }, message);
    setBusy(false);
  }

  return <section className="diplomacy">
    <header>
      <div><strong>Pactos de não agressão</strong>
        <p>Ao enviar, você assina. Com as duas assinaturas, o pacto bloqueia ataques entre os sistemas durante a vigência.</p>
        <p>Qualquer um dos dois ministros pode romper o pacto sem a aprovação do outro.</p>
      </div>
      <button className="dip-primary" aria-expanded={open} disabled={busy}
        onClick={() => { setOpen(!open); setError(""); setOkMsg(""); }}>{open ? "Fechar" : "Nova proposta"}</button>
    </header>
    {open && <form onSubmit={e => {
      e.preventDefault();
      if (!selected) return;
      if (!indefinido && new Date(fim).getTime() <= Math.max(Date.now(), inicio ? new Date(inicio).getTime() : 0)) {
        setError("O fim deve ser futuro e posterior ao início."); return;
      }
      // Mesmo identificador de sistema usado pelo governo em geo.ts.
      submit("propose", (selected.setor - 1) * 6 + selected.paralelo, "Proposta enviada para " + selected.coord + ".");
    }}>
      {failed ? <button type="button" onClick={() => retry(attempt + 1)}>Recarregar sistemas</button>
        : !available ? "Carregando sistemas…" : !available.length ? "Nenhum sistema disponível." : <>
        <label>Sistema · setor e paralelo
          <select required value={selected?.coord ?? ""} onChange={e => setTarget(e.target.value)}>
            <option value="">Escolha o sistema</option>
            {available.map(g => <option key={g.coord} value={g.coord}>{g.coord}{g.name && " · " + g.name}</option>)}
          </select>
        </label>
        <label>Início opcional · hora local<input type="datetime-local" value={inicio} onChange={e => setInicio(e.target.value)} /></label>
        <label>Fim · hora local<input type="datetime-local" value={fim} required={!indefinido} disabled={indefinido} onChange={e => setFim(e.target.value)} /></label>
        <label className="dip-check"><input type="checkbox" checked={indefinido} onChange={e => setIndefinido(e.target.checked)} />Sem prazo final</label>
        <button className="dip-primary" disabled={busy || !selected}>Assinar e enviar</button>
        <small>O jogo ajusta os horários ao tick mais próximo. Sem início definido, a vigência começa na segunda assinatura.</small>
      </>}
    </form>}
    {error ? <p role="alert">{error}</p> : okMsg && <p role="status">{okMsg}</p>}
    <div className="dip-filters">
      {(Object.keys(phases) as (keyof typeof phases)[]).map(key =>
        <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
          {phases[key]} <b>{key === "all" ? treaties.length : treaties.filter(t => phaseOf(t) === key).length}</b>
        </button>)}
    </div>
    {!visible.length && <p className="dip-empty">{treaties.length ? "Nenhum resultado neste filtro." : "Ainda não há propostas ou pactos."}</p>}
    {visible.map(t => {
      const phase = phaseOf(t);
      const cancel = phase === "received" ? "Recusar" : phase === "sent" ? "Retirar proposta" :
        phase === "ended" ? "Remover" : "Romper pacto";
      const system = "Sistema " + (t.otherCoord ?? t.other);
      const signed = phase === "active" || phase === "scheduled";
      return <article key={t.other} data-phase={phase}>
        <strong>{system}</strong>
        <span>{phaseLabel[phase]}</span>
        <div className="dip-period">
          {t.startISO ? "De " + fmtDT(t.startISO) : "A partir da segunda assinatura"}
          <small>{t.endISO ? "Até " + fmtDT(t.endISO) : "Sem prazo final"}</small>
        </div>
        <div className="dip-actions">
          {phase === "received" && <button className="dip-primary" disabled={busy}
            onClick={() => submit("accept", t.other, "Pacto assinado com o " + system + ".")}>Assinar</button>}
          <button disabled={busy} onClick={() => {
            const question = signed
              ? "Romper o pacto com o " + system + "? O acordo será desfeito imediatamente, sem aprovação do outro ministro."
              : cancel + " · " + system + "?";
            if (window.confirm(question)) submit("cancel", t.other, (signed ? "Pacto rompido" : "Registro removido") + " · " + system + ".");
          }}>{cancel}</button>
        </div>
      </article>;
    })}
  </section>;
}

// Compat: "Governo" antigo = agora só a Votação (menu geral).
export const Governo = Votacao;
