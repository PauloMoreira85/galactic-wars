import { useEffect, useState, lazy, Suspense } from "react";
import { api, REFRESH_MS, type PlanetView } from "../api";
import { CoordLink } from "../components/CoordLink";
import { IntelReport } from "../components/IntelReport";
import { UniverseMap } from "../components/UniverseMap";
import type { Planet3D, Fleet3D } from "../components/GalaxyMap3D";

// Mapa 3D da galáxia (setor → sistema → planeta) — chunk pesado, lazy.
const UniverseMap3D = lazy(() => import("../components/UniverseMap3D"));

// Converte os slots de um sistema (api.galaxy) nos planetas/frotas do mapa 3D.
function slotsToPlanets3D(d: Awaited<ReturnType<typeof api.galaxy>>, myCoords: string, sameGalaxy: boolean, myAllianceTag: string | null, canAttack: (sl: any) => boolean): Planet3D[] {
  return d.slots.filter((sl) => sl.occupied).map((sl) => {
    const coord = `${d.galaxy}:${d.system}:${sl.slot}`;
    let status: Planet3D["status"] = "neutral";
    if (coord === myCoords) status = "self";
    else if (sameGalaxy || (myAllianceTag && sl.allianceTag === myAllianceTag)) status = "ally";
    else if (canAttack(sl)) status = "enemy";
    return {
      slot: sl.slot, name: sl.name ?? "", commander: sl.commander ?? "",
      roids: sl.roids ?? 0, score: sl.score ?? 0,
      status, coord, online: sl.online === true, skin: sl.skin ?? "terra",
    };
  });
}

function fmt(n: number) {
  return n.toLocaleString("pt-BR");
}
// Número curto pro celular: 2.548.766 -> "2,5M", 204 -> "204".
function fmtShort(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(".", ",") + "M";
  if (n >= 10_000) return Math.round(n / 1000) + "k";
  return n.toLocaleString("pt-BR");
}

// Cores dos cargos de governo (igual ao original): CG amarelo, MG vermelho, ME azul, MD laranja.
const ROLE_COLOR: Record<string, string> = { cg: "#ffd23f", mg: "#ff5050", me: "#3aa0ff", md: "#ff9a2b" };
const ROLE_TAG: Record<string, string> = { cg: "(CG)", mg: "(MG)", me: "(ME)", md: "(MD)" };
const ROLE_LABEL: Record<string, string> = { cg: "Comandante da Galáxia", mg: "Ministro da Guerra", me: "Ministro da Economia", md: "Ministro da Diplomacia" };

