// node --import tsx scripts/test-treaties.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root=p=>fileURLToPath(new URL("../"+p,import.meta.url));
const dir=mkdtempSync(root(".gw-pact-"));
const file=join(dir,"test.db");
const schema=join(dir,"schema.prisma");
Object.assign(process.env,{
  NODE_ENV:"test",DATABASE_URL:"file:"+file.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"empty.env"),
  JWT_SECRET:"isolated-test",RUR_BOTS_PER_GALAXY:"0",RUR_PREFILL:"false",DAILY_SCHEDULE:"false",
  TICK_INTERVAL_SECONDS:"1800",ROUND_TICKS:"1500",SLOTS_PER_SYSTEM:"7",UNIT_TABLE:"2010",
  VAPID_PUBLIC:"",VAPID_PRIVATE:"",SMTP_HOST:"",
});
writeFileSync(file,"");
copyFileSync(root("server/prisma/schema.prisma"),schema);
cpSync(root("server/prisma/migrations"),join(dir,"migrations"),{recursive:true});
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),"migrate","deploy","--schema",schema],{cwd:dir});
const {prisma:db,withWrite}=await import("../server/src/db.ts");

const { proposeTreaty, acceptTreaty, cancelTreaty, hasActiveTreaty, listTreaties }=await import("../server/src/game/governance.ts");
const { gameRouter }=await import("../server/src/routes/game.ts");
const { dispatchFleet, launchScheduledFleets, processFleets, recallPlayerFleet }=await import("../server/src/game/galaxy.ts");
const { executeSabotage, sabotageRefund }=await import("../server/src/game/sabotage.ts");
const { startTickEngine, stopTickEngine }=await import("../server/src/game/tick.ts");
const { startingPlanet }=await import("../server/src/game/round.ts");
const { galaxyId }=await import("../server/src/game/geo.ts");
const { fleetFields, scorePlanets }=await import("../server/src/game/standings.ts");
const { enforceTreaties }=await import("../server/src/game/treatyOrders.ts");
const setTick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
const fleet=id=>db.fleet.findUniqueOrThrow({where:{id}});
const change=(id,data)=>db.planet.update({where:{id},data});
const planet=id=>db.planet.findUniqueOrThrow({where:{id}});
const balance=async id=>(await planet(id)).plutonium;
const coords=(galaxy,slot=2)=>({galaxy,system:1,slot});
const spy=gameRouter.stack.find(r=>r.route?.path==="/spy").route.stack[0].handle;
const start=new Date("2026-12-22T22:00:00-03:00");
const at=tick=>new Date(start.getTime()+(tick-1)*1800000);
const a=galaxyId(1,1), b=galaxyId(2,1);
const realNow=Date.now;

async function setup(id,galaxy,slot) {
  const tech={centralInteligencia:1,servicoSecreto:1,agentesMilitares:1,transmissao:1,agentesDuplos:1,
    sabSistemasMineracao:1,sabProducaoAvancada:1};
  await db.user.create({data:{
    id:"u"+id,username:id,email:id+"@example.invalid",password:"!",race:"humanos",raceRound:start,
    planet:{create:{...startingPlanet(),...coords(galaxy,slot),id,name:id,metalium:1e6,carbonum:1e6,
      plutonium:1e6,fleetSlots:3,tech:JSON.stringify(tech),units:'{"Artemis":20}',
      agents:'{"P":10,"M":10,"T":10,"D":10,"CE":10,"AE":10}'}}
  }});
  if (slot===1) await db.galaxyState.create({data:{galaxy:galaxyId(galaxy,1),mdPlanetId:id}});
  for (const n of [1,2,3]) await db.fleet.create({data:{
    id:id+n,ownerPlanetId:id,name:id+n,originGalaxy:galaxy,originSystem:1,originSlot:slot,
    targetGalaxy:galaxy,targetSystem:1,targetSlot:slot,mission:"attack",status:"idle",
    units:'{"Artemis":12}',departTick:0,arriveTick:0,
  }});
}

