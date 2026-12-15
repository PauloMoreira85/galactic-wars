import { SabotageHelp } from "../components/PlanetRules";
import "./combat-planner.css";
import { CombatScenarios, raidEstimate, raidParams, type RaidInputs } from "./CombatScenarios";
import "./tools-hub.css";
import { useEffect, useMemo, useRef, useState, Fragment } from "react";
import { api } from "../api";
import { CoordLink, CoordNavContext } from "../components/CoordLink";
import { IntelReport } from "../components/IntelReport";
import { planetLabel } from "../components/PlanetTag";
import { GLOSSARIO } from "../components/Termo";
import { shipLabel } from "../shipClass";
import { TECH_ICON } from "../techIcons";
import { buildingArtUrl } from "../buildingArt";

function fmt(n: number) {
  return n.toLocaleString("pt-BR");
}
const percent = (n:number) => n.toLocaleString("pt-BR",{maximumFractionDigits:2}) + "%";

// Ícone da tecnologia (Arte 05) por ID real. Máscara CSS: herda currentColor.
// Sem ícone mapeado → cai no emoji 🔬/🛠️ (research/building).
function TechIcon({ techKey, kind }: { techKey: string; kind: string }) {
  const asset = TECH_ICON[techKey];
  if (!asset) return <>{kind === "research" ? "🔬 " : "🛠️ "}</>;
  return (
    <span
      className="tech-ico"
      style={{ ["--tech-ico" as any]: `url('${asset}')` }}
      role="img"
      aria-hidden="true"
    />
  );
}

type Tool = "universo" | "unidades" | "techtree" | "calculadora" | "sabocalc" | "procura" | "rankings" | "graficos" | "espionagem" | "glossario";

const RACE_LABEL: Record<string, string> = {
  Humana: "Humanos", Daharan: "Daharan", Rakshasa: "Rakshasa", "c-Mech": "c-Mech", Insecta: "Insecta",
};

// Kit de Ferramentas — página separada com menu próprio (estilo toolkit do GW).
const VALID_TOOLS = ["universo", "unidades", "techtree", "calculadora", "sabocalc", "procura", "rankings", "graficos", "espionagem", "glossario"] as const;

const groups = [
  {name:"Universo", items:[["universo","Visão geral"],["procura","Buscar planetas"],["rankings","Ranking de sistemas"],["graficos","Gráficos"]]},
  {name:"Simuladores", items:[["calculadora","Combate"],["sabocalc","Sabotagem"]]},
  {name:"Consulta", items:[["unidades","Tabela de unidades"],["espionagem","Espionagem"],["techtree","Árvore tecnológica"],["glossario","Glossário"]]},
] as const;

function readTool(): Tool {
  const key = new URLSearchParams(location.search).get("tool") as Tool;
  return VALID_TOOLS.includes(key) ? key : "universo";
}

const normalize = (text:string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const matches = (text:string, query:string) => normalize(text).includes(normalize(query));

function useToolData<T>(request:()=>Promise<T>) {
  const [data,setData] = useState<T|null>(null);
  const [failed,setFailed] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(()=>{
    let active=true;
    request().then(d=>{ if(active) setData(d); }).catch(()=>{ if(active) setFailed(true); });
    return ()=>{ active=false; };
  },[request,attempt]);
  const notice = failed ? <p role="alert">Falha ao carregar. <button onClick={()=>{setFailed(false);retry(x=>x+1);}}>Tentar novamente</button></p>
    : !data && <p role="status">Carregando…</p>;
  return {data,notice};
}

export function Ferramentas({ onClose }: { onClose: () => void }) {
  const [tool, select] = useState<Tool>(readTool);
  function setTool(next: Tool) {
    const url = new URL(location.href);
    if (readTool() !== next) {
      url.searchParams.set("tool",next);
      url.hash="";
      history.pushState(history.state,"",url);
    }
    select(next);
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    const back=()=>select(readTool());
    window.addEventListener("popstate",back);
    return ()=>window.removeEventListener("popstate",back);
  },[]);
  const [guided, setGuided] = useState(() => new URLSearchParams(location.search).get("guia") === "missao");
  useEffect(() => { api.markSeen("tools"); }, []); // missão tutorial
  // "exportar pra calculadora" (botão da espionagem): troca pra aba calculadora sem
  // recarregar. Marca a flag pra o fallback de navegação do IntelReport não disparar.
  useEffect(() => {
    const onOpenCalc = () => { (window as any).__gwCalcOpened = true; setTool("calculadora"); };
    window.addEventListener("gw-open-calc", onOpenCalc);
    return () => window.removeEventListener("gw-open-calc", onOpenCalc);
  }, []);

  // A Ferramentas abre numa aba separada, SEM o contexto de navegação do Dashboard —
  // por isso as coordenadas não ficavam clicáveis aqui. Fornecemos um contexto que
  // volta pra tela principal já na galáxia da coord (via ?goto=), tornando TODA
  // coordenada da Ferramentas clicável (procura de planetas, espionagem, etc.).
  const navToCoord = (c: string) => { window.location.href = `/?goto=${encodeURIComponent(c)}`; };

  return (
    <CoordNavContext.Provider value={navToCoord}>
    <div className="tools-layout tools-hub" data-tool={tool}>
      <aside className="tools-side">
        <div className="tools-brand">Ferramentas</div>
        <select className="tool-picker" aria-label="Ferramenta" value={tool}
          onChange={e=>e.target.value==="voltar" ? onClose() : setTool(e.target.value as Tool)}>
          <option value="voltar">Voltar ao jogo</option>
          {groups.map(g=><optgroup key={g.name} label={g.name}>
            {g.items.map(([k,label])=><option key={k} value={k}>{label}</option>)}
          </optgroup>)}
        </select>
        <nav aria-label="Ferramentas">
          {groups.map(g=><div key={g.name}>
            <small>{g.name}</small>
            {g.items.map(([k,label])=><button key={k} className="menu-link" aria-current={tool===k?"page":undefined}
              onClick={()=>setTool(k)}>{label}</button>)}
          </div>)}
          <button className="menu-link" onClick={onClose}>‹ Voltar ao jogo</button>
        </nav>
      </aside>
      <main className="tools-main">
        {guided && <section className="panel">
          <h2>Conheça as Ferramentas</h2>
          <p>Abrir esta aba basta para a missão. {tool === "calculadora"
            ? "Use a calculadora para simular um combate sem movimentar suas frotas."
            : "Experimente a calculadora de combate ou escolha outra ferramenta no menu."}</p>
          <p>Para conferir o progresso, volte à aba do jogo.</p>
          {tool !== "calculadora" && <button onClick={() => setTool("calculadora")}>Abrir calculadora</button>}
          <button onClick={() => setGuided(false)}>Encerrar guia</button>
        </section>}
        {tool === "universo" && <Universo />}
        {tool === "unidades" && <TabelaUnidades />}
        {tool === "techtree" && <ArvoreTec />}
        {tool === "calculadora" && <Calculadora />}
        {tool === "sabocalc" && <SabotagemCalc />}
        {tool === "procura" && <ProcuraPlanetas />}
        {tool === "rankings" && <RankingGalaxias />}
        {tool === "graficos" && <Graficos />}
        {tool === "espionagem" && <Espionagem />}
        {tool === "glossario" && <Glossario />}
      </main>
    </div>
    </CoordNavContext.Provider>
  );
}

