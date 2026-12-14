import { useEffect, useMemo, useRef, useState } from "react";
import "./ranking.css";
import { api } from "../api";
import { CoordLink } from "../components/CoordLink";

function fmt(n: number) { return n.toLocaleString("pt-BR"); }
type Tab = "planetas" | "galaxias" | "setores" | "aliancas";

// Símbolos de relação (cumulativos). Estáticos: 🔵 mesmo sistema, 🟢 aliado.
// Combate (só o VIEWER vê, não vaza — mesma info do Tráfego dele):
// ⚔️ eu ataco · 🔴 me ataca · 🟠 ataca minha galáxia.
export type RelacoesProps = {
  sameGalaxy?: boolean; ally?: boolean;
  iAttack?: boolean; attacksMe?: boolean; attacksMyGalaxy?: boolean;
};
export function Relacoes({ sameGalaxy, ally, iAttack, attacksMe, attacksMyGalaxy }: RelacoesProps) {
  const sym: { e: string; t: string }[] = [];
  if (sameGalaxy) sym.push({ e: "🔵", t: "Mesmo sistema" });
  if (ally) sym.push({ e: "🟢", t: "Aliado" });
  if (iAttack) sym.push({ e: "⚔️", t: "Você está atacando este planeta" });
  if (attacksMe) sym.push({ e: "🔴", t: "Este planeta está atacando VOCÊ" });
  if (attacksMyGalaxy) sym.push({ e: "🟠", t: "Está atacando um planeta do seu sistema" });
  if (sym.length === 0) return <span className="roid-count">–</span>;
  return (
    <span style={{ display: "inline-flex", gap: 3, flexWrap: "wrap" }}>
      {sym.map((s, i) => <span key={i} title={s.t} style={{ cursor: "help" }}>{s.e}</span>)}
    </span>
  );
}

const RACE_COLOR: Record<string, string> = {
  humanos: "#5cc8ff", daharan: "#b98bff", rakshasa: "#ff6b6b",
  mech: "#ffb648", insecta: "#4bd47a",
};

function RaceDistribution() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.raceDistribution>> | null>(null);
  useEffect(() => { api.raceDistribution().then(setData).catch(() => {}); }, []);
  if (!data || data.total === 0) return null;
  return (
    <div className="race-dist">
      <div className="race-dist-head">🧬 Distribuição de raças <span className="roid-count">· {data.total} comandantes</span></div>
      <div className="race-dist-bar">
        {data.dist.map((r) => r.count > 0 && (
          <div key={r.key} style={{ width: `${r.pct}%`, background: RACE_COLOR[r.key] || "#888" }}
               title={`${r.name}: ${r.pct}% (${r.count})`} />
        ))}
      </div>
      <div className="race-dist-legend">
        {data.dist.map((r) => (
          <span key={r.key}>
            <i style={{ background: RACE_COLOR[r.key] || "#888" }} />
            {r.name} <b>{r.pct}%</b>
          </span>
        ))}
      </div>
    </div>
  );
}

type RankProps = {
  data?: Awaited<ReturnType<typeof api.ranking>>;
  failed:boolean;
  historyKey:string;
};

export function Ranking(props:RankProps) {
  const [tab, setTab] = useState<Tab>("planetas");
  return (
    <div className="rank-board">
      <div className="rank-tabs" role="group" aria-label="Classificação por">
        {(["planetas","galaxias","setores","aliancas"] as const).map((id,i)=>
          <button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>
            {["Planetas","Sistemas","Setores","Alianças"][i]}
          </button>)}
      </div>
      {tab === "planetas" ? <RankPlanetas {...props}/> : tab === "setores" ?
        <RankSetores {...props}/> : <RemoteRanking key={tab} tab={tab} {...props}/>}
      <RaceDistribution />
    </div>
  );
}

type Criterio = "score" | "roids";

const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const signed=(value:number)=>(value>0?"+":"")+fmt(value);

type Standing = { id:string; score:number };
type Snapshot = { tick:number; rows:Standing[] };

