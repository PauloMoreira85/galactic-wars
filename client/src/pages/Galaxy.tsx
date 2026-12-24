import { useClassicMode, useGalaxyList } from "./DisplaySettings";
import { systemFlights } from "../components/liveRoutes";
import { MemberCrest } from "../components/MemberCrest";
import "./cargos.css";
import { GalaxyGuide, type GuideActions } from "./MissionGuide";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { api, REFRESH_MS, type PlanetView } from "../api";
import { CoordLink } from "../components/CoordLink";
import { IntelReport } from "../components/IntelReport";
import { MapGuard, setLightMaps } from "../components/MapGuard";

import type { Planet3D } from "../components/GalaxyMap3D";
import type { ChartMemory } from "../components/ChartCamera";

import { AttackLimit, RangeLabel, targetStatus, type Standings } from "../components/AttackRange";
import "./galaxy.css";
const GalaxyMap3D=lazy(()=>import("../components/GalaxyMap3D"));
const UniverseMap3D=lazy(()=>import("../components/UniverseMap3D"));
const SoftwareSector=lazy(()=>import("../components/SoftwareMaps").then(m=>({default:m.SoftwareSector})));
const SoftwareGalaxy=lazy(()=>import("../components/SoftwareMaps").then(m=>({default:m.SoftwareGalaxy})));
const views = [["universe", "Galáxia 3D"], ["3d", "Sistema 3D"], ["list", "Sistema"]] as const;
type GalaxyView = typeof views[number][0];

