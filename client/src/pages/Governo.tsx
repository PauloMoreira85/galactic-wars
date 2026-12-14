import "./comando-geral.css";
import "./guerra.css";
import "./economia.css";
import "./diplomacia.css";
import { useEffect, useState } from "react";
import { api, REFRESH_MS, type GovView, type WarMove } from "../api";
import { CoordLink } from "../components/CoordLink";
import { PlanetTag } from "../components/PlanetTag";
import { shipLabel } from "../shipClass";

// "Caça ×10 · Hela ×5" a partir do mapa de naves.
function fmtUnits(u: Record<string, number>): string {
  const s = Object.entries(u).filter(([, c]) => c > 0).map(([n, c]) => `${shipLabel(n)} ×${fmt(c)}`).join(" · ");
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
const ministries = [
  { key: "me", id: "meId", name: "Economia" },
  { key: "mg", id: "mgId", name: "Guerra" },
  { key: "md", id: "mdId", name: "Diplomacia" },
] as const;

export function CargoCG() {
  const { gov, error, okMsg, act, setError, setOkMsg, reload } = useGov();
  const [role, setRole] = useState<typeof ministries[number]["key"] | null>(null);
  const [candidate, setCandidate] = useState("");
  const [name, setName] = useState<string | null>(null);
  const [flag, setFlag] = useState("");
  const [busy, setBusy] = useState(false);

  function edit(next: typeof role) {
    setRole(next);
    setCandidate("");
    setError("");
    setOkMsg("");
  }

  async function save(request: () => Promise<GovView>, success: string) {
    if (busy) return;
    setBusy(true);
    await act(request, success);
    setBusy(false);
  }

  async function onFlagFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setError(""); setOkMsg(""); setFlag(""); setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error();
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let out = canvas.toDataURL("image/webp", 0.9);
      const type = out.startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
      if (type === "image/jpeg") out = canvas.toDataURL(type, 0.9);
      for (let q = 8; out.length > 55000 && q >= 3; q--) out = canvas.toDataURL(type, q / 10);
      if (out.length > 55000) setError("A bandeira ficou muito grande. Escolha uma imagem mais simples.");
      else setFlag(out);
    } catch {
      setError("Não foi possível abrir essa imagem. Tente outro arquivo.");
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }

  if (!gov) return error ? <div role="alert">{error} <button onClick={() => { setError(""); reload(); }}>Tentar novamente</button></div> : LOADING;
  if (!gov.iAmCG) return <p>Acesso reservado ao Comandante Geral.</p>;

  const currentName = gov.galaxyName ?? "";
  const newName = (name ?? currentName).trim();
  const occupied = ministries.filter(m => gov[m.id]).length;
  const selected = gov.members.find(m => m.id === candidate && m.id !== gov.cgId);
  const previous = ministries.find(m => gov[m.id] === candidate);
  return <div className="cg-office">
    <header>
      {gov.flag && <img src={gov.flag} alt="Bandeira atual" />}
      <div><small>Sistema {gov.galaxyCoord}</small><strong>{currentName || "Sem nome"}</strong></div>
      <span>{gov.members.length} {gov.members.length === 1 ? "planeta" : "planetas"}</span>
    </header>
    <section>
      <div className="cg-heading"><strong>Ministros</strong><span>{occupied} de 3 cargos ocupados</span></div>
      {ministries.map(m => {
        const holder = gov.members.find(p => p.id === gov[m.id]);
        const options = gov.members.filter(p => p.id !== gov.cgId && p.id !== gov[m.id]);
        const open = role === m.key;
        return <article key={m.key}>
          <div className="cg-row">
            <b><span>{m.key.toUpperCase()}</span>{m.name}</b>
            <div>{holder ? <PlanetTag planet={holder.name} commander={holder.commander} bold/> :
              gov[m.key] || <span className="cg-vacant">Cargo vago</span>}</div>
            <span>{holder && <CoordLink c={holder.coords}/>}</span>
            <button disabled={busy} aria-expanded={open} aria-controls={"cg-" + m.key}
              onClick={() => edit(open ? null : m.key)}>{open ? "Cancelar" : gov[m.id] ? "Substituir" : "Nomear"}</button>
          </div>
          {open && <div className="cg-edit" id={"cg-" + m.key}>
            {options.length ? <>
              <select aria-label={"Novo ministro de " + m.name} disabled={busy} value={options.some(p => p.id === candidate) ? candidate : ""}
                onChange={e => setCandidate(e.target.value)}>
                <option value="">Escolha um planeta</option>
                {options.map(p => {
                  const office = ministries.find(other => gov[other.id] === p.id);
                  return <option key={p.id} value={p.id}>{p.coords} · {p.name} ({p.commander}){office && " · " + office.key.toUpperCase()}</option>;
                })}
              </select>
              <button className="cg-save" disabled={busy || !selected || previous === m} onClick={() => {
                if (!selected || previous === m) return;
                save(async () => {
                  const result = await api.govAppoint(m.key, selected.id);
                  setRole(null); setCandidate("");
                  return result;
                }, selected.name + " assumiu a pasta de " + m.name + ".");
              }}>Confirmar nomeação</button>
              {previous && previous !== m && <p role="status">O cargo de {previous.name} ficará vago. Cada planeta só pode ocupar um cargo.</p>}
            </> : <p>Não há outro planeta disponível para este cargo. O CG não pode acumular ministérios.</p>}
          </div>}
        </article>;
      })}
    </section>
    <details>
      <summary>Nome e bandeira do sistema</summary>
      <div className="cg-edit">
        <label>Nome do sistema
          <input maxLength={40} value={name ?? currentName} disabled={busy} onChange={e => setName(e.target.value)}/>
        </label>
        <button disabled={busy || !newName || newName === currentName} onClick={() => save(async () => {
          const result = await api.govName(newName);
          setName(null);
          return result;
        }, "Nome do sistema atualizado.")}>Salvar nome</button>
      </div>
      <div className="cg-edit">
        <label>Bandeira · ajuste automático até 256 px
          <input type="file" accept="image/*" onChange={onFlagFile} disabled={busy}/>
        </label>
        {flag && <>
          <img src={flag} alt="Prévia da nova bandeira"/>
          <button disabled={busy} onClick={() => setFlag("")}>Descartar</button>
          <button className="cg-save" disabled={busy} onClick={() => save(async () => {
            const result = await api.govFlag(flag);
            setFlag("");
            return result;
          }, "Bandeira atualizada.")}>Salvar bandeira</button>
        </>}
      </div>
    </details>
    {error ? <p role="alert">{error}</p> : okMsg && <p role="status">{okMsg}</p>}
  </div>;
}