// Mantém duas leituras por aba. Reabrir no mesmo tick não apaga a referência.
function useEvolution(key:string,tick:number|undefined,rows:Standing[]) {
  const [base,setBase]=useState<{key:string; tick:number; prior?:Snapshot}>();
  useEffect(()=>{
    if(tick===undefined || !rows.length) return;
    try {
      const saved:Snapshot[]=JSON.parse(localStorage.getItem(key) || "[]");
      const prior=saved.find(s=>Number.isInteger(s.tick) && s.tick<tick && Array.isArray(s.rows)
        && s.rows.every(r=>r && typeof r.id==="string" && Number.isFinite(r.score)));
      const current={tick,rows:rows.map(({id,score})=>({id,score}))};
      if(!saved.some(s=>s.tick>tick)) localStorage.setItem(key,JSON.stringify(prior?[current,prior]:[current]));
      setBase({key,tick,prior});
    } catch { setBase(undefined); }
  },[key,tick,rows]);
  const prior=base && base.key===key && base.tick===tick ? base.prior : undefined;
  return useMemo(()=>{
    const before=new Map(prior?.rows.map((r,i)=>[r.id,{rank:i+1,score:r.score}]));
    return {
      tick:prior?.tick,
      delta(row:Standing,rank:number) {
        const old=before.get(row.id);
        if(!old) return null;
        const move=old.rank-rank;
        const points=row.score-old.score;
        if(!move && !points) return null;
        return <small className="rank-delta" title={"Desde o tick #"+prior?.tick+" · posição geral por pontos"}>
          {move!==0 && <b data-sign={Math.sign(move)} aria-label={(move>0?"Subiu ":"Caiu ")+Math.abs(move)}>
            {move>0?"↑":"↓"}{Math.abs(move)}
          </b>}
          {points!==0 && <span data-sign={Math.sign(points)}>{signed(points)} pts</span>}
        </small>;
      }
    };
  },[prior]);
}

type Sample = {tick:number; rank:number; score:number};
function usePreviousRank(key:string, tick:number|undefined, rank:number, score:number|undefined) {
  const [previous,setPrevious] = useState<Sample>();
  useEffect(()=>{
    if (tick===undefined || !rank || score===undefined) return;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      const prior = Array.isArray(saved) && saved.find(s=>s && Number.isInteger(s.tick) &&
        s.tick<tick && Number.isInteger(s.rank) && s.rank>0 && Number.isFinite(s.score));
      setPrevious(prior || undefined);
      const current = {tick,rank,score};
      localStorage.setItem(key,JSON.stringify(prior ? [current,prior] : [current]));
    } catch { setPrevious(undefined); }
  },[key,tick,rank,score]);
  return previous;
}