// Converte os slots de um sistema (api.galaxy) nos planetas/frotas do mapa 3D.
function slotsToPlanets3D(d: Awaited<ReturnType<typeof api.galaxy>>, myCoords: string, sameGalaxy: boolean, standings?: Standings): Planet3D[] {
  return d.slots.filter((sl) => sl.occupied).map((sl) => {
    const coord = `${d.galaxy}:${d.system}:${sl.slot}`;
    let status: Planet3D["status"] = "neutral";
    if (coord === myCoords) status = "self";
    else if (sameGalaxy || sl.allianceTag) status = "ally";
    else if (targetStatus(standings, coord)?.inRange) status = "enemy";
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

const ROLE_TAG: Record<string, string> = { cg: "(CG)", mg: "(MG)", me: "(ME)", md: "(MD)" };
const ROLE_LABEL: Record<string, string> = { cg: "Comandante Geral", mg: "Ministro da Guerra", me: "Ministro da Economia", md: "Ministro da Diplomacia" };

function ClassicCoordinates({sector, parallel, max, visit}: {
  sector: number; parallel: number; max: number; visit: (g: number, s: number)=>void
}) {
  return <section className="gw16-panel gw16-coords">
    <h1 className="gw16-title">Visualizar Galáxia</h1>
    <form key={sector+":"+parallel} onSubmit={event=>{
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      visit(Number(values.get("sector")),Number(values.get("parallel")));
    }}>
      <div>
        <input aria-label="Setor" title="Setor" type="number" name="sector" defaultValue={sector} min={1} max={max} required/>
        <input aria-label="Paralelo" title="Paralelo" type="number" name="parallel" defaultValue={parallel} min={1} max={6} required/>
        <button type="button" aria-label="Próximo setor" disabled={sector>=max} onClick={()=>visit(sector+1,parallel)}>∧</button>
        <button type="button" aria-label="Setor anterior" disabled={sector<=1} onClick={()=>visit(sector-1,parallel)}>∨</button>
      </div>
      <button type="button" aria-label="Primeiro paralelo" disabled={parallel===1} onClick={()=>visit(sector,1)}>«</button>
      <button type="button" aria-label="Paralelo anterior" disabled={parallel===1} onClick={()=>visit(sector,parallel-1)}>‹</button>
      <button type="submit">Visualizar</button>
      <button type="button" aria-label="Próximo paralelo" disabled={parallel>=6} onClick={()=>visit(sector,parallel+1)}>›</button>
      <button type="button" aria-label="Último paralelo" disabled={parallel>=6} onClick={()=>visit(sector,6)}>»</button>
    </form>
  </section>;
}

export function Galaxy({ view, onChanged, onMessage, gotoCoords, guide, standings }: { view: PlanetView; standings?: Standings; onChanged: () => void; onMessage?: (coords: string, defense?:boolean) => void; gotoCoords?: string; guide?: GuideActions }) {
  // Coordenadas do proprio planeta como ponto de partida da navegacao.
  const [g, s] = view.planet.coords.split(":").map(Number);
  const [initialSector,initialParallel] = (gotoCoords ?? "").split("#")[0].split(":").map(Number);
  const [galaxy, setGalaxy] = useState(Number.isInteger(initialSector) && initialSector>0 ? initialSector : g || 1);
  const [system, setSystem] = useState(Number.isInteger(initialParallel) && initialParallel>0 ? initialParallel : s || 1);
  const lastJump = useRef(gotoCoords);
  const [snapshot, setData] = useState<Awaited<ReturnType<typeof api.galaxy>> | null>(null);
  const data = snapshot?.galaxy === galaxy && snapshot.system === system ? snapshot : null;
  const request = useRef(0);
  const [fleets, setFleets] = useState<Awaited<ReturnType<typeof api.fleets>>["fleets"]>([]);
  const [selection, setTarget] = useState<{ galaxy: number; system: number; slot: number; name: string } | null>(null);
  // Não mostre nem permita enviar à mesma posição de outro sistema antes do efeito de limpeza.
  const target = selection?.galaxy===galaxy && selection.system===system ? selection : null;
  const [mission, setMission] = useState<"attack" | "transport">("attack");
  const [penalty, setPenalty] = useState<0 | 2 | 4 | null>(null);
  const travelRequest = useRef(0);
  const dispatchPanel = useRef<HTMLDivElement>(null);
  const [travelFailed,setTravelFailed] = useState(false);
  function clearTarget() {
    travelRequest.current++;
    setTarget(null);
  }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [spy, setSpy] = useState<any | null>(null);
  const [atkTicks, setAtkTicks] = useState(3);
  const [fake, setFake] = useState(false);
  // Última espionagem (hash) de cada alvo que eu já espionei, por coordenada.
  const [spyByCoord, setSpyByCoord] = useState<Record<string, string>>({});

  // Frotas prontas na base (carregadas) que podem ser enviadas.
  const idleFleets = fleets.filter((f) => f.idle && f.totalShips > 0);

  async function loadSystem() {
    const id = ++request.current;
    setError("");
    try {
      const result = await api.galaxy(galaxy, system);
      if (id === request.current) setData(result);
    } catch (e: any) {
      if (id === request.current) setError(e.message ?? "Falha");
    }
  }
  async function loadFleets() {
    try {
      setFleets((await api.fleets()).fleets);
    } catch {}
  }

  const classic = useClassicMode();
  const listFirst = useGalaxyList();
  // Decide antes da primeira renderização para não iniciar o mapa nem por um quadro.
  const entry:GalaxyView=gotoCoords?.includes("#3d#") ? "3d" :
    listFirst || gotoCoords ? "list" : "universe";
  // gotoCoords = "setor:paralelo:slot#ts" (link do ranking/tráfego) → pula pra essa
  // galáxia. Vazio (aberto pelo menu) → volta pra galáxia do próprio jogador.
  // O #ts garante re-navegar mesmo clicando na mesma coord.
  useEffect(() => {
    setGalaxyView(entry);
    if (!gotoCoords) { setFocus(undefined); setGalaxy(g || 1); setSystem(s || 1); return; }
    const [gg, ss] = gotoCoords.split("#")[0].split(":").map(Number);
    setFocus(gotoCoords.includes("#3d#") ? gotoCoords.split("#")[0] : undefined);
    // Aceita qualquer coord numérica (inclusive galáxias privadas/exílio com número
    // alto); o backend valida. O teto fixo 1..10/1..6 travava o pulo pra essas coords,
    // deixando na galáxia antiga ("não carrega a galáxia selecionada"). Só ignora NaN.
    const ng = Number.isFinite(gg) && gg >= 1 ? gg : galaxy;
    const ns = Number.isFinite(ss) && ss >= 1 ? ss : system;
    if (ng !== galaxy) setGalaxy(ng);
    if (ns !== system) setSystem(ns);
    if (lastJump.current !== gotoCoords && ng === galaxy && ns === system) void loadSystem();
    lastJump.current = gotoCoords;
  }, [gotoCoords,entry]);

  useEffect(() => {
    setData(null);
    clearTarget();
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
  const [focus, setFocus] = useState<string>();
  const [gview, setGalaxyView] = useState<GalaxyView>(entry);
  useEffect(()=>{
    if (classic && gview==="list" && target) {
      dispatchPanel.current?.focus({preventScroll:true});
      dispatchPanel.current?.scrollIntoView({block:"center"});
    }
  },[classic, gview, target]);
  const [mapError, setMapError] = useState(false);
  const [sectorAttempt, setSectorAttempt] = useState(0);
  const [mapAttempt, setMapAttempt] = useState(0);
  const chart=useRef<ChartMemory>({});
  const [universe, setUniverse] = useState<Awaited<ReturnType<typeof api.universe>> | null>(null);
  useEffect(() => {
    if (gview !== "universe") return;
    let active = true;
    setMapError(false);
    api.universe().then(result => { if (active) setUniverse(result); })
      .catch(() => { if (active) setMapError(true); });
    return () => { active = false; };
  }, [gview, view.game?.tickNumber, mapAttempt]);
  function retryMap() {
    setMapAttempt(n=>n+1);
  }
  function navigate(sector:number, parallel:number, coord?:string) {
    setGalaxy(sector);
    setSystem(parallel);
    setFocus(coord);
    setGalaxyView("3d");
  }
  const lightMap = universe && <>
    <SoftwareGalaxy memory={chart.current} galaxies={universe.galaxies} myCoord={view.planet.coords} fleets={fleets} onNavigate={navigate}/>
    <small role="status">Mapa leve ativo. </small>
    <button className="link" onClick={()=>{setLightMaps(false); setMapAttempt(n=>n+1);}}>Tentar WebGL</button>
  </>;

  const [traffic, setTraffic] = useState<Awaited<ReturnType<typeof api.trafficAt>>["fleets"]>([]);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    setTraffic([]);
    setStale(false);
    if (gview !== "3d") return;
    let active = true;
    async function refresh() {
      try {
        const result = await api.trafficAt(galaxy, system);
        if (active) { setTraffic(result.fleets); setStale(false); }
      } catch { if (active) setStale(true); }
    }
    void refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => { active = false; clearInterval(timer); };
  }, [galaxy, system, gview]);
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
    const preset = new URLSearchParams({ alvo: coords });
    if (hash) preset.set("scan",hash);
    window.open("/ferramentas?tool=calculadora#" + preset, "_blank", "noopener,noreferrer");
  }

  // Mesma galáxia (= mesmo setor E paralelo) = aliados: só transporte (não pode atacar).
  const myGalaxy = g || 1;
  const mySystem = s || 1;
  const sameGalaxy = galaxy === myGalaxy && system === mySystem;

  const selectedRange = target ? targetStatus(standings, [galaxy,system,target.slot].join(":")) : undefined;
  const attackBlocked = mission === "attack" && selectedRange?.inRange === false;

  function pickTarget(slot: number, name: string) {
    setTarget({ galaxy, system, slot, name });
    setError("");
    setMission(sameGalaxy ? "transport" : "attack");
    void loadTravel(slot);
  }

  async function loadTravel(slot: number) {
    const id = ++travelRequest.current;
    setPenalty(null);
    setTravelFailed(false);
    try {
      const travel = await api.travel(galaxy, system, slot);
      if (id === travelRequest.current) setPenalty(travel.penalty);
    } catch {
      if (id === travelRequest.current) setTravelFailed(true);
    }
  }

  async function dispatch(fleetId: string) {
    if (!target || attackBlocked) return;
    setBusy(true);
    setError("");
    try {
      await api.dispatchFleet(fleetId, { galaxy, system, slot: target.slot, mission, ticks: atkTicks, fake });
      clearTarget();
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
      {guide && <GalaxyGuide {...guide} mode={gview}/>}
      <div className="panel stellar-page" data-legacy-list={classic && gview==="list" || undefined}>
        <div className="stellar-toolbar">
          <div className="stellar-tabs" data-guide-action={!!guide} role="group" aria-label="Visualização da galáxia">
            {views.map(([id, label]) => (
              <button key={id} aria-pressed={gview === id} onClick={() => { setFocus(undefined); setGalaxyView(id); }}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  {id === "list" ? <path d="M3 6h3m3 0h12M3 12h3m3 0h12M3 18h3m3 0h12"/> :
                    id === "3d" ? <><circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="12" ry="3" transform="rotate(-28 12 12)"/></> :
                    <path d="M2 15C1 4 17 0 18 10c1 7-11 9-9 2 1-3 6-2 5 1M22 9c1 11-15 15-16 5"/>}
                </svg>{label}
              </button>
            ))}
          </div>
          <div className="stellar-home">
            <button onClick={() => { setGalaxy(myGalaxy); setSystem(mySystem); setFocus(myCoords); if(gview==="universe") setGalaxyView("3d"); }}>
              Meu planeta <b>{myCoords}</b>
            </button>
            <span>Agentes <b>{(["P","M","T","D"] as const).filter(a=>agentsIHave[a]).join(" ") || "—"}</b></span>
          </div>
        </div>
        {classic && gview==="list" ? <ClassicCoordinates sector={galaxy} parallel={system} max={snapshot?.sectors ?? 10}
          visit={(g,s)=>{
            setFocus(undefined);
            if (g===galaxy && s===system) void loadSystem();
            else { setGalaxy(g); setSystem(s); }
          }}/> : gview !== "universe" && <div className="stellar-summary">
          <div className="stellar-name">
            <strong>{data?.name || (data?.reservedFor==="ia" ? "Reserva de IA" : data?.reservedFor==="private" ? "Reserva privada" : data ? "Sem nome" : "…")}</strong>
            <small>Sistema estelar {galaxy}:{system} · Setor {galaxy} · Paralelo {system}{data?.privateSystem ? " · Privado por convite" : data?.autonomous ? " · Sistema de IA" : ""}</small>
          </div>
          <div className="stellar-stats">
            <span><small>Pontuação</small>{data ? fmt(data.score ?? 0) : "—"}</span>
            <span><small>Rank</small>{data?.rank ? data.rank+"º" : "—"}</span>
            <span><small>Moral</small>{data?.morale ?? "—"}</span>
          </div>
          <div className="stellar-coords">
            {([["Setor", galaxy, setGalaxy, snapshot?.sectors ?? 10], ["Paralelo", system, setSystem, 6]] as const).map(([label, value, change, max]) => {
              function move(next:number) {
                setFocus(undefined);
                change(Math.max(1, Math.min(max, next)));
              }
              return <div key={label}>
                <small>{label}</small>
                <div>
                  <button aria-label={label+" anterior"} disabled={value<=1} onClick={()=>move(value-1)}>‹</button>
                  <input aria-label={label} type="number" inputMode="numeric" min={1} max={max} value={value} onChange={e=>move(Number(e.target.value))}/>
                  <button aria-label={"Próximo "+label.toLowerCase()} disabled={value>=max} onClick={()=>move(value+1)}>›</button>
                </div>
              </div>;
            })}
            <button title="Atualizar sistema" aria-label="Atualizar sistema" onClick={()=>void loadSystem()}>↻</button>
          </div>
        </div>}

        <Suspense fallback={<div className="g3d-wrap stellar-loading" role="status">Carregando mapa…</div>}>
        {gview === "universe" && <>
          {mapError && <div role="alert">{universe ? "Mapa desatualizado." : "Falha ao carregar a galáxia."}
            <button className="link" onClick={retryMap}>Tentar novamente</button>
          </div>}
          {!universe && !mapError && <div className="g3d-wrap stellar-loading" role="status">Carregando a galáxia…</div>}
          {universe && <MapGuard key={mapAttempt} fallback={lightMap}>
            <UniverseMap3D memory={chart.current} galaxies={universe.galaxies} myCoord={myCoords} fleets={fleets}
              tick={view.game?.tickNumber} onNavigate={navigate}/>
            <button className="link" onClick={()=>setLightMaps(true)}>Usar renderização alternativa</button>
          </MapGuard>}
        </>}

        {gview !== "universe" && data?.reservedFor && <p role="status" className="muted">
          {data.reservedFor==="ia" ? "Sistema reservado para cinco bots. Aguardando ativação." :
            "Espaço para um sistema privado de até cinco jogadores. O criador recebe uma coordenada por sorteio em Associados."}
        </p>}
        {gview === "3d" && data && !data.reservedFor && (() => {
          const planets = slotsToPlanets3D(data, myCoords, sameGalaxy, standings);
          const home = planets.find(p => p.status === "self");
          if (home) {
            home.shipyard = view.tech.some(t => t.key === "estaleirosOrbitais" && t.level > 0);
            home.producing = view.queue.some(q => q.kind === "ship");
          }
          const routes = systemFlights(galaxy+":"+system, fleets, traffic);
          const title = "Sistema " + galaxy + ":" + system + (data.name ? " · " + data.name : "");
          const scene = {
            back: <button className="u3d-back" onClick={() => setGalaxyView("universe")}>‹ Voltar {chart.current.sector?"ao setor "+chart.current.sector:"à galáxia"}</button>,
            prepareFleet: (p:Planet3D) => {
              pickTarget(p.slot,p.name);
              requestAnimationFrame(() => {
                dispatchPanel.current?.focus({preventScroll:true});
                dispatchPanel.current?.scrollIntoView({block:"center"});
              });
            },
            initialCoord: planets.find(p => p.coord === focus)?.coord,
            name: title + (stale ? " · radar desatualizado" : ""), planets, fleets:routes
          };
          return <div className="stellar-entry" key={galaxy+":"+system}>
            <MapGuard key={title + (focus ?? "") + gotoCoords + sectorAttempt}
              fallback={<SoftwareSector {...scene} retry={()=>{setLightMaps(false); setSectorAttempt(n=>n+1);}}/>}>
              <GalaxyMap3D {...scene}/>
            </MapGuard>
          </div>;
        })()}
        </Suspense>
        {gview !== "universe" && !data && !error && <div role="status" className={gview==="3d"?"g3d-wrap stellar-loading":undefined}>
          Carregando sistema {galaxy}:{system}…
        </div>}

        {gview === "list" && data && !data.reservedFor && (
          classic ? <>
            <section className="gw16-panel gw16-system" aria-label="Planetas do sistema">
              <h2 className="gw16-title">{data.name || "Sistema "+galaxy+":"+system}
                {data.privateSystem ? " · Privado por convite" : data.autonomous ? " · Sistema de IA" : ""}</h2>
              <div className="gw16-totals"><span>Pontuação: {fmt(data.score ?? 0)}</span>
                <span>Rank: {data.rank ? data.rank+"º" : "—"}</span><span>Moral: {data.morale ?? "—"}</span>
              </div>
              <div className="gw16-scroll" role="region" aria-label="Lista de planetas" tabIndex={0}>
                <table className="gw16-grid" aria-label={"Sistema "+galaxy+":"+system}>
                  <thead><tr><th>Slot</th><th title="Status">Stat.</th><th title="Atividade">Ativ.</th>
                    <th>Líder</th><th aria-label="de"></th><th>Planeta</th><th>Roids</th><th>Pontuação</th>
                    <th>Rank</th><th>Agentes</th></tr></thead>
                  <tbody>{data.slots.map(sl=>{
                    if(!sl.occupied) return <tr key={sl.slot}><td>{sl.slot}</td><td colSpan={9}>
                      {data.privateSystem ? "Vaga por convite" : sl.reservedBot ? "Reservado para bot" : "Slot livre"}
                    </td></tr>;
                    const coord=[galaxy,system,sl.slot].join(":");
                    const self=coord===myCoords;
                    const range=targetStatus(standings,coord);
                    const leader=<span className="stellar-commander">{sl.commander}<MemberCrest rounds={sl.memberRounds}/>
                      {sl.role && <span className="stellar-office">{ROLE_TAG[sl.role]}</span>}</span>;
                    const world=<>{sl.name} <span className="gw16-race">[{sl.raceTag ?? "?"}]</span>
                      {sl.allianceTag && " {"+sl.allianceTag+"}"} {sl.protected && <b title="Proteção ativa">P</b>}</>;
                    return <tr key={sl.slot} data-office={sl.role ?? undefined} aria-current={self || undefined}>
                      <td><button title={"Abrir "+coord+" em 3D"} onClick={()=>navigate(galaxy,system,coord)}>{sl.slot}</button></td>
                      <td>{sl.isBot?"Bot":sl.online==null?"—":sl.online?"On":"Off"}</td>
                      <td>{sl.idleMs!=null ? <meter min={0} max={60} value={Math.max(0,60-sl.idleMs/60000)}
                        title={"Atividade na última hora · Inatividade: "+idle(sl.idleMs)} aria-label={"Inatividade: "+idle(sl.idleMs)}/> : "—"}</td>
                      <td title={sl.role ? ROLE_LABEL[sl.role] : undefined}>
                        {self || (sl.isBot && !sameGalaxy) ? leader : <button
                          aria-label={(sl.isBot?"Pedir defesa a ":"Mensagem para ")+sl.commander}
                          onClick={()=>onMessage?.(coord,!!sl.isBot)}>{leader}</button>}
                      </td>
                      <td>de</td>
                      <td className="stellar-world">{self ? world : <button aria-label={"Enviar frota para "+sl.name}
                        title={"Frota · "+(range?.inRange?"No alcance":range?.attackBlock ?? "Alcance a confirmar")}
                        onClick={()=>pickTarget(sl.slot,sl.name!)}>{world}</button>}</td>
                      <td>{fmt(sl.roids ?? 0)}</td><td>{fmt(sl.score ?? 0)}</td><td>{sl.rank ? sl.rank+"º" : "—"}</td>
                      <td>{!self && (["P","M","T","D"] as const).map(a=>
                        <button key={a} disabled={!agentsIHave[a]} aria-label={"Agente "+a+" em "+coord}
                          title={agentsIHave[a] ? "Espionar com agente "+a : "Sem agentes "+a+" treinados"}
                          onClick={()=>doSpy(sl.slot,a)}>{a.toLowerCase()}</button>)}</td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
              {data.flag && <figure><figcaption>Bandeira da Galáxia</figcaption><img src={data.flag} alt="Bandeira do Sistema"/></figure>}
            </section>
            <div className="gw16-help">
              Clique no líder para enviar mensagem ou pedir defesa a um bot do sistema. Clique no planeta para enviar frota e no slot para ver a órbita.
              {data.autonomous && <p>O estrategista do slot 1 coordena dois Vórtices e dois Bastiões. Os cinco planetas podem atacar e defender.</p>}
              <AttackLimit data={standings}/>
            </div>
          </> : <div className="stellar-roster">
            {data.autonomous && <p className="muted">Sistema de IA · O estrategista do slot 1 coordena dois Vórtices e dois Bastiões. Os cinco planetas podem atacar e defender.</p>}
            <AttackLimit data={standings}/>
            <div className="stellar-line stellar-labels" aria-hidden="true">
              {["Slot","Planeta e líder","Atividade","Roids","Pontuação","Rank","Alcance","Agentes","Ações"].map(label=><small key={label}>{label}</small>)}
            </div>
            {data.slots.map(sl => {
              if (!sl.occupied) return <div className="stellar-line stellar-vacant" key={sl.slot}><span>{sl.slot}</span>{data.privateSystem ? "Vaga por convite" : sl.reservedBot ? "Reservado para bot" : "Slot livre"}</div>;
              const coord = [galaxy,system,sl.slot].join(":");
              const self = coord === myCoords;
              const range = targetStatus(standings, coord);
              return <article key={sl.slot} className={"stellar-line"+(self?" stellar-self":"")}>
                <span className="stellar-slot">{sl.slot}</span>
                <button className="stellar-world" title={"Abrir "+coord+" em 3D"} onClick={()=>navigate(galaxy,system,coord)}>
                  <img src={"/art/planets3d/thumbs/"+(sl.skin || "terra")+".webp"} alt=""/>
                  <span>
                    <b data-office={sl.role ?? undefined}>{sl.name}</b> [{sl.raceTag ?? "?"}] {sl.allianceTag && "{"+sl.allianceTag+"}"} {sl.protected && <span className="prot-badge" title="Proteção ativa">P</span>}
                    <span className="stellar-commander" data-office={sl.role ?? undefined} title={sl.role ? ROLE_LABEL[sl.role] : undefined}>
                      {sl.commander}<MemberCrest rounds={sl.memberRounds}/>
                      {sl.role && <span className="stellar-office">{ROLE_TAG[sl.role]}</span>}
                    </span>
                  </span>
                </button>
                <span className="stellar-presence" data-on={sl.online ?? false}>
                  {sl.isBot ? "Bot" : sl.online == null ? "—" : sl.online ? "Online" : "Offline"}
                  {sl.idleMs != null && <span title="Tempo inativo">{idle(sl.idleMs)}</span>}
                </span>
                <span className="stellar-rocks"><small>Roids</small>{fmt(sl.roids ?? 0)}</span>
                <b className="stellar-points"><small>Pontuação</small>{fmt(sl.score ?? 0)}</b>
                <span className="stellar-rank"><small>Rank</small>{sl.rank ? sl.rank+"º" : "—"}</span>
                <span className="stellar-range">
                  {self ? "Você" : <RangeLabel target={range}/>}
                </span>
                <div className="stellar-agents">
                  {!self && (["P","M","T","D"] as const).map(a=>
                    <button key={a} disabled={!agentsIHave[a]} title={agentsIHave[a] ? "Espionar com agente "+a : "Sem agentes "+a+" treinados"} onClick={()=>doSpy(sl.slot,a)}>{a}</button>)}
                </div>
                <div className="stellar-actions" data-support={sl.isBot && sameGalaxy || undefined}>
                  {!self && <>
                    <button onClick={()=>pickTarget(sl.slot,sl.name!)}>Frota</button>
                    {sl.isBot && sameGalaxy && <button title="Peça reforço ou defesa anti-cruzador por mensagem" aria-label={"Pedir defesa a "+sl.commander} onClick={()=>onMessage?.(coord,true)}>Defesa</button>}
                    {!sl.isBot && <button title="Mensagem privada" aria-label={"Mensagem para "+sl.commander} onClick={()=>onMessage?.(coord)}>
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="2" y="4" width="16" height="12" rx="2"/><path d="m3 5 7 6 7-6"/></svg>
                    </button>}
                  </>}
                </div>
              </article>;
            })}
          </div>
        )}
        {/* Bandeira da galáxia — embaixo da lista, como no GW original. */}
        {gview !== "universe" && !(classic && gview==="list") && data?.flag && (
          <div style={{ textAlign: "center", marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <div className="roid-count" style={{ marginBottom: 6 }}>Bandeira do Sistema</div>
            <img src={data.flag} alt="Bandeira do Sistema" style={{ maxWidth: "min(100%, 256px)", maxHeight: 220, borderRadius: 8, border: "1px solid var(--border)" }} />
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
        <div className="panel" ref={dispatchPanel} tabIndex={-1}>
          <h2>Enviar frota → {galaxy}:{system}:{target.slot} ({target.name})</h2>
          {mission === "attack" && <AttackLimit data={standings} target={selectedRange}/>}
          <div className="cost" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {travelFailed ? <span role="alert">Distância indisponível. <button onClick={()=>loadTravel(target.slot)}>Tentar novamente</button></span>
              : <span>Distância: <b>+{penalty ?? "?"}</b> tick(s)</span>}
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
            const eta = penalty === null ? null : penalty + f.travel.galaxia;
            const fuel = penalty === null ? null : f.travel.costs[penalty];
            const noFuel = fuel !== null && fuel > view.planet.resources.plutonium;
            return (
              <div className="roid-row" key={f.id}>
                <div className="roid-label"><div>
                  <div><b>{f.name}</b> <span className="roid-count">{fmt(f.totalShips)} naves</span></div>
                  <div className="roid-count">{eta === null ? (travelFailed ? "TEC indisponível" : "TEC pendente") : "chega em "+eta+"t"} · ⛽ {fuel === null ? "—" : fmt(fuel)+" plutonium"}{noFuel ? " (insuficiente)" : ""}</div>
                </div></div>
                <button disabled={busy || attackBlocked || fuel === null || noFuel} onClick={() => dispatch(f.id)}>{busy ? "..." : "🚀 enviar"}</button>
              </div>
            );
          })}
          {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
          <div style={{ marginTop: 12, display: "flex", gap: 14, alignItems: "center" }}>
            <button className="link" onClick={clearTarget}>cancelar</button>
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