// ===================================================================
// 💰 MINISTRO DA ECONOMIA (ME) — imposto, taxa/trava do mercado e doar
// do fundo aos planetas (com teto por janela visível).
// ===================================================================
const fundKeys = ["metalium", "carbonum", "plutonium"] as const;
const fundLabels = { metalium: "Metalium", carbonum: "Carbonum", plutonium: "Plutonium" };

function RateSelect({label, value, change}: {label: string; value: number; change: (rate: number) => void}) {
  return <label>{label}
    <select value={value} onChange={e => change(Number(e.target.value))}>
      {Array.from({length: 26}, (_, rate) => <option key={rate} value={rate}>{rate}%</option>)}
    </select>
  </label>;
}

export function CargoME() {
  const { gov, error, okMsg, act, reload, setError } = useGov();
  const [busy, setBusy] = useState(false);
  const [taxInput, setTaxInput] = useState<number | null>(null);
  const [feeInput, setFeeInput] = useState<number | null>(null);
  const [perMode, setPerMode] = useState<boolean | null>(null);
  const [perTax, setPerTax] = useState<GovView["taxPerResource"] | null>(null);
  const [donTo, setDonTo] = useState("");
  const empty = { metalium: 0, carbonum: 0, plutonium: 0 };
  const [don, setDon] = useState(empty);

  if (!gov) return error ? <div role="alert">{error} <button onClick={() => { setError(""); reload(); }}>Tentar novamente</button></div> : LOADING;
  if (!gov.iAmME) return <p>Acesso reservado ao Ministro da Economia.</p>;
  const tax = taxInput ?? gov.taxRate;
  const fee = feeInput ?? gov.marketFee;
  const perRes = perMode ?? (gov.taxMode === "perResource");
  const per = perTax ?? gov.taxPerResource;
  const changed = perRes !== (gov.taxMode === "perResource") ||
    (perRes ? fundKeys.some(k => per[k] !== gov.taxPerResource[k]) : tax !== gov.taxRate);
  const sel = gov.members.find(m => m.id === donTo);
  const limit = sel?.donation;
  const total = don.metalium + don.carbonum + don.plutonium;
  const exceeded = fundKeys.find(k => don[k] > gov.fund[k]);
  const warning = exceeded ? "Saldo insuficiente de " + fundLabels[exceeded] + "." :
    limit && total > limit.canReceive ? "O total ultrapassa o limite em " + fmt(total - limit.canReceive) + "." : "";

  async function save(fn: () => Promise<GovView>, message: string) {
    if (busy) return;
    setBusy(true);
    await act(fn, message);
    setBusy(false);
  }

  return <div className="treasury">
    <section>
      <h3>Fundo do sistema</h3>
      <div className="fund-balances">
        {fundKeys.map(k => <div key={k}>
          <span style={{color: "var(--" + k + ")"}}>{fundLabels[k]}</span>
          <strong>{fmt(gov.fund[k])}</strong>
          <small>Imposto atual · {gov.taxPerResource[k]}%</small>
        </div>)}
      </div>
      <h3>Doar a um planeta</h3>
      <p>Cada planeta pode receber até 50% do saldo atual do fundo por janela, somando os três recursos.</p>
      <form onSubmit={e => {
        e.preventDefault();
        if (!sel || warning || !total) return;
        const amounts = fundKeys.filter(k => don[k]).map(k => fmt(don[k]) + " " + fundLabels[k]).join(" · ");
        if (!window.confirm("Doar " + amounts + " para " + sel.name + " (" + sel.coords + ")?")) return;
        save(async () => {
          const result = await api.govDonate(sel.id, don.metalium, don.carbonum, don.plutonium);
          setDon(empty);
          return result;
        }, "Doação enviada a " + sel.name + " · " + amounts);
      }}>
        <label>Planeta
          <select required disabled={busy} value={sel?.id ?? ""} onChange={e => { setDonTo(e.target.value); setDon(empty); }}>
            <option value="">Escolha o destino</option>
            {gov.members.map(m => <option key={m.id} value={m.id}>{m.coords} · {m.name}</option>)}
          </select>
        </label>
        {limit && <div className="fund-limit">
          <span>Recebeu {fmt(limit.recv)} de {fmt(limit.cap)}</span>
          <b>Pode receber mais {fmt(limit.canReceive)}</b>
          {limit.resetIn > 0 && <span>Renova em {limit.resetIn}t</span>}
        </div>}
        <div className="fund-fields">
          {fundKeys.map(k => <label key={k}>{fundLabels[k]}
            <input type="number" inputMode="numeric" min={0} max={gov.fund[k]} placeholder="0"
              disabled={!sel || busy} value={don[k] || ""} onChange={e => setDon({...don, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0))})}/>
          </label>)}
        </div>
        {warning && <p role="alert">{warning}</p>}
        <footer><span>Total · <b>{fmt(total)}</b></span>
          <button disabled={busy || !sel || !total || !!warning}>Doar recursos</button>
        </footer>
      </form>
    </section>
    <div className="fund-settings">
      <section>
        <h3>Imposto sobre a produção</h3>
        <p>A parcela recolhida a cada tick vai para o fundo.</p>
        <div className="fund-mode">
          <button disabled={busy} aria-pressed={!perRes} onClick={() => setPerMode(false)}>Alíquota única</button>
          <button disabled={busy} aria-pressed={perRes} onClick={() => setPerMode(true)}>Por recurso</button>
        </div>
        <div className="fund-fields">
          {perRes ? fundKeys.map(k => <RateSelect key={k} label={fundLabels[k]} value={per[k]}
            change={rate => setPerTax({...per, [k]: rate})}/>) :
            <RateSelect label="Todos os recursos" value={tax} change={setTaxInput}/>}
        </div>
        <button disabled={busy || !changed} onClick={() => save(async () => {
          const result = await (perRes ? api.govTaxPerResource(per) : api.govTax(tax));
          setPerMode(null); setPerTax(null); setTaxInput(null);
          return result;
        }, "Imposto atualizado.")}>Aplicar imposto</button>
      </section>
      <section>
        <h3>Mercado do sistema</h3>
        <p>O fundo recebe {gov.marketFee}% das trocas.</p>
        <div className="fund-fields">
          <RateSelect label="Taxa do mercado" value={fee} change={setFeeInput}/>
          <button disabled={busy || fee === gov.marketFee} onClick={() => save(async () => {
            const result = await api.govMarketFee(fee);
            setFeeInput(null);
            return result;
          }, "Taxa do mercado atualizada.")}>Aplicar taxa</button>
        </div>
        <footer>
          <b>{gov.marketLocked ? "Trancado" : "Aberto"}</b>
          <button disabled={busy} onClick={() => save(() => api.govMarketLock(!gov.marketLocked),
            gov.marketLocked ? "Mercado aberto." : "Mercado trancado.")}>{gov.marketLocked ? "Destrancar" : "Trancar"}</button>
        </footer>
      </section>
    </div>
    {error ? <p role="alert">{error}</p> : okMsg && <p role="status">{okMsg}</p>}
  </div>;
}