async function checkBlocked(id,target) {
  const before=await planet(id);
  for(const [fake,delay] of [[false,0],[true,0],[false,2]])
    await assert.rejects(dispatchFleet(id,id+1,target,"attack",3,fake,delay),/Pacto de não agressão/i);
  await assert.rejects(executeSabotage(id,target,"explosao_mina"),/não pode sabotar/);
  for (const agent of ["P","M","T","D"]) {
    const res={status(code){this.code=code;return this},json(data){this.data=data;return this}};
    await spy({userId:"u"+id,body:{...target,agent},query:{}},res);
    assert.equal(res.code,400);
    assert.match(res.data.error,/não pode espionar/);
  }
  const after=await planet(id);
  for(const k of ["agents","stealth","plutonium"]) assert.equal(after[k],before[k]);
}

async function scheduled() {
  const initial=await balance("a");
  const send=(fake=false)=>dispatchFleet("a","a1",coords(2),"attack",3,fake,2);
  for (const [i,reason] of ["Abaixo de 50%","Alvo protegido","Sua proteção"].entries()) {
    const tick=502+3*i;
    await setTick(tick-2);
    const metalium=i===0?20e6:1e6;
    await change("a",{metalium,shieldUntilTick:0});
    await change("b",{metalium,shieldUntilTick:0});
    await send(i===1);
    if (i===0) await change("b",{metalium:1e6});
    else await change(i===1?"b":"a",{shieldUntilTick:tick+71});
    await launchScheduledFleets(tick);
    await launchScheduledFleets(tick);
    assert.equal((await fleet("a1")).status,"idle");
    assert.equal(await balance("a"),initial);
    assert.equal(await db.news.count({where:{planetId:"a",tick,message:{contains:reason}}}),1);
    assert.equal(await db.news.count({where:{planetId:"b",tick}}),0);
  }
  // 50% exatos e escudo vencendo na partida: sai, sem nova cobrança.
  await setTick(510);
  await change("a",{shieldUntilTick:0});
  await send();
  await change("b",{shieldUntilTick:512});
  const scores=scorePlanets([await planet("a"),await planet("b")],await db.fleet.findMany({select:fleetFields}));
  const delta=2*scores.find(s=>s.planet.id==="b").score-scores.find(s=>s.planet.id==="a").score;
  await change("a",{metalium:{increment:delta*100}});
  const paid=(await fleet("a1")).fuelPaid;
  await launchScheduledFleets(512);
  assert.equal((await fleet("a1")).status,"outbound");
  assert.equal(await balance("a"),initial-paid);
  await setTick(512);
  await recallPlayerFleet("a1","a");
  await change("a",{metalium:1e6});
  console.log("OK · alcance, escudos dos dois lados, finta, limite exato, aviso privado e reembolso único");
}

