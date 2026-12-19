import type { Planet } from "@prisma/client";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { attackRange } from "./attackRange.js";
import { isUnitUnlocked, radarVisibleCount, unitsOfRace } from "./catalog.js";
import { mixedSystems } from "./classicSystems.js";
import { isProtected, NEWBIE_PROTECTION_TICKS, nextFleetSlotCost, nextRoidCost } from "./constants.js";
import { buildUnit, parseTech, startUpgrade } from "./fleet.js";
import { createFleet, dispatchFleet, setFleetComposition } from "./galaxy.js";
import { galaxyId, type Coords } from "./geo.js";
import { isRaceKey } from "./races.js";
import { buildRoid } from "./roids.js";
import { onMap, scorePlanets } from "./standings.js";
import { levelOf, reqsMet, TECHS, techQueueBusy, upgradeCost } from "./tech.js";
import { addUnits, parseUnits, totalUnits, type UnitMap } from "./unitmap.js";

const systemOf = (p:Coords) => galaxyId(p.galaxy,p.system);
const coord = (p:Coords) => [p.galaxy,p.system,p.slot].join(":");
const priorities = ["centroMineracao","fundicaoCacas","extracaoCristal","minaCristal",
  "pesqMultiplosPropulsores","producaoCorvetas","mecanicaQuantica","geradorSubvacuo"];
const development = [...TECHS].filter(t=>["naves","mineracao","tec"].includes(t.category))
  .sort((a,b)=>(priorities.includes(a.key)?priorities.indexOf(a.key):100+a.baseCost.metalium)
    -(priorities.includes(b.key)?priorities.indexOf(b.key):100+b.baseCost.metalium));

// Decisões com o orçamento do próprio planeta. As ações públicas fazem a
// verificação definitiva, descontam custos e usam as filas normais do Clássico.
async function develop(bot:Planet,race:string,tick:number) {
  if (!isRaceKey(race)) return;
  const orders = await prisma.buildOrder.findMany({where:{planetId:bot.id}});
  const levels = parseTech(bot.tech);
  let m=bot.metalium,c=bot.carbonum;
  for (const def of development) {
    const level=levelOf(levels,def.key);
    if (level>=def.max || !reqsMet(def,levels) || techQueueBusy(def,orders)) continue;
    const cost=upgradeCost(def,level);
    if (m<cost.metalium || c<cost.carbonum) continue;
    orders.push(await startUpgrade(bot.id,def.key));
    m-=cost.metalium;
    c-=cost.carbonum;
  }
  const resources = [
    ["metalium",bot.roidMetalium,m],["carbonum",bot.roidCarbonum,c],
    ["plutonium",bot.roidPlutonium,bot.plutonium],
  ] as const;
  for (const [key,n,stock] of resources) {
    const cost = nextRoidCost(key,n)[key];
    if (n>=60 || cost>stock/2) continue;
    await buildRoid(bot.id,key);
    if (key==="metalium") m-=cost;
    if (key==="carbonum") c-=cost;
  }
  if (!levels.fundicaoCacas || orders.some(o=>o.kind==="ship")) return;
  const cycle = Math.floor(tick/4)+systemOf(bot);
  const roider = bot.botProfile==="raider" && cycle%4===0;
  const options=unitsOfRace(race).filter(u=>!!u.roider===roider && isUnitUnlocked(race,u,levels));
  if (!options.length) return;
  const unit=options[cycle%options.length];
  const count=Math.min(120,Math.floor(Math.min(m/Math.max(1,unit.m),c/Math.max(1,unit.c),
    bot.plutonium/Math.max(1,unit.p))/3));
  if (count>0) await buildUnit(bot.id,unit.nome,count);
}

async function send(bot:Planet, target:Planet, defense:boolean) {
  // Uma frota por bot, reaproveitada quando volta. Nunca compra uma nova por tentativa.
  let fleet=await prisma.fleet.findFirst({where:{ownerPlanetId:bot.id}});
  if (fleet && fleet.status!=="idle") return false;
  const units=addUnits(parseUnits(bot.units),parseUnits(fleet?.units));
  const load:UnitMap={};
  for (const [name,n] of Object.entries(units)) load[name]=Math.floor(n/2);
  if (!totalUnits(load)) return false;
  if (!fleet) {
    const cost=nextFleetSlotCost(bot.fleetSlots);
    if (!cost || bot.metalium<cost.metalium || bot.carbonum<cost.carbonum) return false;
    fleet=await createFleet(bot.id);
  }
  await setFleetComposition(bot.id,fleet.id,load);
  try {
    await dispatchFleet(bot.id,fleet.id,target,defense?"transport":"attack",defense?6:3,false,0,target.id);
    return true;
  } catch (e) {
    // Ex.: combustível insuficiente, sabotagem ou escudo ligado durante a decisão.
    await setFleetComposition(bot.id,fleet.id,Object.fromEntries(Object.keys(load).map(n=>[n,0])));
    if (e instanceof Error && !(e instanceof TypeError) && !("code" in e)) return false;
    throw e;
  }
}

// Chamado uma vez após uma virada efetiva e fora da fila de escrita. Uma
// retomada após indisponibilidade não dispara uma rajada de ataques retroativos.
export async function runClassicBots(tick:number) {
  const state=await prisma.gameState.findUnique({where:{id:1}});
  if (!mixedSystems(state) || state.tickNumber!==tick || tick<=0 || tick>=config.roundTicks) return;
  const planets=await prisma.planet.findMany({where:onMap,include:{user:{select:{race:true}}}});
  const inhabited=new Set(planets.filter(p=>!p.isBot).map(systemOf));
  const bots=planets.filter(p=>p.isBot && p.botActive && !p.onVacation && !p.pendingDeleteTick && inhabited.has(systemOf(p)));
  const fleets=await prisma.fleet.findMany({select:{ownerPlanetId:true,units:true,mission:true,status:true,
    targetGalaxy:true,targetSystem:true,targetSlot:true}});
  const ranked=scorePlanets(planets,fleets);
  const threats=new Set(fleets.filter(f=>f.mission==="attack" && ["outbound","engaged"].includes(f.status)
    && radarVisibleCount(parseUnits(f.units))>0).map(f=>[f.targetGalaxy,f.targetSystem,f.targetSlot].join(":")));
  for (const bot of bots) {
    try {
      const age=tick-bot.createdTick;
      const home=systemOf(bot);
      if (age>0 && age%4===1) await develop(bot,bot.user.race,tick);
      if (tick<NEWBIE_PROTECTION_TICKS || isProtected(bot,tick) || threats.has(coord(bot))) continue;
      const defense=bot.botProfile==="turtle";
      if (defense) {
        const neighbor=planets.find(p=>p.id!==bot.id && systemOf(p)===home && threats.has(coord(p))
          && !p.onVacation && !p.pendingDeleteTick && !isProtected(p,tick));
        if (neighbor) await send(bot,neighbor,true);
      } else if ((tick+home*7)%24===0) {
        const mine=ranked.find(r=>r.planet.id===bot.id)!;
        const range=await attackRange(prisma,bot,mine.score,tick);
        const options=ranked.filter(r=>inhabited.has(r.systemId) && !range.block(r.planet,r.score));
        if (!options.length) continue;
        const target=options[Math.floor(Math.random()*options.length)].planet;
        await send(bot,target,false);
      }
    } catch (error) {
      console.error("[bots clássico] ação ignorada",tick,coord(bot),error instanceof Error?error.message:"falha");
    }
  }
}
