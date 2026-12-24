import "./votacao.css";
import { Guide, type GuideActions } from "./MissionGuide";
import "./cargos.css";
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
export function Votacao({guide}: {guide?: GuideActions}) {
  const {gov, error, okMsg, act, reload, setError} = useGov();
  const [busy, setBusy] = useState(false);
  if (!gov) return error ? <div role="alert">{error} <button onClick={() => {setError(""); reload();}}>Tentar novamente</button></div> : LOADING;

  async function vote(request: () => Promise<GovView>, success: string) {
    if (busy) return;
    setBusy(true);
    await act(request, success);
    setBusy(false);
  }

  function ballot(system: GovView, ban: boolean) {
    return system.members.map(m => {
      const mine = (ban ? system.myBanVote : system.myVote) === m.id;
      const office = system.cgId === m.id ? "cg" : ministries.find(role => system[role.id] === m.id)?.key;
      const count = ban ? m.banVotes ?? 0 : m.votes;
      return <div className="ballot-row" key={m.id} data-selected={mine}>
        <CoordLink c={m.coords}/>
        <div data-office={office}><PlanetTag planet={m.name} commander={m.commander} bold/>
          {office && <small>{office.toUpperCase()}</small>}
        </div>
        <span>{count}{ban && system.banNeeded ? " / " + system.banNeeded : count === 1 ? " voto" : " votos"}</span>
        {ban ? system.myPlanetId === m.id ? <span>Você</span> : mine ?
          <button disabled={busy} onClick={() => vote(api.govBanUnvote, "Voto de banimento retirado.")}>Retirar voto</button> :
          <button disabled={busy || system.banEnabled === false} onClick={() => {
            if (window.confirm("Votar pelo banimento de " + m.name + " (" + m.coords + ")? Se a maioria for atingida, o planeta será transferido imediatamente para outro sistema.")) {
              vote(() => api.govBanVote(m.id), "Voto de banimento registrado.");
            }
          }}>Votar banir</button>
          : mine ? <b>Seu voto</b> : <button disabled={busy} onClick={() =>
            vote(() => api.govVote(m.id), "Voto registrado em " + m.name + ".")}>Votar</button>}
      </div>;
    });
  }

  return <div className="system-vote">
    {guide && <Guide {...guide} title="Vote para Comandante Geral" hint={gov.myVote ?
      "Seu voto está registrado. A linha marcada com Seu voto mostra sua escolha." :
      "Na eleição do Comandante Geral, confira os nomes e clique em Votar ao lado de quem escolher. O voto é registrado imediatamente."}/>}
    <section>
      <header><strong>Sistema {gov.galaxyCoord ?? gov.galaxy}{gov.galaxyName && " · " + gov.galaxyName}</strong>
        <span>Taxa do mercado · {gov.marketFee}%</span>
      </header>
      <div className="office-list">
        {[{key:"cg",name:"Comandante Geral"} as const, ...ministries].map(m =>
          <div key={m.key} data-office={m.key}><span>{m.key.toUpperCase()} · {m.name}</span><b>{gov[m.key] ?? "Vago"}</b></div>)}
      </div>
      <p>Imposto sobre a produção · {gov.taxMode === "perResource" ?
        fundKeys.map(k => fundLabels[k] + " " + gov.taxPerResource[k] + "%").join(" · ") : gov.taxRate + "%"}</p>
      <details>
        <summary>O que cada cargo faz</summary>
        <p><b data-office="cg">Comandante Geral</b> · Nomeia os ministros e define o nome e a bandeira do sistema.</p>
        <p><b data-office="me">Economia</b> · Define impostos, administra o mercado e distribui recursos do fundo.</p>
        <p><b data-office="mg">Guerra</b> · Acompanha a força militar de cada planeta, inclusive as naves invisíveis.</p>
        <p><b data-office="md">Diplomacia</b> · Negocia e assina pactos de não agressão entre sistemas.</p>
        <p>Ao assumir um cargo, você encontra suas funções no menu principal.</p>
      </details>
    </section>
    <section data-guide-action={!!guide && !gov.myVote}>
      <header><strong>Eleição do Comandante Geral</strong><span>{gov.members.reduce((n,m) => n + m.votes, 0)} de {gov.members.length} votos</span></header>
      <p>O planeta mais votado assume o comando. Se o CG mudar, os três ministérios ficam vagos até as novas nomeações.</p>
      {ballot(gov, false)}
    </section>
    {error ? <p role="alert">{error}</p> : okMsg && <p role="status">{okMsg}</p>}
    <details className="ban-poll">
      <summary>Votação de banimento{gov.myBanVote && " · Seu voto em " + (gov.members.find(m => m.id === gov.myBanVote)?.name ?? "outro planeta")}</summary>
      <p>Com os votos de mais da metade dos demais membros, o planeta é transferido para um sistema público aleatório. Você pode trocar ou retirar seu voto.</p>
      {gov.banEnabled === false && <p>São necessários pelo menos {gov.banMinMembers ?? 3} membros para banir um planeta.</p>}
      {ballot(gov, true)}
    </details>
  </div>;
}

