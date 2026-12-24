import type { GameState, Prisma } from "@prisma/client";
import { createHash, randomInt } from "node:crypto";
import { config } from "../config.js";
import { BETA2_START } from "./beta2.js";
import { NEWBIE_PROTECTION_TICKS } from "./constants.js";
import { protectedProgress } from "./protectedBot.js";
import { autonomousSlot, createClassicBot, HUMAN_SLOTS, mixedSystems, totalSlots } from "./classicSystems.js";
import { galaxyDecompose, galaxyId, galaxyWhere, PUBLIC_GALAXIES } from "./geo.js";
import { AI_SYSTEMS, MAP_SYSTEMS } from "./mapLayout.js";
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

function checkWindow(state:GameState) {
  const start=state.roundStartAt?.getTime();
  const tick=state.tickNumber;
  const now=Date.now();
  if (mixedSystems(state) && start && tick===0 && start>now) return;
  if (!mixedSystems(state) || start!==BETA2_START || tick<1 || tick>=config.roundTicks) {
    throw new Error("Disponível no Clássico misto no tick 0 antes da abertura ou durante a proteção inicial do Beta 2.");
  }
  // O tick 1 já vence na abertura. Não aplicar uma prévia se o motor estiver
  // atrasado, inclusive se a virada ocorrer durante o backup ou a transação.
  const expected=1+Math.floor((now-start)/(config.tickIntervalSeconds*1000));
  if (tick>=NEWBIE_PROTECTION_TICKS || expected>=NEWBIE_PROTECTION_TICKS)
    throw new Error("A proteção inicial terminou. Não serão criados sistemas de IA.");
  if (tick!==expected) throw new Error("Aguarde a atualização do relógio do round e gere outra prévia.");
}

export async function existingAutonomousSystems(tx:DB) {
  const planets=await tx.planet.findMany({where:{...onMap,isBot:true},
    select:{galaxy:true,system:true,slot:true,isBot:true,botProfile:true,botActive:true}});
  const ids=new Set(planets.filter(p=>autonomousSlot(p) || strategyOf(p.botProfile)).map(p=>galaxyId(p.galaxy,p.system)));
  return [...ids].sort((a,b)=>a-b).map(id=>{
    const members=planets.filter(p=>galaxyId(p.galaxy,p.system)===id);
    const leader=members.find(p=>p.slot===1);
    return {id,estrategista:strategyOf(leader?.botProfile ?? "")?.name ?? "Ausente",
      bots:members.length,ativos:members.filter(p=>p.botActive).length};
  });
}

export async function previewAutonomousSystems(tx:DB) {
  const state=await tx.gameState.findUniqueOrThrow({where:{id:1}});
  checkWindow(state);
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
  // Nunca procurar espaço nas públicas nem nas reservas de privadas.
  const blocked=AI_SYSTEMS.filter(id=>unavailable.has(id)).map(id=>{
    const {setor,paralelo}=galaxyDecompose(id);
    return setor+":"+paralelo;
  });
  if (blocked.length || AI_SYSTEMS.length!==strategies.length)
    throw new Error("Não foi possível usar os quatro sistemas de IA. Verifique "+blocked.join(", ")+". Nada foi alterado.");
  const groups=strategies.map(({profile,name,system},i)=>({id:AI_SYSTEMS[i],profile,name,system}));
  const tick=state.tickNumber;
  const token=createHash("sha256").update(JSON.stringify([state.roundStartAt,tick,groups,planets,reserved])).digest("hex").slice(0,16);
  const privateIds = new Set(reserved.filter(id=>id>=1 && id<=PUBLIC_GALAXIES));
  const existingBots = planets.filter(p=>p.isBot && reserved.includes(galaxyId(p.galaxy,p.system))).length;
  const privateCount=privateIds.size + MAP_SYSTEMS-PUBLIC_GALAXIES-groups.length;
  const capacity = (PUBLIC_GALAXIES-privateIds.size)*HUMAN_SLOTS +
    privateCount*totalSlots(true)-existingBots;
  return {groups,token,tick,bots:groups.length*totalSlots(true),capacity};
}

export async function applyAutonomousSystems(tx:DB,token:string) {
  const plan=await previewAutonomousSystems(tx);
  if (token!==plan.token) throw new Error("Tick, mapa ou inscrições mudaram. Gere outra prévia.");
  for (const group of plan.groups) {
    const galaxy=group.id, name=group.system;
    await tx.galaxyState.upsert({where:{galaxy},create:{galaxy,name},update:{name}});
    const bag=[...RACE_KEYS];
    for (let slot=1;slot<=totalSlots(true);slot++) {
      const [race]=bag.splice(randomInt(bag.length),1);
      const profile=slot===1 ? group.profile : slot%2===0 ? "raider" : "turtle";
      const label=slot===1 ? group.name : (profile==="raider"?"Vórtice ":"Bastião ")+galaxy+"-"+slot;
      await createClassicBot(tx,galaxy,slot,0,label,profile,race);
      if (plan.tick>0) {
        const bot=await tx.planet.findUniqueOrThrow({where:{galaxy_system_slot:{...galaxyWhere(galaxy),slot}}});
        const data=protectedProgress(bot,race,strategyOf(profile),plan.tick);
        await tx.planet.update({where:{id:bot.id},data});
      }
    }
    const n=await tx.planet.count({where:{...galaxyWhere(galaxy),isBot:true,botActive:true}});
    if (n!==totalSlots(true)) throw new Error("Sistema incompleto. Operação cancelada.");
  }
  const state=await tx.gameState.findUniqueOrThrow({where:{id:1}});
  checkWindow(state);
  if (state.tickNumber!==plan.tick) throw new Error("O tick mudou. Operação cancelada.");
  return plan;
}
