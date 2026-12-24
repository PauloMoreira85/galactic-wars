import { AttackLimit, targetStatus, type Standings } from "../components/AttackRange";
import { progress } from "../components/liveRoutes";
import { useEffect, useState, Fragment, lazy, Suspense } from "react";
import { api, IS_RUR, REFRESH_MS, type PlanetView } from "../api";
import { RurTargets } from "./RurOperation";
import { ShipIcon } from "../components/ShipIcon";
import { FleetGuide, Guide, type GuideActions } from "./MissionGuide";
import { CoordLink } from "../components/CoordLink";
import { Route3D } from "../components/Route3D";
const FleetMap = lazy(()=>import("../components/FleetMap").then(m=>({default:m.FleetMap})));

function fmt(n: number) {
  return n.toLocaleString("pt-BR");
}

const STATUS_LABEL: Record<string, string> = {
  idle: "na base", outbound: "indo", engaged: "em combate", returning: "voltando", garrison: "defendendo",
  scheduled: "agendada",
};

function FuelSummary({fleet}: {fleet: Awaited<ReturnType<typeof api.fleets>>["fleets"][number]}) {
  const {fuel,costs} = fleet.travel;
  if (!fleet.idle) return <div title="Combustível pago no envio">⛽{fmt(fuel)}</div>;
  return <details>
    <summary title="Combustível por distância">⛽{fmt(costs[0])}+</summary>
    <div>Sis {fmt(costs[0])}</div>
    <div>Set {fmt(costs[2])}</div>
    <div>Gal {fmt(costs[4])}</div>
  </details>;
}

function missionInfo(f: Awaited<ReturnType<typeof api.fleets>>["fleets"][number]) {
  if (f.status === "garrison" || f.status === "engaged") return STATUS_LABEL[f.status];
  const ticks = f.scheduled ? f.launchIn : f.ticksRemaining;
  const action = f.scheduled ? "Partida" : f.status === "returning" ? "Retorno à base" : "Chegada";
  return ticks == null ? undefined : `${action} em ${ticks} ${ticks === 1 ? "tick" : "ticks"}`;
}