export function FundoGalaxia({stock, resources, refresh, children, tick}: {
  tick: number;
  stock: import("../api").PlanetView["galaxyFund"];
  resources: GovView["fund"];
  refresh: () => Promise<void>;
  children: React.ReactNode;
}) {
  const {gov, error, okMsg, act, reload, setError, setOkMsg} = useGov();
  const [busy, setBusy] = useState(false);
  const empty = {metalium:0, carbonum:0, plutonium:0};
  const [amounts, setAmounts] = useState(empty);
  const total = amounts.metalium + amounts.carbonum + amounts.plutonium;
  const over = fundKeys.find(k => amounts[k] > resources[k]);
  return <><details className="exchange public-fund">
    <summary>Fundo do Sistema<span>{stock.marketLocked ? "Trocas bloqueadas" : "Taxa de troca · " + stock.marketFee + "%"}</span></summary>
    <div className="fund-stock">{fundKeys.map(k => <div key={k}>
      <span style={{color:"var(--" + k + ")"}}>{fundLabels[k]}</span>
      <strong>{fmt(stock[k])}</strong>
      <small>Imposto · {gov ? gov.taxPerResource[k] + "%" : "—"}</small>
    </div>)}</div>
    <p>O fundo recebe impostos e taxas de troca. O Ministro da Economia distribui os recursos aos planetas.</p>
    {tick===0 ? <p>Doações e trocas com o fundo abrem no tick 1. O Mercado Negro já está disponível.</p> : <>
    {children}
    <details className="give">
      <summary>Doar ao fundo</summary>
      <form onSubmit={async e => {
        e.preventDefault();
        if (!total || over || busy) return;
        const parts = fundKeys.filter(k => amounts[k]).map(k => fmt(amounts[k]) + " " + fundLabels[k]).join(" · ");
        if (!window.confirm("Transferir do seu planeta para o fundo do sistema?\n" + parts)) return;
        setBusy(true);
        await act(async () => {
          const result = await api.govContribute(amounts.metalium, amounts.carbonum, amounts.plutonium);
          setAmounts(empty);
          await refresh();
          return result;
        }, "Você doou ao fundo · " + parts);
        setBusy(false);
      }}>
        <div className="exchange-fields">
          {fundKeys.map(k => <label key={k}>{fundLabels[k]}
            <input type="number" inputMode="numeric" min={0} max={resources[k]} disabled={busy} placeholder="0" value={amounts[k] || ""}
              onChange={e => {
                setOkMsg("");
                setAmounts({...amounts, [k]: Math.max(0, Math.floor(e.currentTarget.valueAsNumber) || 0)});
              }}/>
          </label>)}
          <button disabled={busy || !total || !!over}>{busy ? "Doando…" : "Doar"}</button>
        </div>
        {over ? <p role="alert">Saldo insuficiente de {fundLabels[over]}. Disponível · {fmt(resources[over])}</p> :
          total > 0 && <p>Total da doação · <b>{fmt(total)}</b></p>}
      </form>
    </details>
    </>}
    {error ? <p role="alert">{error} <button onClick={() => {setError(""); reload();}}>Atualizar dados</button></p> : okMsg && <p role="status">{okMsg}</p>}
  </details>
    <details className="exchange public-fund">
      <summary>Livro-caixa do fundo<span>Últimas doações</span></summary>
      {!gov ? <p>{error ? "Histórico indisponível." : "Carregando…"}</p> : <FundLog entries={gov.donations}/>}
    </details>
  </>;
}

