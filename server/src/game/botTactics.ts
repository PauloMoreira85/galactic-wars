import type { Fleet, Planet } from "@prisma/client";
import { radarVisibleCount, unitByName } from "./catalog.js";
import { galaxyId, type Coords } from "./geo.js";
import { fuelByDistance, galaxyPenalty, travelTime } from "./travel.js";
import { parseUnits, totalUnits, type UnitMap } from "./unitmap.js";
import type { ClasseCode, UnitRow } from "./unitTable.js";

export const homeOf=(p:Coords)=>galaxyId(p.galaxy,p.system);
export const addressOf=(p:Coords)=>[p.galaxy,p.system,p.slot].join(":");
export const destinationOf=(f:Pick<Fleet,"targetGalaxy"|"targetSystem"|"targetSlot">)=>
  [f.targetGalaxy,f.targetSystem,f.targetSlot].join(":");

const classes:[ClasseCode,RegExp][]=[
  ["Ca",/\b(?:cacas?|ca)\b/],["Co",/\b(?:corvetas?|co)\b/],
  ["Fr",/\b(?:fragatas?|fr)\b/],["De",/\b(?:destroyers?|destruidores?|anti de)\b/],
  ["Cr",/\b(?:cruzador(?:es)?|cr)\b/],["Na",/\b(?:naves? maes?|anti na)\b/],
];

// Só aceita um pedido para defender o próprio remetente. Texto livre não
// escolhe coordenadas, quantidades, alvos de ataque nem credenciais.
export function supportRequest(body:string):ClasseCode|"any"|null {
  const text=body.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
    .replace(/[^a-z0-9]+/g," ").replace(/\banti(?=[a-z])/g,"anti ").trim();
  const command=text.replace(/\b(?:sob|sofrendo um|recebendo um|recebi um) ataque\b/g,"");
  if (/\b(?:nao|cancel\w*|recua\w*|ataque|atacar|ataquei|ataquem|retorn\w*|sem)\b/.test(command)) return null;
  const types=classes.filter(([,pattern])=>pattern.test(text));
  if (types.length>1) return null;
  if (types.length===1 && /\b(?:anti|contra|defesa|reforcos?|defenda|manda|envie|envia|preciso)\b/.test(text)) return types[0][0];
  if (/\b(?:anti|contra)\b/.test(text)) return null;
  return /\b(?:defesa|defenda|defende|reforcos?|socorro|sob ataque|sendo atacad[oa])\b/.test(text) ? "any" : null;
}

// A decisão usa exclusivamente o que o radar mostra. Nem a composição oculta
// nem a indicação interna de finta entram na escolha da defesa.
type Contact = Pick<Fleet,"targetGalaxy"|"targetSystem"|"targetSlot"|"status"|"mission"|"units"|"arriveTick"|"battleStartTick">;
export type Threat={address:string;arrival:number;visible:number};
export function threatsOf(fleets:Contact[]):Threat[] {
  const threats:Threat[]=[];
  for (const f of fleets) {
    if (f.mission!=="attack" || !["outbound","engaged"].includes(f.status)) continue;
    const visible=radarVisibleCount(parseUnits(f.units));
    const arrival=f.status==="engaged" ? f.battleStartTick??f.arriveTick : f.arriveTick;
    if (visible) threats.push({address:destinationOf(f),arrival,visible});
  }
  return threats.sort((a,b)=>a.arrival-b.arrival || b.visible-a.visible);
}

// Diversifica os alvos que a frota consegue atingir, usando a tabela da raça.
// Roiders só fazem parte da estratégia de ataque.
export function productionChoice(ships:UnitRow[],stock:UnitMap,raider:boolean) {
  const combat=ships.filter(s=>!s.roider && s.alvos.length);
  const escort=combat.reduce((n,s)=>n+(stock[s.nome]??0),0);
  const raiders=ships.filter(s=>s.roider);
  if (raider && escort>=12 && raiders.length && raiders.reduce((n,s)=>n+(stock[s.nome]??0),0)<escort/12) {
    return raiders[0];
  }
  const coverage = new Map<ClasseCode,number>();
  for (const s of combat) for (const target of s.alvos) {
    coverage.set(target,(coverage.get(target)??0)+(stock[s.nome]??0));
  }
  const value=(s:UnitRow)=>Math.min(...s.alvos.map(t=>coverage.get(t)??0))+(stock[s.nome]??0);
  return combat.sort((a,b)=>value(a)-value(b) || (raider ? b.pfog-a.pfog : b.fusel-a.fusel))[0];
}

export function formation(stock:UnitMap,from:Coords,to:Coords,propulsion:number,plutonium:number,
  fraction:number,defense?:{against:ClasseCode|"any";inTicks:number}) {
  const origin=homeOf(from), target=homeOf(to);
  const load:UnitMap={};
  for (const [name,n] of Object.entries(stock)) {
    const ship=unitByName(name);
    if (!ship || n<2) continue;
    if (defense) {
      if (ship.roider || (defense.against!=="any" && !ship.alvos.includes(defense.against))) continue;
      if (travelTime(origin,target,{[name]:1},propulsion)>defense.inTicks+2) continue;
    }
    load[name]=Math.max(1,Math.floor(n*fraction));
  }
  const travel=()=>travelTime(origin,target,load,propulsion);
  // Quando possível, chegar na primeira rodada sem atrasar a escolta por uma nave lenta.
  if (defense && Object.keys(load).some(n=>travelTime(origin,target,{[n]:1},propulsion)<=defense.inTicks)) {
    for (const n of Object.keys(load)) if (travelTime(origin,target,{[n]:1},propulsion)>defense.inTicks) delete load[n];
  }
  const fuel=fuelByDistance(load)[galaxyPenalty(origin,target)];
  if (fuel>plutonium) for (const key of Object.keys(load)) load[key]=Math.floor(load[key]*plutonium/fuel);
  if (!totalUnits(load) || !Object.keys(load).some(n=>load[n]>0 && !unitByName(n)?.roider)) return null;
  const delay=defense?Math.max(0,defense.inTicks-travel()-3):0;
  if (delay>6) return null;
  return {load,delay,travel:travel()};
}

// Prioriza oportunidades com roids e viagens curtas, sem consultar o hangar inimigo.
export function objective(bot:Planet, row:{planet:Planet;roids:number;score:number}, score:number) {
  const distance=galaxyPenalty(homeOf(bot),homeOf(row.planet));
  const relative=row.score/Math.max(1,score);
  return (row.roids+1)/((1+distance/4)*Math.max(1,relative));
}
