import { useEffect, useRef, useState } from "react";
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
      {tab === "planetas" && <RankPlanetas {...props}/>}
      {tab === "galaxias" && <RankGalaxias />}
      {tab === "setores" && <RankSetores />}
      {tab === "aliancas" && <RankAliancas />}
      <RaceDistribution />
    </div>
  );
}

type Criterio = "score" | "roids";

const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const signed=(value:number)=>(value>0?"+":"")+fmt(value);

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

  const myPos = rows.findIndex((r) => r.you);
  const me=rows[myPos];
  const previous=usePreviousRank(historyKey,data?.tick,myPos+1,me?.score);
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
        <label>Desempate por <select value={empate} onChange={e=>setEmpate(e.target.value as Criterio)}>
          <option value="score">Pontuação</option><option value="roids">Asteroides</option>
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
                <td>{fmt(r.score)}</td>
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

function RankGalaxias() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.galaxyRanking>>["ranking"]>([]);
  const [sortKey, setSortKey] = useState<"score" | "roids" | "planets">("score");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  useEffect(() => { api.galaxyRanking().then((d) => setRows(d.ranking)).catch(() => {}); }, []);
  const clickSort = (k: "score" | "roids" | "planets") => {
    if (k === sortKey) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else { setSortKey(k); setSortDir("desc"); }
  };
  const arrow = (k: string) => (k === sortKey ? (sortDir === "desc" ? " ▼" : " ▲") : "");
  const thSort = { cursor: "pointer", userSelect: "none" as const, whiteSpace: "nowrap" as const };
  const sorted = [...rows].sort((a, b) => {
    const cmp = (a[sortKey] as number) - (b[sortKey] as number);
    return sortDir === "desc" ? -cmp : cmp;
  });
  return (
    <div style={{ overflowX: "auto" }}>
      <div className="cost" style={{ marginBottom: 8, fontSize: 12 }}>Clique no cabeçalho pra ordenar por pontuação, roids ou planetas. 📊</div>
      <table>
        <thead><tr><th className="rank-num">#</th><th>Sistema</th><th style={thSort} onClick={() => clickSort("planets")}>Planetas{arrow("planets")}</th><th style={thSort} onClick={() => clickSort("score")}>Pontuação{arrow("score")}</th><th style={thSort} onClick={() => clickSort("roids")} title="total de roids do sistema">Roids{arrow("roids")}</th></tr></thead>
        <tbody>
          {sorted.map((g, i) => (
            <tr key={g.galaxy}>
              <td className="rank-num">{i + 1}º</td>
              <td><b>{g.name ?? `Sistema ${g.coord}`}</b> <span className="roid-count">(<CoordLink c={g.coord} />)</span></td>
              <td>{g.planets}</td>
              <td>{fmt(g.score)}</td>
              <td className="roid-count">{fmt(g.roids)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Ranking por SETOR (o 1º número da coord). Agrega pontuação/roids/planetas dos
// planetas de cada setor. O original tinha essa aba (Planetas/Galáxias/Setores/Alianças).
function RankSetores() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.ranking>>["ranking"]>([]);
  const [sortKey, setSortKey] = useState<"score" | "roids" | "planets">("score");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  useEffect(() => { api.ranking().then((d) => setRows(d.ranking)).catch(() => {}); }, []);
  // Agrega por setor (coord = "setor:paralelo:slot").
  const bySetor = new Map<string, { setor: string; planets: number; score: number; roids: number }>();
  for (const r of rows) {
    const setor = r.coords.split(":")[0] ?? "?";
    const g = bySetor.get(setor) ?? { setor, planets: 0, score: 0, roids: 0 };
    g.planets++; g.score += r.score; g.roids += r.roids;
    bySetor.set(setor, g);
  }
  const clickSort = (k: "score" | "roids" | "planets") => {
    if (k === sortKey) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else { setSortKey(k); setSortDir("desc"); }
  };
  const arrow = (k: string) => (k === sortKey ? (sortDir === "desc" ? " ▼" : " ▲") : "");
  const thSort = { cursor: "pointer", userSelect: "none" as const, whiteSpace: "nowrap" as const };
  const sorted = [...bySetor.values()].sort((a, b) => {
    const cmp = (a[sortKey] as number) - (b[sortKey] as number);
    return sortDir === "desc" ? -cmp : cmp;
  });
  return (
    <div style={{ overflowX: "auto" }}>
      <div className="cost" style={{ marginBottom: 8, fontSize: 12 }}>Soma de cada setor (todos os sistemas dele). Clique no cabeçalho pra ordenar. 🗺️</div>
      <table>
        <thead><tr><th className="rank-num">#</th><th>Setor</th><th style={thSort} onClick={() => clickSort("planets")}>Planetas{arrow("planets")}</th><th style={thSort} onClick={() => clickSort("score")}>Pontuação{arrow("score")}</th><th style={thSort} onClick={() => clickSort("roids")}>Asteroides{arrow("roids")}</th></tr></thead>
        <tbody>
          {sorted.map((s, i) => (
            <tr key={s.setor}>
              <td className="rank-num">{i + 1}º</td>
              <td><b>Setor {s.setor}</b></td>
              <td>{s.planets}</td>
              <td>{fmt(s.score)}</td>
              <td className="roid-count">{fmt(s.roids)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RankAliancas() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.allianceRanking>>["ranking"]>([]);
  useEffect(() => { api.allianceRanking().then((d) => setRows(d.ranking)).catch(() => {}); }, []);
  return (
    <>
      <div className="cost" style={{ marginBottom: 8, fontSize: 12 }}>Todas as alianças do universo, por pontuação somada dos membros.</div>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th className="rank-num">#</th><th>Tag</th><th>Nome</th><th>Membros</th><th>Pontuação</th><th className="hide-sm">Média/membro</th></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={6} className="roid-count">Nenhuma aliança ainda.</td></tr> : rows.map((a, i) => (
              <tr key={a.id}>
                <td className="rank-num">{i + 1}º</td>
                <td><b style={{ color: "var(--accent)" }}>{a.tag}</b></td>
                <td>{a.name}</td>
                <td>{a.members}</td>
                <td>{fmt(a.score)}</td>
                <td className="hide-sm roid-count">{fmt(a.avg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