// ===================================================================
// 👑 COMANDANTE (CG) — nome/bandeira do sistema + nomear ministros.
// ===================================================================
const ministries = [
  { key: "me", id: "meId", name: "Economia" },
  { key: "mg", id: "mgId", name: "Guerra" },
  { key: "md", id: "mdId", name: "Diplomacia" },
] as const;

const commandLinks = [
  ["cargoMG", "Radar de guerra"], ["economia", "Economia"],
  ["votacao", "Votação"], ["chatGalaxia", "Chat do sistema"],
] as const;

// A API limita a bandeira a 60.000 caracteres incluindo cabeçalho e base64.
const maxGifKB = 43;

function readGif(file:File) {
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file.slice(0,file.size,"image/gif"));
  });
}

export function CargoCG({onOpen, onMessage}: {
  onOpen: (key: typeof commandLinks[number][0]) => void;
  onMessage: (coords: string) => void;
}) {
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
      const gif = /^GIF8[79]a$/.test(await file.slice(0,6).text());
      if (gif && file.size > maxGifKB * 1024) {
        setError(`O GIF ultrapassa ${maxGifKB} KB. Reduza o tamanho ou o número de quadros para manter a animação.`);
        return;
      }
      const img = new Image();
      img.src = url;
      await img.decode();
      // O canvas só copia um quadro. Preserve os bytes originais do GIF.
      if (gif) {
        setFlag(await readGif(file));
        return;
      }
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
  const vacancies = ministries.filter(m => !gov[m.id]);
  const leader = gov.members.find(p => p.id === gov.cgId);
  const selected = gov.members.find(m => m.id === candidate && m.id !== gov.cgId);
  const previous = ministries.find(m => gov[m.id] === candidate);
  return <div className="cg-office">
    <header>
      {gov.flag && <img src={gov.flag} alt="Bandeira atual" />}
      <div className="cg-identity">
        <small>Sistema {gov.galaxyCoord ?? gov.galaxy} · {gov.members.length} {gov.members.length === 1 ? "planeta" : "planetas"}</small>
        <strong>{currentName || "Sem nome"}</strong>
        <span data-office="cg">CG · {leader?.commander ?? gov.cg}</span>
      </div>
      <nav aria-label="Atalhos do comando">
        {commandLinks.map(([key,label]) => <button key={key} onClick={()=>onOpen(key)}>{label}</button>)}
      </nav>
    </header>
    <section>
      <div className="cg-heading"><strong>Ministros</strong>
        <span>{vacancies.length ? (vacancies.length === 1 ? "Pasta vaga" : "Pastas vagas") + " · " + vacancies.map(m=>m.name).join(", ") : "Equipe completa"}</span>
      </div>
      {ministries.map(m => {
        const holder = gov.members.find(p => p.id === gov[m.id]);
        const options = gov.members.filter(p => p.id !== gov.cgId && p.id !== gov[m.id]);
        const open = role === m.key;
        return <article key={m.key}>
          <div className="cg-row">
            <b data-office={m.key}><span>{m.key.toUpperCase()}</span>{m.name}</b>
            <div>{holder ? <PlanetTag planet={holder.name} commander={holder.commander} bold/> :
              gov[m.key] || <span className="cg-vacant">Cargo vago</span>}</div>
            <span>{holder && <CoordLink c={holder.coords}/>}</span>
            <div className="cg-actions">
              {holder && <button aria-label={"Mensagem para " + holder.commander} onClick={()=>onMessage(holder.coords)}>Mensagem</button>}
              <button disabled={busy} aria-expanded={open} aria-controls={"cg-" + m.key}
                className={!gov[m.id] && !open ? "cg-save" : undefined}
                onClick={() => edit(open ? null : m.key)}>{open ? "Cancelar" : gov[m.id] ? "Substituir" : "Nomear"}</button>
            </div>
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
              {selected && previous !== m && <p role="status">
                {selected.commander} ({selected.name}) assumirá a pasta de {m.name}
                {holder && " no lugar de " + holder.commander}.
                {previous && " A pasta de " + previous.name + " ficará vaga."}
              </p>}
              <button className="cg-save" disabled={busy || !selected || previous === m} onClick={() => {
                if (!selected || previous === m) return;
                save(async () => {
                  const result = await api.govAppoint(m.key, selected.id);
                  setRole(null); setCandidate("");
                  return result;
                }, selected.name + " assumiu a pasta de " + m.name + ".");
              }}>Confirmar nomeação</button>
            </> : <p>Não há outro planeta disponível para este cargo. O CG não pode acumular ministérios.</p>}
          </div>}
        </article>;
      })}
    </section>
    {error ? <p role="alert">{error}</p> : okMsg && <p role="status">{okMsg}</p>}
    <details>
      <summary>Fundo e impostos · {gov.marketLocked ? "Mercado fechado" : "Taxa de troca " + gov.marketFee + "%"}</summary>
      <dl className="cg-fund">
        {fundKeys.map(k => <div key={k}>
          <dt>{fundLabels[k]}</dt>
          <dd>{fmt(gov.fund[k])}</dd>
          <dd>Imposto · {gov.taxMode === "perResource" ? gov.taxPerResource[k] : gov.taxRate}%</dd>
        </div>)}
      </dl>
    </details>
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
        <label>Bandeira · GIF animado até {maxGifKB} KB · outras imagens ajustadas para até 256 px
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
  </div>;
}