function TabelaUnidades() {
  const {data,notice}=useToolData(api.toolUnits);
  const [race,setRace]=useState("todas");
  const [classe,setClasse]=useState("");
  const [query,setQuery]=useState("");
  if (!data) return <div className="panel">{notice}</div>;
  const units=data.units;
  const races = ["todas", ...Array.from(new Set(units.map((u) => u.race)))];
  const classes = Array.from(new Set(units.map(u=>u.classe)));
  const shown = units.filter(u=>(race==="todas" || u.race===race) && (!classe || u.classe===classe)
    && matches([u.name, u.classe, u.tipo, ...u.alvos].join(" "),query));

  return (
    <div className="panel">
      <h2 className="unit-title">Tabela de unidades{data.year && ` · ${data.year}`}
        {data.year===2010 && <a href="/tabelas/tabela-2010.jpg" target="_blank" rel="noopener noreferrer">Ver original de 2010 ↗</a>}
      </h2>
      <div className="tool-bar">
        <input type="search" aria-label="Filtrar naves" placeholder="Nave, tipo ou alvo" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Classe da nave" value={classe} onChange={e=>setClasse(e.target.value)}>
          <option value="">Todas as classes</option>
          {classes.map(c=><option key={c}>{c}</option>)}
        </select>
        <span role="status">{shown.length} de {units.length} modelos</span>
      </div>
      <div className="tool-bar" role="group" aria-label="Raça">
        {races.map((r) => (
          <button key={r} aria-pressed={race===r} onClick={()=>setRace(r)}>
            {r === "todas" ? "Todas" : RACE_LABEL[r] ?? r}
          </button>
        ))}
      </div>
      <details className="tool-branch unit-key">
        <summary>Como ler a tabela</summary>
        <p><b>Ini</b> é a iniciativa. A menor age primeiro. <b>Agi</b> mede a agilidade e <b>Varm</b> a velocidade das armas.</p>
        <p><b>Qarm</b> indica os disparos por tick ou, nas roiders, os roids que cada nave pode roubar por tick. <b>Pfog</b> é o dano por disparo, <b>Fusel</b> é a fuselagem e <b>RP</b> é a resistência ao PEM.</p>
        <p><b>M, C e P</b> são os custos de construção em Metalium, Carbonum e Plutonium. <b>Ticks</b> é o tempo de construção.</p>
        <p><b>TEC mín.</b> é o tempo de viagem com propulsão máxima no mesmo sistema. <b>Comb.</b> indica o consumo integral de cada nave.</p>
        <p>No mesmo sistema, a frota gasta 50%. Em outro sistema do mesmo setor ou paralelo, são 75% e mais 2 ticks. Se mudar os dois, são 100% e mais 4 ticks.</p>
      </details>
      <div className="tool-table" tabIndex={0} role="region" aria-label="Atributos das naves">
        <table aria-label="Tabela de unidades">
          <thead>
            <tr>
              <th>Nave</th><th>Raça</th><th>Classe</th><th>Tipo</th><th>Alvos</th>
              <th>Ini</th><th>Agi</th><th>Varm</th><th>Qarm</th><th>Pfog</th><th>Fusel</th><th>RP</th>
              <th>M</th><th>C</th><th>P</th><th>Ticks</th><th>Comb.</th><th>TEC mín.</th>
            </tr>
          </thead>
          <tbody>
            {!shown.length && <tr><td colSpan={18}>Nenhuma nave encontrada. Revise os filtros.</td></tr>}
            {shown.map((u) => (
              <tr key={u.race + u.name}>
                <td><b>{u.name}</b></td>
                <td className="roid-count">{RACE_LABEL[u.race] ?? u.race}</td>
                <td>{u.classe}</td>
                <td>{u.tipo==="Invisivel" ? "Invisível" : u.tipo}</td>
                <td className="roid-count">{u.roider ? `rouba ${u.qarm} roid${u.qarm > 1 ? "s" : ""}/tick` : u.alvos.join(", ") || "—"}</td>
                <td>{u.ini}</td><td>{u.agi}</td><td>{u.varm}</td><td title={u.roider ? "Roids por tick de ataque" : "Tiros por tick"}>{u.qarm}</td><td>{u.pfog}</td><td>{u.fusel}</td><td>{u.rp}%</td>
                <td className="roid-count">{fmt(u.m)}</td><td className="roid-count">{fmt(u.c)}</td><td>{fmt(u.p)}</td><td>{u.ticks}</td><td>{u.comb}</td><td>{u.tec}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RankingGalaxias() {
  const {data,notice}=useToolData(api.galaxyRanking);
  const [query,setQuery]=useState("");
  if(!data) return <div className="panel">{notice}</div>;
  const ranking=data.ranking.slice(0,25);
  const max = ranking[0]?.score || 1;
  return (
    <div className="panel">
      <h2>Top 25 sistemas</h2>
      <div className="tool-bar"><input type="search" aria-label="Filtrar sistemas" placeholder="Sistema ou coordenada" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <div className="tool-table"><table>
        <thead><tr><th className="rank-num">#</th><th>Sistema</th><th>Planetas</th><th>Pontuação</th><th>Até o líder</th></tr></thead>
        <tbody>
          {ranking.map((g, i) => matches([g.name,g.coord].join(" "),query) && (
            <tr key={g.galaxy}>
              <td className="rank-num">{i + 1}º</td>
              <td><b>{g.name ?? `Sistema ${g.coord}`}</b> <span className="roid-count">(<CoordLink c={g.coord} />)</span></td>
              <td>{g.planets}</td>
              <td>
                {fmt(g.score)}
                <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 3, marginTop: 3 }}>
                  <div style={{ width: `${Math.round((g.score / max) * 100)}%`, height: "100%", background: "var(--carbonum)", borderRadius: 3 }} />
                </div>
              </td>
              <td>{i===0?"—":fmt(ranking[0].score-g.score)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
}

type SimResult = Awaited<ReturnType<typeof api.combatSim>>;

type FleetSource = { label:string; detail?:string; units:Record<string,number>; total:number };
type CalcSide = "a"|"d";

function FleetSources({sources,add,apply}:{
  sources:FleetSource[]; add:boolean; apply:(sources:FleetSource[],side:CalcSide,add:boolean)=>void;
}) {
  function buttons(items:FleetSource[]) {
    return <div className="sim-import-actions">
      {(["a","d"] as const).map(side=><button key={side} data-side={side}
        title="Alt + clique para substituir" onClick={e=>apply(items,side,add && !e.altKey)}>
        {add?"+":"→"} {side==="a"?"Ataque":"Defesa"}
      </button>)}
    </div>;
  }
  return <>
    {sources.length>1 && <div className="sim-source">
      <strong>Todas · {fmt(sources.reduce((n,s)=>n+s.total,0))} naves</strong>{buttons(sources)}
    </div>}
    {sources.map((s,i)=><div className="sim-source" key={i}>
      <details>
        <summary><b>{s.label}</b> · {fmt(s.total)} {s.total===1?"nave":"naves"}
          {s.detail && <small>{s.detail}</small>}
        </summary>
        <div>{Object.entries(s.units).map(([name,n])=>fmt(n)+" × "+shipLabel(name)).join(" · ")}</div>
      </details>
      {buttons([s])}
    </div>)}
  </>;
}

function Calculadora() {
  const [units, setUnits] = useState<Awaited<ReturnType<typeof api.toolUnits>>["units"]>([]);
  const [race, setRace] = useState<string>("Humana");
  const [atk, setAtk] = useState<Record<string, number>>({});
  const [def, setDef] = useState<Record<string, number>>({});
  const standings = useToolData(api.ranking);
  const [targetCoords,setTargetCoords] = useState("");
  const [manual,setManual] = useState<RaidInputs>({targetRoids:""});
  const target = standings.data?.ranking.find(p=>p.coords===targetCoords);
  const raid = useMemo<RaidInputs>(()=>target ? {
    targetRoids:String(target.roids),targetScore:String(target.score),supportScore:manual.supportScore,
  } : manual,[target,manual]);
  const {targetRoids,targetScore="",supportScore=""}=raid;
  function setPlanet(coords="",values:RaidInputs={targetRoids:""}) {
    setTargetCoords(coords);
    setManual(values);
  }
  const [simulation, setResult] = useState<{atk:typeof atk; def:typeof def; raid:RaidInputs; report:SimResult} | null>(null);
  const result = simulation && simulation.atk===atk && simulation.def===def && simulation.raid===raid ? simulation.report : null;
  const [onlySelected,setOnlySelected] = useState(false);
  const [query,setQuery] = useState("");
  // Mini-calc de roidcap rápido (sem montar frota): só pontos atk/def + roids.
  const [rcAtk, setRcAtk] = useState("");
  const [rcDef, setRcDef] = useState("");
  const [rcRoids, setRcRoids] = useState("");
  const [rcResult, setRcResult] = useState<Awaited<ReturnType<typeof api.roidcapCalc>> | null>(null);
  const [rcError,setRcError] = useState("");
  const quickRequest=useRef(0);
  function invalidateQuick(){
    quickRequest.current++;
    setRcResult(null);
    setRcError("");
  }
  async function runRoidcap(a:string,d:string,r:string,mounted?:number) {
    invalidateQuick();
    if (!a || (!d && mounted==null)) { setRcError("Preencha os pontos do ataque e da defesa."); return; }
    const id=quickRequest.current;
    try {
      const result=await api.roidcapCalc(Number(a),d ? Number(d) : undefined,r ? Number(r) : undefined,mounted);
      if (id!==quickRequest.current) return;
      if (!d) setRcDef(String(result.defScore));
      setRcResult(result);
    } catch { if(id===quickRequest.current) setRcError("Não foi possível calcular o limite. Confira os valores."); }
  }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // Importar frota de uma espionagem pelo hash (evita digitar nave por nave).
  const [hash, setHash] = useState("");
  const [hashBusy, setHashBusy] = useState(false);
  const [hashMsg, setHashMsg] = useState("");
  // Fontes de naves do relatório carregado: base + cada frota (agente Duplo) ou
  // a frota total (agente Militar). Cada uma pode ir pro Ataque ou pra Defesa.
  const [hashInfo, setHashInfo] = useState<{ targetName: string; targetCoords: string; commander?: string; race?: string } | null>(null);
  const [hashSources, setHashSources] = useState<FleetSource[]>([]);
  // MINHAS naves: base + cada frota minha, pra adicionar no ataque/defesa sem digitar.
  const [mySources, setMySources] = useState<FleetSource[]>([]);
  const [addMode,setAddMode]=useState(true);
  const [feedback,setFeedback]=useState("");
  const [scanWarning,setScanWarning]=useState("");
  const requestId=useRef(0);
  const defenseRevision=useRef(0);
  const [myBusy, setMyBusy] = useState(false);
  const [myMsg, setMyMsg] = useState("");

  useEffect(() => { api.toolUnits().then((d) => setUnits(d.units)).catch(() => {}); }, []);
  // Restaura as frotas montadas ao reabrir/voltar de aba (não perde o que digitou).
  const restored = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("gw_calc_state");
      if (raw) {
        const s = JSON.parse(raw);
        if (s?.atk && typeof s.atk === "object") setAtk(cleanUnits(s.atk));
        if (s?.def && typeof s.def === "object") setDef(cleanUnits(s.def));
        if (s?.race) setRace(String(s.race));
        if (s) setPlanet("",{targetRoids:String(s.targetRoids??""),targetScore:String(s.targetScore??""),supportScore:String(s.supportScore??"")});
      }
    } catch {}
    restored.current = true;
  }, []);
  // Salva o estado sempre que mudar (debounce via microtask simples).
  useEffect(() => {
    if (!restored.current) return;
    try { localStorage.setItem("gw_calc_state", JSON.stringify({ atk, def, race, ...raid })); } catch {}
  }, [atk, def, race, raid]);
  // Preset vindo da Galáxia/Espionagem ("🎯 Simular" / "exportar"): hash do alvo
  // (carrega na defesa) OU frota já pronta (defUnits/atkUnits) escolhida na espionagem.
  function consumePreset() {
    try {
      const raw = localStorage.getItem("gw_calc_preset");
      if (!raw) return;
      localStorage.removeItem("gw_calc_preset");
      const p = JSON.parse(raw);
      setQuery(""); setOnlySelected(false);
      setFeedback("");
      const add = p?.add === true;
      ++requestId.current;
      setHashBusy(false); setHash(""); setHashSources([]); setHashInfo(null); setScanWarning("");
      if (p?.defUnits && typeof p.defUnits === "object") {
        const u = cleanUnits(p.defUnits); putOnSide(u, "d", add);
        setOnlySelected(true);
        if (p?.race) setRace(String(p.race));
        setHashMsg(`Defesa atualizada · ${fmt(totalOf(u))} naves do scan`);
      } else if (p?.atkUnits && typeof p.atkUnits === "object") {
        const u = cleanUnits(p.atkUnits); putOnSide(u, "a", add);
        setOnlySelected(true);
        if (p?.race) setRace(String(p.race));
        setHashMsg(`Ataque atualizado · ${fmt(totalOf(u))} naves do scan`);
      } else if (p?.defHash) { void loadHash(String(p.defHash)); }
    } catch {}
  }
  // Cada aba recebe seu próprio scan, sem disputar o preset das outras abas.
  const imported=useRef(false);
  useEffect(() => {
    function readScan() {
      const params=new URLSearchParams(location.hash.slice(1));
      const scan=params.get("scan"), coords=params.get("alvo");
      if(!scan && !coords) return false;
      history.replaceState(history.state,"",location.pathname+location.search);
      if(coords) {
        setDef({});
        setPlanet(coords);
      }
      if(scan) void loadHash(scan);
      return true;
    }
    if(!imported.current) {
      imported.current=true;
      if(!readScan()) consumePreset();
    }
    window.addEventListener("hashchange",readScan);
    return ()=>window.removeEventListener("hashchange",readScan);
  }, []);
  // Se a calculadora já está montada e chega um "exportar pra calc", reprocessa o preset.
  useEffect(() => {
    const h = () => consumePreset();
    window.addEventListener("gw-open-calc", h);
    return () => window.removeEventListener("gw-open-calc", h);
  }, []);
  // "todas" = sem filtro de raça (pedido da galera): mostra o catálogo inteiro.
  const races = ["todas", ...Array.from(new Set(units.map((u) => u.race)))];
  const fold = (s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const shown = units.filter(u => (onlySelected ? atk[u.name] || def[u.name] : race==="todas" || u.race===race)
    && fold(u.name+" "+u.classe).includes(fold(query.trim())));
  const nameToRace = Object.fromEntries(units.map((u) => [u.name, u.race]));

  function setQty(side: "a" | "d", name: string, raw: string) {
    if(side==="d") defenseRevision.current++;
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    clearNotice();
    const setter = side === "a" ? setAtk : setDef;
    setter((p) => { const c = { ...p }; if (n > 0) c[name] = n; else delete c[name]; return c; });
  }
  const totA = Object.values(atk).reduce((a, b) => a + b, 0);
  const totD = Object.values(def).reduce((a, b) => a + b, 0);

  async function run() {
    setErr(""); setBusy(true); setResult(null);
    try { setResult({atk,def,raid,report:await api.combatSim(atk, def, 3,raidParams(raid))}); }
    catch (e: any) { setErr(e.message ?? "Falha na simulação"); }
    finally { setBusy(false); }
  }

  // Pontuação ao vivo das frotas montadas (canon: (m+c) × 0.1 por nave).
  // "combate" ignora roiders (igual ao motor), usada pro roidcap.
  const scoreOf = (m: Record<string, number>, onlyCombat = false) => {
    let s = 0;
    for (const [n, q] of Object.entries(m)) {
      const u = nameToRace[n] ? units.find((x) => x.name === n) : undefined;
      if (!u) continue;
      if (onlyCombat && u.roider) continue;
      s += q * ((u.m + u.c) * 0.1 + (onlyCombat ? 0 : u.p * 0.075));
    }
    return onlyCombat ? s : Math.floor(s);
  };
  const scoreA = scoreOf(atk), scoreD = scoreOf(def);
  const combatA = scoreOf(atk, true);
  // Puxa os pontos das frotas montadas direto pro roidcap rápido.
  function roidcapFromFleets() {
    const a=String(combatA);
    const d=targetScore ? String(Number(targetScore)+Number(supportScore)) : "";
    setRcAtk(a); setRcDef(d); setRcRoids(targetRoids);
    void runRoidcap(a,d,targetRoids,scoreD);
  }
  const totalOf = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);
  const cleanUnits = (o: any): Record<string, number> => {
    const out: Record<string, number> = {};
    if (o && typeof o === "object") for (const [n, q] of Object.entries(o)) { const v = Number(q) || 0; if (v > 0) out[n] = v; }
    return out;
  };

  // Carrega UM OU VÁRIOS relatórios (códigos separados por ";") e ACUMULA as FONTES
  // de naves de todos (base + cada frota de cada código). Assim dá pra somar vários
  // atacantes e vários defensores de espionagens diferentes (pedido do FC). O jogador
  // escolhe DEPOIS cada fonte (somar no ataque/defesa) ou importa tudo de uma vez.
  async function loadHash(preset?: string) {
    const raw = (preset ?? hash).trim().toUpperCase();
    if (!raw) return;
    if (preset) setHash(raw);
    const entries = raw.split(/[;\s,]+/).filter(Boolean);
    const codes = Array.from(new Set(entries));
    const id=++requestId.current;
    const initialDefense=defenseRevision.current;
    setFeedback(""); setScanWarning("");
    setHashBusy(true); setHashMsg(""); setErr(""); setHashSources([]); setHashInfo(null);
    try {
      const sources: FleetSource[] = [];
      const bad: string[] = [];
      let firstInfo: { targetName: string; targetCoords: string; commander?: string; race?: string } | null = null;
      let lastRace: string | undefined;
      const targets=new Set<string>();
      const warnings:string[]=[];
      if(entries.length!==codes.length) warnings.push("Códigos repetidos foram ignorados.");
      for (const h of codes) {
        let r: Awaited<ReturnType<typeof api.spyLookup>>;
        try { r = await api.spyLookup(h); } catch { bad.push(h); continue; }
        if(id!==requestId.current) return;
        const intel = r.intel ?? {};
        const before=sources.length;
        // prefixo com o alvo quando há mais de um código, pra não confundir as frotas.
        const pre = (codes.length>1 ? r.targetName+" ("+r.targetCoords+") · " : "")+"Tick #"+r.tick+" · ";
        if (Array.isArray(intel.ships)) {
          const u: Record<string, number> = {};
          for (const s of intel.ships) { const v = Number(s.count) || 0; if (v > 0) u[s.name] = (u[s.name] || 0) + v; }
          if (totalOf(u) > 0) sources.push({ label: `${pre}Frota total`, detail: "visão Militar (M)", units: u, total: totalOf(u) });
        }
        if (intel.base) { const u = cleanUnits(intel.base); if (totalOf(u) > 0) sources.push({ label: `${pre}Naves na base`, units: u, total: totalOf(u) }); }
        if (Array.isArray(intel.fleets)) for (const f of intel.fleets) {
          const u = cleanUnits(f?.units); if (totalOf(u) === 0) continue;
          const det = [f.status, f.target && f.target !== "—" ? `→ ${f.target}` : "", f.ticksRemaining ? `${f.ticksRemaining}t` : ""].filter(Boolean).join(" · ");
          sources.push({ label: `${pre}${f.name || "Frota"}`, detail: det || undefined, units: u, total: totalOf(u) });
        }
        if(sources.length===before) { warnings.push(r.targetName+" sem naves no relatório."); continue; }
        if(targets.has(r.targetCoords)) warnings.push("Mais de um scan de "+r.targetCoords+". Confira as frotas antes de somar.");
        targets.add(r.targetCoords);
        if (!firstInfo) firstInfo = { targetName: r.targetName, targetCoords: r.targetCoords, commander: intel.commander, race: intel.race };
        if (intel.race) lastRace = intel.race;
      }
      if(id!==requestId.current) return;
      if(bad.length) warnings.push("Não foi possível carregar "+bad.join(", ")+".");
      setScanWarning(warnings.join(" "));
      if (sources.length === 0) {
        setHashMsg("Nenhuma nave disponível. Use um scan Militar (M) ou Duplo (D).");
        return;
      }
      setHashInfo(codes.length > 1
        ? { targetName: targets.size+" "+(targets.size===1?"alvo":"alvos")+" com naves", targetCoords: "" }
        : firstInfo);
      setHashSources(sources);
      // Alinha a aba de raça com a do alvo, pra facilitar conferir.
      if (lastRace && races.includes(lastRace)) setRace(lastRace);
      // Veio da Galáxia ("Simular"): já joga a frota do alvo na DEFESA automaticamente
      // (se só há uma fonte; com várias, deixa o jogador escolher qual).
      if (preset && codes.length===1 && initialDefense===defenseRevision.current) {
        setPlanet(firstInfo?.targetCoords);
        if(sources.length === 1) {
          setQuery(""); setOnlySelected(true);
          setDef({ ...sources[0].units });
          setHashMsg(`Defesa carregada · ${fmt(sources[0].total)} naves do scan`);
        }
      }
    } catch (e: any) {
      setHashMsg(`❌ ${e.message ?? "Código não encontrado"}`);
    } finally { if(id===requestId.current) setHashBusy(false); }
  }

  // SOMA um mapa de naves ao lado (acumula com o que já tiver lá) — base do "somar
  // vários atacantes/defensores". addMode: true = soma; false = substitui.
  function putOnSide(units: Record<string, number>, side: "a" | "d", addMode: boolean) {
    const merge = (prev: Record<string, number>) => {
      const out = addMode ? { ...prev } : {};
      for (const [n, q] of Object.entries(units)) { const v = Number(q) || 0; if (v > 0) out[n] = (out[n] || 0) + v; }
      return out;
    };
    if (side === "a") setAtk(merge);
    else {
      defenseRevision.current++;
      setDef(merge);
      if(!addMode) setPlanet();
    }
  }
  function applySources(items:FleetSource[],side:CalcSide,add:boolean) {
    const combined:Record<string,number>={};
    for(const item of items) for(const [name,n] of Object.entries(item.units)) combined[name]=(combined[name]??0)+n;
    putOnSide(combined,side,add);
    if(side==="d" && hashInfo?.targetCoords && items.every(item=>hashSources.includes(item)) && (!add || !totD)) {
      setPlanet(hashInfo.targetCoords);
    }
    setOnlySelected(true); setQuery(""); setErr(""); setHashMsg(""); setMyMsg("");
    const count=totalOf(combined);
    setFeedback((side==="a"?"Ataque":"Defesa")+(add?" +":" atualizado · ")+fmt(count)+(count===1?" nave":" naves"));
  }

  // Carrega as MINHAS naves: base (planeta) + cada frota minha. Pra simular sem digitar.
  async function loadMine() {
    setMyBusy(true); setMyMsg(""); setMySources([]);
    try {
      const [me, fl] = await Promise.all([api.me(), api.fleets()]);
      const sources: FleetSource[] = [];
      const base: Record<string, number> = {};
      for (const u of me.units ?? []) { const v = Number(u.count) || 0; if (v > 0) base[u.name] = v; }
      if (totalOf(base) > 0) sources.push({ label: "Minha base", units: base, total: totalOf(base) });
      for (const f of fl.fleets ?? []) {
        const u = cleanUnits(f.units); if (totalOf(u) === 0) continue;
        const det = [f.status, f.target && f.target !== "—" ? `→ ${f.target}` : "", f.ticksRemaining ? `${f.ticksRemaining}t` : ""].filter(Boolean).join(" · ");
        sources.push({ label: f.name || "Frota", detail: det || undefined, units: u, total: totalOf(u) });
      }
      if (sources.length === 0) { setMyMsg("Você não tem naves na base nem em frotas."); setMySources([]); return; }
      setMySources(sources);
    } catch (e: any) { setMyMsg(`❌ ${e.message ?? "Falha ao carregar suas naves"}`); }
    finally { setMyBusy(false); }
  }
  function clearNotice() {
    setFeedback(""); setHashMsg(""); setErr("");
  }

  return (
    <div className="panel combat-planner">
      <h2>Calculadora de combate</h2>
      <CombatScenarios current={{atk,def,...raid}} busy={busy || hashBusy}
        load={s=>{
          defenseRevision.current++;
          clearNotice(); setResult(null); invalidateQuick();
          setAtk(s.atk); setDef(s.def);
          setPlanet("",{targetRoids:s.targetRoids,targetScore:s.targetScore,supportScore:s.supportScore});
          setQuery(""); setOnlySelected(!!(totalOf(s.atk) || totalOf(s.def)));
        }}/>
      <div className="sim-mode">
        <span>Monte os dois lados para simular 3 ticks. Suas frotas permanecem no lugar.</span>
        <div role="group" aria-label="Modo de importação">
          <button aria-pressed={addMode} onClick={()=>setAddMode(true)}>Somar</button>
          <button aria-pressed={!addMode} onClick={()=>setAddMode(false)}>Substituir</button>
        </div>
      </div>
      {!addMode && <p className="sim-warning">Ao importar, você substituirá todas as naves do lado escolhido.</p>}
      <div className="sim-imports">
        <section>
          <strong>Minhas naves</strong>
          <div className="sim-load">
            <button disabled={myBusy} onClick={loadMine}>{myBusy?"Carregando…":"Carregar base e frotas"}</button>
          </div>
          {myMsg && <p role="status">{myMsg}</p>}
          <FleetSources sources={mySources} add={addMode} apply={applySources}/>
        </section>
        <section>
          <strong>Scans de espionagem</strong>
          <form className="sim-load" onSubmit={e=>{e.preventDefault();if(!hashBusy) void loadHash();}}>
            <input aria-label="Códigos de espionagem" value={hash} disabled={hashBusy} onChange={e=>{
              setHash(e.target.value.toUpperCase()); setHashSources([]); setHashInfo(null); setHashMsg(""); setScanWarning("");
            }} placeholder="A1B2C3 ; D4E5F6" maxLength={120}/>
            <button disabled={hashBusy || !hash.trim()}>{hashBusy?"Buscando…":"Carregar"}</button>
          </form>
          {!hashInfo && !hashBusy && <small>Use códigos de scans militares ou duplos. Separe os códigos com ponto e vírgula.</small>}
          {scanWarning && <p role="status" className="sim-warning">{scanWarning}</p>}
          {hashInfo && <p><b>{planetLabel(hashInfo.targetName,hashInfo.commander)}</b>{" "}
            {hashInfo.targetCoords && <CoordLink c={hashInfo.targetCoords}/>}
            {hashInfo.race && " · "+(RACE_LABEL[hashInfo.race] ?? hashInfo.race)}</p>}
          <FleetSources sources={hashSources} add={addMode} apply={applySources}/>
        </section>
      </div>
      {(feedback || hashMsg) && <p className="sim-feedback" role="status">{feedback || hashMsg}</p>}
      <div className="sim-pair sim-totals">
        {([["Ataque",atk,totA,scoreA],["Defesa",def,totD,scoreD]] as const).map(([label,map,total,points])=>
          <article key={label}>
            <header><b>{label}</b><span>{fmt(points)} pts</span></header>
            <strong>{fmt(total)} {total===1?"nave":"naves"}</strong>
            {total>0 && <details>
              <summary>Composição</summary>
              {Object.entries(map).map(([name,n])=><div key={name}><span>{shipLabel(name)}</span><b>{fmt(n)}</b></div>)}
            </details>}
          </article>)}
      </div>
      <div className="sim-target">
        <label>Alvo do ranking
          <select value={target?.coords ?? ""} onChange={e=>{defenseRevision.current++;setPlanet(e.target.value);}}>
            <option value="">Preencher à mão</option>
            {standings.data?.ranking.map(p=><option key={p.coords} value={p.coords}>{p.coords} · {p.planet}</option>)}
          </select>
        </label>
        <label>Roids do alvo
          <input inputMode="numeric" placeholder="Ex. 1.000" value={targetRoids} maxLength={10}
            onChange={e=>setPlanet("",{...raid,targetRoids:e.target.value.replace(/\D/g,"")})}/>
        </label>
        <label>Pontos do planeta
          <input inputMode="numeric" placeholder="Estimar" value={targetScore} maxLength={13}
            onChange={e=>{
              const score=e.target.value.replace(/\D/g,"");
              setPlanet("",{...raid,targetScore:score,supportScore:score?supportScore:""});
            }}/>
        </label>
        <label>Reforços em pontos
          <input inputMode="numeric" value={supportScore} placeholder="0" maxLength={13} disabled={!targetScore}
            onChange={e=>setManual({...manual,supportScore:e.target.value.replace(/\D/g,"")})}/>
        </label>
      </div>
      {standings.notice}
      <p className="sim-basis">
        {target && <>Ranking do tick #{standings.data?.tick}. </>}
        {targetScore
          ? <>O total já inclui naves e roids do planeta. Monte as naves presentes na defesa e informe em reforços só os pontos de combate dos aliados.</>
          : <>Sem a pontuação do planeta, a estimativa considera só as naves montadas na defesa e os roids informados.</>}
      </p>
      <div className="sim-controls">
        <button className="sim-run" disabled={busy || hashBusy || (totA === 0 && totD === 0)} onClick={run}>{busy ? "simulando…" : "Simular combate (3 ticks)"}</button>
        <button disabled={busy || (!totA && !totD)} onClick={()=>{defenseRevision.current++; clearNotice();setAtk(def);setDef(atk);setResult(null);setPlanet();}}>Inverter lados</button>
        <button className="link" onClick={() => { defenseRevision.current++; clearNotice(); setAtk({}); setDef({}); setPlanet(); setResult(null); setOnlySelected(false); setQuery(""); }}>Limpar frotas</button>
      </div>
      {err && <div className="error" style={{ marginTop: 8 }}>{err}</div>}

      {result && <SimulationReport result={result} roids={Number(targetRoids)||0}/>}

      <div className="sim-filters">
        <input type="search" aria-label="Buscar nave ou classe" placeholder="Nave ou classe" value={query} onChange={e=>setQuery(e.target.value)}/>
        <button aria-pressed={onlySelected} onClick={()=>{setOnlySelected(!onlySelected);setQuery("");}}>{onlySelected ? "Ver catálogo" : "Só selecionadas"}</button>
        {!onlySelected && races.map((r) => (
          <button key={r} className={`action-tab ${race === r ? "active" : ""}`} style={{ padding: "4px 10px" }} onClick={() => setRace(r)}>
            {r === "todas" ? "Todas" : RACE_LABEL[r] ?? r}
          </button>
        ))}
      </div>

      {!shown.length && <p>Nenhuma nave neste filtro.</p>}
      <div className="sim-scroll sim-catalog">
        <table>
          <thead><tr><th>Nave</th>{(onlySelected || race === "todas") && <th>Raça</th>}<th>Classe</th><th>Alvos</th><th>⚔️ Ataque</th><th>🛡️ Defesa</th></tr></thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.race + u.name}>
                <td><b>{u.name}</b>{u.roider && " ⛏️"}</td>
                {(onlySelected || race === "todas") && <td className="roid-count">{RACE_LABEL[u.race] ?? u.race}</td>}
                <td className="roid-count">{u.classe}</td>
                <td className="roid-count">{u.roider ? "rouba roids" : (u.alvos.join(", ") || "—")}</td>
                <td><input type="text" inputMode="numeric" aria-label={"Ataque "+u.name} value={atk[u.name] ?? ""} placeholder="0" onChange={(e) => setQty("a", u.name, e.target.value.replace(/\D/g, ""))} style={{ width: 90, margin: 0, padding: "4px 6px" }} /></td>
                <td><input type="text" inputMode="numeric" aria-label={"Defesa "+u.name} value={def[u.name] ?? ""} placeholder="0" onChange={(e) => setQty("d", u.name, e.target.value.replace(/\D/g, ""))} style={{ width: 90, margin: 0, padding: "4px 6px" }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="sim-quick">
        <summary>Calcular limite de captura (roidcap)</summary>
        <details className="calc-help">
          <summary>Como funciona o limite?</summary>
          <div className="cost" style={{ marginTop: 6 }}>
            Use os pontos de combate do ataque, sem roiders. Para a defesa, informe os pontos totais do planeta mais os pontos de combate dos reforços. O limite por tick ainda depende da capacidade dos roiders sobreviventes.
          </div>
        </details>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <span className="roid-count">⚔️ pts ataque</span>
          <input type="text" inputMode="numeric" placeholder="ex: 50000" value={rcAtk}
            onChange={(e) => { invalidateQuick(); setRcAtk(e.target.value.replace(/\D/g, "")); }} style={{ width: 110, margin: 0, padding: "6px 8px" }} />
          <span className="roid-count">🛡️ pts defesa</span>
          <input type="text" inputMode="numeric" placeholder="ex: 40000" value={rcDef}
            onChange={(e) => { invalidateQuick(); setRcDef(e.target.value.replace(/\D/g, "")); }} style={{ width: 110, margin: 0, padding: "6px 8px" }} />
          <span className="roid-count">roids do alvo</span>
          <input type="text" inputMode="numeric" placeholder="ex: 1500" value={rcRoids}
            onChange={(e) => { invalidateQuick(); setRcRoids(e.target.value.replace(/\D/g, "")); }} style={{ width: 100, margin: 0, padding: "6px 8px" }} />
          <button onClick={()=>runRoidcap(rcAtk,rcDef,rcRoids)}>calcular</button>
          {(totA > 0 || totD > 0) && <button className="link" onClick={roidcapFromFleets}>Usar frotas montadas</button>}
          {(rcAtk || rcDef || rcRoids || rcResult) && <button className="link" onClick={() => { setRcAtk(""); setRcDef(""); setRcRoids(""); invalidateQuick(); }}>limpar</button>}
        </div>
        {rcError && <p role="alert">{rcError}</p>}
        {rcResult && <div className="cost" role="status" style={{ marginTop: 8 }}>
          Limite por tick <b>{percent(rcResult.ratePct)}</b>
          {rcResult.saque != null && <> · até <b>{fmt(rcResult.saque)} roids</b></>}
        </div>}
      </details>
    </div>
  );
}

function SimulationReport({result, roids}: {result: SimResult; roids: number}) {
  const verdict = {
    atacante: "Vitória do ataque", defesa: "Vitória da defesa",
    ambos_destruidos: "Ambas as frotas foram destruídas", indefinido: "Sem decisão após 3 ticks",
  };
  const {ticks,remaining}=raidEstimate(result,roids);
  const sides = [
    { label:"Ataque", key:"attacker", initial:ticks[0]?.aBefore, final:result.finalAttacker,
      start:result.aScoreStart, end:result.aScoreEnd, lost:result.aScoreLostTotal, unused:result.aUnused, idle:result.aUnusedTotal },
    { label:"Defesa", key:"defender", initial:ticks[0]?.dBefore, final:result.finalDefender,
      start:result.dScoreStart, end:result.dScoreEnd, lost:result.dScoreLostTotal, unused:result.dUnused, idle:result.dUnusedTotal },
  ] as const;
  return <section className="sim-report" aria-label="Resultado da simulação">
    <h3 role="status">{verdict[result.winner]}</h3>
    <div className="sim-pair">
      {sides.map(side => {
        const rows = ticks.flatMap(t => t[side.key]);
        const losses = rows.reduce((sum,r)=>sum+r.lost,0);
        const assimilated = rows.reduce((sum,r)=>sum+r.assim,0);
        return <article key={side.key}>
          <strong>{side.label}</strong>
          <dl>
            <div><dt>Naves</dt><dd>{fmt(side.initial ?? 0)} → {fmt(Object.values(side.final).reduce((a,b)=>a+b,0))}</dd></div>
            <div><dt>Perdas</dt><dd>{fmt(losses)}</dd></div>
            {assimilated>0 && <div><dt>Assimiladas</dt><dd>+{fmt(assimilated)}</dd></div>}
            <div><dt>Pontos das naves</dt><dd>{fmt(Math.round(side.start))} → {fmt(Math.round(side.end))}</dd></div>
            <div><dt>Pontos perdidos</dt><dd>{fmt(Math.round(side.lost))}</dd></div>
          </dl>
          {side.idle>0 && <details><summary>Sem alvo · {fmt(side.idle)}</summary>
            {side.unused.map(u=>shipLabel(u.name)+" × "+fmt(u.count)).join(" · ")}
          </details>}
        </article>;
      })}
    </div>
    {roids>0 && <p>Estimativa de saque · <b>{fmt(roids-remaining)} roids</b> capturados · {fmt(remaining)} restantes</p>}
    <p>Abra um tick para ver as perdas por nave. PEM indica naves paralisadas. O saque usa os roids restantes a cada tick.</p>
    {ticks.map(t => <details key={t.tick} className="sim-tick">
      <summary>Tick {t.tick} · Ataque {fmt(t.aBefore)} → {fmt(t.aAfter)} · Defesa {fmt(t.dBefore)} → {fmt(t.dAfter)}</summary>
      <p>Ataque sem roiders {fmt(t.attackScore)} pts · Defesa total {fmt(t.defenseScore)} pts · Limite {percent(t.ratePct)} · Capacidade {fmt(t.raidCapacity)}{roids>0 && " · Saque "+fmt(t.captured)+" de "+fmt(t.before)+" roids"}</p>
      <div className="sim-pair">
        {sides.map(({label,key})=><div className="sim-scroll" key={key}>
          <table>
            <caption>{label} · {fmt(Math.round(key==="attacker"?t.aScoreLost:t.dScoreLost))} pontos perdidos</caption>
            <thead><tr><th>Nave</th><th>Início</th><th>Perdas</th><th>PEM</th><th>Final</th></tr></thead>
            <tbody>{t[key].map(r=><tr key={r.name}>
              <td>{shipLabel(r.name)}{r.assim>0 && <small> +{fmt(r.assim)} assim.</small>}</td>
              <td>{fmt(r.before)}</td><td>{r.lost ? "−"+fmt(r.lost) : "—"}</td>
              <td>{r.pem ? fmt(r.pem) : "—"}</td><td>{fmt(r.survivors)}</td>
            </tr>)}</tbody>
          </table>
        </div>)}
      </div>
    </details>)}
  </section>;
}

const SAB_RACES: [string, string][] = [["humanos", "Humanos"], ["daharan", "Daharan"], ["rakshasa", "Rakshasa"], ["mech", "c-Mech"], ["insecta", "Insecta"]];

function SabotagemCalc() {
  const {data,notice}=useToolData(api.toolSabotages);
  const [chosen,setKey]=useState("");
  const [busy,setBusy]=useState(false);
  const [ownM,setOwnM]=useState<number>();
  const [ownS,setOwnS]=useState<number>();
  const [targetMorale,setTargetMorale]=useState(100);
  const [targetReadiness,setTargetReadiness]=useState(60);
  const [tgtRace,setTgtRace]=useState("humanos");
  const scans=useToolData(api.spyReports);
  const reports=scans.data?.reports.filter(r=>r.agent==="P" && r.intel?.readiness!=null && r.intel?.morale!=null) ?? [];
  const morale=ownM ?? data?.morale ?? 100;
  const stealth=ownS ?? data?.stealth ?? 100;
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.sabotageSim>> | null>(null);
  const [err, setErr] = useState("");

  if(!data) return <div className="panel">{notice}</div>;
  const sabos=data.sabotages;
  const key=chosen || sabos[0]?.key;
  const operation=sabos.find(s=>s.key===key);
  async function run() {
    if(busy || !key) return;
    setBusy(true); setErr(""); setRes(null);
    try { setRes(await api.sabotageSim({ key, morale, stealth, targetMorale, targetReadiness, targetRace: tgtRace })); }
    catch (e: any) { setErr(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }
  const pct = (n: number) => `${(n*100).toLocaleString("pt-BR",{maximumFractionDigits:1})}%`;
  const num = (label: string, val: number, set: (n: number) => void) => (
    <label key={label} className="roid-count" style={{ display: "block" }}>
      {label}
      <input type="text" inputMode="numeric" value={val} onChange={(e) => set(Math.min(100,Number(e.target.value.replace(/\D/g,""))||0))} style={{ width: "100%", marginTop: 4, padding: "6px 8px" }} />
    </label>
  );

  return (
    <div className="panel">
      <h2>Simular sabotagem</h2>
      <p>A simulação não gasta recursos. A moral e a prontidão podem mudar entre o scan e a conclusão.</p>
      <SabotageHelp/>
      <fieldset className="tool-form" disabled={busy} onChange={()=>{setRes(null);setErr("");}}>
        <label className="roid-count" style={{ display: "block" }}>
          Sabotagem
          <select value={key} onChange={(e) => setKey(e.target.value)} style={{ width: "100%", marginTop: 4, padding: "6px 8px", background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6 }}>
            {sabos.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </select>
        </label>
        <label className="roid-count" style={{ display: "block" }}>
          Importar scan padrão
          <select value="" onChange={e=>{
            const scan=reports.find(r=>r.id===e.target.value);
            if(!scan)return;
            setTargetMorale(scan.intel.morale);
            setTargetReadiness(scan.intel.readiness);
            setTgtRace(scan.intel.raceKey ?? SAB_RACES.find(([,name])=>name.toLowerCase()===String(scan.intel.race).toLowerCase())?.[0] ?? "humanos");
          }}>
            <option value="">{reports.length?"Carregar dados de um relatório":"Sem scan compatível · use os campos abaixo"}</option>
            {reports.map(r=><option key={r.id} value={r.id}>{r.targetName} · {r.targetCoords} · tick {r.tick}</option>)}
          </select>
        </label>
        <label className="roid-count">
          Raça do alvo
          <select value={tgtRace} onChange={(e) => setTgtRace(e.target.value)} style={{ width: "100%", marginTop: 4, padding: "6px 8px", background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6 }}>
            {SAB_RACES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        {num("Sua moral",morale,setOwnM)}
        {num("Furtividade no envio",stealth,setOwnS)}
        {num("Moral do alvo",targetMorale,setTargetMorale)}
        {num("Prontidão do alvo",targetReadiness,setTargetReadiness)}
      </fieldset>
      {operation && <p>Base {operation.base}% · {operation.stealthCost} de furtividade · {fmt(operation.plut)} de Plutonium · {operation.ticks} ticks. O custo se aplica mesmo em caso de falha.</p>}
      {operation && stealth<operation.stealthCost && <p role="status">Furtividade insuficiente para enviar. Você pode simular outro saldo.</p>}
      <button disabled={busy || !operation || stealth<operation.stealthCost} onClick={run}>{busy?"Calculando…":"Calcular chance"}</button>
      {err && <p role="alert">{err}</p>}
      {res && <section className="tool-odds" role="status">
        <b>{res.name} · {pct(res.success)} de sucesso</b>
        <span>Ajuste racial líquido · {res.racial.toLocaleString("pt-BR",{maximumFractionDigits:1})} pontos percentuais</span>
        <progress max={1} value={res.success} aria-label="Chance de sucesso"/>
        <span>Falha · {pct(1-res.success)}</span>
      </section>}
    </div>
  );
}

function Universo() {
  const {data,notice}=useToolData(api.toolPlanets);
  const ranking=useToolData(api.galaxyRanking);
  const gal=ranking.data?.ranking ?? [];
  if(!data) return <div className="panel">{notice}</div>;
  const totalScore = data.planets.reduce((s, p) => s + p.score, 0);
  const populated = new Set(data.planets.map((p) => p.coords.split(":").slice(0, 2).join(":"))).size;
  return (
    <div className="panel">
      <h2>Universo</h2>
      <div className="grid3" style={{ marginBottom: 14 }}>
        <div className="res-card"><div className="name">Planetas</div><div className="amount">{fmt(data.planets.length)}</div></div>
        <div className="res-card"><div className="name">Comandantes</div><div className="amount">{fmt(data.totalUsers)}</div></div>
        <div className="res-card"><div className="name">Sistemas habitados</div><div className="amount">{populated}</div></div>
      </div>
      <div className="cost">Pontuação total do universo: <b>{fmt(totalScore)}</b></div>
      <h2 style={{ marginTop: 16 }}>Top 10 comandantes</h2>
      <div className="tool-table"><table>
        <thead><tr><th className="rank-num">#</th><th>Comandante</th><th>Planeta</th><th>Coord.</th><th>Pontuação</th></tr></thead>
        <tbody>
          {data.planets.slice(0, 10).map((p, i) => (
            <tr key={p.coords}><td className="rank-num">{i + 1}º</td><td>{p.commander}</td><td><b>{p.name}</b></td><td><CoordLink c={p.coords} /></td><td>{fmt(p.score)}</td></tr>
          ))}
        </tbody>
      </table></div>
      {ranking.notice}
      {gal.length > 0 && <div className="cost" style={{ marginTop: 10 }}>Líder por pontuação · <b>{gal[0].name ?? `Sistema ${gal[0].coord}`}</b> ({fmt(gal[0].score)} pts)</div>}
    </div>
  );
}

const TEC_CAT: Record<string, string> = { mineracao: "Mineração", tec: "Deslocamento", espionagem: "Inteligência", sabotagem: "Sabotagem", naves: "Naves" };

export function ArvoreTec() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const {data,notice}=useToolData(api.toolTechtree);
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const techs=data?.techs ?? [];
  const selected = techs.find(t => t.key === selectedKey);
  const art = selected && buildingArtUrl(selected.key);
  useEffect(() => {
    if (art) dialog.current?.showModal();
  }, [art]);
  if (!data) return <div className="panel">{notice}</div>;
  const filtered=techs.filter(t=>(!category || t.category===category) && matches([t.name,t.desc,...t.requires.map(r=>r.name)].join(" "),query));
  const cats = Array.from(new Set(techs.map((t) => t.category)));
  return (
    <div className="panel">
      <h2>Árvore Tecnológica</h2>
      {selected && art && (
        <dialog ref={dialog} className="building-detail" aria-labelledby="building-name"
          onClose={() => setSelectedKey(null)}>
          <form method="dialog"><button autoFocus>Fechar</button></form>
          <h3 id="building-name">{selected.name}</h3>
          <img src={art} alt="" onError={() => dialog.current?.close()} />
          <p>{selected.desc}</p>
          <strong>{fmt(selected.cost)} M · {fmt(selected.cost)} C · {selected.ticks} ticks</strong>
          {selected.requires.length > 0 && <p>Requer {selected.requires.map(r => r.name + " nv " + r.level).join(", ")}</p>}
        </dialog>
      )}
      <div className="tool-bar">
        <input type="search" aria-label="Buscar tecnologia" placeholder="Tecnologia ou requisito" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Área tecnológica" value={category} onChange={e=>setCategory(e.target.value)}>
          <option value="">Todas as áreas</option>
          {cats.map(c=><option key={c} value={c}>{TEC_CAT[c]??c}</option>)}
        </select>
        <span>{filtered.length} de {techs.length}</span>
      </div>
      {cats.filter(c=>filtered.some(t=>t.category===c)).map(c=>(
        <details className="tool-branch" key={c+":"+!!query+":"+category} open={!!query || !!category}>
          <summary>{TEC_CAT[c] ?? c} · {filtered.filter(t=>t.category===c).length}</summary>
          {filtered.filter(t=>t.category===c).map(t=>(
            <div key={t.key} className="roid-row tech-row">
              <div className="roid-label">
                {t.kind === "building" && buildingArtUrl(t.key) && !failed.includes(t.key) && (
                  <button type="button" className="building-art" aria-haspopup="dialog"
                    aria-label={`Ver detalhes de ${t.name}`} onClick={() => setSelectedKey(t.key)}>
                    <img src={buildingArtUrl(t.key)!} alt="" loading="lazy"
                      onError={() => setFailed(keys => [...keys, t.key])} />
                  </button>
                )}
                <div>
                <div><b><TechIcon techKey={t.key} kind={t.kind} />{t.name}</b>{t.max > 1 && <span className="roid-count"> (máx nv {t.max})</span>}</div>
                <div className="roid-count">{t.desc}</div>
                {t.requires.length > 0 && <div className="roid-count" style={{ color: "var(--danger)" }}>requer: {t.requires.map((r) => `${r.name} nv${r.level}`).join(", ")}</div>}
              </div></div>
              <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <div className="roid-count">{fmt(t.cost)} M · {fmt(t.cost)} C</div>
                <div className="roid-count" style={{ color: "var(--accent)" }}>{t.ticks} ticks</div>
              </div>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}

function ProcuraPlanetas() {
  const {data,notice}=useToolData(api.toolPlanets);
  const [limit,setLimit]=useState(50);
  const [min, setMin] = useState(0);
  const [max, setMax] = useState(0);
  const [q, setQ] = useState("");
  if(!data) return <div className="panel">{notice}</div>;
  const shown = data.planets.filter((p) =>
    (min <= 0 || p.score >= min) && (max <= 0 || p.score <= max) &&
    matches([p.name,p.commander,p.coords].join(" "),q)
  );
  return (
    <div className="panel">
      <h2>Buscar planetas</h2>
      <div className="tool-bar" onChange={()=>setLimit(50)}>
        <input type="search" aria-label="Buscar planeta" placeholder="Planeta, comandante ou coordenada" value={q} onChange={e=>setQ(e.target.value)}/>
        <label>Pontos de <input type="number" min={0} placeholder="0" value={min||""} onChange={e=>setMin(Number(e.target.value))}/></label>
        <label>Até <input type="number" min={0} placeholder="Sem limite" value={max||""} onChange={e=>setMax(Number(e.target.value))}/></label>
        <span>{Math.min(shown.length,limit)} de {shown.length} planetas</span>
      </div>
      <div className="tool-table"><table>
        <thead><tr><th>Planeta</th><th>Comandante</th><th>Coord.</th><th>Roids</th><th>Pontuação</th></tr></thead>
        <tbody>
          {shown.slice(0,limit).map((p) => (
            <tr key={p.coords}><td><b>{p.name}</b>{p.protected && " 🛡️"}</td><td>{p.commander}</td><td><CoordLink c={p.coords} /></td><td>{fmt(p.roids)}</td><td>{fmt(p.score)}</td></tr>
          ))}
        </tbody>
      </table></div>
      {shown.length>limit && <button onClick={()=>setLimit(limit+50)}>Mostrar mais planetas</button>}
    </div>
  );
}

function Graficos() {
  const {data,notice}=useToolData(api.toolPlanets);
  const [metric,setMetric]=useState<"score"|"roids">("score");
  if(!data) return <div className="panel">{notice}</div>;
  const top = [...data.planets].sort((a,b)=>b[metric]-a[metric]).slice(0,12);
  const maxv = top[0]?.[metric] || 1;
  return (
    <div className="panel">
      <h2>Top 12 comandantes</h2>
      <div className="tool-bar">
        <button aria-pressed={metric==="score"} onClick={()=>setMetric("score")}>Pontuação</button>
        <button aria-pressed={metric==="roids"} onClick={()=>setMetric("roids")}>Roids</button>
      </div>
      <div style={{display:"grid",gap:12}}>
        {top.map((p) => (
          <div key={p.coords}>
            <div className="roid-count" style={{ display: "flex", justifyContent: "space-between" }}><span>{p.commander} <span style={{ opacity: 0.6 }}>(<CoordLink c={p.coords} />)</span></span><b>{fmt(p[metric])}</b></div>
            <div style={{ height: 14, background: "rgba(255,255,255,0.06)", borderRadius: 4 }}>
              <div style={{ width: `${Math.round((p[metric] / maxv) * 100)}%`, height: "100%", background: "linear-gradient(90deg, var(--accent-dim), var(--accent))", borderRadius: 4 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Espionagem() {
  const {data,notice}=useToolData(api.spyReports);
  const [query,setQuery]=useState("");
  const [agent,setAgent]=useState("");
  const [busy,setBusy]=useState(false);
  const reports=data?.reports ?? [];
  const visible=reports.filter(r=>(!agent||agent===r.agent)&&matches([r.hash,r.targetName,r.targetCoords,r.tick].join(" "),query));
  const [open, setOpen] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [looked, setLooked] = useState<Awaited<ReturnType<typeof api.spyLookup>>[]>([]);
  const [err, setErr] = useState("");
  const [shareMsg, setShareMsg] = useState<Record<string, string>>({}); // feedback de "compartilhar" por relatório (id → msg)


  async function shareWithAlliance(id: string, hash: string) {
    setShareMsg((m) => ({ ...m, [id]: "…" }));
    try { await api.allianceIntelShare(hash); setShareMsg((m) => ({ ...m, [id]: "✅ compartilhado" })); }
    catch (e: any) { setShareMsg((m) => ({ ...m, [id]: `⚠️ ${e.message ?? "falhou"}` })); }
  }
  const AGENT: Record<string, string> = { P: "Padrão", M: "Militar", T: "Transmissão", D: "Duplo" };

  async function lookup() {
    setErr(""); setLooked([]);
    // Vários códigos de uma vez, separados por ";" (igual ao toolkit original).
    const codes = code.split(";").map((c) => c.trim()).filter(Boolean);
    if (!codes.length || busy) return;
    setBusy(true);
    const out: Awaited<ReturnType<typeof api.spyLookup>>[] = [];
    const bad: string[] = [];
    for (const c of codes) {
      try { out.push(await api.spyLookup(c)); } catch { bad.push(c); }
    }
    setLooked(out); setBusy(false);
    if (bad.length) setErr(`Não encontrado: ${bad.join(", ")}`);
  }

  return (
    <>
      <div className="panel">
        <h2>Espionagem</h2>
        <form className="tool-bar" onSubmit={e=>{e.preventDefault();lookup();}}>
          <input disabled={busy} aria-label="Códigos de espionagem" value={code} onChange={e=>setCode(e.target.value)} placeholder="Códigos separados por ponto e vírgula"/>
          <button disabled={busy || !code.trim()}>{busy?"Abrindo…":"Abrir relatórios"}</button>
        </form>
        {err && <div className="error" style={{ marginTop: 8 }}>{err}</div>}
        {looked.map((lk, i) => (
          <div key={i} style={{ marginTop: 12 }}>
            <div className="combat-ini">{lk.targetName} (<CoordLink c={lk.targetCoords} />) · agente {AGENT[lk.agent] ?? lk.agent} · tick #{lk.tick}</div>
            <div style={{ marginTop: 6 }}><IntelReport intel={lk.intel} /></div>
          </div>
        ))}
      </div>

      <div className="panel">
        <h2>Minhas espionagens</h2>
        <div className="tool-bar">
          <input type="search" aria-label="Buscar espionagens" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Alvo, coordenada, tick ou código"/>
          <select aria-label="Agente" value={agent} onChange={e=>setAgent(e.target.value)}>
            <option value="">Todos os agentes</option>
            {Object.entries(AGENT).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
          {data && <span>{visible.length} de {reports.length} relatórios</span>}
        </div>
        {!data ? notice : !reports.length ? (
          <div className="roid-count">Nenhuma ainda. Use os agentes AP/AM/AT/AD na aba Galáxia — cada missão gera um código.</div>
        ) : (
          <div className="tool-table"><table>
            <thead><tr><th>Tick</th><th>Alvo</th><th>Coord.</th><th>Agente</th><th>Código</th><th></th></tr></thead>
            <tbody>
              {visible.map((r) => (
                <Fragment key={r.id}>
                  <tr>
                    <td className="rank-num">#{r.tick}</td><td><b>{r.targetName}</b></td><td><CoordLink c={r.targetCoords} /></td><td>{AGENT[r.agent] ?? r.agent}</td>
                    <td>
                      <b style={{ color: "var(--accent)", letterSpacing: 1 }}>{r.hash}</b>{" "}
                      <button className="link" onClick={() => navigator.clipboard?.writeText(r.hash)}>copiar</button>{" "}
                      <button className="link" title="Compartilha este relatório direto com a sua aliança (Intel da Tag)" onClick={() => shareWithAlliance(r.id, r.hash)}>📡 compartilhar</button>
                      {shareMsg[r.id] && <span className="roid-count" style={{ marginLeft: 6 }}>{shareMsg[r.id]}</span>}
                    </td>
                    <td><button onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "fechar" : "ver"}</button></td>
                  </tr>
                  {open === r.id && (
                    <tr><td colSpan={6}><IntelReport intel={r.intel} /></td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </>
  );
}

// Glossário das siglas/jargões do jogo (consulta rápida pro novato).
function Glossario() {
  const [query,setQuery]=useState("");
  const GROUPS: { title: string; keys: string[] }[] = [
    { title: "Inteligência & Sabotagem", keys: ["CO", "CE", "AP", "AM", "AT", "AD"] },
    { title: "Combate & Frotas", keys: ["TEC", "PEM", "CMA", "roider"] },
    { title: "Economia e sistema", keys: ["roid", "CG"] },
  ];
  return (
    <div className="panel">
      <h2>Glossário</h2>
      <div className="tool-bar">
        <input type="search" aria-label="Buscar no glossário" placeholder="Sigla ou significado" value={query} onChange={e=>setQuery(e.target.value)}/>
      </div>
      {GROUPS.map(g=>({...g,keys:g.keys.filter(k=>matches([g.title,k,GLOSSARIO[k]].join(" "),query))})).filter(g=>g.keys.length).map((g) => (
        <div key={g.title} style={{ marginBottom: 14 }}>
          <div className="combat-ini" style={{ fontSize: 14, marginBottom: 6 }}>{g.title}</div>
          <table>
            <tbody>
              {g.keys.filter((k) => GLOSSARIO[k]).map((k) => (
                <tr key={k}>
                  <td style={{ whiteSpace: "nowrap", verticalAlign: "top" }}><b>{k}</b></td>
                  <td className="roid-count">{GLOSSARIO[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
