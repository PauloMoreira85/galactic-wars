import type { Fleet, Planet } from "@prisma/client";
import { config } from "../config.js";
import { prisma, withWrite } from "../db.js";
import { AGENTS, AGENT_FULL_NAME, parseAgents, spySuccessChance, stringifyAgents } from "./agents.js";
import { addressOf, homeOf } from "./botTactics.js";
import { isInvisibleShip, unitByName } from "./catalog.js";
import { isProtected } from "./constants.js";
import { parseTech } from "./fleet.js";
import { hasActiveTreaty } from "./governance.js";
import { isLinked } from "./ipguard.js";
import { addNews } from "./news.js";
import { totalRoids } from "./roids.js";
import { availableSabotages, executeSabotage, SABOTAGES } from "./sabotage.js";
import { espionageLevel } from "./tech.js";
import type { ClasseCode } from "./unitTable.js";
import { addUnits, parseUnits, totalUnits } from "./unitmap.js";

// O militar estima a força total visível. Com um duplo, considerar apenas as
// naves na base e nas frotas paradas, inclusive as invisíveis.
export function assessDefense(agent:"D"|"M", hangar:string, fleets:Pick<Fleet,"status"|"units">[]) {
  const units=fleets.reduce((u,f)=>agent==="M" || f.status==="idle" ?
    addUnits(u,parseUnits(f.units)):u,parseUnits(hangar));
  const classes=new Map<ClasseCode,number>();
  let size=0;
  for (const [name,n] of Object.entries(units)) {
    if (agent==="M" && isInvisibleShip(name)) continue;
    const ship=unitByName(name);
    if (!ship || ship.roider) continue;
    classes.set(ship.classe,(classes.get(ship.classe)??0)+n);
    size+=n;
  }
  return {size,focus:[...classes].sort((a,b)=>b[1]-a[1])[0]?.[0]};
}

export function scout(botId:string, targetId:string, tick:number) {
  return withWrite(async()=>{
    const me=await prisma.planet.findUnique({where:{id:botId}});
    if (!me?.isBot || me.botProfile!=="fantasma" || me.onVacation || isProtected(me,tick)) return;
    const agents=parseAgents(me.agents);
    const level=espionageLevel(parseTech(me.tech));
    const agent=(["D","M"] as const).find(k=>agents[k]>0 && level>=AGENTS[k].level);
    if (!agent || !agents.AE) return;
    const target=await prisma.planet.findUnique({where:{id:targetId},include:{user:{select:{race:true}}}});
    if (!target || target.onVacation || target.pendingDeleteTick || isProtected(target,tick) ||
        homeOf(target)===homeOf(me) || await hasActiveTreaty(homeOf(me),homeOf(target)) ||
        await isLinked(me.userId,target.userId)) return;
    const clock=await prisma.gameState.findUniqueOrThrow({where:{id:1}});
    if (clock.tickNumber!==tick) return;
    agents[agent]--;
    const spent=await prisma.planet.updateMany({where:{id:me.id,agents:me.agents},data:{agents:stringifyAgents(agents)}});
    if (!spent.count) return;
    const ce=parseAgents(target.agents).CE??0;
    const chance=spySuccessChance(agents.AE,totalRoids(me),ce,totalRoids(target),target.user.race);
    if (Math.random()>=chance) {
      if (ce) await addNews(target.id,tick,`🛡️ Sua contra-espionagem barrou um ${AGENT_FULL_NAME[agent]} de ${me.name} (${addressOf(me)})`);
      return;
    }
    await addNews(target.id,tick,`🛰️ Você foi espionado (${AGENT_FULL_NAME[agent]}) por ${me.name} (${addressOf(me)})`);
    const fleets=await prisma.fleet.findMany({where:{ownerPlanetId:target.id},select:{status:true,units:true}});
    return assessDefense(agent,target.units,fleets);
  });
}

export async function sabotageAfterLaunch(botId:string,target:Planet,tick:number) {
  const me=await prisma.planet.findUniqueOrThrow({where:{id:botId}});
  const unlocked=availableSabotages(me.tech);
  const pending=await prisma.sabotageOrder.findMany({where:{saboteurPlanetId:me.id}});
  if (pending.length>=2) return;
  for (const key of ["virus","blackout","explosao_mina"]) {
    if (!unlocked.includes(key) || pending.some(o=>o.key===key)) continue;
    const op=SABOTAGES.find(s=>s.key===key)!;
    if (me.plutonium<op.plut || me.stealth<op.stealthCost || tick+op.ticks>=config.roundTicks) continue;
    const {galaxy,system,slot}=target;
    await executeSabotage(me.id,{galaxy,system,slot},key,{id:target.id,tick});
    return;
  }
}

// Cada bot só envia um ataque por vez. Comparar com o primeiro relatório
// da própria frota, mesmo depois de uma reinicialização do servidor.
export async function heavyLosses(fleet:Pick<Fleet,"status"|"mission"|"battleStartTick"|"ownerPlanetId"|"units">) {
  if (fleet.status!=="engaged" || fleet.mission!=="attack" || fleet.battleStartTick==null) return false;
  const first=await prisma.battleReport.findFirst({
    where:{attackerPlanetId:fleet.ownerPlanetId,winner:"engaged",tick:fleet.battleStartTick},
    select:{report:true},
  });
  if (!first) return false;
  const rows=JSON.parse(first.report).yourSide as {before:number}[]|undefined;
  const sent=rows?.reduce((n,row)=>n+row.before,0)??0;
  return totalUnits(parseUnits(fleet.units))*3<sent;
}
