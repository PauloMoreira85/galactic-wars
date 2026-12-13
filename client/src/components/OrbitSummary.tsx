import type { api, PlanetView } from "../api";
import "./orbit-summary.css";

export type Radar = Awaited<ReturnType<typeof api.traffic>>;

export function OrbitSummary({view,radar,shipyard,producing,go,openOrbit}:{
  view:PlanetView; radar:Radar|null; shipyard:number; producing:boolean;
  go:(page:"naves"|"frotas"|"trafego"|"tecnologia")=>void;
  openOrbit:(coord:string)=>void;
}) {
  const home = view.planet.coords;
  const docked = view.units.reduce((sum,u)=>sum+u.count,0);
  const ships = view.queue.filter(q=>q.kind==="ship");
  const incoming = (radar?.fleets ?? []).filter(f=>f.toMe && !f.own && f.ships>0)
    .map(f=>({...f,name:f.fleetName,remote:f.origin,incoming:true}));
  const mine = (radar?.movements?.find(m=>m.coords===home)?.fleets ?? [])
    .map(f=>({...f,remote:f.target,incoming:false}));
  const routes = [...incoming,...mine].sort((a,b)=>a.ticks-b.ticks);
  return <section className="orbit-summary" aria-label="Comando orbital">
    <div className="orbit-stats">
      <button onClick={()=>go("frotas")}><small>Na base</small><b>{docked.toLocaleString("pt-BR")} {docked===1?"nave":"naves"}</b></button>
      <button onClick={()=>go(shipyard || ships.length ? "naves":"tecnologia")}>
        <small>{shipyard ? "Estaleiro · Nv. "+shipyard : "Produção naval"}</small>
        <b>{ships.length ? producing ? "Em produção" : "Pausada" : shipyard ? "Disponível" : "Sem fila"}</b>
      </button>
      <button onClick={()=>go("trafego")}><small>Radar orbital</small><b>{radar ? routes.length+" "+(routes.length===1?"missão":"missões") : "Sem dados"}</b></button>
    </div>
    {routes.length>0 && <div className="orbit-routes">
      {routes.slice(0,3).map((f,i)=>{
        const inbound=f.incoming || f.status==="returning";
        const status=f.status==="engaged"?"Em combate":f.status==="garrison"?"Em defesa":
          f.status==="returning"?"Retorno":f.mission==="attack"?"Ataque":"Defesa";
        return <button key={i} data-alert={f.incoming && f.mission==="attack"}
          onClick={()=>openOrbit(f.remote)} title={"Ver órbita de "+f.remote}>
          <span>{status} · {f.name}</span>
          <b>{inbound?f.remote:home} → {inbound?home:f.remote}</b>
          <span>{f.status==="engaged" || f.status==="garrison" ? "Em posição" : f.ticks+" "+(f.ticks===1?"tick":"ticks")}</span>
        </button>;
      })}
      {routes.length>3 && <button onClick={()=>go("trafego")}>Ver todas as missões ({routes.length})</button>}
    </div>}
  </section>;
}