// ===================================================================
// ⚔️ MINISTRO DA GUERRA (MG) — força militar de todos os planetas.
// ===================================================================
export function CargoMG() {
  const { gov, error, reload, setError } = useGov();
  if (!gov) return error ? <div role="alert">{error} <button onClick={() => { setError(""); reload(); }}>Tentar novamente</button></div> : LOADING;
  if (!gov.iAmMG && !gov.iAmCG) return <p>Acesso reservado ao Ministro da Guerra e ao Comandante Geral.</p>;
  return <div className="war-office">
    <InfoGuerra key={gov.iAmMG ? "mg" : "cg"} minister={gov.iAmMG}/>
    {gov.iAmMG && <SystemForces />}
  </div>;
}

function useWarReport<T>(request: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const report = await request();
        if (alive) { setData(report); setFailed(false); }
      } catch {
        if (alive) setFailed(true);
      }
      if (alive) timer = setTimeout(load, REFRESH_MS);
    }
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [request, retry]);
  const notice = failed ? <p role="alert">
    {data ? "Dados desatualizados." : "Não foi possível carregar os dados."}
    <button onClick={() => setRetry(n => n + 1)}>Tentar novamente</button>
  </p> : !data && <p role="status">Carregando…</p>;
  return { data, notice };
}

function SystemForces() {
  const {data, notice} = useWarReport(api.mgFleets);
  return <section>
    <header><strong>Força militar do sistema</strong><span>Inclui naves invisíveis</span></header>
    {notice}
    {data?.planets.length === 0 && <p>Nenhum planeta no sistema.</p>}
    {data?.planets.map(p => <details key={p.coords}>
      <summary>
        <span className="war-coord">{p.coords}</span>
        <PlanetTag planet={p.planet} commander={p.commander} bold />
        <span>{p.race}</span>
        <span>Base <b>{fmt(p.baseTotal)}</b></span>
        <span>Em frotas <b>{fmt(p.fleets.reduce((sum,f) => sum + f.total, 0))}</b></span>
      </summary>
      <div className="war-force"><b>Base</b><CoordLink c={p.coords}/><span>{fmtUnits(p.base)}</span></div>
      {!p.fleets.length && <p>Sem frotas montadas.</p>}
      {p.fleets.map((f,i) => {
        const state = fleetEstado(f.mission, f.status);
        return <div className="war-force" key={i}>
          <b>{f.name} · {fmt(f.total)}</b>
          <span>{f.status === "idle" ? "Na base" : <>
            <span style={{color: state.color}}>{state.label}</span> · <CoordLink c={f.target}/>
            {f.status !== "engaged" && f.ticks > 0 && " · TEC " + f.ticks + "t"}
          </>}</span>
          <span>{fmtUnits(f.units)}</span>
        </div>;
      })}
    </details>)}
  </section>;
}

