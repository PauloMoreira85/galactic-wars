import type { Planet } from "@prisma/client";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { attackRange } from "./attackRange.js";
import { isUnitUnlocked, unitByName, unitsOfRace } from "./catalog.js";
import { mixedSystems } from "./classicSystems.js";
import { isProtected, NEWBIE_PROTECTION_TICKS, nextFleetSlotCost, nextRoidCost } from "./constants.js";
import { buildAgent, buildUnit, parseTech, startUpgrade } from "./fleet.js";
import { createFleet, dispatchFleet, setFleetComposition } from "./galaxy.js";
import { isRaceKey } from "./races.js";
import { buildRoid } from "./roids.js";
import { onMap, scorePlanets } from "./standings.js";
import { levelOf, reqsMet, TECHS, techQueueBusy, travelReductionTicks, upgradeCost } from "./tech.js";
import { addUnits, parseUnits, totalUnits, type UnitMap } from "./unitmap.js";
import { AGENTS, ceNeeded, parseAgents } from "./agents.js";
import { addressOf, destinationOf, formation, homeOf, objective, productionChoice, supportRequest, threatsOf, type Threat } from "./botTactics.js";
import type { ClasseCode } from "./unitTable.js";

const priorities = ["centroMineracao","fundicaoCacas","extracaoCristal","minaCristal",
  "pesqMultiplosPropulsores","producaoCorvetas","mecanicaQuantica","geradorSubvacuo",
  "pesqEscolaEspionagem","centralInteligencia"];
const development = TECHS.filter(t=>["naves","mineracao","tec"].includes(t.category) || priorities.includes(t.key))
  .sort((a,b)=>(priorities.includes(a.key)?priorities.indexOf(a.key):100+a.baseCost.metalium)
    -(priorities.includes(b.key)?priorities.indexOf(b.key):100+b.baseCost.metalium));

// Decisões com o orçamento do próprio planeta. As ações públicas fazem a
// verificação definitiva, descontam custos e usam as filas normais do Clássico.
async function develop(bot:Planet,race:string,tick:number,stock:UnitMap) {
  if (!isRaceKey(race)) return;
  const orders = await prisma.buildOrder.findMany({where:{planetId:bot.id}});
  const levels = parseTech(bot.tech);
  let m=bot.metalium,c=bot.carbonum,p=bot.plutonium;
  for (const def of development) {
    const level=levelOf(levels,def.key);
    if (level>=def.max || !reqsMet(def,levels) || techQueueBusy(def,orders)) continue;
    const cost=upgradeCost(def,level);
    if (m<cost.metalium || c<cost.carbonum) continue;
    orders.push(await startUpgrade(bot.id,def.key));
    m-=cost.metalium;
    c-=cost.carbonum;
  }
  if (levels.centralInteligencia && !orders.some(o=>o.kind==="agent")) {
    const need=ceNeeded(bot.roidMetalium+bot.roidCarbonum+bot.roidPlutonium,race)-(parseAgents(bot.agents).CE??0);
    const n=Math.min(need,Math.floor(p/(4*AGENTS.CE.p)));
    if (n>0) {
      await buildAgent(bot.id,"CE",n);
      p-=n*AGENTS.CE.p;
    }
  }
  const resources = [
    ["metalium",bot.roidMetalium,m],["carbonum",bot.roidCarbonum,c],
    ["plutonium",bot.roidPlutonium,p],
  ] as const;
  for (const [key,n,stock] of resources) {
    const cost = nextRoidCost(key,n)[key];
    if (n>=60 || cost>stock/2) continue;
    await buildRoid(bot.id,key);
    if (key==="metalium") m-=cost;
    if (key==="carbonum") c-=cost;
    if (key==="plutonium") p-=cost;
  }
  if (!levels.fundicaoCacas || orders.some(o=>o.kind==="ship")) return;
  // Reservar caixa para a primeira frota e escolher uma classe que falta na defesa.
  const reserve=bot.fleetSlots===0 && tick>=48 ? nextFleetSlotCost(0)!.metalium : 0;
  m=Math.max(0,m-reserve); c=Math.max(0,c-reserve);
  const options=unitsOfRace(race).filter(u=>isUnitUnlocked(race,u,levels) && u.m<=m/3 && u.c<=c/3 && u.p<=p/3);
  const unit=productionChoice(options,stock,bot.botProfile==="raider");
  if (!unit) return;
  const count=Math.min(120,Math.floor(Math.min(unit.m?m/unit.m:Infinity,unit.c?c/unit.c:Infinity,
    unit.p?p/unit.p:Infinity)/3));
  if (count>0) await buildUnit(bot.id,unit.nome,count);
}

// Uma decisão de cada vez por bot, incluindo pedidos recebidos durante a virada.
// A fila global do jogo continua livre entre as transações da frota.
const deciding=new Map<string,Promise<void>>();
async function decide<T>(botId:string,fn:()=>Promise<T>) {
  const previous=deciding.get(botId)??Promise.resolve();
  const result=previous.then(fn);
  const finished=result.then(()=>{},()=>{});
  deciding.set(botId,finished);
  try {return await result;} finally {
    if (deciding.get(botId)===finished) deciding.delete(botId);
  }
}

