import type { Prisma } from "@prisma/client";
import { createHash, randomInt } from "node:crypto";
import { autonomousSlot, createClassicBot, HUMAN_SLOTS, mixedSystems, totalSlots } from "./classicSystems.js";
import { galaxyId, galaxyWhere, PUBLIC_GALAXIES } from "./geo.js";
import { RACE_KEYS } from "./races.js";
import { onMap } from "./standings.js";

// Só o primeiro planeta de cada sistema recebe um perfil de estrategista.
// O perfil fica no planeta para sobreviver a reinícios e sair no reset do round.
const strategies = [
  {profile:"omega", name:"Ômega", system:"Império Ômega", period:18, fraction:0.62, cover:1, cap:75,
    priority:["naves","mineracao","tec","espionagem","sabotagem"]},
  {profile:"atlas", name:"Atlas", system:"Fortaleza Atlas", period:42, fraction:0.40, cover:3, cap:80,
    priority:["mineracao","tec","naves","sabotagem","espionagem"]},
  {profile:"solaris", name:"Solaris", system:"Federação Solaris", period:36, fraction:0.44, cover:1, cap:125,
    priority:["mineracao","naves","tec","espionagem","sabotagem"]},
  {profile:"fantasma", name:"Fantasma", system:"Legião Fantasma", period:26, fraction:0.55, cover:2, cap:75,
    priority:["mineracao","espionagem","sabotagem","tec","naves"]},
];
export type Strategy = typeof strategies[number];
export const strategyOf=(profile:string)=>strategies.find(s=>s.profile===profile);

type DB=Prisma.TransactionClient;
export async function previewAutonomousSystems(tx:DB) {
  const state=await tx.gameState.findUniqueOrThrow({where:{id:1}});
  if (!mixedSystems(state) || state.tickNumber!==0 || !state.roundStartAt || state.roundStartAt.getTime()<=Date.now()) {
    throw new Error("Disponível só no Clássico com sistemas mistos, no tick 0 antes do início.");
  }
  const planets=await tx.planet.findMany({where:onMap,orderBy:{id:"asc"},
    select:{id:true,isBot:true,galaxy:true,system:true,slot:true,botProfile:true}});
  if (planets.some(p=>autonomousSlot(p) || (p.isBot && strategyOf(p.botProfile)))) {
    throw new Error("Já existem bots em posições de jogadores. Não serão criados outros sistemas.");
  }
  const states=await tx.galaxyState.findMany({orderBy:{galaxy:"asc"}});
  const reserved=states.filter(s=>s.isPrivate).map(s=>s.galaxy);
  const unavailable=new Set(planets.map(p=>galaxyId(p.galaxy,p.system)));
  for (const s of states) {
    if (s.isPrivate || s.ownerPlanetId || s.name || s.flag || s.cgPlanetId || s.mePlanetId || s.mgPlanetId ||
        s.mdPlanetId || s.fundMetalium || s.fundCarbonum || s.fundPlutonium || s.taxRate || s.marketLocked ||
        s.taxMetalium!==-1 || s.taxCarbonum!==-1 || s.taxPlutonium!==-1 || s.marketFee!==20) unavailable.add(s.galaxy);
  }
  // Preferir o setor 3, nos mesmos paralelos do sorteio. Avançar só sobre sistemas vazios.
  const ids=Array.from({length:PUBLIC_GALAXIES},(_,i)=>(galaxyId(3,1)-1+i)%PUBLIC_GALAXIES+1)
    .filter(id=>!unavailable.has(id));
  if (ids.length<strategies.length) throw new Error("Não há quatro sistemas públicos vazios. Nada foi alterado.");
  const groups=strategies.map(({profile,name,system},i)=>({id:ids[i],profile,name,system}));
  const token=createHash("sha256").update(JSON.stringify([state.roundStartAt,groups,planets,reserved])).digest("hex").slice(0,16);
  const privateIds = new Set(reserved.filter(id=>id>=1 && id<=PUBLIC_GALAXIES));
  const existingBots = planets.filter(p=>p.isBot && privateIds.has(galaxyId(p.galaxy,p.system))).length;
  const capacity = (PUBLIC_GALAXIES-groups.length-privateIds.size)*HUMAN_SLOTS +
    privateIds.size*totalSlots(true)-existingBots;
  return {groups,token,bots:groups.length*totalSlots(true),capacity};
}

export async function applyAutonomousSystems(tx:DB,token:string) {
  const plan=await previewAutonomousSystems(tx);
  if (token!==plan.token) throw new Error("Mapa ou inscrições mudaram. Gere outra prévia.");
  for (const group of plan.groups) {
    const galaxy=group.id, name=group.system;
    await tx.galaxyState.upsert({where:{galaxy},create:{galaxy,name},update:{name}});
    const bag=[...RACE_KEYS];
    for (let slot=1;slot<=totalSlots(true);slot++) {
      const [race]=bag.splice(randomInt(bag.length),1);
      const profile=slot===1 ? group.profile : slot%2===0 ? "raider" : "turtle";
      const label=slot===1 ? group.name : (profile==="raider"?"Vórtice ":"Bastião ")+galaxy+"-"+slot;
      await createClassicBot(tx,galaxy,slot,0,label,profile,race);
    }
    const n=await tx.planet.count({where:{...galaxyWhere(galaxy),isBot:true,botActive:true}});
    if (n!==totalSlots(true)) throw new Error("Sistema incompleto. Operação cancelada.");
  }
  const state=await tx.gameState.findUniqueOrThrow({where:{id:1}});
  if (state.tickNumber!==0 || !state.roundStartAt || state.roundStartAt.getTime()<=Date.now()) {
    throw new Error("O round começou. Operação cancelada.");
  }
  return plan;
}
