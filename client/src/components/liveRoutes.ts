import type {api} from "../api";
import type {Fleet3D} from "./GalaxyMap3D";
import type {Mission} from "./MissionPaths";

type Owned = Awaited<ReturnType<typeof api.fleets>>["fleets"][number];
type Contact = Awaited<ReturnType<typeof api.trafficAt>>["fleets"][number];
const system = (coord:string)=>coord.slice(0,coord.lastIndexOf(":"));
const slot = (coord:string)=>Number(coord.split(":")[2]);

// O radar já foi filtrado pelo servidor. Nunca inferir classe ou quantidade oculta.
export function galaxyMissions(home:string, fleets:Owned[], radar:Contact[]=[]):Mission[] {
  const missions:Mission[] = [...fleets];
  const occurrences = new Map<string,number>();
  const coord = /^[1-9]\d*:[1-9]\d*:[1-9]\d*$/;
  for (const f of radar) {
    if (f.own || !(f.ships>0) || !coord.test(f.origin) || !coord.test(f.target) || system(f.target)!==system(home)) continue;
    if (f.status!=="outbound" && f.status!=="engaged" && f.status!=="garrison") continue;
    if (f.mission!=="attack" && f.mission!=="transport") continue;
    // Há frotas simultâneas na mesma rota. O radar não expõe o id privado.
    const key = `radar:${f.origin}>${f.target}:${f.mission}`;
    const n = (occurrences.get(key) ?? 0)+1;
    occurrences.set(key,n);
    missions.push({id:key+":"+n, name:"Radar · Slot "+slot(f.target), radar:true,
      origin:f.origin,target:f.target,status:f.status,mission:f.mission,
      totalShips:f.ships,ticksRemaining:f.ticks,units:{}});
  }
  return missions;
}

export function currentMission(missions:Mission[],chosen:string) {
  return missions.find(f=>f.id===chosen) ?? missions.find(f=>f.radar && f.mission==="attack") ?? missions[0];
}

// Nas saídas externas toSlot identifica a âncora local, não o destino remoto.
export function atPlanet(f:Fleet3D,slot:number){
  if(f.stationed)return f.toSlot===slot?"orbit":null;
  if(f.fromSlot===slot)return "out";
  if(!f.exiting && f.toSlot===slot)return "in";
  return null;
}

export function flightColor(f:Fleet3D){
  return f.returning?"#83ceff":f.mission==="attack"?"#ff825e":"#50edbd";
}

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

// O setor tem precedência. No mesmo setor usamos o sentido do paralelo.
export function edgeSide(here:string,remote:string) {
  const [sector,ring]=here.split(":").map(Number);
  const [s,p]=remote.split(":").map(Number);
  return (s-sector || p-ring)>0 ? -1 : 1;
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
    if(exiting && (!local || stationed)) continue;
    routes.push({id:f.id,origin,returning,stationed,exiting,
      progress:p,name:f.name,target,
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
  for(const side of [-1,1]){
    const lane=routes.filter(f=>{
      if(f.stationed || (!f.exiting && f.fromSlot!==null))return false;
      const remote=f.exiting?f.target:f.origin;
      return remote && edgeSide(here,remote)===side;
    });
    lane.sort((a,b)=>Number(!!b.id)-Number(!!a.id));
    const owned=lane.filter(f=>f.id).length;
    lane.forEach((f,i)=>{
      f.side=side;
      f.lane=f.id ? .20+.60*(i+.5)/owned : .14+.72*(i+.5)/lane.length;
    });
  }
  return routes;
}
