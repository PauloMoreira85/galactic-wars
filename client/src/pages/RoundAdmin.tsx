import { useEffect, useState, type ReactNode } from "react";
import { api, IS_RUR, type AdminContact, type AdminRoundData } from "../api";
import { RoundRetention } from "./RoundRetention";
import { CampaignAdmin } from "./CampaignAdmin";
import { MultiAccounts } from "./MultiAccounts";
import { AutomationAdmin } from "./AutomationAdmin";
import { MarketingAdmin } from "./MarketingAdmin";
import "./round-admin.css";

const tabs = { overview: "Visão geral", contacts: "Cadastros", pairs: "Multicontas", automation:"Automação", campaign:"Campanha Solo", retention:"Retenção", marketing:"Marketing", ads: "Anúncios" };
const classicTabs = new Set(["pairs", "automation", "campaign", "retention", "marketing"]);
type Tab = keyof typeof tabs;
type Snapshot = AdminRoundData & { contacts?: AdminContact[]; received: number };
const initialFilters = { scope:"enrolled", race:"", system:"", activity:"", query:"" };
type Filters = typeof initialFilters;
const timeZone = "America/Sao_Paulo";
const clock = new Intl.DateTimeFormat("pt-BR", { timeZone, timeStyle:"medium" });
const stamp = new Intl.DateTimeFormat("pt-BR", { timeZone, dateStyle:"short", timeStyle:"short" });

