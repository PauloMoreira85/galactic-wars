import type {api} from "../api";
import type {Fleet3D} from "./GalaxyMap3D";

type Owned = Awaited<ReturnType<typeof api.fleets>>["fleets"][number];
type Contact = Awaited<ReturnType<typeof api.trafficAt>>["fleets"][number];
const system = (coord:string)=>coord.slice(0,coord.lastIndexOf(":"));
const slot = (coord:string)=>Number(coord.split(":")[2]);

export function progress(f:Pick<Owned,"travelTicks"|"ticksRemaining"|"status">) {
  if(f.status==="scheduled" || f.status==="idle") return 0;
  if(f.status==="engaged" || f.status==="garrison") return 1;
  // A volta antecipada percorre só o trecho já voado.
  if(!f.travelTicks) return .5;
  return Math.max(0,Math.min(1,1-f.ticksRemaining/f.travelTicks));
}

export function flightSystem(f:Pick<Owned,"origin"|"target"|"status"|"travelTicks"|"ticksRemaining">) {
  const back=f.status==="returning";
  return system((progress(f)<.5)!==back ? f.origin : f.target);
}

export function systemFlights(here:string, fleets:Owned[], radar:Contact[]):Fleet3D[] {
  const routes:Fleet3D[]=[];
  for(const f of fleets) {
    if(f.idle || !f.origin || !f.target || f.totalShips<=0 || f.status==="idle" || f.status==="scheduled") continue;
    const returning=f.status==="returning";
    const origin=returning?f.target:f.origin;
    const target=returning?f.origin:f.target;
    const local=system(origin)===here, exiting=system(target)!==here;
    const stationed=f.status==="engaged" || f.status==="garrison";
    const p=progress(f);
    // Em viagens externas, cada sistema mostra a metade mais próxima.
    if(flightSystem(f)!==here) continue;
    routes.push({id:f.id,origin,returning,stationed,exiting,
      progress:exiting?p*2:local?p:p*2-1,
      fromSlot:local?slot(origin):null,toSlot:slot(exiting?origin:target),
      mission:f.mission==="attack"?"attack":"defense",
      ownUnits:f.units,ships:f.totalShips,ticks:f.ticksRemaining});
  }
  for(const f of radar) {
    if(f.own || f.ships<=0 || system(f.target)!==here) continue;
    // O radar só informa a chegada. A aproximação é ilustrativa.
    routes.push({origin:f.origin,fromSlot:system(f.origin)===here?slot(f.origin):null,
      toSlot:slot(f.target),mission:f.mission==="attack"?"attack":"defense",
      stationed:f.status==="engaged" || f.status==="garrison",
      progress:1/(1+Math.max(0,f.ticks)),ticks:f.ticks,ships:f.ships});
  }
  return routes;
}
