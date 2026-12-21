import type { Planet } from "@prisma/client";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { attackRange } from "./attackRange.js";
import { isUnitUnlocked, unitByName, unitsOfRace } from "./catalog.js";
import { mixedSystems } from "./classicSystems.js";
import { isProtected, NEWBIE_PROTECTION_TICKS, nextFleetSlotCost, nextRoidCost } from "./constants.js";
import { buildAgent, buildUnit, parseTech, startUpgrade } from "./fleet.js";
import { createFleet, dispatchFleet, MAX_LAUNCH_DELAY, recallPlayerFleet, setFleetComposition } from "./galaxy.js";
import { isRaceKey } from "./races.js";
import { buildRoid, totalRoids } from "./roids.js";
import { onMap, scorePlanets } from "./standings.js";
import { espionageLevel, levelOf, reqsMet, TECHS, techQueueBusy, travelReductionTicks, upgradeCost, type TechDef } from "./tech.js";
import { addUnits, parseUnits, totalUnits, type UnitMap } from "./unitmap.js";
import { AGENTS, ceNeeded, parseAgents, type AgentKey } from "./agents.js";
import { strategyOf, type Strategy } from "./autonomousSystems.js";
import { scout, sabotageAfterLaunch, heavyLosses } from "./botIntelligence.js";
import { addressOf, destinationOf, formation, homeOf, objective, productionChoice, supportRequest, threatsOf, type Threat } from "./botTactics.js";
import type { ClasseCode } from "./unitTable.js";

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

