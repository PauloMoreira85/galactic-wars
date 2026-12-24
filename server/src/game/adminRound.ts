import { prisma } from "../db.js";
import { config } from "../config.js";
import { beta2Registration, BETA2_START, withPublicSlots } from "./beta2.js";
import { RUR_PREFILL, RUR_BOTS_PER_GALAXY } from "./constants.js";
import { mixedSystems, humanSlots, autonomousSlot } from "./classicSystems.js";
import { galaxyDecompose, galaxyId, NUM_PARALELOS } from "./geo.js";
import { MAP_SECTORS, MAP_SYSTEMS, reservedFor } from "./mapLayout.js";
import { RACES, RACE_KEYS, isRaceKey } from "./races.js";

export async function adminRound(includeContacts: boolean, now = Date.now()) {
  const [state, privateSystems, users] = await prisma.$transaction(async db => {
    const state = await db.gameState.findUnique({where:{id:1}, select:{roundStartAt:true,tickNumber:true,classicBots:true}});
    const privateSystems = await db.galaxyState.findMany({where:{isPrivate:true},select:{galaxy:true}});
    // O resumo não precisa carregar nomes, celulares ou endereços de e-mail.
    const users = await db.user.findMany({
      select:{
        lastSeen:true, race:true, raceRound:true,
        username:includeContacts, fullName:includeContacts, email:includeContacts,
        whatsapp:includeContacts, createdAt:includeContacts,
        planet:{select:{
          galaxy:true, system:true, slot:true, isBot:true, pendingDeleteTick:true,
          name:includeContacts, createdAt:includeContacts,
        }},
      },
      orderBy:includeContacts ? {lastSeen:"asc"} : undefined,
    });
    return [state, privateSystems, users] as const;
  });
  const rur = RUR_PREFILL || RUR_BOTS_PER_GALAXY > 0;
  const mixed = mixedSystems(state);
  const slots = humanSlots(mixed);
  const start = state?.roundStartAt?.getTime() ?? null;
  const beta = rur || config.dailySchedule ? null : beta2Registration(state,config.roundTicks,now);
  const preparing = !!beta && start !== BETA2_START;
  const reserved = new Set(privateSystems.map(s=>s.galaxy));
  const systems = Array.from({length:MAP_SYSTEMS},(_,i)=>{
    const {setor,paralelo}=galaxyDecompose(i+1);
    const reservation=reserved.has(i+1) ? undefined : reservedFor(i+1);
    return {coord:setor+":"+paralelo,private:reserved.has(i+1),autonomous:false,occupied:0,players:0,
      ...(reservation ? {reservedFor:reservation} : {})};
  });
  const races = RACE_KEYS.map(key=>({key,name:RACES[key].name,players:0}));
  let enrolled=0, online=0, active=0;
  const contacts=[];
  for(const user of users){
    const p=user.planet;
    const system=p && p.galaxy>=1 && p.galaxy<=MAP_SECTORS && p.system>=1 && p.system<=NUM_PARALELOS
      ? systems[galaxyId(p.galaxy,p.system)-1] : undefined;
    if (mixed && system && !system.private && p && autonomousSlot(p)) {
      system.autonomous=true;
      delete system.reservedFor;
    }
    if (system && !preparing && (system.private || !(mixed && p?.isBot))) system.occupied++;
    if (p?.isBot) continue;
    const registered=!!(system && p && !p.pendingDeleteTick && !preparing &&
      (start==null || user.raceRound?.getTime()===start));
    const elapsed=now-user.lastSeen.getTime();
    const activity=elapsed<5*60_000?"online":elapsed<24*60*60_000?"today":"away";
    if (registered && system) {
      enrolled++;
      system.players++;
      if (activity==="online") online++;
      if (activity!=="away") active++;
      const race=races.find(r=>r.key===user.race);
      if (race) race.players++;
    }
    if (includeContacts) {
      contacts.push({
        username:user.username, fullName:user.fullName, email:user.email, whatsapp:user.whatsapp,
        createdAt:user.createdAt, lastSeen:user.lastSeen, race:user.race, activity, registered,
        raceName:p && isRaceKey(user.race) ? RACES[user.race].name : null,
        planet:p?.name ?? null, coords:p && system ? system.coord+":"+p.slot : null,
        registeredAt:registered && start===BETA2_START ? p?.createdAt : null,
      });
    }
  }
  const available=preparing ? null : systems.reduce((sum,s)=>sum+(s.private||s.autonomous||s.reservedFor?0:Math.max(0,slots-s.occupied)),0);
  return {
    now, beta:withPublicSlots(beta,available!==0), title:rur?"Partida rápida":beta || start===BETA2_START?"Round Beta 2":"Round atual",
    startsAt:beta?.startsAt ?? start, tick:preparing ? 0 : state?.tickNumber ?? 0,
    ended:(!beta || beta.phase==="closed") && !!state && state.tickNumber>=config.roundTicks,
    enrolled, online, active, systems, races, slots, available, mixed,
    privateSlots: humanSlots(mixed,true),
    ...(includeContacts ? {contacts} : {}),
  };
}