type Defense={threats:Threat[]; against:ClasseCode|"any"; requested:boolean};
type Result={sent:boolean; message:string};
const refusal=(message:string):Result=>({sent:false,message});

async function send(botId:string,target:Planet,tick:number,defense?:Defense):Promise<Result> {
  const bot=await prisma.planet.findUniqueOrThrow({where:{id:botId}});
  const fleets=await prisma.fleet.findMany({where:{ownerPlanetId:botId},orderBy:{name:"asc"}});
  const busy=fleets.filter(f=>f.status!=="idle");
  const against=defense?.against??"any";
  const enRoute=busy.find(f=>f.mission==="transport" && f.status!=="returning" && destinationOf(f)===addressOf(target) &&
    (against==="any" || Object.keys(parseUnits(f.units)).some(n=>unitByName(n)?.alvos.includes(against))));
  if (defense && enRoute) {
    const units=parseUnits(enRoute.units);
    const names=Object.entries(units).map(([name,n])=>n+" "+name).join(", ");
    return refusal("Já enviei reforços para o seu planeta ("+names+"). "+
      (enRoute.status==="garrison"?"Estão em órbita.":"Chegada no tick #"+enRoute.arriveTick+"."));
  }
  if (busy.length && !defense) return refusal("Já tenho uma frota em missão.");
  // Uma segunda vaga fica disponível para socorro enquanto a outra frota está fora.
  if (busy.length>=2) return refusal("Minhas frotas estão em missão.");
  const fleet=fleets.find(f=>f.status==="idle");
  const stock=addUnits(parseUnits(bot.units),parseUnits(fleet?.units));
  const propulsion=travelReductionTicks(parseTech(bot.tech));
  const fraction=defense ? (defense.requested?0.65:0.5) : (bot.botProfile==="raider"?0.55:0.25);
  const assemble=(threat?:Threat)=>formation(stock,bot,target,propulsion,bot.plutonium,fraction,
    threat && {against,inTicks:threat.arrival-tick});
  // Uma onda já em combate pode estar fora do alcance, mas a próxima ainda dá tempo.
  let selected=defense ? null : assemble();
  if (defense) for (const threat of defense.threats) {
    selected=assemble(threat);
    if (selected) break;
  }
  if (!selected) return refusal("Não tenho reforços com o perfil, combustível e tempo de viagem necessários para esta defesa.");
  let id=fleet?.id;
  if (!id) {
    const cost=nextFleetSlotCost(bot.fleetSlots);
    if (!cost || bot.metalium<cost.metalium || bot.carbonum<cost.carbonum) return refusal("Não consigo abrir outra vaga de frota agora.");
    id=(await createFleet(bot.id)).id;
  }
  // Composição omitida mantém unidades na frota. Zerar explicitamente as que não
  // atendem ao pedido, inclusive as que voltaram de uma missão anterior.
  const empty=Object.fromEntries(Object.keys(stock).map(name=>[name,0]));
  await setFleetComposition(bot.id,id,{...empty,...selected.load});
  try {
    const result=await dispatchFleet(bot.id,id,target,defense?"transport":"attack",defense?6:3,false,selected.delay,target.id,tick);
    const sent=Object.entries(selected.load).filter(([,n])=>n>0).map(([name,n])=>n+" "+name).join(", ");
    return {sent:true,message:(selected.delay?"Saída no tick #"+(tick+selected.delay)+" com ":"Enviei ")+sent+
      " para "+addressOf(target)+". Chegada no tick #"+(tick+result.arriveIn+selected.delay)+"."};
  } catch (e) {
    await setFleetComposition(bot.id,id,empty);
    if (e instanceof Error && !(e instanceof TypeError) && !("code" in e)) return refusal("Não consegui enviar a frota. Confira o radar e a proteção e tente novamente.");
    throw e;
  }
}

const contactFields={targetGalaxy:true,targetSystem:true,targetSlot:true,mission:true,status:true,
  units:true,arriveTick:true,battleStartTick:true} as const;

