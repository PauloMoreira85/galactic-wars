import { progress } from "./liveRoutes";
import { useContext, useEffect, useState } from "react";
import { api } from "../api";
import { CoordLink, CoordNavContext } from "./CoordLink";
import { MapGuard } from "./MapGuard";
import GalaxyMap3D, { type Fleet3D, type Planet3D } from "./GalaxyMap3D";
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
  const location = local ? systemOf(to) : "";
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
    if(!local && galaxy) {
      const props = {galaxies:galaxy.galaxies,myCoord:home,fleets:[fleet],
        onNavigate:(s:number,p:number,coord?:string)=>nav?.(coord ?? [s,p].join(":"),true)};
      const missing = [from,to].some(c=>!galaxy.galaxies.some(g=>g.coord===systemOf(c)));
      if(missing) return <p>Uma das coordenadas está fora do mapa disponível.</p>;
      return <MapGuard fallback={<SoftwareGalaxy {...props}/>}>
        <UniverseMap3D {...props} tick={tick}/>
      </MapGuard>;
    }
    if(local && sector && [sector.galaxy,sector.system].join(":")===location) {
      const planets:Planet3D[] = sector.slots.filter(sl=>sl.occupied).map(sl=>{
        const coord = location+":"+sl.slot;
        return {slot:sl.slot,coord,name:sl.name??"",commander:sl.commander??"",
          skin:sl.skin??"terra",roids:sl.roids??0,score:sl.score,online:sl.online===true,
          status:coord===home?"self":"ally"};
      });
      if(![from,to].every(c=>planets.some(p=>p.coord===c))) return <p>Um dos planetas já não está disponível no sistema.</p>;
      const routes:Fleet3D[] = fleet.scheduled ? [] : [{
        progress:progress(fleet), origin:from, fromSlot:Number(from.split(":")[2]),toSlot:Number(to.split(":")[2]),
        ticks:fleet.ticksRemaining,ships:fleet.totalShips,stationed,ownUnits:fleet.units,returning:back,
        mission:fleet.mission==="attack"?"attack":"defense"
      }];
      const props = {name:sector.name || location, planets, fleets:routes};
      return <MapGuard key={fleet.id+attempt} fallback={<SoftwareSector {...props} retry={()=>retry(n=>n+1)}/>}>
        <GalaxyMap3D {...props}/>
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
      <button onClick={close}>Fechar mapa</button>
    </header>
    {scene()}
    <small>Trajeto ilustrativo · {local?"Sistema 3D":"Galáxia 3D"} · {fleet.mission==="attack"?"Ataque":"Defesa"}</small>
  </section>;
}