function RankPlanetas({data,failed,historyKey}:RankProps) {
  const rows = data?.ranking ?? [];
  const [ordenar, setOrdenar] = useState<Criterio>("score");   // Ordenar por
  const [empate, setEmpate] = useState<Criterio>("score");     // Empate mantém a ordem geral por padrão
  const [setor, setSetor] = useState<string>("todos");         // Do setor (1º número da coord)
  const [paralelo, setParalelo] = useState<string>("todos");   // Do paralelo (2º número da coord)
  const [query,setQuery]=useState("");
  const [selected,select]=useState("");
  const myRowRef=useRef<HTMLTableRowElement>(null);
  const comparison=useRef<HTMLDivElement>(null);

  const coordParts = (c: string) => { const [s, p] = c.split(":"); return { setor: s ?? "", paralelo: p ?? "" }; };
  // Rank GERAL = posição por pontuação no universo inteiro (ordem que o servidor manda).
  const geralPos = new Map(rows.map((r, i) => [r, i]));
  // Listas de setores/paralelos existentes, pros selects.
  const setores = Array.from(new Set(rows.map((r) => coordParts(r.coords).setor))).filter(Boolean).sort((a, b) => Number(a) - Number(b));
  const paralelos = Array.from(new Set(rows.map((r) => coordParts(r.coords).paralelo))).filter(Boolean).sort((a, b) => Number(a) - Number(b));

  const val = (r: typeof rows[number], k: Criterio) => (k === "score" ? r.score : r.roids);
  // Filtra por setor/paralelo e ordena pelo critério (desempate pelo 2º critério).
  const filtered = rows.filter((r) => {
    const cp = coordParts(r.coords);
    return (setor === "todos" || cp.setor === setor) && (paralelo === "todos" || cp.paralelo === paralelo);
  }).sort((a, b) => {
    let cmp = val(b, ordenar) - val(a, ordenar);
    if (cmp === 0 && empate !== ordenar) cmp = val(b, empate) - val(a, empate);
    if (cmp === 0) cmp = (geralPos.get(a) ?? 0) - (geralPos.get(b) ?? 0);
    return cmp;
  });

  const standings=useMemo(()=>data?.ranking.map(r=>({id:JSON.stringify([r.coords,r.username]),score:r.score})) ?? [],[data]);
  const trend=useEvolution(historyKey+"-planetas",failed?undefined:data?.tick,standings);
  const myPos = rows.findIndex((r) => r.you);
  const me=rows[myPos];
  const previous=usePreviousRank(historyKey,failed?undefined:data?.tick,myPos+1,me?.score);
  const change=previous ? previous.rank-(myPos+1) : 0;
  const other=rows.find(r=>r.coords===selected);
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  const visible=filtered.map((row,index)=>({row,index})).filter(({row})=>{
    const text=normalize([row.planet,row.username,row.coords].join(" "));
    return terms.every(term=>text.includes(term));
  });
  const reset=()=>{setQuery("");setSetor("todos");setParalelo("todos");};
  const scrollToMe=()=>{
    if(!myRowRef.current) reset();
    requestAnimationFrame(()=>myRowRef.current?.scrollIntoView({block:"center"}));
  };
  function compare(coords:string){
    select(coords===selected?"":coords);
    if(coords!==selected) requestAnimationFrame(()=>comparison.current?.scrollIntoView({block:"nearest"}));
  }
  if(!data && !failed) return <p role="status">Carregando classificação…</p>;
  return (
    <>
      {failed && <p role="alert">Falha ao atualizar o ranking. Nova tentativa automática em instantes.</p>}
      {me && <div className="rank-summary">
        <div><small>Classificação geral · {fmt(rows.length)} planetas</small><strong>#{myPos+1} · {me.planet}</strong></div>
        <div><small>Pontuação</small><strong>{fmt(me.score)}</strong></div>
        <div><small>Asteroides</small><strong>{fmt(me.roids)}</strong></div>
        <button onClick={scrollToMe}>Minha posição</button>
        <div className="rank-trend">
          <span>Tick #{data?.tick}</span>
          {previous ? <>
            <span>Desde o tick #{previous.tick}</span>
            <b data-direction={Math.sign(change)}>{change ? (change>0?"↑ ":"↓ ")+Math.abs(change)+(Math.abs(change)===1?" posição":" posições") : "Mesma posição"}</b>
            <b>{signed(me.score-previous.score)} pts</b>
          </> : <span>Volte em outro tick para comparar sua evolução neste navegador.</span>}
        </div>
      </div>}
      {me && rows.length>1 && <div className="rank-neighbors" role="group" aria-label="Vizinhos na classificação geral">
        {[myPos-1,myPos+1].map(i=>{
          const rival=rows[i];
          if (!rival) return null;
          const gap=Math.abs(rival.score-me.score);
          return <button key={rival.coords} aria-pressed={selected===rival.coords} onClick={()=>compare(rival.coords)}>
            <strong>#{i+1} · {rival.planet}</strong>
            <span>{gap ? fmt(gap)+(gap===1?" ponto":" pontos")+(i<myPos?" à frente":" atrás") : "Empate em pontos"}</span>
            <span>Comparar</span>
          </button>;
        })}
      </div>}
      <div className="rank-tools">
        <input type="search" placeholder="Planeta, comandante ou coordenada" aria-label="Buscar planeta" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Ordenar por" value={ordenar} onChange={e=>setOrdenar(e.target.value as Criterio)}>
          <option value="score">Pontuação ↓</option><option value="roids">Asteroides ↓</option>
        </select>
        <select aria-label="Setor" value={setor} onChange={e=>setSetor(e.target.value)}>
          <option value="todos">Todos os setores</option>{setores.map(s=><option value={s} key={s}>Setor {s}</option>)}
        </select>
        <select aria-label="Paralelo" value={paralelo} onChange={e=>setParalelo(e.target.value)}>
          <option value="todos">Todos os paralelos</option>{paralelos.map(p=><option value={p} key={p}>Paralelo {p}</option>)}
        </select>
        {(query || setor!=="todos" || paralelo!=="todos") && <button onClick={reset}>Limpar filtros</button>}
      </div>
      <details className="rank-guide">
        <summary>Desempate, pontuação e símbolos</summary>
        <p className="rank-note">Na classificação geral, a menor coordenada vence o empate em pontos. Bots entram no ranking ao vivo e ficam fora do pódio do Museu.</p>
        <label>Desempate nesta lista por <select value={empate} onChange={e=>setEmpate(e.target.value as Criterio)}>
          <option value="score">Classificação geral</option><option value="roids">Asteroides</option>
        </select></label>
          <div style={{ padding: "10px 14px", fontSize: 13, lineHeight: 1.6 }}>
            <div style={{ marginBottom: 8, color: "var(--muted, #9bb)" }}>
              A pontuação é um retrato do que você tem <b>agora</b>. O que gera pontos:
            </div>
            <ul style={{ margin: "0 0 10px 0", paddingLeft: 18 }}>
              <li>🚀 <b>Naves</b> — cerca de 10% do que você gastou pra construí-las (1 ponto a cada 10 de Metalium+Carbonum).</li>
              <li>📦 <b>Recursos guardados</b> — 1 ponto a cada 100 (somando Metalium + Carbonum + Plutônio no estoque).</li>
              <li>💎 <b>Asteroides (roids)</b> — 250 pontos cada.</li>
              <li>🕵️ <b>Agentes de inteligência</b> — 50 pontos cada.</li>
              <li>🔬 <b>Pesquisas e construções concluídas</b> — <b>(nº concluídas)² × 200</b>. É <b>quadrático</b>: 1 evolução = 200 pts, 5 = 5.000, 10 = 20.000, 20 = 80.000. Quanto mais você evolui, mais cada evolução vale — é o que mais sobe no ranking.</li>
            </ul>
            <div style={{ color: "var(--muted, #9bb)" }}>
              Você <b>perde pontos</b> quando perde o que os gera: naves destruídas em combate, roids roubados num ataque, agentes gastos em espionagem/sabotagem e recursos consumidos.
            </div>
          </div>
      {/* Legenda dos símbolos (pedido do Kxsto). */}
      <div className="cost rank-legend" style={{ marginBottom: 10, display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <span><b>Relações:</b></span>
        <span>🔵 mesmo sistema</span>
        <span>🟢 aliado</span>
        <span>⚔️ você ataca</span>
        <span>🔴 te ataca</span>
        <span>🟠 ataca seu sistema</span>
        <span style={{ opacity: 0.6 }}>–  nenhuma</span>
        <span style={{ marginLeft: 8 }}><b>Alvo:</b></span>
        <span>🎯 no seu alcance</span>
        <span>🔒 fora do alcance</span>
      </div>
      </details>
      {me && other && <div ref={comparison} className="rank-compare" role="region" aria-label="Comparação de planetas">
        <header><b>Comparação com seu planeta</b><button onClick={()=>select("")}>Fechar</button></header>
        <div><span>Planeta</span><span>Pontos</span><span>Asteroides</span></div>
        {[me,other].map(r=><div key={r.coords}><b>#{geralPos.get(r)!+1} {r.planet}</b><span>{fmt(r.score)}</span><span>{fmt(r.roids)}</span></div>)}
        <div><b>Sua diferença</b><b>{signed(me.score-other.score)}</b><b>{signed(me.roids-other.roids)}</b></div>
      </div>}
      {trend.tick!==undefined && <p className="rank-note">Variações desde o tick #{trend.tick} · ↑ subida e ↓ queda na classificação geral por pontos.</p>}
      <div className="rank-scroll" tabIndex={0} role="region" aria-label="Classificação de planetas">
        <table>
          <thead><tr>
            <th className="rank-num" title="Posição no setor e paralelo selecionados">Pos.</th>
            <th>Planeta</th>
            <th>Pontuação</th>
            <th>Asteroides</th>
            <th className="rank-num" title="posição no universo inteiro">Geral</th>
            <th title="🔵 mesmo sistema · 🟢 aliado">Relações</th>
            <th title="Dá pra atacar a partir do seu planeta?">Alvo</th>
          </tr></thead>
          <tbody>
            {visible.map(({row:r,index:i}) => {
              const geral = (geralPos.get(r) ?? 0) + 1; // posição oficial (por pontuação)
              return (
              <tr key={geral} ref={r.you ? myRowRef : undefined} className={r.you ? "rank-me" : undefined}>
                <td className="rank-num">{r.you && "⭐ "}{i + 1}º</td>
                <td><div className="rank-identity"><div><b>{r.planet}</b> <span className="roid-count">de {r.username}</span>{r.you && <span className="roid-count" style={{ color: "var(--accent)" }}> (você)</span>}<div className="roid-count" style={{ fontSize: 11 }}><CoordLink c={r.coords} /></div></div>
                  {me && !r.you && <button aria-label={"Comparar com "+r.planet} aria-pressed={selected===r.coords} onClick={()=>compare(r.coords)}>Comparar</button>}
                </div></td>
                <td>{fmt(r.score)}{trend.delta(standings[geral-1],geral)}</td>
                <td className="roid-count">{fmt(r.roids)}</td>
                <td className="rank-num roid-count">{geral}º</td>
                <td>{r.you ? <span className="roid-count">–</span> : <Relacoes sameGalaxy={r.sameGalaxy} ally={r.ally} iAttack={r.iAttack} attacksMe={r.attacksMe} attacksMyGalaxy={r.attacksMyGalaxy} />}</td>
                <td>
                  {r.you ? <span className="roid-count">—</span>
                    : r.inRange
                      ? <span style={{ color: "var(--good, #4bd47a)" }} title="No seu alcance — você pode atacar">🎯 no alcance</span>
                      : <span className="roid-count" title="Fora do alcance (aliado, sob proteção de novato, ou pontuação baixa demais)">🔒 fora</span>}
                </td>
              </tr>
              );
            })}
            {visible.length === 0 && <tr><td colSpan={7} className="roid-count">Nenhum planeta nesse filtro.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

type Group = Standing & {
  name:string; coord?:string; tag?:string; count:number; extra:number;
};
type GroupTab = Exclude<Tab,"planetas">;

function RankSetores({data,failed,historyKey}:RankProps) {
  const rows=useMemo(()=>{
    const sectors=new Map<string,Group>();
    for(const planet of data?.ranking ?? []) {
      const id=planet.coords.split(":")[0];
      const row=sectors.get(id) ?? {id,name:"Setor "+id,score:0,count:0,extra:0};
      row.count++;
      row.score+=planet.score;
      row.extra+=planet.roids;
      sectors.set(id,row);
    }
    return [...sectors.values()].sort((a,b)=>b.score-a.score || Number(a.id)-Number(b.id));
  },[data]);
  if(failed) return <p role="alert">Falha ao atualizar os setores. Nova tentativa automática em instantes.</p>;
  if(!data) return <p role="status">Carregando setores…</p>;
  return <GroupTable rows={rows} tab="setores" tick={data.tick} historyKey={historyKey}/>;
}

async function loadGroup(tab:"galaxias"|"aliancas"):Promise<Group[]> {
  if(tab==="galaxias") return (await api.galaxyRanking()).ranking.map(g=>({
    id:g.coord,name:g.name || "Sistema",coord:g.coord,score:g.score,count:g.planets,extra:g.roids
  }));
  return (await api.allianceRanking()).ranking.map(a=>({
    id:a.id,name:a.name,tag:a.tag,score:a.score,count:a.members,extra:a.avg
  }));
}

function RemoteRanking({tab,data,failed,historyKey}:RankProps & {tab:"galaxias"|"aliancas"}) {
  const tick=failed?undefined:data?.tick;
  const [result,setResult]=useState<{tick?:number; rows?:Group[]}>();
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    loadGroup(tab).then(rows=>{ if(active) setResult({tick,rows}); })
      .catch(()=>{ if(active) setResult({tick}); });
    return ()=>{active=false;};
  },[tab,tick,retry,data]);
  if(!result || result.tick!==tick) return <p role="status">Carregando classificação…</p>;
  if(!result.rows) return <p role="alert">Falha ao carregar a classificação. <button onClick={()=>{
    setResult(undefined); setRetry(n=>n+1);
  }}>Tentar novamente</button></p>;
  return <GroupTable rows={result.rows} tab={tab} tick={tick} historyKey={historyKey}/>;
}

function GroupTable({tab,rows,tick,historyKey}:{
  tab:GroupTab; rows:Group[]; tick?:number; historyKey:string;
}) {
  const [sort,setSort]=useState<{key:"score"|"count"|"extra";desc:boolean}>({key:"score",desc:true});
  const [search,setSearch]=useState("");
  const alliance=tab==="aliancas";
  const label=alliance?"Aliança":tab==="galaxias"?"Sistema":"Setor";
  const trend=useEvolution(historyKey+"-"+tab,tick,rows);
  const terms=normalize(search.trim()).split(/\s+/);
  const visible=rows.map((row,i)=>({row,rank:i+1})).filter(({row})=>{
    const text=normalize([row.tag,row.name,row.coord].join(" "));
    return terms.every(term=>text.includes(term));
  }).sort((a,b)=>(a.row[sort.key]-b.row[sort.key])*(sort.desc?-1:1));
  function column(key:typeof sort.key,name:string) {
    const active=sort.key===key;
    return <th aria-sort={active?(sort.desc?"descending":"ascending"):undefined}>
      <button onClick={()=>setSort({key,desc:!active || !sort.desc})}>
        {name}{active?(sort.desc?" ↓":" ↑"):""}
      </button>
    </th>;
  }
  return <>
    <div className="rank-group-head">
      <input type="search" aria-label={"Buscar por "+label.toLowerCase()} value={search}
        onChange={e=>setSearch(e.target.value)} placeholder={alliance?"Nome ou tag":tab==="galaxias"?"Nome ou coordenada":"Número do setor"}/>
      <span>{alliance?"Empate por ordem alfabética da tag":tab==="galaxias"?"Empate pela menor coordenada":"Empate pelo menor número do setor"}
        {tick!==undefined && " · Tick #"+tick}</span>
    </div>
    {rows.length>0 && tick!==undefined && <p className="rank-note">{trend.tick!==undefined ?
      "Variações desde o tick #"+trend.tick+" · ↑ subida e ↓ queda na classificação por pontos." :
      "Abra esta aba em outro tick neste navegador para comparar posições e pontos."}</p>}
    <div className="rank-scroll rank-groups" tabIndex={0} role="region" aria-label={"Classificação por "+label.toLowerCase()}>
      <table>
        <thead><tr><th title="Posição por pontuação">Geral</th><th>{label}</th>
          {column("score","Pontuação")}{column("count",alliance?"Membros":"Planetas")}
          {column("extra",alliance?"Média por membro":"Asteroides")}
        </tr></thead>
        <tbody>
          {visible.map(({row,rank})=><tr key={row.id}>
            <td className="rank-num">{rank}º</td>
            <td>{row.tag && <strong>[{row.tag}] </strong>}{row.name}
              {row.coord && <> · <CoordLink c={row.coord}/></>}</td>
            <td>{fmt(row.score)}{trend.delta(row,rank)}</td>
            <td>{fmt(row.count)}</td><td>{fmt(row.extra)}</td>
          </tr>)}
          {!visible.length && <tr><td colSpan={5}>{rows.length?"Nenhum resultado para esta busca.":"Sem registros no momento."}</td></tr>}
        </tbody>
      </table>
    </div>
  </>;
}