export async function requestBotSupport(senderId:string,botUserId:string,body:string) {
  const guard=await prisma.planet.findUniqueOrThrow({where:{userId:botUserId},select:{id:true}});
  return decide(guard.id,async()=>{
    const [state,bot,me]=await Promise.all([
      prisma.gameState.findUnique({where:{id:1}}),
      prisma.planet.findUnique({where:{id:guard.id}}),
      prisma.planet.findUnique({where:{userId:senderId}}),
    ]);
    if (!mixedSystems(state) || !bot?.isBot || !bot.botActive || !me || me.isBot || homeOf(me)!==homeOf(bot)) {
      throw new Error("Só jogadores do mesmo sistema podem pedir reforços ao bot.");
    }
    const against=supportRequest(body);
    if (!against) return "Para pedir ajuda ao seu planeta, escreva “reforço” ou indique uma classe, por exemplo “defesa anti-cruzador”.";
    const tick=state.tickNumber;
    if (tick>=config.roundTicks) return "O round terminou.";
    if (tick<NEWBIE_PROTECTION_TICKS || isProtected(me,tick) || isProtected(bot,tick)) return "Não posso enviar reforços durante a proteção.";
    if (me.onVacation || bot.onVacation || me.pendingDeleteTick || bot.pendingDeleteTick) return "Defesa indisponível durante férias ou exclusão.";
    const threats=threatsOf(await prisma.fleet.findMany({where:{mission:"attack",targetGalaxy:me.galaxy,
      targetSystem:me.system,status:{in:["outbound","engaged"]}},select:contactFields}));
    if (threats.some(t=>t.address===addressOf(bot))) return "Estou sob ataque e preciso defender minha base.";
    const incoming=threats.filter(t=>t.address===addressOf(me));
    if (!incoming.length) return "Não há ataque visível no radar do seu planeta. Vou continuar monitorando o sistema.";
    return (await send(bot.id,me,tick,{threats:incoming,against,requested:true})).message;
  });
}

// A cada virada, priorizar defesa em tempo útil e reavaliar alvos elegíveis.
// Só usa o radar do sistema e dados públicos para decidir, sem consultar a
// composição das frotas inimigas. Recuperar ticks não repete ofensivas antigas.
export async function runClassicBots(tick:number) {
  const state=await prisma.gameState.findUnique({where:{id:1}});
  if (!mixedSystems(state) || state.tickNumber!==tick || tick<=0 || tick>=config.roundTicks) return;
  const planets=await prisma.planet.findMany({where:onMap,include:{user:{select:{race:true}}}});
  const inhabited=new Set(planets.filter(p=>!p.isBot).map(homeOf));
  const bots=planets.filter(p=>p.isBot && p.botActive && !p.onVacation && !p.pendingDeleteTick && inhabited.has(homeOf(p)))
    .sort((a,b)=>b.slot-a.slot || homeOf(a)-homeOf(b));
  const fleets=await prisma.fleet.findMany({select:{...contactFields,ownerPlanetId:true}});
  const ranked=scorePlanets(planets,fleets);
  const threats=threatsOf(fleets);
  const byAddress=new Map(planets.map(p=>[addressOf(p),p]));
  const byId=new Map(planets.map(p=>[p.id,p]));
  const covered=new Set<string>();
  const attacking=new Set<string>();
  for (const f of fleets) {
    const sender=byId.get(f.ownerPlanetId);
    if (!sender?.isBot || f.status==="idle" || f.status==="returning") continue;
    if (f.mission==="transport") covered.add(destinationOf(f));
    if (f.mission==="attack") attacking.add(destinationOf(f));
  }
  for (const bot of bots) {
    try {
      await decide(bot.id,async()=>{
        const age=tick-bot.createdTick;
        const home=homeOf(bot);
        const owned=fleets.filter(f=>f.ownerPlanetId===bot.id);
        const stock=owned.reduce((u,f)=>addUnits(u,parseUnits(f.units)),parseUnits(bot.units));
        if (age>0 && age%4===1) await develop(bot,bot.user.race,tick,stock);
        if (tick<NEWBIE_PROTECTION_TICKS || isProtected(bot,tick) || threats.some(t=>t.address===addressOf(bot))) return;
        const local=threats.filter(t=>{
          const neighbor=byAddress.get(t.address);
          return neighbor && homeOf(neighbor)===home && !neighbor.onVacation && !neighbor.pendingDeleteTick && !isProtected(neighbor,tick);
        });
        if (local.length) {
          for (const address of new Set(local.map(t=>t.address))) {
            if (covered.has(address)) continue;
            const neighbor=byAddress.get(address)!;
            const response=await send(bot.id,neighbor,tick,{threats:local.filter(t=>t.address===address),against:"any",requested:false});
            if (response.sent) {covered.add(address);break;}
          }
          return;
        }
        if (owned.some(f=>f.status!=="idle") || totalUnits(stock)<2) return;
        // Ataques escalonados. Bastião também sai quando pode manter uma reserva.
        const raider=bot.botProfile==="raider";
        if (!raider && totalUnits(stock)<40) return;
        if ((tick+home*7+(raider?0:4))%(raider?8:24)!==0) return;
        const mine=ranked.find(r=>r.planet.id===bot.id)!;
        const range=await attackRange(prisma,bot,mine.score,tick);
        const options=ranked.filter(r=>inhabited.has(r.systemId) && !attacking.has(addressOf(r.planet)) &&
          !range.block(r.planet,r.score));
        if (!options.length) return;
        options.sort((a,b)=>objective(bot,b,mine.score)-objective(bot,a,mine.score));
        const last=owned.find(f=>f.mission==="attack");
        const target=(options.find(o=>!last || addressOf(o.planet)!==destinationOf(last))??options[0]).planet;
        if ((await send(bot.id,target,tick)).sent) attacking.add(addressOf(target));
      });
    } catch (error) {
      console.error("[bots clássico] ação ignorada",tick,addressOf(bot),error instanceof Error?error.message:"falha");
    }
  }
}