export function Galaxy({ view, onChanged, onMessage, gotoCoords }: { view: PlanetView; onChanged: () => void; onMessage?: (coords: string) => void; gotoCoords?: string }) {
  // Coordenadas do proprio planeta como ponto de partida da navegacao.
  const [g, s] = view.planet.coords.split(":").map(Number);
  const [galaxy, setGalaxy] = useState(g || 1);
  const [system, setSystem] = useState(s || 1);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.galaxy>> | null>(null);
  const [fleets, setFleets] = useState<Awaited<ReturnType<typeof api.fleets>>["fleets"]>([]);
  const [target, setTarget] = useState<{ slot: number; name: string } | null>(null);
  const [mission, setMission] = useState<"attack" | "transport">("attack");
  const [penalty, setPenalty] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [spy, setSpy] = useState<any | null>(null);
  const [atkTicks, setAtkTicks] = useState(3);
  const [fake, setFake] = useState(false);
  // Última espionagem (hash) de cada alvo que eu já espionei, por coordenada.
  const [spyByCoord, setSpyByCoord] = useState<Record<string, string>>({});

  // Frotas prontas na base (carregadas) que podem ser enviadas.
  const idleFleets = fleets.filter((f) => f.idle && f.totalShips > 0);

  // gal/sys opcionais: ao navegar por gotoCoords, o state ainda tem o valor antigo
  // no mesmo ciclo, então passamos a coord nova direto pra carregar o sistema certo.
  async function loadSystem(gal: number = galaxy, sys: number = system) {
    setError("");
    try {
      setData(await api.galaxy(gal, sys));
    } catch (e: any) {
      setError(e.message ?? "Falha");
    }
  }
  async function loadFleets() {
    try {
      setFleets((await api.fleets()).fleets);
    } catch {}
  }

  // gotoCoords = "setor:paralelo:slot#ts" (link do ranking/tráfego) → pula pra essa
  // galáxia. Vazio (aberto pelo menu) → volta pra galáxia do próprio jogador.
  // O #ts garante re-navegar mesmo clicando na mesma coord.
  useEffect(() => {
    if (!gotoCoords) { setGalaxy(g || 1); setSystem(s || 1); return; }
    const [gg, ss] = gotoCoords.split("#")[0].split(":").map(Number);
    if (gotoCoords.includes("#3d#")) setGview("3d");
    // Aceita qualquer coord numérica (inclusive galáxias privadas/exílio com número
    // alto); o backend valida. O teto fixo 1..10/1..6 travava o pulo pra essas coords,
    // deixando na galáxia antiga ("não carrega a galáxia selecionada"). Só ignora NaN.
    const ng = Number.isFinite(gg) && gg >= 1 ? gg : galaxy;
    const ns = Number.isFinite(ss) && ss >= 1 ? ss : system;
    if (ng !== galaxy) setGalaxy(ng);
    if (ns !== system) setSystem(ns);
    // Força recarregar MESMO quando gg/ss são iguais aos atuais (effect de [galaxy,system]
    // não dispara nesse caso): sem isso, clicar numa coord do sistema já aberto não recarrega.
    // Passa a coord nova direto (o state só atualiza no próximo ciclo).
    loadSystem(ng, ns);
    loadTraffic(ng, ns);
  }, [gotoCoords]);

  useEffect(() => {
    loadSystem();
    // Atualiza sozinho o sistema visualizado (slots/pontuação/online) a cada 8s.
    const t = setInterval(loadSystem, REFRESH_MS);
    return () => clearInterval(t);
  }, [galaxy, system]);
  useEffect(() => {
    loadFleets();
    const t = setInterval(loadFleets, REFRESH_MS);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { api.markSeen("galaxy"); }, []); // missão tutorial
  // Visão: universo (grade toda) · vizinhanca (+2t) · mapa (radar da galáxia) · lista.
  const [gview, setGview] = useState<"universe" | "vizinhanca" | "map" | "3d" | "list">(() => { try { return (localStorage.getItem("gw_galaxy_view") as any) || "map"; } catch { return "map"; } });
  function setGalaxyView(v: "universe" | "vizinhanca" | "map" | "3d" | "list") { setGview(v); try { localStorage.setItem("gw_galaxy_view", v); } catch {} }
  const [mapSel, setMapSel] = useState<number | null>(null); // planeta selecionado no mapa
  // Dados do universo (grade de galáxias) — carregado quando entra na visão universo.
  const [universe, setUniverse] = useState<Awaited<ReturnType<typeof api.universe>> | null>(null);
  useEffect(() => { if ((gview === "universe" || gview === "vizinhanca" || gview === "3d") && !universe) api.universe().then(setUniverse).catch(() => {}); }, [gview, universe]);
  // Tráfego entrante (frotas a caminho do setor) — pras linhas do mapa tático.
  const [traffic, setTraffic] = useState<Awaited<ReturnType<typeof api.trafficAt>>["fleets"]>([]);
  async function loadTraffic(gal: number = galaxy, sys: number = system) { try { setTraffic((await api.trafficAt(gal, sys)).fleets); } catch {} }
  // Recarrega o tráfego da galáxia VISUALIZADA (muda ao navegar entre galáxias).
  useEffect(() => { loadTraffic(); const t = setInterval(loadTraffic, REFRESH_MS); return () => clearInterval(t); }, [galaxy, system]);
  // Convites de galáxia privada pendentes (mostra banner no topo pra aceitar/recusar).
  const [gInvites, setGInvites] = useState<{ galaxy: number; name: string }[]>([]);
  async function loadInvites() { try { setGInvites((await api.privateView()).invites ?? []); } catch {} }
  useEffect(() => { loadInvites(); }, []);
  // Mapeia a espionagem mais recente que EU tenho de cada coordenada (pra "Simular").
  useEffect(() => {
    api.spyReports().then((d) => {
      const map: Record<string, string> = {};
      for (const r of d.reports) if (!map[r.targetCoords]) map[r.targetCoords] = r.hash; // reports vêm do mais novo
      setSpyByCoord(map);
    }).catch(() => {});
  }, []);

  // Abre a Calculadora (aba nova) com a defesa já carregada da espionagem do alvo.
  function simulate(coords: string) {
    const hash = spyByCoord[coords];
    try { localStorage.setItem("gw_calc_preset", JSON.stringify({ defHash: hash ?? "", at: Date.now() })); } catch {}
    window.open("/ferramentas?tool=calculadora", "_blank", "noopener");
  }

  // Mesma galáxia (= mesmo setor E paralelo) = aliados: só transporte (não pode atacar).
  const myGalaxy = g || 1;
  const mySystem = s || 1;
  const sameGalaxy = galaxy === myGalaxy && system === mySystem;

  async function pickTarget(slot: number, name: string) {
    setTarget({ slot, name });
    setError("");
    setMission(sameGalaxy ? "transport" : "attack");
    try {
      setPenalty((await api.travel(galaxy, system, slot)).penalty);
    } catch {
      setPenalty(null);
    }
  }

  async function dispatch(fleetId: string) {
    if (!target) return;
    setBusy(true);
    setError("");
    try {
      await api.dispatchFleet(fleetId, { galaxy, system, slot: target.slot, mission, ticks: atkTicks, fake });
      setTarget(null);
      await loadFleets();
      onChanged();
    } catch (e: any) {
      setError(e.message ?? "Falha ao enviar");
    } finally {
      setBusy(false);
    }
  }


  async function doSpy(slot: number, agent: "P" | "M" | "T" | "D") {
    setError(""); setSpy(null);
    try {
      const r = await api.spy(galaxy, system, slot, agent);
      if (r.failed || !r.intel) setError(r.error ?? "Espionagem falhou");
      else setSpy({ ...r.intel, _hash: r.hash });
    } catch (e: any) { setError(e.message ?? "Falha"); }
    // Rola até o resultado/erro (aparece abaixo da tabela) pra ficar visível.
    setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }), 120);
  }

  const myCoords = view.planet.coords;
  function idle(ms?: number) {
    if (ms == null) return "";
    const m = Math.floor(ms / 60000);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
  }
  const agentsIHave = data?.agents ?? { P: false, M: false, T: false, D: false };

  // Minha tag de aliança (pra marcar aliados de aliança em outras galáxias).
  const myAllianceTag = data?.slots?.find((x: any) => `${galaxy}:${system}:${x.slot}` === myCoords)?.allianceTag ?? null;

  // Alcance de ataque: 🟢 pode atacar / 🔴 não pode (mesma galáxia, aliança, proteção ou fora de range).
  const myScore = view.planet.score;
  function attackRange(sl: any): { ok: boolean; why: string } | null {
    if (`${galaxy}:${system}:${sl.slot}` === myCoords) return null; // é você
    if (sameGalaxy) return { ok: false, why: "Mesmo sistema (aliado) — só defesa" };
    if (myAllianceTag && sl.allianceTag === myAllianceTag) return { ok: false, why: `Mesma aliança [${myAllianceTag}] — aliados não se atacam` };
    if (sl.protected) return { ok: false, why: "Sob proteção de novato" };
    if ((view.game?.tickNumber ?? 0) < 72) return { ok: false, why: "Proteção inicial do jogo (tick < 72)" };
    if (myScore > 0 && (sl.score ?? 0) < (myScore * 50) / 100) return { ok: false, why: "Fora de alcance (alvo < 50% da sua pontuação)" };
    return { ok: true, why: "No alcance — você pode atacar" };
  }

  return (
    <div className="gw-galaxy-orbital">
      {gInvites.map((inv) => (
        <div className="panel" key={inv.galaxy} style={{ borderColor: "var(--accent)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div>🔒 Convite para o sistema privado <b>"{inv.name}"</b> — quer entrar?</div>
            <div style={{ display: "flex", gap: 8 }}>
              <button disabled={busy} onClick={async () => { setBusy(true); try { await api.privateJoin(inv.galaxy); await loadInvites(); onChanged(); } finally { setBusy(false); } }}>aceitar e mudar pra lá</button>
              <button className="link" disabled={busy} style={{ color: "var(--danger)" }} onClick={async () => { setBusy(true); try { await api.privateDecline(inv.galaxy); await loadInvites(); } finally { setBusy(false); } }}>recusar</button>
            </div>
          </div>
        </div>
      ))}
      <div className="panel">
        {/* Cabeçalho do sistema: nome e navegação CENTRALIZADOS (como o GW original) */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div style={{ textAlign: "center" }}>
            <h2 style={{ marginBottom: 2 }}>
              ⭐ Sistema {galaxy}:{system}{data?.name && ` · ${data.name}`}
            </h2>
            <div className="roid-count">
              Setor {galaxy} · Paralelo {system}
              {galaxy > 5 && <span> · 🔒 Sistema privado · entrada por convite</span>}
              {" · "}Pontuação: <b style={{ color: "var(--text)" }}>{fmt(data?.score ?? 0)}</b> · Rank: <b style={{ color: "var(--text)" }}>{data?.rank ?? "—"}º</b>
              {data?.morale != null && <> · Moral: <b style={{ color: "var(--text)" }}>{data.morale}</b></>}
            </div>
          </div>
          <div className="galnav">
            <button className="galnav-vert" title="Setor +1" onClick={() => setGalaxy((v) => Math.min(10, v + 1))}>∧</button>
            <div className="galnav-coords">
              <input type="number" min={1} max={10} value={galaxy} title="Setor" onChange={(e) => setGalaxy(Math.max(1, Math.min(10, Number(e.target.value))))} />
              <input type="number" min={1} max={6} value={system} title="Paralelo (1-6)" onChange={(e) => setSystem(Math.max(1, Math.min(6, Number(e.target.value))))} />
            </div>
            <div className="galnav-row">
              <button title="Paralelo anterior" onClick={() => setSystem((v) => Math.max(1, v - 1))}>‹</button>
              <button className="galnav-go" onClick={() => loadSystem()}>Visualizar</button>
              <button title="Próximo paralelo" onClick={() => setSystem((v) => Math.min(6, v + 1))}>›</button>
            </div>
            <button className="galnav-vert" title="Setor -1" onClick={() => setGalaxy((v) => Math.max(1, v - 1))}>∨</button>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, margin: "8px 0" }}>
          <div className="roid-count">Seu planeta {myCoords} · setor {myGalaxy} · paralelo {mySystem} · slot {myCoords.split(":")[2]} · agentes que você tem: {(["P","M","T","D"] as const).filter(a=>agentsIHave[a]).join(" ") || "nenhum"}</div>
          <div className="auth-tabs" style={{ margin: 0 }}>
            <button className={gview === "universe" ? "active" : ""} onClick={() => setGalaxyView("universe")}>🌌 Galáxia</button>
            <button className={gview === "vizinhanca" ? "active" : ""} onClick={() => setGalaxyView("vizinhanca")}>🧭 Vizinhança</button>
            <button className={gview === "map" ? "active" : ""} onClick={() => setGalaxyView("map")}>🗺️ Sistema</button>
            <button className={gview === "3d" ? "active" : ""} onClick={() => setGalaxyView("3d")}>🪐 3D</button>
            <button className={gview === "list" ? "active" : ""} onClick={() => setGalaxyView("list")}>📋 Lista</button>
          </div>
        </div>

        {gview === "vizinhanca" && (
          <div>
            <div className="gmap-legend" style={{ marginBottom: 8 }}>
              <span>🧭 Suas rotas rápidas (<b>+2t</b>): mesmo <b>setor</b> (S{myGalaxy}) ou mesmo <b>paralelo</b> (P{mySystem}).</span>
              <span><i className="dot" style={{ background: "#4ea8ff" }} />você</span>
              <span><i className="dot" style={{ background: "#38d6a0" }} />tem aliado</span>
              <span><i className="dot" style={{ background: "#cfe3f5" }} />ocupado</span>
            </div>
            {!universe ? <div className="roid-count">Carregando…</div> : (
              <div className="universe-map-wrap">
                <UniverseMap data={universe} mySetor={myGalaxy} mySystem={mySystem} mode="vizinhanca"
                  onOpen={(s, p) => { setGalaxy(s); setSystem(p); setGalaxyView("map"); }} />
              </div>
            )}
          </div>
        )}

        {gview === "universe" && (
          <div>
            <div className="gmap-legend" style={{ marginBottom: 8 }}>
              <span><i className="dot" style={{ background: "#4ea8ff" }} />você</span>
              <span><i className="dot" style={{ background: "#38d6a0" }} />tem aliado</span>
              <span><i className="dot" style={{ background: "#cfe3f5" }} />ocupado</span>
              <span>· distância no TEC: <b>+0</b> seu sistema · <b>+2</b> seu setor/paralelo (faixa verde) · <b>+4</b> cruzado</span>
            </div>
            {!universe ? <div className="roid-count">Carregando a galáxia…</div> : (
              <div className="universe-map-wrap">
                <UniverseMap data={universe} mySetor={myGalaxy} mySystem={mySystem} mode="full"
                  onOpen={(s, p) => { setGalaxy(s); setSystem(p); setGalaxyView("map"); }} />
              </div>
            )}
            <div className="roid-count" style={{ marginTop: 8, fontSize: 11 }}>
              Clique em uma estrela para abrir o sistema. Destinos no mesmo setor ou paralelo acrescentam 2 ticks ao TEC. Mudar os dois acrescenta 4 ticks.
            </div>
          </div>
        )}

        {gview === "map" && data && (() => {
          // ===== Radar de setor: planetas em círculo + linhas de tráfego =====
          const slots = data.slots;
          const N = slots.length;
          const W = 680, H = 520, cx = W / 2, cy = H / 2, R = 180; // raio do anel de planetas
          const pos = (i: number) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / N; return { x: cx + R * Math.cos(ang), y: cy + R * Math.sin(ang) }; };
          const slotPos: Record<number, { x: number; y: number }> = {};
          slots.forEach((sl, i) => { slotPos[sl.slot] = pos(i); });
          const kindOf = (sl: any) => {
            const coord = `${galaxy}:${system}:${sl.slot}`;
            if (coord === myCoords) return "self";
            if (sameGalaxy) return "ally-gal";
            if (myAllianceTag && sl.allianceTag === myAllianceTag) return "ally-tag";
            if (sl.protected) return "prot";
            return attackRange(sl)?.ok ? "enemy-ok" : "enemy-no";
          };
          const ORB: Record<string, string> = { self: "#4ea8ff", "ally-gal": "#38d6a0", "ally-tag": "#25d3ff", prot: "#8aa0b8", "enemy-ok": "#ff6a6a", "enemy-no": "#b87a7a" };
          // Frotas entrando num slot DESTE sistema (linhas): só as visíveis.
          const incoming = traffic.filter((f) => {
            const [g, s] = f.target.split(":").map(Number); return g === galaxy && s === system && f.ships > 0;
          });
          const [selSlot, setSel] = [mapSel, setMapSel];
          const selStd = slots.find((s) => s.slot === selSlot && s.occupied) ?? null;
          return (
            <div>
              <div className="gmap-legend">
                <span><i className="dot" style={{ background: "#4ea8ff" }} />você</span>
                <span><i className="dot" style={{ background: "#38d6a0" }} />aliado (sistema)</span>
                <span><i className="dot" style={{ background: "#25d3ff" }} />aliado (tag)</span>
                <span><i className="dot" style={{ background: "#ff6a6a" }} />alvo</span>
                <span><i className="dot" style={{ background: "#8aa0b8" }} />protegido</span>
                <span><i className="line atk" />ataque a caminho</span>
                <span><i className="line def" />defesa a caminho</span>
              </div>
              <div className="gmap-radar-wrap">
                <svg viewBox={`0 0 ${W} ${H}`} className="gmap-radar" preserveAspectRatio="xMidYMid meet">
                  <defs>
                    <clipPath id="planet-clip"><circle cx="0" cy="0" r="17" /></clipPath>
                    <clipPath id="roid-clip" clipPathUnits="objectBoundingBox"><circle cx="0.5" cy="0.5" r="0.5" /></clipPath>
                  </defs>
                  {/* anéis de radar */}
                  {[R, R * 0.62, R * 0.28].map((rr, k) => <circle key={k} cx={cx} cy={cy} r={rr} className="radar-ring" />)}
                  <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} className="radar-cross" />
                  <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} className="radar-cross" />
                  {/* linhas de tráfego: do planeta de ORIGEM (se neste setor) ou da borda (se vem de fora) até o alvo */}
                  {incoming.map((f, i) => {
                    const tslot = Number(f.target.split(":")[2]); const p = slotPos[tslot]; if (!p) return null;
                    const [og, os, oslot] = f.origin.split(":").map(Number);
                    // Se a frota saiu de um planeta DESTE setor, liga planeta→planeta;
                    // senão (veio de outro setor), entra pela borda do radar.
                    const originHere = og === galaxy && os === system && slotPos[oslot];
                    let ox: number, oy: number;
                    if (originHere) { ox = slotPos[oslot].x; oy = slotPos[oslot].y; }
                    else { const ang = Math.atan2(p.y - cy, p.x - cx); ox = cx + (R + 60) * Math.cos(ang + 0.5); oy = cy + (R + 60) * Math.sin(ang + 0.5); }
                    const cls = f.mission === "attack" ? "traffic atk" : "traffic def";
                    return <g key={i}>
                      <line x1={ox} y1={oy} x2={p.x} y2={p.y} className={cls} />
                      <circle r="3.5" className={`traffic-dot ${f.mission === "attack" ? "atk" : "def"}`}>
                        <animateMotion dur="2.2s" repeatCount="indefinite" path={`M ${ox} ${oy} L ${p.x} ${p.y}`} />
                      </circle>
                    </g>;
                  })}
                  {/* planetas */}
                  {slots.map((sl) => {
                    const p = slotPos[sl.slot];
                    if (!sl.occupied) return <g key={sl.slot}><circle cx={p.x} cy={p.y} r="13" className="planet-empty" /><text x={p.x} y={p.y + 4} className="planet-slot dim">{sl.slot}</text><text x={p.x} y={p.y + 30} className="planet-label dim">vazio</text></g>;
                    const k = kindOf(sl); const col = ORB[k];
                    const sel = sl.slot === selSlot;
                    return (
                      <g key={sl.slot} className="planet-node" onClick={() => setSel(sel ? null : sl.slot)} style={{ cursor: "pointer" }}>
                        {sel && <circle cx={p.x} cy={p.y} r="26" className="planet-sel" />}
                        {/* arte (skin) do planeta recortada em círculo; o anel colorido marca o tipo/cargo */}
                        <g transform={`translate(${p.x} ${p.y})`} style={{ filter: `drop-shadow(0 0 8px ${col})` }}>
                          <image href={`/art/planets/${sl.skin ?? "terra"}.jpg`} x={-17} y={-17} width={34} height={34} clipPath="url(#planet-clip)" preserveAspectRatio="xMidYMid slice" />
                          <circle cx={0} cy={0} r="17" fill="none" stroke={col} strokeWidth="2.5" />
                        </g>
                        {/* número do SLOT acima do planeta */}
                        <text x={p.x} y={p.y - 22} className="planet-slot">{sl.slot}</text>
                        {/* online: ponto verde no canto superior esquerdo do planeta */}
                        {sl.online === true && <circle cx={p.x - 13} cy={p.y - 13} r="4" className="planet-online" />}
                        {/* proteção: selo P no canto inferior direito (longe do slot) */}
                        {sl.protected && <g><circle cx={p.x + 15} cy={p.y + 15} r="8" className="planet-prot-bg" /><text x={p.x + 15} y={p.y + 19} className="planet-prot">P</text></g>}
                        {/* chip de rótulo: nome + comandante + roids + pontuação */}
                        <g transform={`translate(${p.x} ${p.y + 30})`}>
                          <rect x={-66} y={2} width={132} height={58} rx={8} className="planet-chip" />
                          <text x={0} y={18} className="planet-label"><tspan className="pl-name">{sl.name}</tspan></text>
                          <text x={0} y={32} className="planet-cmdr">{sl.commander}</text>
                          {/* roids (esquerda) */}
                          <image href="/art/roid.jpg" x={-56} y={39} width={11} height={11} clipPath="url(#roid-clip)" preserveAspectRatio="xMidYMid slice" />
                          <text x={-41} y={48} className="planet-roids">{fmt(sl.roids ?? 0)}</text>
                          {/* pontuação (direita) */}
                          <text x={56} y={48} className="planet-score">{fmt(sl.score ?? 0)} pts</text>
                        </g>
                      </g>
                    );
                  })}
                  {/* núcleo: sol do sistema (imagem) — blend screen apaga o fundo preto */}
                  <image href="/art/sol.jpg" x={cx - 46} y={cy - 46} width={92} height={92}
                    className="galaxy-sun" style={{ transformOrigin: `${cx}px ${cy}px` }} />
                  <text x={cx} y={cy + 58} className="planet-label dim">sistema {galaxy}:{system}</text>
                </svg>
              </div>
              {/* painel do planeta selecionado */}
              {selStd && (() => {
                const coord = `${galaxy}:${system}:${selStd.slot}`; const isSelf = coord === myCoords; const r = attackRange(selStd);
                return (
                  <div className="gmap-sel-panel">
                    <div>
                      <b style={{ fontSize: 15 }}>{selStd.name}</b> <span className="roid-count">[{selStd.raceTag ?? "?"}]{selStd.allianceTag ? ` {${selStd.allianceTag}}` : ""}</span>
                      <div className="roid-count">{selStd.commander}{selStd.role && <span style={{ color: ROLE_COLOR[selStd.role] }}> {ROLE_TAG[selStd.role]}</span>} · <CoordLink c={coord} /> · 💎{fmt(selStd.roids ?? 0)} · {fmt(selStd.score ?? 0)} pts · {selStd.rank}º</div>
                      {!isSelf && r && <div className="roid-count" style={{ color: r.ok ? "var(--carbonum)" : "var(--muted)" }}>{r.ok ? "🟢 " : "🔴 "}{r.why}</div>}
                    </div>
                    {!isSelf && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button onClick={() => pickTarget(selStd.slot, selStd.name!)}>🚀 frota</button>
                        <button onClick={() => onMessage?.(coord)}>✉ msg</button>
                        {(["P","M","T","D"] as const).map((a) => (
                          <button key={a} disabled={!agentsIHave[a]} title={agentsIHave[a] ? `Espionar (${a})` : `Sem agentes ${a}`} onClick={() => doSpy(selStd.slot, a)} style={{ opacity: agentsIHave[a] ? 1 : 0.3 }}>{a}</button>
                        ))}
                      </div>
                    )}
                    {isSelf && <span className="roid-count">seu planeta</span>}
                  </div>
                );
              })()}
            </div>
          );
        })()}

        {gview === "3d" && (
          <div>
            <div className="gmap-legend" style={{ marginBottom: 8 }}>
              <span><i className="dot" style={{ background: "#78beff" }} />seu sistema</span>
              <span><i className="dot" style={{ background: "#46dc96" }} />tem aliado</span>
              <span><i className="dot" style={{ background: "#b496ff" }} />neutro</span>
              <span>· role para ajustar o zoom · clique em uma estrela para abrir o sistema</span>
            </div>
            {!universe ? <div className="roid-count" style={{ padding: 24 }}>Carregando a galáxia…</div> : (
              <Suspense fallback={<div className="roid-count" style={{ padding: 24 }}>Carregando o mapa 3D…</div>}>
                <UniverseMap3D
                  initialCoord={gotoCoords?.includes("#3d#") ? gotoCoords.split("#")[0] : undefined}
                  fleets={fleets}
                  tick={view.game?.tickNumber}
                  galaxies={universe.galaxies}
                  myCoord={myCoords}
                  onOpenGalaxy={async (setor, paralelo) => {
                    const d = await api.galaxy(setor, paralelo);
                    const sg = setor === myGalaxy && paralelo === mySystem;
                    const myTag = d.slots.find((x: any) => `${setor}:${paralelo}:${x.slot}` === myCoords)?.allianceTag ?? null;
                    // alcance de ataque simplificado pro 3D (mesma regra da tela)
                    const canAtk = (sl: any) => {
                      if (`${setor}:${paralelo}:${sl.slot}` === myCoords) return false;
                      if (sg) return false;
                      if (myTag && sl.allianceTag === myTag) return false;
                      if (sl.protected) return false;
                      if ((view.game?.tickNumber ?? 0) < 72) return false;
                      if (myScore > 0 && (sl.score ?? 0) < (myScore * 50) / 100) return false;
                      return true;
                    };
                    const planets = slotsToPlanets3D(d, myCoords, sg, myTag, canAtk);
                    const home = planets.find(p => p.status === "self");
                    if (home) {
                      home.shipyard = view.tech.some(t => t.key === "estaleirosOrbitais" && t.level > 0);
                      home.producing = view.queue.some(q => q.kind === "ship");
                    }
                    const fleets: Fleet3D[] = (await api.trafficAt(setor, paralelo)).fleets
                      .filter((f) => f.ships > 0)
                      .map((f) => {
                        const [og, os, oslot] = f.origin.split(":").map(Number);
                        const toSlot = Number(f.target.split(":")[2]);
                        const fromSlot = (og === setor && os === paralelo) ? oslot : null;
                        return { fromSlot, toSlot, mission: f.mission === "attack" ? "attack" : "defense",
                          origin: f.origin, ticks: f.ticks, ships: f.ships, stationed: f.status === "engaged" || f.status === "garrison" } as Fleet3D;
                      });
                    return { planets, fleets, name: d.name ?? `${setor}:${paralelo}` };
                  }}
                />
              </Suspense>
            )}
          </div>
        )}

        {gview === "list" && (<>
        <div className="gal-list-retro gal-only-desktop">
          {/* Cabeçalho estilo original: "- Nome ⭐" + caixas Pontuação | Rank | Moral */}
          <div className="gal-head-retro">
            <div className="gh-title">- {data?.name ?? `Sistema ${galaxy}:${system}`} <span style={{ color: "#ffd23f" }}>⭐</span></div>
            <div className="gh-boxes">
              <div>Pontuação: <b>{fmt(data?.score ?? 0)}</b></div>
              <div>Rank: <b>{data?.rank ?? "—"}º</b></div>
              <div>Moral: <b>{data?.morale ?? "—"}</b></div>
            </div>
          </div>
        <table className="gal-list">
          <thead>
            <tr>
              <th>Slot</th><th><span className="gal-th-full">Stat.</span><span className="gal-th-short">St</span></th><th className="gal-col-opt">Ativ.</th><th>Líder</th><th className="gal-col-opt"></th><th>Planeta</th>
              <th>Roids</th><th><span className="gal-th-full">Pontuação</span><span className="gal-th-short">Pts</span></th><th>Rank</th>
              <th className="gal-col-opt" title="🟢 pode atacar · 🔴 não pode">Alcance</th><th><span className="gal-th-full">Agentes</span><span className="gal-th-short">Ag</span></th><th className="gal-hide-mobile"></th>
            </tr>
          </thead>
          <tbody>
            {data?.slots.map((sl) => {
              const isSelf = `${galaxy}:${system}:${sl.slot}` === myCoords;
              if (!sl.occupied) return (
                <tr key={sl.slot} className="gal-empty"><td className="rank-num">{sl.slot}</td><td colSpan={11} className="roid-count">— vazio —</td></tr>
              );
              // Cor da linha (como o original): você=azul, aliado da galáxia=verde, mesma
              // tag=ciano, no alcance (alvo)=vermelho, protegido/fora=neutro.
              const r = attackRange(sl);
              let rowColor: string | undefined;
              if (isSelf) rowColor = "#5cc8ff";
              else if (sameGalaxy) rowColor = "#4bd47a";
              else if (myAllianceTag && sl.allianceTag === myAllianceTag) rowColor = "#25d3ff";
              else if (r?.ok) rowColor = "#ff6a6a";
              // Nome do líder E do planeta na MESMA cor = a cor do CARGO na galáxia
              // (CG amarelo, ME azul, MG vermelho, MD laranja); sem cargo = branco.
              const roleColor = sl.role ? ROLE_COLOR[sl.role] : undefined;
              // Barra de atividade (verde = ativo agora → some conforme inatividade).
              const act = sl.idleMs == null ? null : Math.max(0, Math.min(1, 1 - sl.idleMs / (60 * 60 * 1000))); // 1h = vazio
              return (
                <tr key={sl.slot} className={isSelf ? "gal-me" : undefined}>
                  <td className="rank-num">{sl.slot}</td>
                  <td title={sl.online == null ? "visível só no seu sistema" : sl.online ? "online" : "offline"} style={{ fontWeight: 700 }}>
                    {sl.online == null ? "—" : sl.online ? "On" : "Off"}
                  </td>
                  <td className="gal-col-opt" title={sl.idleMs == null ? "" : `inativo há ${idle(sl.idleMs)}`}>
                    {act == null ? <span className="roid-count">—</span> : (
                      <span className="act-bar"><span className="act-fill" style={{ width: `${Math.round(act * 100)}%`, background: act > 0.5 ? "#4bd47a" : act > 0.2 ? "#ffd23f" : "#ff8a3c" }} /></span>
                    )}
                  </td>
                  <td>
                    <span style={{ fontWeight: 700, color: roleColor }}
                      title={sl.role ? ROLE_LABEL[sl.role] : undefined}>
                      {sl.commander}
                    </span>
                    {sl.role && <span className="roid-count gal-role-tag" style={{ color: roleColor }}> {ROLE_TAG[sl.role]}</span>}
                  </td>
                  <td className="gal-col-opt roid-count" style={{ textAlign: "center" }}>{sl.preposition ?? "de"}</td>
                  <td><div className="gal-planet-cell"><b style={{ color: roleColor }}>{sl.name}</b> <span className="roid-count">[{sl.raceTag ?? "?"}]</span>{sl.allianceTag && <span className="gal-atag" style={{ color: "var(--accent)" }}> {`{${sl.allianceTag}}`}</span>}{sl.protected && <span className="prot-badge" title="Proteção de novato — não pode ser atacado">P</span>}</div></td>
                  <td><span className="gal-score-full">{fmt(sl.roids ?? 0)}</span><span className="gal-score-short">{fmtShort(sl.roids ?? 0)}</span></td>
                  <td><span className="gal-score-full">{fmt(sl.score ?? 0)}</span><span className="gal-score-short">{fmtShort(sl.score ?? 0)}</span></td>
                  <td className="roid-count">{sl.rank}º</td>
                  <td className="gal-col-opt">{r == null ? <span className="roid-count">—</span> : <span title={r.why}>{r.ok ? "🟢" : "🔴"}</span>}</td>
                  <td className="gal-agents">
                    {isSelf ? <span className="roid-count">—</span> : (["P","M","T","D"] as const).map((a) => (
                      <button key={a} disabled={!agentsIHave[a]} title={agentsIHave[a] ? `Espionar com agente ${a}` : `Sem agentes ${a} treinados — treine na Inteligência`}
                        onClick={() => doSpy(sl.slot, a)} className="agent-link"
                        style={{ opacity: agentsIHave[a] ? 1 : 0.3 }}>{a.toLowerCase()}</button>
                    ))}
                  </td>
                  <td className="gal-hide-mobile">
                    {!isSelf && (
                      <span style={{ display: "inline-flex", gap: 6 }}>
                        <button onClick={() => pickTarget(sl.slot, sl.name!)}>frota</button>
                        <button title="Mensagem privada" onClick={() => onMessage?.(`${galaxy}:${system}:${sl.slot}`)}>✉</button>
                      </span>
                    )}
                    {isSelf && <span className="roid-count">você</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>

        {/* ===== Versão MOBILE da Lista (como era antes): tabela simples, botões de
             agente delimitados. Some no desktop; a retrô acima some no mobile. ===== */}
        <div className="gal-only-mobile" style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr><th>Slot</th><th>St</th><th>Ativ</th><th>Líder</th><th>Planeta</th><th>Roids</th><th>Pontuação</th><th>Rank</th><th title="🟢 pode atacar · 🔴 não pode">Alcance</th><th>Agentes</th><th></th></tr>
          </thead>
          <tbody>
            {data?.slots.map((sl) => {
              const isSelf = `${galaxy}:${system}:${sl.slot}` === myCoords;
              if (!sl.occupied) return (
                <tr key={sl.slot} style={{ opacity: 0.35 }}><td className="rank-num">{sl.slot}</td><td colSpan={10} className="roid-count">— vazio —</td></tr>
              );
              return (
                <tr key={sl.slot} style={isSelf ? { background: "rgba(79,124,255,0.12)" } : undefined}>
                  <td className="rank-num">{sl.slot}</td>
                  <td title={sl.online == null ? "visível só no seu sistema" : sl.online ? "online" : "offline"}>{sl.online == null ? "—" : sl.online ? "🟢" : "⚫"}</td>
                  <td className="roid-count">{sl.idleMs == null ? "—" : idle(sl.idleMs)}</td>
                  <td>
                    <span style={{ fontWeight: 700, color: sl.role ? ROLE_COLOR[sl.role] : undefined }}
                      title={sl.role ? ROLE_LABEL[sl.role] : undefined}>
                      {sl.commander}
                    </span>
                    {sl.role && <span className="roid-count" style={{ color: ROLE_COLOR[sl.role] }}> {ROLE_TAG[sl.role]}</span>}
                  </td>
                  <td><span className="roid-count">{sl.preposition ?? "de"} </span><b style={{ color: sl.role ? ROLE_COLOR[sl.role] : undefined }}>{sl.name}</b> <span className="roid-count">[{sl.raceTag ?? "?"}]</span>{sl.allianceTag && <span style={{ color: "var(--accent)" }}> {`{${sl.allianceTag}}`}</span>}{sl.protected && <span className="prot-badge" title="Proteção de novato — não pode ser atacado">P</span>}</td>
                  <td>{fmt(sl.roids ?? 0)}</td>
                  <td>{fmt(sl.score ?? 0)}</td>
                  <td className="roid-count">{sl.rank}º</td>
                  <td>{(() => { const r = attackRange(sl); return r == null ? <span className="roid-count">—</span> : <span title={r.why}>{r.ok ? "🟢" : "🔴"}</span>; })()}</td>
                  <td>
                    {isSelf ? <span className="roid-count">—</span> : (["P","M","T","D"] as const).map((a) => (
                      <button key={a} disabled={!agentsIHave[a]} title={agentsIHave[a] ? `Espionar com agente ${a}` : `Sem agentes ${a} treinados — treine na Inteligência`}
                        onClick={() => doSpy(sl.slot, a)}
                        style={{ padding: "1px 6px", marginRight: 2, fontSize: 12, opacity: agentsIHave[a] ? 1 : 0.3 }}>{a}</button>
                    ))}
                  </td>
                  <td>
                    {!isSelf && (
                      <span style={{ display: "inline-flex", gap: 6 }}>
                        <button onClick={() => pickTarget(sl.slot, sl.name!)}>frota</button>
                        <button title="Mensagem privada" onClick={() => onMessage?.(`${galaxy}:${system}:${sl.slot}`)}>✉</button>
                      </span>
                    )}
                    {isSelf && <span className="roid-count">você</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        </>)}
        {/* Bandeira da galáxia — embaixo da lista, como no GW original. */}
        {data?.flag && (
          <div style={{ textAlign: "center", marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <div className="roid-count" style={{ marginBottom: 6 }}>Bandeira da Galáxia</div>
            <img src={data.flag} alt="Bandeira da Galáxia" style={{ maxWidth: "100%", maxHeight: 220, borderRadius: 8, border: "1px solid var(--border)" }} />
          </div>
        )}
      </div>

      {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}

      {spy && (
        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <h2>🛰️ Espionagem [{spy.agent}] — {spy.name} (<CoordLink c={spy.coords} />)</h2>
            <button className="link" onClick={() => setSpy(null)}>fechar</button>
          </div>
          {spy._hash && (
            <div className="cost" style={{ margin: "6px 0" }}>
              📋 Código pra compartilhar: <b style={{ color: "var(--accent)", letterSpacing: 1 }}>{spy._hash}</b>{" "}
              <button className="link" onClick={() => navigator.clipboard?.writeText(spy._hash)}>copiar</button>
              <div className="roid-count">Outros jogadores abrem em Ferramentas → Visualizar Espionagem.</div>
            </div>
          )}
          <IntelReport intel={spy} />
        </div>
      )}

      {target && (
        <div className="panel">
          <h2>Enviar frota → {galaxy}:{system}:{target.slot} ({target.name})</h2>
          <div className="cost" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span>Distância: <b>+{penalty ?? "?"}</b> tick(s)</span>
            <span>· missão:</span>
            <select
              value={fake ? `${mission}_fake` : mission}
              onChange={(e) => {
                const v = e.target.value;
                const f = v.endsWith("_fake");
                const m = v.replace("_fake", "") as "attack" | "transport";
                setFake(f); setMission(m);
                // ataque: máx 3 ticks · defesa: máx 6. Ajusta se passou do teto.
                setAtkTicks((t) => Math.min(t, m === "transport" ? 6 : 3));
              }}
              disabled={sameGalaxy}
              title="Falso = a frota vai até a órbita e volta SEM engajar (finta, pra enganar o inimigo)"
              style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "4px 8px" }}
            >
              {!sameGalaxy && <option value="attack">⚔️ Atacar</option>}
              <option value="transport">🛡️ Defender</option>
              {!sameGalaxy && <option value="attack_fake">🎭 Ataque falso</option>}
              <option value="transport_fake">🎭 Defesa falsa</option>
            </select>
            {!fake && (
              <>
                <span>· {mission === "attack" ? "atacar" : "defender"} por:</span>
                <select value={atkTicks} onChange={(e) => setAtkTicks(Number(e.target.value))}
                  style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "4px 8px" }}>
                  {Array.from({ length: mission === "transport" ? 6 : 3 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n} tick{n > 1 ? "s" : ""}</option>
                  ))}
                </select>
              </>
            )}
          </div>
          {sameGalaxy && (
            <div className="cost" style={{ color: "var(--carbonum)" }}>
              🤝 Planetas do seu sistema ({myGalaxy}:{mySystem}) são aliados — só é possível <b>defender</b>. Para atacar, selecione outro sistema.
            </div>
          )}
          <div className="cost" style={{ margin: "8px 0" }}>Escolha uma frota pronta na base para enviar:</div>
          {idleFleets.length === 0 ? (
            <div className="roid-count">Nenhuma frota carregada. Vá em <b>Frotas</b>, crie/carregue uma e volte aqui.</div>
          ) : idleFleets.map((f) => {
            const eta = (penalty ?? 0) + f.travel.galaxia;
            const noFuel = f.travel.fuel > view.planet.resources.plutonium;
            return (
              <div className="roid-row" key={f.id}>
                <div className="roid-label"><div>
                  <div><b>{f.name}</b> <span className="roid-count">{fmt(f.totalShips)} naves</span></div>
                  <div className="roid-count">chega em {eta}t · ⛽ {fmt(f.travel.fuel)} plutonium{noFuel ? " (insuficiente)" : ""}</div>
                </div></div>
                <button disabled={busy || noFuel} onClick={() => dispatch(f.id)}>{busy ? "..." : "🚀 enviar"}</button>
              </div>
            );
          })}
          {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
          <div style={{ marginTop: 12, display: "flex", gap: 14, alignItems: "center" }}>
            <button className="link" onClick={() => setTarget(null)}>cancelar</button>
            {!sameGalaxy && (() => {
              const coords = `${galaxy}:${system}:${target.slot}`;
              const hasSpy = !!spyByCoord[coords];
              return (
                <button className="link" title={hasSpy ? "Abre a Calculadora com a frota espionada deste alvo já na defesa" : "Abre a Calculadora (você ainda não espionou este alvo — monte a defesa à mão)"}
                  onClick={() => simulate(coords)}>
                  🎯 Simular combate {hasSpy ? "(alvo espionado ✓)" : "(sem espionagem)"}
                </button>
              );
            })()}
          </div>
        </div>
      )}

    </div>
  );
}
