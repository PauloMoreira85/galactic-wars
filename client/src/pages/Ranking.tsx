import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { CoordLink } from "../components/CoordLink";

function fmt(n: number) { return n.toLocaleString("pt-BR"); }
type Tab = "planetas" | "galaxias" | "setores" | "aliancas";

// Símbolos de relação (cumulativos). Estáticos: 🔵 mesma galáxia, 🟢 aliado.
// Combate (só o VIEWER vê, não vaza — mesma info do Tráfego dele):
// ⚔️ eu ataco · 🔴 me ataca · 🟠 ataca minha galáxia · ⚠️ ataca um aliado.
export type RelacoesProps = {
  sameGalaxy?: boolean; ally?: boolean;
  iAttack?: boolean; attacksMe?: boolean; attacksMyGalaxy?: boolean; attacksAlly?: boolean;
};
export function Relacoes({ sameGalaxy, ally, iAttack, attacksMe, attacksMyGalaxy, attacksAlly }: RelacoesProps) {
  const sym: { e: string; t: string }[] = [];
  if (sameGalaxy) sym.push({ e: "🔵", t: "Mesma galáxia" });
  if (ally) sym.push({ e: "🟢", t: "Aliado" });
  if (iAttack) sym.push({ e: "⚔️", t: "Você está atacando este planeta" });
  if (attacksMe) sym.push({ e: "🔴", t: "Este planeta está atacando VOCÊ" });
  if (attacksMyGalaxy) sym.push({ e: "🟠", t: "Está atacando um planeta da sua galáxia" });
  if (attacksAlly) sym.push({ e: "⚠️", t: "Está atacando um aliado seu" });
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

export function Ranking() {
  const [tab, setTab] = useState<Tab>("planetas");
  return (
    <div className="panel">
      <h2>🏆 Rankings</h2>
      <RaceDistribution />
      <div className="auth-tabs" style={{ maxWidth: 640, marginBottom: 14 }}>
        <button className={tab === "planetas" ? "active" : ""} onClick={() => setTab("planetas")}>🪐 Planetas</button>
        <button className={tab === "galaxias" ? "active" : ""} onClick={() => setTab("galaxias")}>🌌 Galáxias</button>
        <button className={tab === "setores" ? "active" : ""} onClick={() => setTab("setores")}>🗺️ Setores</button>
        <button className={tab === "aliancas" ? "active" : ""} onClick={() => setTab("aliancas")}>🤝 Alianças</button>
      </div>
      {tab === "planetas" && <RankPlanetas />}
      {tab === "galaxias" && <RankGalaxias />}
      {tab === "setores" && <RankSetores />}
      {tab === "aliancas" && <RankAliancas />}
    </div>
  );
}

type Criterio = "score" | "roids";

// Ranking de planetas no ESTILO DO ORIGINAL: painel "Ordenar por" + "Em caso de
// empate decidir por" + filtros "Do setor" / "Do paralelo", colunas Rank (do
// filtro) · Planeta · Pontuação · Asteroides · Rank Geral. (Sem a coluna Moral.)
function RankPlanetas() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.ranking>>["ranking"]>([]);
  const [ordenar, setOrdenar] = useState<Criterio>("score");   // Ordenar por
  const [empate, setEmpate] = useState<Criterio>("roids");     // Em caso de empate decidir por
  const [setor, setSetor] = useState<string>("todos");         // Do setor (1º número da coord)
  const [paralelo, setParalelo] = useState<string>("todos");   // Do paralelo (2º número da coord)
  const [ajuda, setAjuda] = useState(false);                   // "Como funciona a pontuação"
  const myRowRef = useRef<HTMLTableRowElement>(null);
  useEffect(() => { api.ranking().then((d) => setRows(d.ranking)).catch(() => {}); }, []);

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
  const scrollToMe = () => myRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  const radio = (name: string, v: Criterio, cur: Criterio, set: (c: Criterio) => void, label: string) => (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", marginRight: 16 }}>
      <input type="radio" name={name} checked={cur === v} onChange={() => set(v)} style={{ margin: 0, width: "auto" }} /> {label}
    </label>
  );
  const ctrlRow = { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" as const, marginBottom: 8 };
  const ctrlLabel = { minWidth: 140, fontWeight: 700 as const, color: "var(--muted, #9bb)" };

  return (
    <>
      {/* Painel de controles — igual ao GW original */}
      <div style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px", marginBottom: 12 }}>
        <div style={ctrlRow}>
          <span style={ctrlLabel}>Ordenar por:</span>
          {radio("ord", "score", ordenar, setOrdenar, "Pontuação")}
          {radio("ord", "roids", ordenar, setOrdenar, "Roids")}
        </div>
        <div style={ctrlRow}>
          <span style={ctrlLabel}>Em caso de empate decidir por:</span>
          {radio("emp", "score", empate, setEmpate, "Pontuação")}
          {radio("emp", "roids", empate, setEmpate, "Roids")}
        </div>
        <div style={ctrlRow}>
          <span style={ctrlLabel}>Do setor:</span>
          <select value={setor} onChange={(e) => setSetor(e.target.value)} style={{ width: 120, margin: 0, padding: "5px 8px" }}>
            <option value="todos">Todos</option>
            {setores.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <span style={{ ...ctrlLabel, minWidth: 90 }}>Do paralelo:</span>
          <select value={paralelo} onChange={(e) => setParalelo(e.target.value)} style={{ width: 120, margin: 0, padding: "5px 8px" }}>
            <option value="todos">Todos</option>
            {paralelos.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>

      {/* Como funciona a pontuação (vive gerando dúvida — Lion, JJIM). */}
      <div style={{ border: "1px solid var(--border)", borderRadius: 8, marginBottom: 12, overflow: "hidden" }}>
        <button
          onClick={() => setAjuda((v) => !v)}
          style={{ width: "100%", textAlign: "left", background: "rgba(0,0,0,0.25)", border: "none", color: "var(--text)", padding: "10px 12px", cursor: "pointer", fontWeight: 700 }}
        >
          {ajuda ? "▾" : "▸"} ℹ️ Como funciona a pontuação
        </button>
        {ajuda && (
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
        )}
      </div>

      {myPos >= 0 && (
        <div className="cost" style={{ marginBottom: 10, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>⭐ Você está em <b style={{ color: "var(--accent)" }}>{myPos + 1}º</b> lugar (geral).</span>
          <button className="link" onClick={scrollToMe}>ir pra minha posição →</button>
        </div>
      )}
      {/* Legenda dos símbolos (pedido do Kxsto). */}
      <div className="cost rank-legend" style={{ marginBottom: 10, display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <span><b>Relações:</b></span>
        <span>🔵 mesma galáxia</span>
        <span>🟢 aliado</span>
        <span>⚔️ você ataca</span>
        <span>🔴 te ataca</span>
        <span>🟠 ataca sua galáxia</span>
        <span>⚠️ ataca aliado</span>
        <span style={{ opacity: 0.6 }}>–  nenhuma</span>
        <span style={{ marginLeft: 8 }}><b>Alvo:</b></span>
        <span>🎯 no seu alcance</span>
        <span>🔒 fora do alcance</span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead><tr>
            <th className="rank-num" title="posição dentro do filtro">Rank</th>
            <th>Planeta</th>
            <th title="🔵 mesma galáxia · 🟢 aliado">Relações</th>
            <th>Pontuação</th>
            <th>Asteroides</th>
            <th className="rank-num" title="posição no universo inteiro">Rank Geral</th>
            <th title="Dá pra atacar a partir do seu planeta?">Alvo</th>
          </tr></thead>
          <tbody>
            {filtered.map((r, i) => {
              const geral = (geralPos.get(r) ?? 0) + 1; // posição oficial (por pontuação)
              return (
              <tr key={geral} ref={r.you ? myRowRef : undefined} className={r.you ? "rank-me" : undefined}>
                <td className="rank-num">{r.you && "⭐ "}{i + 1}º</td>
                <td><b>{r.planet}</b> <span className="roid-count">de {r.username}</span>{r.you && <span className="roid-count" style={{ color: "var(--accent)" }}> (você)</span>}<div className="roid-count" style={{ fontSize: 11 }}><CoordLink c={r.coords} /></div></td>
                <td>{r.you ? <span className="roid-count">–</span> : <Relacoes sameGalaxy={r.sameGalaxy} ally={r.ally} iAttack={r.iAttack} attacksMe={r.attacksMe} attacksMyGalaxy={r.attacksMyGalaxy} attacksAlly={r.attacksAlly} />}</td>
                <td>{fmt(r.score)}</td>
                <td className="roid-count">{fmt(r.roids)}</td>
                <td className="rank-num roid-count">{geral}º</td>
                <td>
                  {r.you ? <span className="roid-count">—</span>
                    : r.inRange
                      ? <span style={{ color: "var(--good, #4bd47a)" }} title="No seu alcance — você pode atacar">🎯 no alcance</span>
                      : <span className="roid-count" title="Fora do alcance (aliado, sob proteção de novato, ou pontuação baixa demais)">🔒 fora</span>}
                </td>
              </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan={7} className="roid-count">Nenhum planeta nesse filtro.</td></tr>}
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
        <thead><tr><th className="rank-num">#</th><th>Galáxia</th><th style={thSort} onClick={() => clickSort("planets")}>Planetas{arrow("planets")}</th><th style={thSort} onClick={() => clickSort("score")}>Pontuação{arrow("score")}</th><th style={thSort} onClick={() => clickSort("roids")} title="total de roids da galáxia">Roids{arrow("roids")}</th></tr></thead>
        <tbody>
          {sorted.map((g, i) => (
            <tr key={g.galaxy}>
              <td className="rank-num">{i + 1}º</td>
              <td><b>{g.name ?? `Galáxia ${g.coord}`}</b> <span className="roid-count">(<CoordLink c={g.coord} />)</span></td>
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
      <div className="cost" style={{ marginBottom: 8, fontSize: 12 }}>Soma de cada setor (todas as galáxias dele). Clique no cabeçalho pra ordenar. 🗺️</div>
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