// ===================================================================
// 💰 MINISTRO DA ECONOMIA (ME) — imposto, taxa/trava do mercado e doar
// do fundo aos planetas (com teto por janela visível).
// ===================================================================
const fundKeys = ["metalium", "carbonum", "plutonium"] as const;
const fundLabels = { metalium: "Metalium", carbonum: "Carbonum", plutonium: "Plutonium" };

function FundLog({entries}: {entries: GovView["donations"]}) {
  if (!entries?.length) return <p>Nenhuma doação registrada.</p>;
  return <div className="fund-log">{entries.map((d,i) => <div key={i}>
    <b>#{d.tick}</b><span>{d.from} → <b>{d.to}</b></span>
    {fundKeys.map(k => <span key={k}><small>{fundLabels[k]}</small>{fmt(d[k])}</span>)}
  </div>)}</div>;
}

function RateSelect({label, value, change, busy}: {label: string; value: number; change: (rate: number) => void; busy: boolean}) {
  return <label>{label}
    <select disabled={busy} value={value} onChange={e => change(Number(e.target.value))}>
      {Array.from({length: 26}, (_, rate) => <option key={rate} value={rate}>{rate}%</option>)}
    </select>
  </label>;
}

export function CargoME({tick}:{tick:number}) {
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
  const fundTotal = fundKeys.reduce((sum,k) => sum + gov.fund[k], 0);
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
      <div className="fund-title">
        <h3>Fundo do sistema {gov.galaxyCoord}</h3>
        <b>{fmt(fundTotal)} recursos</b>
      </div>
      <div className="fund-balances">
        {fundKeys.map(k => <div key={k}>
          <span style={{color: "var(--" + k + ")"}}>{fundLabels[k]}</span>
          <strong>{fmt(gov.fund[k])}</strong>
          <small>Imposto · {gov.taxPerResource[k]}%
            {changed && gov.taxPerResource[k] !== (perRes ? per[k] : tax) &&
              <b> → {perRes ? per[k] : tax}%</b>}
          </small>
        </div>)}
      </div>
      {tick===0 ? <p>As doações para planetas abrem no tick 1.</p> : <>
      <h3>Doar a um planeta</h3>
      <p>Em 72 ticks, cada planeta pode receber até 50% do saldo do fundo. O limite muda com o saldo e soma os três recursos.</p>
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
            {gov.members.map(m => <option key={m.id} value={m.id}>{m.coords} · {m.name} ({m.commander})</option>)}
          </select>
        </label>
        {limit && <div className="fund-limit">
          <span>Recebido · {fmt(limit.recv)} / Teto atual · {fmt(limit.cap)}</span>
          <b>Pode receber mais {fmt(limit.canReceive)}</b>
          {limit.resetIn > 0 && <span>Renova em {limit.resetIn}t</span>}
        </div>}
        <div className="fund-fields">
          {fundKeys.map(k => {
            const max = Math.min(gov.fund[k], Math.max(0, (limit?.canReceive ?? 0) - (total - don[k])));
            return <div className="fund-amount" key={k}>
              <label>{fundLabels[k]}
                <input type="number" inputMode="numeric" min={0} max={gov.fund[k]} placeholder="0"
                  disabled={!sel || busy} value={don[k] || ""} onChange={e => setDon({...don, [k]: Math.max(0, Math.floor(e.currentTarget.valueAsNumber) || 0)})}/>
              </label>
              {limit && <button type="button" aria-label={"Máximo de " + fundLabels[k]} disabled={busy || max===don[k]}
                onClick={()=>setDon({...don,[k]:max})}>Máx. {fmt(max)}</button>}
            </div>;
          })}
        </div>
        {warning && <p role="alert">{warning}</p>}
        {!!total && !warning && <p aria-live="polite">Saldo após a doação · <b>{fmt(fundTotal-total)}</b><br/>
          {fundKeys.map(k=><span key={k} className="fund-remaining">{fundLabels[k]} {fmt(gov.fund[k]-don[k])}</span>)}
        </p>}
        <footer><span>Total · <b>{fmt(total)}</b></span>
          {!!total && <button type="button" disabled={busy} onClick={()=>setDon(empty)}>Limpar</button>}
          <button disabled={busy || !sel || !total || !!warning}>Doar recursos</button>
        </footer>
      </form>
      </>}
      <details className="me-log">
        <summary>Últimas doações</summary>
        <FundLog entries={gov.donations}/>
      </details>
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
          {perRes ? fundKeys.map(k => <RateSelect busy={busy} key={k} label={fundLabels[k]} value={per[k]}
            change={rate => setPerTax({...per, [k]: rate})}/>) :
            <RateSelect busy={busy} label="Todos os recursos" value={tax} change={setTaxInput}/>}
        </div>
        {changed && <p role="status">Novo imposto · {perRes ? fundKeys.map(k=>fundLabels[k]+" "+per[k]+"%").join(" · ") : tax+"% sobre todos os recursos"}</p>}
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
          <RateSelect busy={busy} label="Taxa do mercado" value={fee} change={setFeeInput}/>
          <button disabled={busy || fee === gov.marketFee} onClick={() => save(async () => {
            const result = await api.govMarketFee(fee);
            setFeeInput(null);
            return result;
          }, "Taxa do mercado atualizada.")}>Aplicar taxa</button>
        </div>
        <footer>
          <b>{gov.marketLocked ? "Trancado" : "Aberto"}</b>
          <button disabled={busy} onClick={() => {
            if (window.confirm(gov.marketLocked ? "Liberar as trocas para todo o sistema?" : "Bloquear as trocas para todo o sistema?"))
              save(() => api.govMarketLock(!gov.marketLocked), gov.marketLocked ? "Mercado aberto." : "Mercado trancado.");
          }}>{gov.marketLocked ? "Destrancar" : "Trancar"}</button>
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
  const forces = data?.planets.flatMap(p => p.fleets) ?? [];
  const docked = forces.filter(f => f.status === "idle");
  return <section>
    <header><strong>Força militar do sistema</strong><span>Inclui naves invisíveis</span></header>
    {notice}
    {data && data.planets.length > 0 && <dl className="war-counts">
      <div><dt>Base · sem frota</dt><dd>{fmt(data.planets.reduce((n,p) => n + p.baseTotal, 0))}</dd></div>
      <div><dt>Frotas na base · naves</dt><dd>{fmt(docked.reduce((n,f) => n + f.total, 0))}</dd></div>
      <div><dt>Em missão ou agendadas</dt><dd>{fmt(forces.reduce((n,f) => n + (f.status === "idle" ? 0 : f.total), 0))}</dd></div>
    </dl>}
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
  const [filter, setFilter] = useState<"all" | "attacked" | "gap" | "defended">("all");
  const intel = minister && !!data?.canSeeShips;
  const planets = data?.planets ?? [];
  const attacks = planets.flatMap(p => p.attacks);
  const defenses = planets.reduce((n,p) => n + p.defenses.length, 0);
  const incoming = attacks.filter(m => !m.engaged);
  const next = incoming.length ? Math.min(...incoming.map(m => m.tec)) : null;
  const rows = planets.map(p => {
    const first = p.attacks.length ? Math.min(...p.attacks.map(m => m.tec)) : null;
    const gap = first !== null && !p.defenses.some(m => m.engaged || m.status === "garrison" || m.tec <= first);
    return {p, gap};
  });
  const filters = [
    ["all", "Atividade", rows.filter(({p}) => p.attacks.length || p.defenses.length || (intel && (p.production.length || p.combats.length)))],
    ["attacked", "Sob ataque", rows.filter(({p}) => p.attacks.length)],
    ["gap", "Sem reforço a tempo", rows.filter(r => r.gap)],
    ["defended", "Com defesa", rows.filter(({p}) => p.defenses.length)],
  ] as const;
  const visible = filters.find(([key]) => key === filter)![2];
  return <section>
    <header>
      <strong>Radar do sistema</strong>
      {intel && <span>O radar conta apenas as naves visíveis.</span>}
    </header>
    {!minister && <p>Como Comandante Geral, você vê os movimentos e o TEC. As quantidades são exclusivas do Ministro da Guerra.</p>}
    {notice}
    {data && <>
      <dl className="war-counts">
        <div data-kind="attack"><dt>Frotas de ataque</dt><dd>{attacks.length}</dd></div>
        <div data-kind="defense"><dt>Frotas de defesa</dt><dd>{defenses}</dd></div>
        <div><dt>Próximo ataque</dt><dd>{next === null ? "—" : "TEC " + next + "t"}</dd></div>
      </dl>
      <div role="group" aria-label="Filtrar planetas" className="war-filters">
        {filters.map(([key,label,list]) => <button key={key} aria-pressed={filter===key}
          onClick={()=>setFilter(key)}>{label} · {list.length}</button>)}
      </div>
      {filter==="gap" && <p>Sem frota de defesa em posição ou prevista até o primeiro ataque. A defesa própria do planeta não entra nesta comparação.</p>}
      {!visible.length && <p>{filter === "all" ? "Nenhuma atividade para exibir." : "Nenhum planeta neste filtro."}</p>}
    </>}
    {visible.map(({p,gap}) => <article key={p.coords}>
      <div className="war-planet"><CoordLink c={p.coords}/> <PlanetTag planet={p.planet} commander={p.commander} bold/>
        {p.attacks.some(m => m.engaged) && <strong>Em combate</strong>}
        {gap && <span className="war-gap">{p.defenses.length ? "Reforço após o primeiro ataque" : "Sem reforço no radar"}</span>}
      </div>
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
const economyViews = [
  ["resources", "Estoque"],
  ["roids", "Roids"],
  ["production", "Produção"],
] as const;
const economyColumns = [
  ["metalium", "Metalium"],
  ["carbonum", "Carbonum"],
  ["plutonium", "Plutonium"],
] as const;

export function InfoEconomia() {
  const { gov, error, reload, setError } = useGov();
  if (!gov) return error ? <p role="alert">{error} <button onClick={() => { setError(""); reload(); }}>Tentar novamente</button></p> : LOADING;
  if (!gov.iAmME && !gov.iAmCG) return <p>Acesso reservado ao Ministro da Economia e ao Comandante Geral.</p>;
  return <EconomyReport />;
}

function EconomyReport() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.economyInfo>> | null>(null);
  const [view, setView] = useState<typeof economyViews[number][0]>("resources");
  const [ticks, setTicks] = useState(1);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await api.economyInfo();
        if (active) { setData(result); setFailed(false); }
      } catch {
        if (active) { setData(null); setFailed(true); }
      } finally {
        if (active) timer = setTimeout(load, REFRESH_MS);
      }
    }
    load();
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]);

  if (failed) return <p role="alert">Não foi possível consultar a economia do sistema. <button onClick={() => {
    setFailed(false); retry(n => n + 1);
  }}>Tentar novamente</button></p>;
  if (!data) return <p role="status">Consultando a economia do sistema…</p>;
  const { planets, totals } = data;
  if (!planets.length) return <p>Nenhum planeta no sistema.</p>;
  const scale = view === "production" ? ticks : 1;
  const indicators = economyColumns.map(([key, label]) => ({
    key, label,
    rate: planets.reduce((sum,p) => sum + p.production[key], 0),
    roids: planets.reduce((sum,p) => sum + p.roids[key], 0),
  }));

  return <section className="eco-report">
    <div className="eco-overview" role="group" aria-label="Estoque e produção base do sistema">
      {indicators.map(({key,label,rate,roids}) => <div key={key}>
        <strong>{label}</strong>
        <b>{fmt(totals[key])}</b>
        <small>+{fmt(rate)} / tick<span>{fmt(roids)} roids</span></small>
      </div>)}
    </div>
    <div className="eco-tools">
      <strong>{planets.length} {planets.length === 1 ? "planeta" : "planetas"} · {fmt(totals.roids)} roids</strong>
      <div role="group" aria-label="Indicador por planeta">
        {economyViews.map(([key, label]) => <button key={key} aria-pressed={view === key}
          onClick={() => setView(key)}>{label}</button>)}
      </div>
    </div>
    {view === "production" && <div className="eco-period">
      <div role="group" aria-label="Período de produção">
        {[1,6,12,24].map(n => <button key={n} aria-pressed={ticks === n}
          onClick={()=>setTicks(n)}>{n} {n === 1 ? "tick" : "ticks"}</button>)}
      </div>
      <p>Produção bruta em {ticks} {ticks === 1 ? "tick" : "ticks"} com os roids atuais. Exclui estoque, bônus de tecnologia, impostos e gastos.</p>
    </div>}
    <table aria-label={economyViews.find(([key]) => view === key)?.[1]}>
      <thead><tr>
        <th scope="col">Planeta</th>
        {economyColumns.map(([key,label]) => <th key={key} scope="col">{label}</th>)}
        <th scope="col">Total de roids</th>
      </tr></thead>
      <tbody>
        {planets.map(p => <tr key={p.coords}>
          <th scope="row"><CoordLink c={p.coords} /> {p.planet}<small>{p.commander}</small></th>
          {economyColumns.map(([key,label]) => <td key={key}><span>{label}</span>{fmt(p[view][key] * scale)}</td>)}
          <td><span>Total de roids</span>{fmt(p.roidTotal)}</td>
        </tr>)}
      </tbody>
      <tfoot><tr>
        <th scope="row">Total do sistema</th>
        {indicators.map(({key,label,rate,roids}) => <td key={key}><span>{label}</span>
          {fmt(view === "resources" ? totals[key] : view === "roids" ? roids : rate * ticks)}
        </td>)}
        <td><span>Total de roids</span>{fmt(totals.roids)}</td>
      </tr></tfoot>
    </table>
  </section>;
}
// ===================================================================
// 🕊️ MINISTRO DA DIPLOMACIA (MD) — tratados de não-agressão.
// ===================================================================
type Treaty = GovView["treaties"][number];
const phases = {
  all: "Todos", received: "Recebidas", active: "Vigentes",
  scheduled: "Agendados", sent: "Enviadas", ended: "Encerrados"
};
function phaseOf(t: Treaty) {
  return t.phase === "pending" ? (t.proposedByMe ? "sent" : "received") : t.phase;
}
const phaseLabel = {
  received: "Assinatura pendente", sent: "Aguardando resposta",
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
  const priority = Object.keys(phases);
  const deadline = (t: Treaty) => (t.phase === "scheduled" ? t.startTick : t.endTick) ?? Number.MAX_SAFE_INTEGER;
  const visible = treaties.filter(t => filter === "all" || phaseOf(t) === filter)
    .sort((a,b) => priority.indexOf(phaseOf(a)) - priority.indexOf(phaseOf(b))
      || deadline(a) - deadline(b) || a.other - b.other);
  const waiting = treaties.filter(t => phaseOf(t) === "received").length;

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
      <div>
        <small>Sistema {gov.galaxyCoord ?? gov.galaxy}{gov.galaxyName && " · " + gov.galaxyName}</small>
        <strong>Pactos de não agressão</strong>
        <details>
          <summary>Como funcionam os pactos?</summary>
          <p>Enviar a proposta vale como sua assinatura. Quando o outro MD assina, o pacto começa na hora ou na data combinada. Durante a vigência, nenhum dos dois sistemas pode atacar, espionar ou sabotar o outro.</p>
          <p>Ataques agendados são cancelados com devolução do combustível. Atacantes em viagem ou em combate recuam. As perdas e os ganhos já registrados são mantidos. Defesas continuam normalmente.</p>
          <p>Sabotagens em preparação são canceladas com reembolso proporcional ao tempo restante. Romper o pacto não reativa as ordens canceladas.</p>
          <p>Qualquer ministro das duas partes pode romper o acordo de imediato. Os horários seguem o fuso do seu dispositivo.</p>
        </details>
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
        <small>Horários entre dois ticks passam para a próxima virada. Sem início definido, o pacto vale na segunda assinatura.</small>
      </>}
    </form>}
    {error ? <p role="alert">{error}</p> : okMsg && <p role="status">{okMsg}</p>}
    {waiting > 0 && filter !== "received" && <div className="dip-inbox">
      <strong>{waiting === 1 ? "Uma proposta aguarda sua assinatura" : waiting + " propostas aguardam sua assinatura"}</strong>
      <button onClick={()=>setFilter("received")}>Revisar</button>
    </div>}
    <div className="dip-filters" role="group" aria-label="Filtrar pactos">
      {(Object.keys(phases) as (keyof typeof phases)[]).map(key =>
        <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
          {phases[key]} <b>{key === "all" ? treaties.length : treaties.filter(t => phaseOf(t) === key).length}</b>
        </button>)}
    </div>
    {!visible.length && <p className="dip-empty">{treaties.length ? "Nenhum resultado neste filtro." : "Ainda não há pactos. Selecione Nova proposta para escolher um sistema e definir a vigência."}</p>}
    {visible.map(t => {
      const phase = phaseOf(t);
      const cancel = phase === "received" ? "Recusar" : phase === "sent" ? "Retirar proposta" :
        phase === "ended" ? "Remover" : "Romper pacto";
      const system = "Sistema " + (t.otherCoord ?? t.other);
      const signed = phase === "active" || phase === "scheduled";
      return <article key={t.other} data-phase={phase}>
        <div className="dip-system">
          <strong>{system}</strong>
          <span>{phaseLabel[phase]}</span>
        </div>
        <div className="dip-period">
          <small>Início{t.startTick != null && " · Tick #" + t.startTick}</small>
          {t.startISO ? fmtDT(t.startISO) : "Na segunda assinatura"}
        </div>
        <div className="dip-period">
          <small>Fim{t.endTick != null && " · Tick #" + t.endTick}</small>
          {t.endISO ? fmtDT(t.endISO) : "Sem prazo final"}
        </div>
        <div className="dip-actions">
          {phase === "received" && <button className="dip-primary" disabled={busy}
            onClick={() => {
              if (window.confirm("Assinar o pacto com o " + system + "? Ao começar, o pacto bloqueia ataques, espionagem e sabotagem. Ataques agendados e sabotagens em preparo serão cancelados. Atacantes em viagem ou combate vão recuar."))
                submit("accept", t.other, "Pacto assinado com o " + system + ".");
            }}>Assinar</button>}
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
