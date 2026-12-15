import { flightSystem, systemFlights } from "./liveRoutes";
import { useContext, useEffect, useState } from "react";
import { api } from "../api";
import { CoordLink, CoordNavContext } from "./CoordLink";
import { MapGuard, setLightMaps } from "./MapGuard";
import GalaxyMap3D, { type Planet3D } from "./GalaxyMap3D";
import UniverseMap3D from "./UniverseMap3D";
import { SoftwareGalaxy, SoftwareSector } from "./SoftwareMaps";
import { systemOf } from "./MissionPaths";
import "./fleet-map.css";

type Fleet = Awaited<ReturnType<typeof api.fleets>>["fleets"][number];
type Props = {
  fleet:Fleet; fleets:Fleet[]; home:string; tick?:number;
  select:(id:string)=>void; close:()=>void;
};
const phases = {
  idle:"Na base", scheduled:"Agendada", outbound:"Em trânsito",
  returning:"Retorno", engaged:"Em combate", garrison:"Em defesa",
};

export function FleetMap({fleet,fleets,home,tick,select,close}:Props) {
  const back = fleet.status==="returning";
  const from = back ? fleet.target : fleet.origin;
  const to = back ? fleet.origin : fleet.target;
  const local = systemOf(from)===systemOf(to);
  const stationed = fleet.status==="engaged" || fleet.status==="garrison";
  const [follow,setFollow] = useState(false);
  const following=follow && !fleet.scheduled;
  const location = local || following ? flightSystem(fleet) : "";
  const [attempt,retry] = useState(0);
  const [error,setError] = useState(false);
  const [sector,setSector] = useState<Awaited<ReturnType<typeof api.galaxy>>>();
  const [galaxy,setGalaxy] = useState<Awaited<ReturnType<typeof api.universe>>>();
  const nav = useContext(CoordNavContext);
  useEffect(()=>{
    let active=true;
    setError(false);
    const [s,p] = location.split(":").map(Number);
    const pending = location ? api.galaxy(s,p).then(data=>{if(active)setSector(data);})
      : api.universe().then(data=>{if(active)setGalaxy(data);});
    pending.catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[location,attempt,tick]);

  function scene() {
    if(error) return <div role="alert">Falha ao consultar o mapa. <button onClick={()=>retry(n=>n+1)}>Tentar novamente</button></div>;
    if(!location && galaxy) {
      const props = {galaxies:galaxy.galaxies,myCoord:home,fleets:[fleet],
        onNavigate:(s:number,p:number,coord?:string)=>nav?.(coord ?? [s,p].join(":"),true)};
      const missing = [from,to].some(c=>!galaxy.galaxies.some(g=>g.coord===systemOf(c)));
      if(missing) return <p>Uma das coordenadas está fora do mapa disponível.</p>;
      return <MapGuard fallback={<SoftwareGalaxy {...props}/>}>
        <UniverseMap3D {...props} tick={tick}/>
      </MapGuard>;
    }
    if(location && sector && [sector.galaxy,sector.system].join(":")===location) {
      const planets:Planet3D[] = sector.slots.filter(sl=>sl.occupied).map(sl=>{
        const coord = location+":"+sl.slot;
        return {slot:sl.slot,coord,name:sl.name??"",commander:sl.commander??"",
          skin:sl.skin??"terra",roids:sl.roids??0,score:sl.score,online:sl.online===true,
          status:coord===home?"self":systemOf(home)===location?"ally":"neutral"};
      });
      if(![from,to].filter(c=>systemOf(c)===location).every(c=>planets.some(p=>p.coord===c))) return <p>Um dos planetas já não está disponível no sistema.</p>;
      const routes=systemFlights(location,[fleet],[]);
      const props = {name:"Sistema "+location+(sector.name?" · "+sector.name:""), planets, fleets:routes};
      return <MapGuard key={fleet.id+":"+location+":"+attempt} fallback={<SoftwareSector {...props} retry={()=>{setLightMaps(false); retry(n=>n+1);}}/>}>
        <GalaxyMap3D {...props} followId={following?fleet.id:undefined}/>
      </MapGuard>;
    }
    return <p role="status">Carregando mapa…</p>;
  }
  return <section id="fleet-map" className="panel" aria-label="Movimentação de frotas">
    <header>
      <select aria-label="Frota no mapa" value={fleet.id} onChange={e=>select(e.target.value)}>
        {fleets.filter(f=>!f.idle).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <strong>{phases[fleet.status]} · {fleet.totalShips.toLocaleString("pt-BR")} naves</strong>
      <span><CoordLink c={from} focus3D/> → <CoordLink c={to} focus3D/></span>
      {fleet.scheduled ? <span>Parte em {fleet.launchIn} ticks</span> :
        !stationed && <span>Chegada em {fleet.ticksRemaining} ticks</span>}
      {!fleet.scheduled && <button type="button" className="follow-flight" aria-pressed={following}
        onClick={()=>setFollow(!following)}>{following?"Visão geral":"Seguir frota"}</button>}
      <button onClick={close}>Fechar mapa</button>
    </header>
    {scene()}
    <small>{fleet.scheduled?"Partida agendada":stationed?"Em órbita":"Posição estimada por tick"} · {location?"Sistema "+location:"Galáxia 3D"} · {back?"Retorno":fleet.mission==="attack"?"Ataque":"Defesa"}</small>
  </section>;
}