// Decisões com o orçamento do próprio planeta. As ações públicas fazem a
// verificação definitiva, descontam custos e usam as filas normais do Clássico.
async function develop(bot:Planet,race:string,tick:number,stock:UnitMap) {
  if (!isRaceKey(race)) return;
  const orders = await prisma.buildOrder.findMany({where:{planetId:bot.id}});
  const levels = parseTech(bot.tech);
  let m=bot.metalium,c=bot.carbonum,p=bot.plutonium;
  const strategy=strategyOf(bot.botProfile);
  for (const def of strategy?strategyTree(strategy):development) {
    const level=levelOf(levels,def.key);
    if (level>=def.max || !reqsMet(def,levels) || techQueueBusy(def,orders)) continue;
    const cost=upgradeCost(def,level);
    if (m<cost.metalium || c<cost.carbonum || p<cost.plutonium) continue;
    orders.push(await startUpgrade(bot.id,def.key));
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
      await buildAgent(bot.id,key,n);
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
    await buildRoid(bot.id,key,count);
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

type Plan={bot:Planet;fleetId?:string;stock:UnitMap;selected:NonNullable<ReturnType<typeof formation>>};
type Wave={fraction:number;focus?:ClasseCode};
async function prepare(botId:string,target:Planet,tick:number,defense?:Defense,wave?:Wave):Promise<Plan|Result> {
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
  const fraction=defense ? (defense.requested?0.65:bot.botProfile==="atlas"?0.66:0.5) :
    wave?.fraction??(bot.botProfile==="raider"?0.55:0.25);
  if (wave?.focus) for (const name of Object.keys(stock)) {
    const ship=unitByName(name);
    if (ship && !ship.roider && !ship.alvos.includes(wave.focus)) stock[name]=Math.floor(stock[name]*0.65);
  }
  const assemble=(threat?:Threat)=>formation(stock,bot,target,propulsion,bot.plutonium,fraction,
    threat && {against,inTicks:threat.arrival-tick});
  // Uma onda já em combate pode estar fora do alcance, mas a próxima ainda dá tempo.
  let selected=defense ? null : assemble();
  if (defense) for (const threat of defense.threats) {
    selected=assemble(threat);
    if (selected) break;
  }
  if (!selected) return refusal("Não tenho reforços com o perfil, combustível e tempo de viagem necessários para esta defesa.");
  if (wave && totalUnits(selected.load)<12) return refusal("Sem escolta suficiente para o ataque conjunto.");
  if (!fleet) {
    const cost=nextFleetSlotCost(bot.fleetSlots);
    if (!cost || bot.metalium<cost.metalium || bot.carbonum<cost.carbonum) return refusal("Não consigo abrir outra vaga de frota agora.");
  }
  return {bot,fleetId:fleet?.id,stock,selected};
}

async function send(botId:string,target:Planet,tick:number,defense?:Defense):Promise<Result> {
  const plan=await prepare(botId,target,tick,defense);
  return "selected" in plan ? launch(plan,target,tick,!!defense) : plan;
}

async function launch(plan:Plan,target:Planet,tick:number,defense:boolean):Promise<Result> {
  const {bot,stock,selected}=plan;
  const id=plan.fleetId??(await createFleet(bot.id)).id;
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

// O estrategista só convoca um Vórtice com alcance e recursos próprios.
// Prever as duas viagens antes de gastar combustível ou comprar vagas.
async function leadWave(bot:Planet,strategy:Strategy,target:Planet,score:number,tick:number,
  escorts:{planet:Planet;score:number}[]) {
  const intel=strategy.profile==="fantasma" ? await scout(bot.id,target.id,tick) : undefined;
  const lead=await prepare(bot.id,target,tick,undefined,{fraction:strategy.fraction,focus:intel?.focus});
  if (!("selected" in lead)) return false;
  const wave=[lead];
  for (const escort of escorts) {
    if ((await attackRange(prisma,escort.planet,escort.score,tick)).block(target,score)) continue;
    const wing=await prepare(escort.planet.id,target,tick,undefined,{fraction:0.45,focus:intel?.focus});
    if ("selected" in wing && Math.abs(wing.selected.travel-lead.selected.travel)<=MAX_LAUNCH_DELAY) {
      wave.push(wing);
      break;
    }
  }
  if (intel && intel.size>1.8*wave.reduce((sum,p)=>sum+totalUnits(p.selected.load),0)) return false;
  const arrival=Math.max(...wave.map(p=>p.selected.travel));
  for (const plan of wave) {
    plan.selected.delay=arrival-plan.selected.travel;
    const result=await launch(plan,target,tick,false);
    if (!result.sent && plan===lead) return false;
  }
  return true;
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
// Radar para defesa, ranking e histórico de combates locais para os alvos.
// Só Fantasma tenta obter a composição inimiga com agentes.
export async function runClassicBots(tick:number) {
  const state=await prisma.gameState.findUnique({where:{id:1}});
  if (!mixedSystems(state) || state.tickNumber!==tick || tick<=0 || tick>=config.roundTicks) return;
  const planets=await prisma.planet.findMany({where:onMap,include:{user:{select:{race:true}}}});
  const inhabited=new Set(planets.filter(p=>!p.isBot).map(homeOf));
  const commands=new Map<number,Strategy>();
  for (const p of planets) {
    const strategy=p.isBot && p.slot===1 && strategyOf(p.botProfile);
    if (!strategy) continue;
    commands.set(homeOf(p),strategy);
    inhabited.add(homeOf(p));
  }
  const bots=planets.filter(p=>p.isBot && p.botActive && !p.onVacation && !p.pendingDeleteTick && inhabited.has(homeOf(p)))
    .sort((a,b)=>b.slot-a.slot || homeOf(a)-homeOf(b));
  const fleets=await prisma.fleet.findMany({select:{...contactFields,ownerPlanetId:true,id:true}});
  const ranked=scorePlanets(planets,fleets);
  const threats=threatsOf(fleets);
  const byAddress=new Map(planets.map(p=>[addressOf(p),p]));
  const byId=new Map(planets.map(p=>[p.id,p]));
  const covered=new Map<string,number>();
  const cover=(address:string)=>covered.set(address,(covered.get(address)??0)+1);
  const attacking=new Set<string>();
  const recent=new Set<string>(), aggressors=new Set<string>();
  if (commands.size && tick>=NEWBIE_PROTECTION_TICKS) {
    const ids=bots.filter(p=>commands.has(homeOf(p))).map(p=>p.id);
    const reports=await prisma.battleReport.findMany({
      where:{winner:"engaged",tick:{gt:tick-48},OR:[{attackerPlanetId:{in:ids}},{defenderPlanetId:{in:ids}}]},
      select:{attackerPlanetId:true,defenderPlanetId:true,tick:true},
    });
    for (const r of reports) {
      const from=byId.get(r.attackerPlanetId),to=byId.get(r.defenderPlanetId);
      if (from && tick-r.tick<36) recent.add(homeOf(from)+":"+r.defenderPlanetId);
      if (to) aggressors.add(homeOf(to)+":"+r.attackerPlanetId);
    }
  }
  for (const f of fleets) {
    const sender=byId.get(f.ownerPlanetId);
    if (!sender?.isBot || f.status==="idle" || f.status==="returning") continue;
    if (f.mission==="transport") cover(destinationOf(f));
    if (f.mission==="attack") attacking.add(destinationOf(f));
  }
  for (const bot of bots) {
    try {
      await decide(bot.id,async()=>{
        const age=tick-bot.createdTick;
        const home=homeOf(bot);
        const strategy=commands.get(home);
        const leader=bot.slot===1 ? strategy : undefined;
        const owned=fleets.filter(f=>f.ownerPlanetId===bot.id);
        const stock=owned.reduce((u,f)=>addUnits(u,parseUnits(f.units)),parseUnits(bot.units));
        if (age>0 && age%4===1) await develop(bot,bot.user.race,tick,stock);
        if (leader) for (const f of owned) {
          if (await heavyLosses(f)) await recallPlayerFleet(f.id,bot.id);
        }
        if (tick<NEWBIE_PROTECTION_TICKS || isProtected(bot,tick) || threats.some(t=>t.address===addressOf(bot))) return;
        const local=threats.filter(t=>{
          const neighbor=byAddress.get(t.address);
          return neighbor && homeOf(neighbor)===home && !neighbor.onVacation && !neighbor.pendingDeleteTick && !isProtected(neighbor,tick);
        });
        if (local.length) {
          for (const address of new Set(local.map(t=>t.address))) {
            if ((covered.get(address)??0)>=(strategy?.cover??1)) continue;
            const neighbor=byAddress.get(address)!;
            const response=await send(bot.id,neighbor,tick,{threats:local.filter(t=>t.address===address),against:"any",requested:false});
            if (response.sent) {cover(address);break;}
          }
          return;
        }
        if (owned.some(f=>f.status!=="idle") || totalUnits(stock)<2) return;
        // Ataques escalonados. Bastião também sai quando pode manter uma reserva.
        const raider=bot.botProfile==="raider";
        if (leader) {
          if (totalUnits(stock)<24 || (tick+home*7)%leader.period!==0) return;
        } else {
          if (!raider && totalUnits(stock)<40) return;
          if ((tick+home*7+(raider?0:4))%(raider?8:24)!==0) return;
        }
        const mine=ranked.find(r=>r.planet.id===bot.id)!;
        const range=await attackRange(prisma,bot,mine.score,tick);
        const options=ranked.filter(r=>inhabited.has(r.systemId) && !attacking.has(addressOf(r.planet)) &&
          (!strategy || !recent.has(home+":"+r.planet.id)) &&
          (!leader || r.score<=mine.score*1.6) &&
          !range.block(r.planet,r.score));
        if (!options.length) return;
        if (leader) {
          const candidates=options.map(r=>({row:r,value:objective(bot,r,mine.score)*(0.7+Math.random()*0.6)*
            (aggressors.has(home+":"+r.planet.id)?1.5:1)}));
          const target=candidates.sort((a,b)=>b.value-a.value)[0].row;
          const escorts=ranked.filter(r=>r.systemId===home && r.planet.botProfile==="raider" &&
            bots.includes(r.planet) && !fleets.some(f=>f.ownerPlanetId===r.planet.id && f.status!=="idle"));
          if (await leadWave(bot,leader,target.planet,target.score,tick,escorts)) {
            attacking.add(addressOf(target.planet));
            if (leader.profile==="fantasma") await sabotageAfterLaunch(bot.id,target.planet,tick);
          }
          return;
        }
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
