import type { BuildOrder, Planet } from "@prisma/client";
import type { Strategy } from "./autonomousSystems.js";
import { isUnitUnlocked, unitsOfRace } from "./catalog.js";
import { nextFleetSlotCost, nextRoidCost, type ResourceKey } from "./constants.js";
import { parseTech } from "./fleet.js";
import { isRaceKey } from "./races.js";
import { totalRoids } from "./roids.js";
import { espionageLevel, levelOf, reqsMet, TECHS, techQueueBusy, upgradeCost, upgradeTicks, type TechDef } from "./tech.js";
import type { UnitMap } from "./unitmap.js";
import { AGENTS, ceNeeded, parseAgents, type AgentKey } from "./agents.js";
import { productionChoice } from "./botTactics.js";

const priorities = ["centroMineracao","fundicaoCacas","extracaoCristal","minaCristal",
  "pesqMultiplosPropulsores","producaoCorvetas","mecanicaQuantica","geradorSubvacuo",
  "pesqEscolaEspionagem","centralInteligencia"];
const development = TECHS.filter(t=>["naves","mineracao","tec"].includes(t.category) || priorities.includes(t.key))
  .sort((a,b)=>(priorities.includes(a.key)?priorities.indexOf(a.key):100+a.baseCost.metalium)
    -(priorities.includes(b.key)?priorities.indexOf(b.key):100+b.baseCost.metalium));

function strategyTree(strategy:Strategy) {
  const priority=(def:TechDef)=>{
    const opening=priorities.indexOf(def.key);
    return opening>=0 ? opening : 20+strategy.priority.indexOf(def.category)*3+def.baseTicks/12;
  };
  return TECHS.slice().sort((a,b)=>priority(a)-priority(b));
}

type Purchase =
  | {kind:"roid"; key:ResourceKey; count:number; cost:number}
  | {kind:"tech"; key:string; level:number; ticks:number; cost:ReturnType<typeof upgradeCost>}
  | {kind:"ship"|"agent"; key:string; count:number; ticks:number; m:number; c:number; p:number};
type Pending = Pick<BuildOrder,"kind"|"techKey">;

export function developmentDue(age:number) {
  return age>0 && age%4===1;
}

// Uma única política de compras para o motor e para reconstruir a fase protegida.
// O orçamento e as vagas de fila são reservados na ordem de cada decisão.
export function* developmentPlan(bot:Planet,race:string,tick:number,stock:UnitMap,
  pending:Pending[],strategy?:Strategy):Generator<Purchase> {
  if (!isRaceKey(race)) return;
  const orders = pending.slice();
  const levels = parseTech(bot.tech);
  let m=bot.metalium,c=bot.carbonum,p=bot.plutonium;
  for (const def of strategy?strategyTree(strategy):development) {
    const level=levelOf(levels,def.key);
    if (level>=def.max || !reqsMet(def,levels) || techQueueBusy(def,orders)) continue;
    const cost=upgradeCost(def,level);
    if (m<cost.metalium || c<cost.carbonum || p<cost.plutonium) continue;
    yield {kind:"tech",key:def.key,level:level+1,ticks:upgradeTicks(def,level),cost};
    orders.push({kind:"tech",techKey:def.key});
    m-=cost.metalium;
    c-=cost.carbonum;
    p-=cost.plutonium;
  }
  if (levels.centralInteligencia && !orders.some(o=>o.kind==="agent")) {
    const agents=parseAgents(bot.agents);
    const training:[AgentKey,number][]=[["CE",ceNeeded(totalRoids(bot),race)]];
    if (strategy?.profile==="fantasma") training.push(["AE",Math.ceil(totalRoids(bot)*0.65)],["D",4],["M",4]);
    for (const [key,desired] of training) {
      const def=AGENTS[key];
      if (espionageLevel(levels)<def.level) continue;
      const n=Math.min(desired-(agents[key]??0),Math.floor(Math.min(def.m?m/def.m:Infinity,
        def.c?c/def.c:Infinity,def.p?p/def.p:Infinity)/4));
      if (n<=0) continue;
      yield {kind:"agent",key,count:n,ticks:def.ticks,m:def.m,c:def.c,p:def.p};
      m-=n*def.m; c-=n*def.c; p-=n*def.p;
      break;
    }
  }
  const resources = [
    ["metalium",bot.roidMetalium,m],["carbonum",bot.roidCarbonum,c],
    ["plutonium",bot.roidPlutonium,p],
  ] as const;
  for (const [key,n,balance] of resources) {
    const budget=balance*(strategy?.profile==="solaris"?0.63:0.50);
    let count=0,cost=0;
    while (count<(strategy?8:1) && n+count<(strategy?.cap??60)) {
      const next=nextRoidCost(key,n+count)[key];
      if (cost+next>budget) break;
      cost+=next; count++;
    }
    if (!count) continue;
    yield {kind:"roid",key,count,cost};
    if (key==="metalium") m-=cost;
    if (key==="carbonum") c-=cost;
    if (key==="plutonium") p-=cost;
  }
  if (!levels.fundicaoCacas || orders.some(o=>o.kind==="ship")) return;
  // Reservar caixa para a primeira frota e escolher uma classe que falta na defesa.
  const reserve=bot.fleetSlots===0 && tick>=48 ? nextFleetSlotCost(0)!.metalium : 0;
  m=Math.max(0,m-reserve); c=Math.max(0,c-reserve);
  const fraction=strategy?0.48:1/3;
  const options=unitsOfRace(race).filter(u=>isUnitUnlocked(race,u,levels) && u.m<=m*fraction && u.c<=c*fraction && u.p<=p*fraction);
  const unit=productionChoice(options,stock,!!strategy || bot.botProfile==="raider");
  if (!unit) return;
  const count=Math.min(strategy?320:120,Math.floor(Math.min(unit.m?m/unit.m:Infinity,unit.c?c/unit.c:Infinity,
    unit.p?p/unit.p:Infinity)*fraction));
  if (count>0) yield {kind:"ship",key:unit.nome,count,ticks:unit.ticks,m:unit.m,c:unit.c,p:unit.p};
}