// Gerenciamento de frotas (estilo "Frotas sob o seu comando"): Base + frotas
// persistentes nomeadas. Move naves entre a Base e cada frota idle.
export function Frotas({ view, onChanged, guide, standings, focusPanel, onLocated }: {
  view: PlanetView; standings?: Standings; onChanged: () => void; guide?: GuideActions & {target:string};
  focusPanel?:string; onLocated?:()=>void;
}) {
  const [fleets, setFleets] = useState<Awaited<ReturnType<typeof api.fleets>>["fleets"]>([]);
  const [busy, setBusy] = useState(false);
  const [tracking, track] = useState("");
  const [stale, setStale] = useState(false);
  const [unloadNotice,setUnloadNotice] = useState("");
  // A transferência só existe depois que a consulta de frotas termina.
  useEffect(()=>{
    if(!focusPanel) return;
    if(!stale && (focusPanel==="fg-transferir" || focusPanel==="fg-enviar") && !fleets.length) return;
    document.getElementById(stale?"rur-fleets":focusPanel)?.scrollIntoView({block:"center",inline:"nearest"});
    onLocated?.();
  },[focusPanel,onLocated,fleets,stale]);
  const tracked = fleets.find(f=>f.id===tracking && !f.idle);
  function showMap(id:string) {
    track(id);
    requestAnimationFrame(()=>document.getElementById("fleet-map")?.scrollIntoView({block:"nearest"}));
  }
  const [error, setError] = useState("");
  // Envio direto daqui: coordenadas + ação + ticks + frota.
  // Coordenadas como TEXTO: assim dá pra apagar o campo no celular (antes ficava
  // travado em "1" e digitar 2 virava "12:1:1"). São validadas no envio.
  const [dGalaxy, setDGalaxy] = useState(String(Number(view.planet.coords.split(":")[0]) || ""));
  const [dSystem, setDSystem] = useState("");
  const [dSlot, setDSlot] = useState("");
  const [dMission, setDMission] = useState<"attack" | "transport">("attack");
  const [dTicks, setDTicks] = useState(3);
  const [dFake, setDFake] = useState(false);
  const [dDelay, setDDelay] = useState(0); // envio agendado: parte em N ticks (0 = agora)
  const [dFleet, setDFleet] = useState("");
  // Transferência direta entre frotas (ou base): origem, destino e qtd por nave.
  const [tFrom, setTFrom] = useState("base");
  const [tTo, setTTo] = useState("");
  const [tUnits, setTUnits] = useState<Record<string, number>>({});

  async function doTransfer() {
    if (!tTo || tFrom === tTo) { setError("Escolha origem e destino diferentes."); return; }
    const units = Object.fromEntries(Object.entries(tUnits).filter(([, n]) => n > 0));
    if (Object.keys(units).length === 0) { setError("Informe quantas naves transferir."); return; }
    setBusy(true); setError("");
    try {
      await api.transferFleet(tFrom, tTo, units);
      setTUnits({});
      await load(); onChanged();
    } catch (e: any) { setError(e.message ?? "Falha ao transferir"); }
    finally { setBusy(false); }
  }
  // Quantas naves de `name` existem na origem escolhida (base ou frota).
  const availAt = (where: string, name: string) =>
    where === "base" ? baseOf(name) : (fleets.find((f) => f.id === where)?.units[name] ?? 0);

  const destination = [dGalaxy,dSystem,dSlot].map(Number);
  const fullCoords = destination.every(n => n > 0);
  const attackTarget = fullCoords ? targetStatus(standings, destination.join(":")) : undefined;
  const attackBlocked = dMission === "attack" && attackTarget?.inRange === false;

  async function dispatch() {
    if (attackBlocked) return;
    if (!dFleet) { setError("Escolha uma frota carregada."); return; }
    const [g,s,sl] = destination;
    if (!fullCoords) { setError("Digite a coordenada completa (setor:paralelo:slot)."); return; }
    setBusy(true); setError("");
    try {
      await api.dispatchFleet(dFleet, { galaxy: g, system: s, slot: sl, mission: dMission, ticks: dTicks, fake: dFake, launchDelay: dDelay });
      setDFleet("");
      await load(); onChanged();
    } catch (e: any) { setError(e.message ?? "Falha ao enviar"); }
    finally { setBusy(false); }
  }

  async function load() {
    try {
      const f = (await api.fleets()).fleets;
      setFleets(f);
      setStale(false);
      track(id=>f.some(item=>item.id===id && !item.idle) ? id : "");
    } catch { setStale(true); }
  }
  useEffect(() => { load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, []);

  // Alvo pré-carregado: quando o jogador clica "⚔️ atacar" num alvo do Quadro de
  // Ataque da aliança, gravamos gw_fleet_target no localStorage e abrimos esta aba.
  // Aqui preenchemos as coords + ação=ataque e rolamos até o formulário de envio.
  // O preset é consumido na hora (removido) pra não "grudar" numa próxima visita.
  useEffect(() => {
    try {
      const raw = localStorage.getItem("gw_fleet_target");
      if (!raw) return;
      localStorage.removeItem("gw_fleet_target");
      const p = JSON.parse(raw) as { coord?: string; at?: number };
      // Só aceita preset recente (até 2 min) pra não reabrir alvo antigo.
      if (!p.coord || (p.at && Date.now() - p.at > 120_000)) return;
      const m = /^(\d+):(\d+):(\d+)$/.exec(p.coord.trim());
      if (!m) return;
      setDGalaxy(m[1]); setDSystem(m[2]); setDSlot(m[3]); setDMission("attack");
      setTimeout(() => document.getElementById("fg-enviar")?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    } catch {}
  }, []);

  async function act(fn: () => Promise<any>) {
    setBusy(true); setError("");
    try {
      const r = await fn(); if (r && r.planet) onChanged();
      setFleets((await api.fleets()).fleets);
    }
    catch (e: any) { setError(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }

  // Move naves NA HORA (sem campo intermediário). dir "base" = frota→Base;
  // "frota" = Base→frota. Usa a API de transferência direta.
  async function quickMove(fleetId: string, dir: "base" | "frota", name: string, qty: number, toFleet?: string) {
    if (qty <= 0) return;
    setBusy(true); setError("");
    try {
      if (dir === "base") await api.transferFleet(fleetId, "base", { [name]: qty });
      else await api.transferFleet("base", toFleet!, { [name]: qty });
      const f = (await api.fleets()).fleets; setFleets(f);
      onChanged();
    } catch (e: any) { setError(e.message ?? "Falha ao mover"); }
    finally { setBusy(false); }
  }

  // Renomeia (batiza) uma frota. Nome livre, 1-24 chars (validado no server também).
  async function renameFleetPrompt(fleetId: string, atual: string) {
    const nome = window.prompt("Novo nome da frota:", atual);
    if (nome == null) return;
    const n = nome.trim();
    if (!n || n === atual) return;
    setBusy(true); setError("");
    try {
      await api.renameFleet(fleetId, n.slice(0, 24));
      setFleets((await api.fleets()).fleets);
    } catch (e: any) { setError(e.message ?? "Falha ao renomear"); }
    finally { setBusy(false); }
  }

  // Move TODAS as naves de uma vez entre Base e uma frota (atalho do cabeçalho).
  // dir "base" = frota inteira → Base; "frota" = tudo da Base → frota.
  async function quickMoveAll(fleetId: string, dir: "base" | "frota") {
    const f = fleets.find((x) => x.id === fleetId);
    if (!f) return;
    const units = dir === "base"
      ? { ...f.units } // tudo que está na frota → base
      : Object.fromEntries(view.units.filter((u) => u.count > 0).map((u) => [u.name, u.count])); // tudo da base → frota
    const payload = Object.fromEntries(Object.entries(units).filter(([, n]) => (n as number) > 0));
    if (Object.keys(payload).length === 0) return;
    setBusy(true); setError("");
    try {
      if (dir === "base") await api.transferFleet(fleetId, "base", payload);
      else await api.transferFleet("base", fleetId, payload);
      setFleets((await api.fleets()).fleets);
      onChanged();
    } catch (e: any) { setError(e.message ?? "Falha ao mover"); }
    finally { setBusy(false); }
  }

  // Naves a listar: as que existem na Base OU em qualquer frota — mas SEMPRE na mesma
  // ordem do Hangar (raça própria primeiro, depois por classe Caça>Corveta>...>Roider),
  // pra não bagunçar quando a nave sai da base pra uma frota (pedido do Jah e do áudio).
  const presentes = new Set<string>([
    ...view.units.filter((u) => u.count > 0).map((u) => u.name),
    ...fleets.flatMap((f) => Object.entries(f.units).filter(([, n]) => (n ?? 0) > 0).map(([nm]) => nm)),
  ]);
  const CLASS_ORDER: Record<string, number> = { Ca: 0, Co: 1, Fr: 2, De: 3, Cr: 4, Na: 5, Ro: 6 };
  const ownRace = view.race.table; // compara pelo rótulo da TABELA (naves trazem u.race = "Humana" etc.)
  const raceRank = (r: string) => (r === ownRace ? "" : r); // a própria raça primeiro
  const ordenadas = view.units
    .filter((u) => presentes.has(u.name))
    .slice()
    .sort((a, b) =>
      raceRank(a.race).localeCompare(raceRank(b.race), "pt-BR")
      || (CLASS_ORDER[a.classe] ?? 9) - (CLASS_ORDER[b.classe] ?? 9)
      || a.name.localeCompare(b.name, "pt-BR"))
    .map((u) => u.name);
  // Fallback: qualquer nave que esteja só numa frota e não apareça em view.units
  // (não deveria ocorrer) vai pro fim, pra não sumir da tela.
  const ordenadasSet = new Set(ordenadas);
  const shipNames = [...ordenadas, ...[...presentes].filter((n) => !ordenadasSet.has(n))];
  const baseOf = (name: string) => view.units.find((u) => u.name === name)?.count ?? 0;
  // Alvos de uma nave (texto curto) — pra não ter que consultar a tabela de unidades.
  const alvosOf = (name: string) => {
    const u = view.units.find((x) => x.name === name);
    if (!u) return "";
    return u.roider ? "rouba roids" : (u.alvos.join(", ") || "—");
  };
  // Classe (tamanho) da nave — ex.: "Caça", "Cruzador". Pedido do Reda: saber o tamanho.
  const classeOf = (name: string) => view.units.find((x) => x.name === name)?.classeLabel ?? "";
  // Raça da nave — pra agrupar com cabeçalho igual ao Hangar.
  const raceOf = (name: string) => view.units.find((x) => x.name === name)?.race ?? "";
  const [distributionId, setDistributionId] = useState("");
  const [showArrows,setShowArrows] = useState(false);
  const [singleFleet, setSingleFleet] = useState(() => {
    try { return localStorage.getItem("gw_fleet_layout") === "single"; } catch { return false; }
  });
  function changeLayout(single: boolean, id?: string) {
    if (id) setDistributionId(id);
    setSingleFleet(single);
    try { localStorage.setItem("gw_fleet_layout", single ? "single" : "compare"); } catch {}
  }
  const selectedFleet = fleets.find(f => f.id === distributionId) ?? fleets[0];
  const [showAllBase, setShowAllBase] = useState(false);
  const baseShips = view.units.filter(u => u.count > 0).sort((a, b) => b.count - a.count);
  const baseTotal = baseShips.reduce((total, unit) => total + unit.count, 0);
  const docked = fleets.filter(f=>f.idle && f.totalShips>0);
  function comparisonCell(f:typeof selectedFleet, model?:string) {
    const count=model ? f.units[model] ?? 0 : f.totalShips;
    const atBase=model ? baseOf(model) : baseTotal;
    const label=model || "todas as naves";
    function move(dir:"base"|"frota") {
      setUnloadNotice("");
      if(!model) return quickMoveAll(f.id,dir);
      return quickMove(f.id,dir,model,dir==="base"?count:atBase,f.id);
    }
    return <td key={f.id}>
      {showArrows && f.idle ? <div className="fleet-arrows">
        <button disabled={busy || stale || !count} aria-label={`Mover ${label} de ${f.name} para a base`} onClick={()=>move("base")}>«</button>
        <span>{fmt(count)}</span>
        <button disabled={busy || stale || !atBase} aria-label={`Mover ${label} da base para ${f.name}`} onClick={()=>move("frota")}>»</button>
      </div> : fmt(count)}
    </td>;
  }
  const unloadCount = docked.reduce((n,f)=>n+f.totalShips,0);
  async function unloadAll() {
    if(busy || stale || !unloadCount) return;
    const summary=fmt(unloadCount)+" "+(unloadCount===1?"nave":"naves")+" de "+docked.length+" "+(docked.length===1?"frota":"frotas");
    if(!window.confirm("Devolver "+summary+" à base?\n\n"+docked.map(f=>f.name+" · "+fmt(f.totalShips)).join("\n")+"\n\nFrotas em missão continuam na rota.")) return;
    setBusy(true);
    setError("");
    setUnloadNotice("Transferindo naves…");
    const failed:string[]=[];
    let moved=0;
    try {
      for(const f of docked) {
        const units=Object.fromEntries(Object.entries(f.units).filter(([,n])=>n>0));
        try {
          await api.transferFleet(f.id,"base",units);
          moved+=f.totalShips;
        } catch { failed.push(f.name); }
      }
      await load();
      onChanged();
      setUnloadNotice((moved ? fmt(moved)+(moved===1?" nave devolvida":" naves devolvidas")+" à base. " : "")+
        (failed.length?"Confira as frotas sem confirmação de transferência — "+failed.join(", ")+".":""));
    } finally { setBusy(false); }
  }
  const totalCols = 2 + fleets.length; // Naves + Base + 1 por frota (colSpan do cabeçalho de raça)
  const nextCost = view.planet.nextFleetSlotCost;
  const nextScore = view.planet.nextFleetSlotScore;

  // === Prévia do envio (pedido do Felipe): quantos ticks a viagem leva (Sis/Set/Gal) e
  // em qual tick o combate "bate", já considerando o delay do agendamento. ===
  const envioPreview = (() => {
    const [g,s,sl] = destination;
    if (!fullCoords) return null;
    const sel = fleets.find((f) => f.id === dFleet);
    if (!sel) return null;
    const [og, os] = view.planet.coords.split(":").map(Number);
    const penalty = g === og && s === os ? 0 : g === og || s === os ? 2 : 4;
    const dist = penalty === 0 ? "mesmo sistema" : g === og ? "mesmo setor" : s === os ? "mesmo paralelo" : "setor e paralelo diferentes";
    const tt = sel.travel.galaxia + penalty;
    const fuel = sel.travel.costs[penalty];
    const tick = view.game.tickNumber;
    const partida = tick + dDelay;        // sai agora, ou daqui a dDelay ticks
    const chegada = partida + tt;         // chega/combate
    return { tt, dist, fuel, noFuel:fuel > view.planet.resources.plutonium, partida, chegada, tick, fake: dFake, mission: dMission, sel, target: [g,s,sl].join(":") };
  })();

  function recallButton(f: typeof selectedFleet) {
    if (f.idle || !f.canRecall) return <span className="roid-count">—</span>;
    const preview = f.recall;
    const question = f.scheduled ? "Cancelar o envio agendado da" : "Recuar a";
    const detail = !preview ? "A frota volta para a base." : preview.ticks === 0
      ? `Retorno imediato à base. Reembolso de ${fmt(preview.refund)} Plutonium.`
      : `Chegada à base no tick #${preview.returnTick} (em ${preview.ticks} ${preview.ticks === 1 ? "tick" : "ticks"}). Sem reembolso de combustível.`;
    return <button disabled={busy} className="btn-danger" style={{ padding: "2px 8px", fontSize: 11 }}
      onClick={() => {
        if (!window.confirm(`${question} ${f.name} (${fmt(f.totalShips)} naves) com destino a ${f.target}?\n\n${detail}`)) return;
        act(async () => {
          try { await api.recallFleet(f.id, preview?.revision); }
          catch (err) { await load(); throw err; }
          onChanged();
        });
      }}>{f.scheduled ? "✖ cancelar" : "↩ recuar"}</button>;
  }

  function summaryRow(label: string, value: (f: typeof selectedFleet) => React.ReactNode) {
    return <tr><th scope="row">{label}</th><td>—</td>{fleets.map(f => <td key={f.id}>{value(f)}</td>)}</tr>;
  }

  const jumpTo=(id:string)=>document.getElementById(id)?.scrollIntoView({block:"start"});
  const createGuide = guide?.target === "fleet";
  const battle = guide?.target === "battle";
  const movement = battle || guide?.target === "dispatch";
  const loaded = fleets.some(f => f.idle && f.totalShips > 0);
  const inFlight = fleets.some(f => !f.idle);
  const step = !view.planet.fleetSlots ? "fg-criar" : loaded ? "fg-enviar" :
    fleets.some(f => f.idle) ? "fg-transferir" : "";
  const highlight = movement && !inFlight && !stale ? step : "";
  const movementHint = stale ? "Aguarde a atualização dos dados das frotas." :
    inFlight ? (battle ? "Acompanhe as frotas em missão. Para concluir esta etapa, é preciso participar de uma batalha com relatório." :
      "Há frotas em missão. Confira o estado de cada uma e volte às missões para ver o progresso.") :
    step === "fg-criar" ? "Crie uma frota para começar." :
    step === "fg-transferir" ? "Transfira naves da base para uma frota disponível." :
    !loaded ? "Consultando as frotas disponíveis…" :
    battle ? "Participe de um combate de ataque ou defesa. O envio sozinho não garante uma batalha. Confira o relatório em Combates." :
    "Abra Enviar frota. Confira destino, missão, frota e combustível antes de enviar. No mesmo sistema, só é possível defender.";
  return (
    <>
      {guide && createGuide && <FleetGuide {...guide} view={view}/>}
      {guide && movement && <Guide {...guide} title={battle ? "Primeiro combate" : "Mova uma frota"}
        hint={movementHint} restore={highlight ? () => jumpTo(highlight) : undefined}/>}
      <div id="rur-fleets" className="ops-head fleet-navigation">
        <span>{view.planet.fleetSlots} de 5 frotas</span>
        <div className="ops-switch">
          {fleets.length>0 && <button onClick={()=>jumpTo("fg-transferir")}>Transferir</button>}
          <button data-guide-action={createGuide && !view.planet.fleetSlots} onClick={()=>jumpTo("fg-criar")}>Criar frota</button>
          <button className="ops-primary" onClick={()=>jumpTo("fg-enviar")}>Enviar frota</button>
        </div>
      </div>
      {stale && <div role="alert">Dados das frotas desatualizados. Tentando reconectar…</div>}
      <div className="fleet-overview fleet-bridge">
        <article className="fleet-reserve">
          <header>
            <span className="fleet-state">Base · {view.planet.coords}</span>
            <strong>{fmt(baseTotal)} {baseTotal === 1 ? "nave" : "naves"}</strong>
          </header>
          {baseShips.length ? (
            <ul id="base-ships">
              {(showAllBase ? baseShips : baseShips.slice(0, 4)).map(unit => (
                <li key={unit.name}>
                  <ShipIcon name={unit.name} size={24} />
                  <span>{unit.name}</span>
                  <b>{fmt(unit.count)}</b>
                </li>
              ))}
            </ul>
          ) : <div className="roid-count">Nenhuma nave disponível na base.</div>}
          {baseShips.length > 4 && (
            <button type="button" aria-expanded={showAllBase} aria-controls="base-ships" onClick={() => setShowAllBase(!showAllBase)}>
              {showAllBase ? "Mostrar menos" : `Ver todos os ${baseShips.length} modelos`}
            </button>
          )}
        </article>
        {fleets.map(f=><article key={f.id} data-status={f.status} data-tracked={tracked?.id===f.id}>
          <div className="fleet-state">{STATUS_LABEL[f.status]}</div>
          <h3>{f.name}</h3>
          <b>{fmt(f.totalShips)} {f.totalShips===1?"nave":"naves"}</b>
          <div className="fleet-location">
            {f.idle ? <span>Base · {view.planet.coords}</span> : <>
              <CoordLink c={f.status==="returning"?f.origin:f.target} focus3D/>
              {f.status!=="garrison" && <span>{f.scheduled?"Parte em ":""}{f.scheduled?f.launchIn:f.ticksRemaining}t</span>}
            </>}
          </div>
          {!f.idle && <button className="track-fleet" aria-pressed={tracked?.id===f.id} onClick={()=>showMap(f.id)}>Ver no mapa</button>}
          {f.idle ? <button disabled={!f.totalShips || busy} onClick={()=>{setDFleet(f.id);jumpTo("fg-enviar");}}>Preparar envio</button> :
            <Route3D from={f.origin} to={f.target} returning={f.status==="returning"} attack={f.mission==="attack"}
              count={f.totalShips} label={f.name} missionInfo={missionInfo(f)} liveProgress={progress(f)} units={f.units}/>}
        </article>)}
      </div>
      {tracked && <Suspense fallback={<p id="fleet-map" role="status">Carregando mapa…</p>}>
        <FleetMap fleet={tracked} fleets={fleets} home={view.planet.coords}
          tick={view.game?.tickNumber} select={track} close={()=>track("")}/>
      </Suspense>}
      <div className="panel">
        <h2>Distribuição de naves</h2>
        <details className="fleet-help">
          <summary>Como mover naves</summary>
          Use « para devolver naves à base e » para carregar a frota. As setas na linha movem um modelo.
          Os botões “tudo” movem todas as naves imediatamente. Use Transferir para escolher a quantidade.
        </details>

        {fleets.length === 0 ? (
          <div className="roid-count">Nenhuma frota ainda. Crie uma abaixo.</div>
        ) : (
          <div className="fleet-distribution" data-layout={singleFleet ? "single" : "compare"}>
            <div className="fleet-unload">
              <button type="button" disabled={busy || stale || !unloadCount} onClick={unloadAll}>Voltar tudo para a base</button>
              <span>{fmt(unloadCount)} {unloadCount===1?"nave disponível":"naves disponíveis"} · só frotas paradas</span>
            </div>
            {unloadNotice && <p role="status">{unloadNotice}</p>}
            <div className="ops-switch" role="group" aria-label="Visualização das frotas">
              <button aria-pressed={!singleFleet} onClick={()=>changeLayout(false)}>Lado a lado</button>
              <button aria-pressed={singleFleet} onClick={()=>changeLayout(true)}>Uma por vez</button>
            </div>
            {!singleFleet && <div className="fleet-comparison">
              <div className="fleet-move-mode">
                <button aria-pressed={showArrows} onClick={()=>setShowArrows(!showArrows)}>
                  {showArrows?"Ocultar setas":"« Mover naves »"}
                </button>
                <button onClick={()=>jumpTo("fg-transferir")}>Escolher quantidade</button>
              </div>
              <p className="roid-count">{showArrows
                ? "« Devolver à base · » Carregar na frota. A linha Total move tudo na hora. As demais movem só o modelo da linha."
                : "Toque no nome da frota para ver detalhes ou em Mover naves para usar as setas."}</p>
              <div className="fleet-scroll">
                <table aria-label="Comparar naves da base e das frotas">
                  <thead><tr>
                    <th scope="col">Nave</th>
                    <th scope="col">Base</th>
                    {fleets.map(f=><th scope="col" key={f.id}>
                      <button onClick={()=>changeLayout(true, f.id)}>{f.name}</button>
                    </th>)}
                  </tr></thead>
                  <tbody>
                    <tr className="fleet-sum">
                      <th scope="row">Total de naves</th>
                      <td aria-label="Total na base">{fmt(baseTotal)}</td>
                      {fleets.map(f=>comparisonCell(f))}
                    </tr>
                    {shipNames.map(name=><tr key={name}>
                      <th scope="row">
                        <div className="fleet-model">
                          <ShipIcon name={name} size={22}/>
                          <span>{name} <small>{classeOf(name)}</small><small>Alvos · {alvosOf(name)}</small></span>
                        </div>
                      </th>
                      <td>{fmt(baseOf(name))}</td>
                        {fleets.map(f=>comparisonCell(f,name))}
                    </tr>)}
                  </tbody>
                  <tfoot className="fleet-report">
                    {summaryRow("Estado", f => <>
                      <span style={{color: f.idle ? "var(--deck-muted)" : f.mission === "attack" ? "var(--danger)" : "var(--carbonum)"}}>
                        {f.scheduled && "🕒 "}{STATUS_LABEL[f.status]}
                      </span>
                      {!f.idle && <div>
                        <CoordLink c={f.target} />
                        {f.scheduled ? " · parte em " + f.launchIn + "t" :
                          (f.status === "outbound" || f.status === "returning") && " · " + f.ticksRemaining + "t"}
                      </div>}
                    </>)}
                    {summaryRow("Viagem (Sis/Set/Gal)", f => <>
                      {f.travel.galaxia}/{f.travel.setor}/{f.travel.universo}t
                      <FuelSummary fleet={f}/>
                    </>)}
                    {summaryRow("Espólio (M/C/P)", f => {
                      const { metalium, carbonum, plutonium } = f.captured;
                      return metalium || carbonum || plutonium ? [metalium, carbonum, plutonium].map(fmt).join("/") : "—";
                    })}
                    {summaryRow("Ações", recallButton)}
                  </tfoot>
                </table>
              </div>
            </div>}
            <label className="fleet-choose">Frota em exibição
              <select value={selectedFleet.id} onChange={e => setDistributionId(e.target.value)}>
                {fleets.map(f => <option key={f.id} value={f.id}>{f.name} · {fmt(f.totalShips)} naves</option>)}
              </select>
            </label>
            <div className="fleet-scroll">
            <table className="fleet-grid">
              <thead>
                <tr>
                  <th>Naves</th>
                  <th className="fleet-base-col">Base</th>
                  {fleets.map((f) => (
                    <th key={f.id} data-current={f.id === selectedFleet.id}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        {f.name}
                        <button title="renomear esta frota" disabled={busy} onClick={() => renameFleetPrompt(f.id, f.name)}
                          style={{ padding: "0 4px", margin: 0, fontSize: 11, lineHeight: 1.4, opacity: 0.7 }}>✏</button>
                      </div>
                      {f.idle && (
                        <div style={{ display: "flex", gap: 4, justifyContent: "center", marginTop: 3 }}>
                          <button title="mover TODAS as naves desta frota → Base" disabled={busy || Object.values(f.units).every((n) => (n ?? 0) <= 0)}
                            onClick={() => quickMoveAll(f.id, "base")}
                            style={{ padding: "1px 6px", margin: 0, fontSize: 10, lineHeight: 1.4 }}>« tudo</button>
                          <button title="mover TODAS as naves da Base → esta frota" disabled={busy || view.units.every((u) => u.count <= 0)}
                            onClick={() => quickMoveAll(f.id, "frota")}
                            style={{ padding: "1px 6px", margin: 0, fontSize: 10, lineHeight: 1.4 }}>tudo »</button>
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shipNames.map((name, i) => {
                  // Cabeçalho de raça quando a raça muda (igual ao Hangar): ⚙️ própria, 🛸 capturadas.
                  const race = raceOf(name);
                  const prevRace = i > 0 ? raceOf(shipNames[i - 1]) : null;
                  const showHead = race !== prevRace;
                  const captured = race !== ownRace;
                  return (
                  <Fragment key={name}>
                  {showHead && race && (
                    <tr className="ship-race-head"><td colSpan={totalCols}>{captured ? "🛸 " : "⚙️ "}{race}{captured ? " (capturadas)" : ""}</td></tr>
                  )}
                  <tr>
                    <td className="fg-name"><span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><ShipIcon name={name} size={26} /><span><b>{name}</b> <span className="roid-count" style={{ fontSize: 10.5 }}>({classeOf(name)})</span><div className="roid-count" style={{ fontSize: 10.5, opacity: 0.85 }}>🎯 {alvosOf(name)}</div></span></span></td>
                    <td className="fleet-base-col"><span className="fleet-caption">Base</span>{fmt(baseOf(name))}</td>
                    {fleets.map((f) => (
                      <td key={f.id} data-current={f.id === selectedFleet.id} className={!f.idle && !(f.units[name]) ? "fg-zero" : ""}>
                        <span className="fleet-caption">{f.name}</span>
                        {f.idle ? (
                          <div style={{ display: "flex", gap: 3, alignItems: "center", justifyContent: "center" }}>
                            <button title="mover TUDO desta nave desta frota → Base (na hora)" disabled={busy || (f.units[name] ?? 0) <= 0}
                              onClick={() => quickMove(f.id, "base", name, f.units[name] ?? 0)}
                              style={{ padding: "2px 5px", margin: 0, fontSize: 12, lineHeight: 1 }}>«</button>
                            <span style={{ minWidth: 40, textAlign: "center", fontFamily: "var(--mono)" }}>{f.units[name] ? fmt(f.units[name]) : "·"}</span>
                            <button title="mover TUDO desta nave da Base → esta frota (na hora)" disabled={busy || baseOf(name) <= 0}
                              onClick={() => quickMove(f.id, "frota", name, baseOf(name), f.id)}
                              style={{ padding: "2px 5px", margin: 0, fontSize: 12, lineHeight: 1 }}>»</button>
                          </div>
                        ) : (f.units[name] ? fmt(f.units[name]) : "·")}
                      </td>
                    ))}
                  </tr>
                  </Fragment>
                  );
                })}
                <tr className="fg-meta">
                  <td>Estado</td><td>—</td>
                  {fleets.map((f) => (
                    <td key={f.id} data-current={f.id === selectedFleet.id} style={{ color: f.idle ? "var(--muted)" : f.mission === "attack" ? "var(--danger)" : "var(--carbonum)" }}>
                      {STATUS_LABEL[f.status] ?? f.status}
                      {f.scheduled ? <div className="roid-count"><CoordLink c={f.target} /> · parte em {f.launchIn}t</div>
                        : !f.idle && <div className="roid-count"><CoordLink c={f.target} /> · {f.ticksRemaining}t</div>}
                      {!f.idle && <button className="track-fleet" onClick={()=>showMap(f.id)}>Ver no mapa</button>}
                      {!f.idle && <Route3D from={f.origin} to={f.target} attack={f.mission === "attack"}
                        returning={f.status === "returning"} label={f.name} missionInfo={missionInfo(f)} liveProgress={progress(f)}
                        count={f.totalShips} units={f.units} />}
                    </td>
                  ))}
                </tr>
                <tr className="fg-meta fleet-totals">
                  <td>Naves (total)</td>
                  <td className="fleet-base-col"><span className="fleet-caption">Base</span><strong>{fmt(baseTotal)}</strong></td>
                  {fleets.map((f) => (
                    <td key={f.id} data-current={f.id === selectedFleet.id} className="roid-count" style={{ fontWeight: 600, color: f.totalShips > 0 ? "var(--fg)" : "var(--muted)" }}>
                      <span className="fleet-caption">{f.name}</span>{fmt(f.totalShips)}
                    </td>
                  ))}
                </tr>
                <tr className="fg-meta">
                  <td title="Mesmo sistema / Mesmo setor ou paralelo / Setor e paralelo diferentes">Viagem (Sis/Set/Gal)</td><td>—</td>
                  {fleets.map((f) => (
                    <td key={f.id} data-current={f.id === selectedFleet.id} className="roid-count">{f.travel.galaxia}/{f.travel.setor}/{f.travel.universo}t<FuelSummary fleet={f}/></td>
                  ))}
                </tr>
                <tr className="fg-meta">
                  <td>Espólio (M/C/P)</td><td>—</td>
                  {fleets.map((f) => {
                    const c = f.captured; const has = c.metalium || c.carbonum || c.plutonium;
                    return <td key={f.id} data-current={f.id === selectedFleet.id} className="roid-count" style={has ? { color: "var(--carbonum)" } : undefined}>
                      {has ? `${fmt(c.metalium)}/${fmt(c.carbonum)}/${fmt(c.plutonium)} roids` : "—"}
                    </td>;
                  })}
                </tr>
                <tr className="fg-meta">
                  <td>Ações</td><td>—</td>
                  {fleets.map((f) => (
                    <td key={f.id} data-current={f.id === selectedFleet.id}>
                      {recallButton(f)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            </div>
          </div>
        )}
        {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
      </div>

      {fleets.length > 0 && (
        <div className="panel" id="fg-transferir" data-guide-action={highlight === "fg-transferir"}>
          <h2>Transferir naves</h2>
          <div className="cost" style={{ marginBottom: 10 }}>
            Mova naves <b>direto de uma frota pra outra</b> (ou da Base), sem precisar descarregar antes. Escolha a origem e o destino e quantas naves de cada tipo.
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <span className="roid-count">De:</span>
            <select value={tFrom} onChange={(e) => { setTFrom(e.target.value); setTUnits({}); }}
              style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
              <option value="base">🏠 Base</option>
              {fleets.filter((f) => f.idle).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <span style={{ fontSize: 18 }}>➜</span>
            <span className="roid-count">Para:</span>
            <select value={tTo} onChange={(e) => setTTo(e.target.value)}
              style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
              <option value="">destino...</option>
              <option value="base">🏠 Base</option>
              {fleets.filter((f) => f.idle && f.id !== tFrom).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          <div className="fleet-transfer-ships" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {shipNames.filter((name) => availAt(tFrom, name) > 0).map((name) => (
              <div key={name} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 8px" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><ShipIcon name={name} size={22} /><span style={{ fontSize: 12 }}><b>{name}</b> <span className="roid-count" style={{ fontSize: 10 }}>({classeOf(name)})</span></span></span>
                <span className="roid-count" style={{ fontSize: 10, opacity: 0.85 }}>🎯 {alvosOf(name)}</span>
                <span className="roid-count">tem {fmt(availAt(tFrom, name))}</span>
                <div style={{ display: "flex", gap: 3, alignItems: "center" }}>
                  <input type="number" min={0} max={availAt(tFrom, name)} placeholder="0" value={tUnits[name] || ""}
                    onChange={(e) => setTUnits({ ...tUnits, [name]: Math.max(0, Math.min(availAt(tFrom, name), Math.floor(Number(e.target.value) || 0))) })}
                    style={{ width: 60, margin: 0, padding: "3px 4px", textAlign: "center" }} />
                  <button title="transferir tudo desta nave" disabled={busy} onClick={() => setTUnits({ ...tUnits, [name]: availAt(tFrom, name) })}
                    style={{ padding: "2px 6px", margin: 0, fontSize: 11, lineHeight: 1 }}>máx</button>
                </div>
              </div>
            ))}
            {shipNames.filter((name) => availAt(tFrom, name) > 0).length === 0 && (
              <div className="roid-count">A origem escolhida não tem naves.</div>
            )}
          </div>
          <div style={{ marginTop: 12 }}>
            <button disabled={busy || !tTo} onClick={doTransfer}>{busy ? "..." : "🔀 transferir"}</button>
          </div>
        </div>
      )}

      <div className="panel" id="fg-enviar" data-guide-action={highlight === "fg-enviar"}>
        <h2>Enviar frota</h2>
        <div className="cost" style={{ marginBottom: 10 }}>
          Digite as coordenadas do alvo, escolha a ação e a frota (carregada e na base).
          No mesmo sistema, só é possível defender. Em outro sistema, você pode atacar ou defender conforme as regras de alcance.
        </div>
        {IS_RUR && view.rur && !view.game.roundEnded && !view.planet.protection.active && loaded && !stale && dMission==="attack" && !dFake &&
          <RurTargets standings={standings} home={view.planet.coords} selection={destination.join(":")} pick={([g,s,n])=>{
            setDGalaxy(g); setDSystem(s); setDSlot(n);
          }}/>}
        {fleets.filter((f) => f.idle && f.totalShips > 0).length === 0 ? (
          <div className="roid-count">Nenhuma frota carregada na base. Transfira naves pra uma frota acima.</div>
        ) : (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className="roid-count">Setor · paralelo · slot</span>
            <input type="text" inputMode="numeric" maxLength={3} placeholder="set" title="Setor" value={dGalaxy} onChange={(e) => setDGalaxy(e.target.value.replace(/\D/g, ""))} style={{ width: 60, margin: 0, padding: "6px 6px", textAlign: "center" }} />
            <span>:</span>
            <input type="text" inputMode="numeric" maxLength={3} placeholder="par" title="Paralelo" value={dSystem} onChange={(e) => setDSystem(e.target.value.replace(/\D/g, ""))} style={{ width: 60, margin: 0, padding: "6px 6px", textAlign: "center" }} />
            <span>:</span>
            <input type="text" inputMode="numeric" maxLength={3} placeholder="slot" title="Slot" value={dSlot} onChange={(e) => setDSlot(e.target.value.replace(/\D/g, ""))} style={{ width: 60, margin: 0, padding: "6px 6px", textAlign: "center" }} />
            <select
              value={dFake ? `${dMission}_fake` : dMission}
              onChange={(e) => { const v = e.target.value; const m = v.replace("_fake", "") as "attack" | "transport"; setDFake(v.endsWith("_fake")); setDMission(m); setDTicks((t) => Math.min(t, m === "transport" ? 6 : 3)); }}
              title="Falso = a frota vai até a órbita e volta SEM engajar (finta, pra enganar o inimigo)"
              style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
              <option value="attack">⚔️ Atacar</option>
              <option value="transport">🛡️ Defender</option>
              <option value="attack_fake">🎭 Ataque falso</option>
              <option value="transport_fake">🎭 Defesa falsa</option>
            </select>
            {!dFake && (
              <select value={dTicks} onChange={(e) => setDTicks(Number(e.target.value))} title={dMission === "attack" ? "ticks de combate" : "ticks de defesa"} style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
                {/* ataque: máx 3 ticks · defesa: máx 6 */}
                {Array.from({ length: dMission === "transport" ? 6 : 3 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{dMission === "attack" ? "atacar" : "defender"} {n} tick{n > 1 ? "s" : ""}</option>
                ))}
              </select>
            )}
            <select value={dDelay} onChange={(e) => setDDelay(Number(e.target.value))} title="Envio agendado: a frota só parte daqui a N ticks (o alvo só é avisado na partida). Máx 6." style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
              <option value={0}>🕓 partir agora</option>
              {Array.from({ length: 6 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>🕓 partir em {n} tick{n > 1 ? "s" : ""}</option>
              ))}
            </select>
            <select value={dFleet} onChange={(e) => setDFleet(e.target.value)} style={{ width: "auto", margin: 0, background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
              <option value="">escolha a frota...</option>
              {fleets.filter((f) => f.idle && f.totalShips > 0).map((f) => <option key={f.id} value={f.id}>{f.name} ({fmt(f.totalShips)} naves)</option>)}
            </select>
            <button disabled={busy || !dFleet || !fullCoords || attackBlocked || envioPreview?.noFuel} onClick={dispatch}>{busy ? "..." : dDelay > 0 ? `🕓 agendar (${dDelay}t)` : "🚀 enviar"}</button>
          </div>
        )}
        {dMission === "attack" && <div role="status"><AttackLimit data={standings} target={attackTarget}/></div>}
        {dMission === "attack" && dDelay > 0 && (
          <p className="cost">Na partida, o jogo confere de novo o alcance, a proteção e os pactos. Se o ataque estiver bloqueado, a frota fica na base e o combustível é devolvido.</p>
        )}
        {/* Prévia: ticks de viagem (Sis/Set/Gal) e em qual tick o combate "bate" (Felipe). */}
        {envioPreview && (
          <div className="cost" style={{ marginTop: 8, borderTop: "1px solid var(--border)", paddingTop: 8 }}>
            🧭 <b>{envioPreview.dist}</b> · viagem <b style={{ color: "var(--accent)" }}>{envioPreview.tt}t</b>
            {" · "}<b style={{color:envioPreview.noFuel?"var(--danger)":undefined}}>⛽ {fmt(envioPreview.fuel)} plutonium{envioPreview.noFuel && " (insuficiente)"}</b>
            {dDelay > 0 && <> · parte no tick <b>#{envioPreview.partida}</b> (daqui a {dDelay}t)</>}
            {" · "}
            {envioPreview.fake
              ? <>a finta chega no tick <b style={{ color: "var(--accent)" }}>#{envioPreview.chegada}</b> e volta</>
              : envioPreview.mission === "attack"
                ? <>⚔️ o combate <b>bate no tick</b> <b style={{ color: "var(--danger)" }}>#{envioPreview.chegada}</b></>
                : <>🛡️ a defesa <b>chega no tick</b> <b style={{ color: "var(--carbonum)" }}>#{envioPreview.chegada}</b></>}
            <span className="roid-count"> (tick atual #{envioPreview.tick})</span>
            {envioPreview.sel.totalShips > 0 && <Route3D from={view.planet.coords} to={envioPreview.target}
              attack={dMission === "attack"} label={`Prévia${dFake ? " de finta" : ""} · chegada #${envioPreview.chegada}`}
              count={envioPreview.sel.totalShips} units={envioPreview.sel.units} />}
          </div>
        )}
      </div>

      <div className="panel" id="fg-criar" data-guide-action={(createGuide && !view.planet.fleetSlots) || highlight === "fg-criar"}>
        <h2>Criar frota</h2>
        {guide && createGuide && view.planet.fleetSlots > 0
          ? <p role="status">Primeira frota criada. <button onClick={guide.onBack}>Voltar às missões</button></p>
          : <div className="cost">Cada nova frota custa cinco vezes o valor da anterior. Limite de 5 frotas.</div>}
        <div className="roid-row">
          <div className="roid-label"><div>
            {nextCost && <div><b>Criar frota #{view.planet.fleetSlots + 1}</b></div>}
            {nextCost
              ? <div className="roid-count">{fmt(nextCost.metalium)} metalium · {fmt(nextCost.carbonum)} carbonum</div>
              : <div className="roid-count">Você já tem o máximo de frotas (5).</div>}
            {nextCost && nextScore && <div className="roid-count">
              Vaga +{fmt(nextScore.points)} pts · Estoque −{fmt(nextScore.points - nextScore.change)} pts
              {" · "}<b>Saldo +{fmt(nextScore.change)} pts</b>
            </div>}
          </div></div>
          {nextCost && (
            <button disabled={busy || view.planet.resources.metalium < nextCost.metalium || view.planet.resources.carbonum < nextCost.carbonum}
              onClick={() => { if (window.confirm(`Criar a frota #${view.planet.fleetSlots + 1}?\n\nCusta ${fmt(nextCost.metalium)} metalium · ${fmt(nextCost.carbonum)} carbonum.`)) act(() => api.createFleet()); }}>
              {busy ? "..." : "criar frota"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