function WarRow({move, attack, showShips}: {move: WarMove; attack: boolean; showShips: boolean}) {
  return <div className="war-move" data-kind={attack ? "attack" : "defense"}>
    <b>{attack ? "Ataque" : "Defesa"}</b>
    <span>{move.engaged ? "Em combate" : move.status === "garrison" ? "Em posição" : "TEC " + move.tec + "t"}</span>
    <div><CoordLink c={move.from}/> <PlanetTag planet={move.fromPlanet} commander={move.fromCommander}/></div>
    {showShips && move.ships != null && <span>{fmt(move.ships)} {move.ships === 1 ? "nave" : "naves"}</span>}
  </div>;
}

function InfoGuerra({minister}: {minister: boolean}) {
  const {data, notice} = useWarReport(api.warInfo);
  const [onlyAttacked, setOnlyAttacked] = useState(false);
  const intel = minister && !!data?.canSeeShips;
  const planets = data?.planets ?? [];
  const attacks = planets.reduce((n,p) => n + p.attacks.length, 0);
  const defenses = planets.reduce((n,p) => n + p.defenses.length, 0);
  const visible = planets.filter(p => p.attacks.length || (!onlyAttacked &&
    (p.defenses.length || (intel && (p.production.length || p.combats.length)))));
  return <section>
    <header>
      <strong>Informação de guerra</strong>
      {data && <span>{attacks} {attacks === 1 ? "ataque" : "ataques"} · {defenses} {defenses === 1 ? "defesa" : "defesas"}</span>}
      <button aria-pressed={onlyAttacked} onClick={() => setOnlyAttacked(!onlyAttacked)}>Só planetas sob ataque</button>
    </header>
    {!minister && <p>Como Comandante Geral, você vê os movimentos e o TEC. As quantidades são exclusivas do Ministro da Guerra.</p>}
    {notice}
    {data && !visible.length && <p>{onlyAttacked ? "Nenhum planeta sob ataque." : "Nenhuma atividade para exibir."}</p>}
    {visible.map(p => <article key={p.coords}>
      <div className="war-planet"><CoordLink c={p.coords}/> <PlanetTag planet={p.planet} commander={p.commander} bold/></div>
      {p.attacks.map((m,i) => <WarRow key={"a"+i} move={m} attack showShips={intel}/>)}
      {p.defenses.map((m,i) => <WarRow key={"d"+i} move={m} attack={false} showShips={intel}/>)}
      {intel && p.production.length + p.combats.length > 0 && <details>
        <summary>{[p.production.length && "Produção (" + p.production.length + ")", p.combats.length && "Combates recentes (" + p.combats.length + ")"].filter(Boolean).join(" · ")}</summary>
        {p.production.map((pr,i) => <p key={i}>{fmt(pr.quantity)} × {pr.ship} · {pr.ticks}t</p>)}
        {p.combats.map((c,i) => <p key={i}>Tick #{c.tick} · {c.attacker} <CoordLink c={c.attackerCoords}/> · {
          c.winner === "ally-defense" ? "Defesa de aliado" : c.winner === "attack" ? "Vitória do ataque" :
          c.winner === "defense" ? "Vitória da defesa" : "Rodada de combate"
        }</p>)}
      </details>}
    </article>)}
  </section>;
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