function RoundTime({ data }: {data: Snapshot}) {
  const {startsAt, beta, now, received, ended, tick} = data;
  const [elapsed,setElapsed] = useState(0);
  useEffect(() => {
    if (!startsAt || startsAt<=now || ended) return;
    const id = setInterval(()=>setElapsed(performance.now()-received),1000);
    return ()=>clearInterval(id);
  }, [startsAt, now, received, ended]);
  const seconds = startsAt ? Math.max(0,Math.ceil((startsAt-now-elapsed)/1000)) : 0;
  const days = Math.floor(seconds/86400);
  const hms = [Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
    .map(n=>String(n).padStart(2,"0")).join(":");
  return <div className="ra-time">
    <div><h2>{data.title}</h2>
      <span>{ended ? "Round encerrado" : beta?.title ?? (seconds ? "Início agendado" : "Round em andamento")}</span>
    </div>
    {seconds>0 && !ended ? <div>
      <span>Início em {stamp.format(startsAt!)} · Brasília</span>
      <strong role="timer">{days>0 && days+(days===1?" dia ":" dias ")}{hms}</strong>
    </div> : <strong>Tick #{tick}</strong>}
  </div>;
}

function Overview({data, open}: {data:Snapshot; open:(filter?:Partial<Filters>)=>void}) {
  const reserved = data.systems.filter(s=>s.private).length;
  return <>
    <RoundTime key={data.received} data={data}/>
    <div className="ra-counts">
      <button onClick={()=>open()}>Inscritos <strong>{data.enrolled}</strong></button>
      <div>Vagas públicas <strong>{data.available ?? "—"}</strong></div>
      <button onClick={()=>open({activity:"online"})}>Online · 5 min <strong>{data.online}</strong></button>
      <button onClick={()=>open({activity:"active"})}>Ativos · 24 h <strong>{data.active}</strong></button>
    </div>
    <div className="ra-breakdown">
      <section>
        <h2>Inscritos por raça</h2>
        {data.races.map(r=>{
          const percent = data.enrolled ? 100*r.players/data.enrolled : 0;
          return <button className="ra-race" key={r.key} onClick={()=>open({race:r.key})}>
            <span>{r.name}</span><b>{r.players}</b><small>{percent.toLocaleString("pt-BR",{maximumFractionDigits:1})}%</small>
            <i><i style={{width:percent+"%"}}/></i>
          </button>;
        })}
      </section>
      <section>
        <h2>Inscritos por sistema</h2>
        <div className="ra-map">
          {data.systems.map(s=>{
            if (s.reservedFor) {
              const label = s.reservedFor==="ia" ? "IA aguardando ativação" : "Disponível para criação de sistema privado";
              return <button key={s.coord} className="reserved" disabled title={label} aria-label={"Sistema "+s.coord+" · "+label}>
                <span>{s.coord}</span><b>{s.reservedFor==="ia" ? "IA pend." : "Priv."}</b>
              </button>;
            }
            if (s.autonomous) return <button key={s.coord} className="reserved" disabled
              aria-label={"Sistema "+s.coord+" · 5 bots, sem vagas para jogadores"} title="Sistema exclusivo de bots">
              <span>{s.coord}</span><b>IA</b>
            </button>;
            const capacity = s.private ? data.privateSlots ?? data.slots : data.slots;
            const label = "Sistema "+s.coord+(s.private?" privado":"")+" · "+s.players+" inscritos · "+s.occupied+" de "+capacity+" vagas ocupadas";
            return <button key={s.coord} onClick={()=>open({system:s.coord})} title={label} aria-label={label}
              className={s.private?"reserved":s.occupied>=capacity?"full":""}>
              <span>{s.coord}{s.private?" *":""}</span><b>{s.players}</b>
            </button>;
          })}
        </div>
        <p>{data.mixed ? "Sistemas públicos têm 3 jogadores e 2 bots. Novos sistemas privados aceitam até 5 jogadores, sem bots. Só jogadores contam como inscritos." : data.slots+" vagas por sistema."} {reserved>0 && "* Sistema privado. "}
          {data.systems.some(s=>s.autonomous) && "Sistemas com a marca IA têm 5 bots e ficam fora da contagem de vagas. "}
          {data.systems.some(s=>s.reservedFor==="private") && "Priv. indica uma reserva disponível para criar um sistema privado. "}
          Vagas públicas excluem reservas, sistemas privados e posições ocupadas, inclusive por planetas em exclusão.</p>
      </section>
    </div>
    <p>Selecione uma raça ou um sistema para ver os cadastros. Os ativos das últimas 24 horas incluem quem está online.</p>
  </>;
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

function normalize(text:string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}

function Contacts({data, defaults}: {data:Snapshot; defaults:Filters}) {
  const [filters,setFilters] = useState(defaults);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const change = (key:keyof Filters,value:string)=>setFilters(old=>({...old,[key]:value}));
  const {scope,race,system,activity,query} = filters;
  const search = normalize(query);
  const digits = search.replace(/\D/g,"");
  const accounts = data.contacts ?? [];
  const rows = accounts.filter(c=>
    (scope==="all" || c.registered) && (!race || c.race===race) && (!system || c.coords?.startsWith(system+":")) &&
    (!activity || (activity==="active" ? c.activity!=="away" : c.activity===activity)) &&
    (!search || normalize([c.fullName,c.username,c.email,c.planet,c.coords].join(" ")).includes(search) ||
      (digits && /^[+()\s.\d-]+$/.test(search) && c.whatsapp?.replace(/\D/g,"").includes(digits))));
  async function download(format:"xlsx"|"csv") {
    setBusy(true);
    setError("");
    try { (await import("./adminExport")).downloadContacts(rows,format); }
    catch { setError("Falha ao gerar o arquivo. Tente novamente."); }
    finally { setBusy(false); }
  }
  return <section className="ra-contacts">
    <div className="ra-line">
      <h2>{rows.length} de {scope==="all"?accounts.length:data.enrolled} {scope==="all"?"contas":"inscritos"}</h2>
      <div className="ra-actions">
        <button disabled={busy||!rows.length} onClick={()=>download("csv")}>CSV</button>
        <button className="ra-primary" disabled={busy||!rows.length} onClick={()=>download("xlsx")}>Exportar Excel</button>
      </div>
    </div>
    <div className="ra-filters">
      <input type="search" aria-label="Buscar cadastro" placeholder="Nome, líder, planeta ou contato" value={query} onChange={e=>change("query",e.target.value)}/>
      <select aria-label="Cadastros" value={scope} onChange={e=>change("scope",e.target.value)}>
        <option value="enrolled">Inscritos</option><option value="all">Todas as contas</option>
      </select>
      <select aria-label="Raça" value={race} onChange={e=>change("race",e.target.value)}>
        <option value="">Todas as raças</option>
        {data.races.map(r=><option key={r.key} value={r.key}>{r.name}</option>)}
      </select>
      <select aria-label="Sistema" value={system} onChange={e=>change("system",e.target.value)}>
        <option value="">Sistemas</option>
        {data.systems.map(s=><option key={s.coord} value={s.coord}>{s.coord}</option>)}
      </select>
      <select aria-label="Atividade" value={activity} onChange={e=>change("activity",e.target.value)}>
        <option value="">Atividade</option><option value="online">Online · 5 min</option>
        <option value="active">Ativos · 24 h</option><option value="away">Fora há ≥ 24 h</option>
      </select>
      <button onClick={()=>setFilters(initialFilters)}>Limpar</button>
    </div>
    <p>A exportação segue os filtros. Horários de Brasília, em ordem do acesso mais antigo ao mais recente.</p>
    {error && <p role="alert">{error}</p>}
    {rows.length ? <div className="ra-list" tabIndex={0}>
      <table><thead><tr><th>Nome e líder</th><th>Planeta</th><th>Raça</th><th>E-mail</th><th>Celular</th><th>Último acesso</th></tr></thead>
        <tbody>{rows.map(c=>{
          const wa = waLink(c.whatsapp,c.fullName);
          return <tr key={c.username}>
            <td data-label="Nome e líder">{c.fullName || "—"}<small>{c.username}</small></td>
            <td data-label="Planeta">{c.planet || "—"}<small>{[c.coords,!c.registered && "Sem inscrição"].filter(Boolean).join(" · ")}</small></td>
            <td data-label="Raça">{c.raceName || "—"}</td><td data-label="E-mail">{c.email}</td>
            <td data-label="Celular">{wa ? <a href={wa} target="_blank" rel="noreferrer" title="Abrir no WhatsApp">{c.whatsapp} ↗</a> : c.whatsapp || "—"}</td>
            <td data-label="Último acesso">{stamp.format(new Date(c.lastSeen))}
              <small>{c.activity==="online"?"Online":c.activity==="today"?"Ativo nas últimas 24 h":"Ausente"}</small></td>
          </tr>;
        })}</tbody>
      </table>
    </div> : <p>Nenhum cadastro encontrado.</p>}
  </section>;
}

export function RoundAdmin({children}:{children:ReactNode}) {
  const [tab,setTab] = useState<Tab>("overview");
  const [defaults,setDefaults] = useState(initialFilters);
  const [data,setData] = useState<Snapshot>();
  const [error,setError] = useState("");
  const [refresh,setRefresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const reload = ()=>setRefresh(v=>v+1);
  useEffect(()=>{
    let disposed = false;
    let loading = false;
    async function load() {
      if (loading || classicTabs.has(tab)) return;
      loading = true;
      setBusy(true);
      try {
        const result = await (tab==="contacts" ? api.adminContacts() : api.adminRound());
        if (!disposed) {
          setData({...result,received:performance.now()});
          setError("");
        }
      } catch(e) {
        if (!disposed) {
          setData(undefined);
          setError(e instanceof Error ? e.message : "Não foi possível consultar o painel.");
        }
      } finally {
        loading = false;
        if (!disposed) setBusy(false);
      }
    }
    void load();
    const visible = ()=>{ if (!document.hidden && tab!=="ads") void load(); };
    const timer = setInterval(visible,60000);
    const checkSession = (e:StorageEvent)=>{ if (!e.key || e.key==="gw_token") window.location.reload(); };
    window.addEventListener("storage",checkSession);
    document.addEventListener("visibilitychange",visible);
    return ()=>{
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("storage",checkSession);
      document.removeEventListener("visibilitychange",visible);
    };
  },[tab,refresh]);
  function select(next:Tab, filter:Partial<Filters>={}) {
    if (next===tab) return;
    setDefaults({...initialFilters,...filter});
    setData(undefined);
    setError("");
    setTab(next);
  }
  return <main className="app admin-command round-admin">
    <div className="ra-line"><h1>Administração</h1><a href="/jogar">← Voltar ao jogo</a></div>
    <div className="ra-line ra-toolbar">
      <nav aria-label="Administração">
        {(Object.keys(tabs) as Tab[]).map(key=>classicTabs.has(key) && IS_RUR ? null :
          <button key={key} aria-pressed={tab===key} onClick={()=>select(key)}>{tabs[key]}</button>)}
      </nav>
      {data && tab!=="ads" && <div className="ra-actions">
        <span>Atualizado às {clock.format(data.now)} · Brasília</span>
        <button disabled={busy} onClick={reload}>Atualizar</button>
      </div>}
    </div>
    {tab==="automation" && !IS_RUR ? <AutomationAdmin/> : tab==="marketing" && !IS_RUR ? <MarketingAdmin/> :
      tab==="retention" && !IS_RUR ? <RoundRetention/> : tab==="campaign" && !IS_RUR ? <CampaignAdmin/> : tab==="pairs" ? <MultiAccounts/>
      : error ? <div role="alert">{error} <button onClick={reload}>Tentar novamente</button></div>
      : !data ? <p role="status">Carregando…</p>
      : tab==="ads" ? children
      : tab==="contacts" ? <Contacts data={data} defaults={defaults}/>
      : <Overview data={data} open={filter=>select("contacts",filter)}/>}
  </main>;
}
