import type { BuildOrder, Planet } from "@prisma/client";
import type { Strategy } from "./autonomousSystems.js";
import { developmentDue, developmentPlan } from "./botDevelopment.js";
import { NEWBIE_PROTECTION_TICKS, RESOURCE_CAP, RESOURCES } from "./constants.js";
import { production } from "./economy.js";
import { parseTech } from "./fleet.js";
import { MORALE_DECAY_EVERY, moraleChange } from "./morale.js";
import { ROID_FIELD, roidMorale } from "./roids.js";
import { parseAgents, stringifyAgents } from "./agents.js";
import { addUnits, parseUnits, stringifyUnits } from "./unitmap.js";
import { unitTableYear } from "./unitTable.js";

type Order = Omit<BuildOrder,"id"|"planetId">;

// O sistema é novo e não tem impostos, efeitos ou combate. Reproduzimos só a
// economia local em memória. Nunca avançamos o relógio nem as filas do universo.
export function protectedProgress(initial:Planet,race:string,strategy:Strategy|undefined,through:number) {
  if (!initial.isBot || !initial.botActive || initial.createdTick!==0 ||
      !Number.isInteger(through) || through<1 || through>=NEWBIE_PROTECTION_TICKS) {
    throw new Error("Recuperação restrita aos novos bots durante a proteção inicial.");
  }
  const p={...initial};
  let queue:Order[]=[];
  for(let tick=1;tick<=through;tick++) {
    const {net}=production(p);
    for (const key of RESOURCES) p[key]=Math.min(RESOURCE_CAP,p[key]+net[key]);
    for(const order of queue) {
      if (order.completeTick!==tick) continue;
      if (order.kind==="tech") {
        p.tech=JSON.stringify({...parseTech(p.tech),[order.techKey!]:order.targetLevel});
        Object.assign(p,moraleChange(p,2,"Tecnologia concluída",tick));
      } else {
        const units={[order.shipClass!]:order.quantity};
        if (order.kind==="agent") p.agents=stringifyAgents(addUnits(parseAgents(p.agents),units));
        else p.units=stringifyUnits(addUnits(parseUnits(p.units),units));
      }
    }
    queue=queue.filter(o=>o.completeTick>tick);
    if (tick%MORALE_DECAY_EVERY===0 && p.morale!==70) {
      const decay=p.morale>70;
      Object.assign(p,moraleChange(p,decay?-1:1,decay?"Desgaste natural":"Recuperação natural",tick));
    }
    if (!developmentDue(tick)) continue;
    for (const action of developmentPlan(p,race,tick,parseUnits(p.units),queue,strategy)) {
      if (action.kind==="roid") {
        p[action.key]-=action.cost;
        p[ROID_FIELD[action.key]]+=action.count;
        Object.assign(p,roidMorale(p,action.count,tick));
      } else {
        const timing={startTick:tick,completeTick:tick+action.ticks};
        if (action.kind==="tech") {
          for (const key of RESOURCES) p[key]-=action.cost[key];
          queue.push({...timing,kind:"tech",quantity:1,techKey:action.key,targetLevel:action.level,
            shipClass:null,targetTier:null});
        } else {
          p.metalium-=action.count*action.m;
          p.carbonum-=action.count*action.c;
          p.plutonium-=action.count*action.p;
          queue.push({...timing,kind:action.kind,quantity:action.count,techKey:null,targetLevel:null,
            shipClass:action.key,targetTier:action.kind==="ship"?unitTableYear:null});
        }
      }
      if(RESOURCES.some(key=>p[key]<0)) throw new Error("Compra sem saldo na simulação de IA.");
    }
  }
  const {metalium,carbonum,plutonium,roidMetalium,roidCarbonum,roidPlutonium,
    roidMoraleTick,roidMoraleGain,morale,moraleHistory,tech,units,agents}=p;
  return {metalium,carbonum,plutonium,roidMetalium,roidCarbonum,roidPlutonium,
    roidMoraleTick,roidMoraleGain,morale,moraleHistory,tech,units,agents,buildOrders:{create:queue}};
}