async function immediate() {
  await setTick(520);
  await assert.rejects(proposeTreaty("a",b),/Ministro/);
  await proposeTreaty("mdA",b);
  await assert.rejects(acceptTreaty("mdA",b),/aguarde/);
  assert.equal(await hasActiveTreaty(a,b),false);
  const initial=await balance("a");
  await dispatchFleet("a","a1",coords(2),"attack",3,false,6);
  await dispatchFleet("b","b2",coords(1),"attack");
  await dispatchFleet("a","a3",coords(2),"attack");
  await dispatchFleet("mdA","mdA1",coords(2,1),"transport",3,false,4);
  await dispatchFleet("c","c1",coords(1),"attack");
  await executeSabotage("a",coords(2),"explosao_mina");
  await executeSabotage("c",coords(2),"explosao_mina");
  const sab=await db.sabotageOrder.findFirstOrThrow({where:{saboteurPlanetId:"a"}});
  const debit=(await fleet("a3")).fuelPaid;
  const third=await fleet("c1");
  const defender=await fleet("mdA1");
  // Combate já perdeu quatro naves e capturou três roids.
  await db.fleet.update({where:{id:"a3"},data:{status:"engaged",battleTicksDone:1,battleStartTick:521,
    departTick:513,arriveTick:521,units:'{"Artemis":8}',capMetalium:3}});
  await setTick(522);
  await dispatchFleet("b","b3",coords(1),"attack",3,true);
  const atLaunch=await balance("b");
  const sameTick=(await fleet("b3")).fuelPaid;
  await acceptTreaty("mdB",a);
  assert(await hasActiveTreaty(b,a));
  await assert.rejects(proposeTreaty("mdA",b),/assinado/);
  await db.$transaction(tx=>enforceTreaties(tx,522));
  assert.equal((await fleet("a1")).status,"idle");
  assert.equal((await fleet("b3")).status,"idle");
  assert.equal(await balance("b"),atLaunch+sameTick);
  assert.equal(await balance("a"),initial-debit-25000+sabotageRefund(sab,522));
  assert.equal(await db.sabotageOrder.count({where:{saboteurPlanetId:"a"}}),0);
  assert.equal(await db.sabotageOrder.count({where:{saboteurPlanetId:"c"}}),1);
  assert.deepEqual(await fleet("mdA1"),defender);
  assert.deepEqual(await fleet("c1"),third);
  assert.equal((await fleet("b2")).status,"returning");
  assert.equal((await fleet("b2")).arriveTick,524);
  const engaged=await fleet("a3");
  assert.equal(engaged.status,"returning");
  assert.equal(engaged.arriveTick,522+engaged.travelTicks);
  assert.equal(engaged.units,'{"Artemis":8}');
  assert.equal(engaged.capMetalium,3);
  await checkBlocked("a",coords(2));
  await checkBlocked("b",coords(1));
  await cancelTreaty("mdA",b);
  assert.equal(await hasActiveTreaty(a,b),false);
  assert.equal((await fleet("a1")).status,"idle");
  assert.equal((await fleet("b2")).status,"returning");
  await db.fleet.updateMany({where:{id:{in:["mdA1","c1"]}},data:{status:"idle"}});
  await db.sabotageOrder.deleteMany({where:{saboteurPlanetId:"c"}});
  const stock=(await planet("a")).roidMetalium;
  await processFleets(engaged.arriveTick);
  await processFleets(engaged.arriveTick);
  assert.equal((await planet("a")).roidMetalium,stock+3);
  console.log("OK · assinatura imediata, recuos, espólio, sabotagem, espionagem, defesas, terceiros e rompimento");
}

async function future() {
  await setTick(540);
  await proposeTreaty("mdB",a,{startISO:at(544.25).toISOString(),endISO:at(547).toISOString()});
  await acceptTreaty("mdA",b);
  const [t]=await listTreaties(a);
  assert.equal(t.startISO,at(545).toISOString());
  assert.equal(t.phase,"scheduled");
  assert.equal(await hasActiveTreaty(a,b),false);
  await executeSabotage("a",coords(2),"forjar_ordem");
  await dispatchFleet("b","b1",coords(1),"attack",3,false,6);
  await dispatchFleet("a","a1",coords(2),"attack");
  await db.fleet.update({where:{id:"a1"},data:{arriveTick:545,travelTicks:5}});
  await setTick(541);
  await executeSabotage("b",coords(1),"explosao_mina");
  await db.gameState.update({where:{id:1},data:{lastTickAt:at(541)}});
  // Relógio real do jogo, recuperando quatro viradas. Ataque chega e as duas
  // fases de sabotagem venceriam exatamente quando o pacto entra em vigor.
  Date.now=()=>at(545).getTime();
  try { await startTickEngine(); } finally { stopTickEngine(); Date.now=realNow; }
  assert.equal((await db.gameState.findUniqueOrThrow({where:{id:1}})).tickNumber,545);
  assert(await hasActiveTreaty(a,b));
  assert.equal((await fleet("b1")).status,"idle");
  assert.equal((await fleet("a1")).status,"returning");
  assert.equal(await db.sabotageOrder.count(),0);
  assert.equal(await db.sabotageLog.count(),0);
  assert.equal(await db.battleReport.count(),0);
  await setTick(547);
  assert.equal(await hasActiveTreaty(a,b),false);
  await dispatchFleet("b","b1",coords(1),"attack");
  console.log("OK · início futuro antes do combate e de Forjar Ordem, expiração e retomada do relógio");
}

try {
  await db.gameState.create({data:{id:1,tickNumber:500,roundStartAt:start}});
  for(const player of [["mdA",1,1],["mdB",2,1],["a",1,2],["b",2,2],["c",3,2]]) await setup(...player);
  await scheduled();
  await immediate();
  await future();
} finally {
  Date.now=realNow;
  stopTickEngine();
  await withWrite(async()=>{}); // aguarda a coleta em segundo plano antes de fechar o SQLite
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
