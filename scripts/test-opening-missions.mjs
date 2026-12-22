// node --import tsx scripts/test-opening-missions.mjs
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFileSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const errorMode=process.argv.includes("--interrupcao");
const transient=process.argv.includes("--repetir");
if(!errorMode && !transient){
  for(const mode of ["--interrupcao","--repetir"]){
    execFileSync(process.execPath,["--import","tsx",fileURLToPath(import.meta.url),mode],{stdio:"inherit"});
  }
}

const dir=mkdtempSync(join(tmpdir(),"gw-abertura-"));
const schema=join(dir,"schema.prisma");
const dbFile=join(dir,"start.db");
Object.assign(process.env,{
  DATABASE_URL:"file:"+dbFile.replaceAll("\\","/"), DOTENV_CONFIG_PATH:join(dir,"unused.env"),
  NODE_ENV:"test", JWT_SECRET:"beta2-local-only", ADMIN_USERS:"Diretoria",
  VAPID_PUBLIC:"", VAPID_PRIVATE:"", SMTP_HOST:"", DAILY_SCHEDULE:"false",
  TICK_INTERVAL_SECONDS:"1800", ROUND_TICKS:"1500", SLOTS_PER_SYSTEM:"7",
  RUR_BOTS_PER_GALAXY:"0", RUR_PREFILL:"false", UNIT_TABLE:"2010", SHIP_COST_REBALANCE_F:"0.5",
});
copyFileSync(fileURLToPath(new URL("../server/prisma/schema.prisma",import.meta.url)),schema);
writeFileSync(dbFile,"");
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "db","push","--schema",schema,"--skip-generate"],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {BETA2_START}=await import("../server/src/game/beta2.ts");
const {startTickEngine,stopTickEngine}=await import("../server/src/game/tick.ts");
const {startingPlanet}=await import("../server/src/game/round.ts");
const {ensureClassicBots}=await import("../server/src/game/classicSystems.ts");
const {galaxyWhere}=await import("../server/src/game/geo.ts");
const {missionsView}=await import("../server/src/game/missions.ts");
const {production}=await import("../server/src/game/economy.ts");
const {buildRoid}=await import("../server/src/game/roids.ts");
const realNow=Date.now;
const date=new Date(BETA2_START);
let clock=Date.parse("2026-12-22T21:59:59.999-03:00");
Date.now=()=>clock;
async function advance(tick){
  try { await startTickEngine(); } finally { stopTickEngine(); }
  const state=await db.gameState.findUniqueOrThrow({where:{id:1}});
  assert.equal(state.tickNumber,tick);
  assert.equal(state.lastTickAt.getTime(),BETA2_START+Math.max(0,tick-1)*1800000);
}
const people=()=>db.planet.findMany({where:{isBot:false},orderBy:{id:"asc"}});
const keys=p=>JSON.parse(p.missionsDone).sort();
const items=["metalium","carbonum","plutonium","roidMetalium","roidCarbonum","roidPlutonium"];
const names=["m","c","p","roidM","roidC","roidP"];
const amounts=p=>items.map(k=>p[k]);
const asExpected=new Map();
const winners=async()=>db.planet.count({where:{isBot:false,missionsDone:{not:"[]"}}});
// Guardar a verificação agendada para poder aguardar o ciclo inteiro,
// inclusive a atuação dos bots depois dos créditos, com o relógio simulado.
async function scheduledCheck(timer,ms){
  const original=globalThis[timer];
  let check;
  globalThis[timer]=(callback,delay,...args)=>{
    if(delay===ms) check=callback;
    return original(callback,delay,...args);
  };
  try { await startTickEngine(); }
  finally { stopTickEngine(); globalThis[timer]=original; }
  assert.equal(typeof check,"function",timer+" esperado em "+ms+"ms");
  return check;
}
try {
  assert.equal(BETA2_START,clock+1);
  await db.gameState.create({data:{id:1,tickNumber:0,roundStartAt:date,lastTickAt:date,classicBots:true}});
  for(let sys=1;sys<=10;sys++){
    await db.alliance.create({data:{id:"a"+sys,tag:"A"+sys,name:"Equipe"+sys}});
    for(let slot=1;slot<=3;slot++){
      const i=3*(sys-1)+slot,id="p"+i,userId="u"+i;
      await db.user.create({data:{id:userId,username:"Piloto"+i,email:i+"@example.invalid",password:"!",raceRound:date,race:"humanos",lastSeen:new Date(0),
        planet:{create:{...startingPlanet(),id,name:"Planeta"+i,...galaxyWhere(sys),slot,
          toolsSeenAt:date,newsSeenAt:date,galaxySeenAt:date,fleetSlots:slot===1?1:0}}}});
      await db.allianceMember.create({data:{planetId:id,allianceId:"a"+sys}});
      await db.galaxyVote.create({data:{galaxy:sys,voterPlanetId:id,candidatePlanetId:id}});
      await db.privateMessage.create({data:{fromUserId:userId,fromName:"Piloto"+i,toUserId:"u"+(i%30+1),subject:"Teste",body:"Offline"}});
      if(slot===2){
        await buildRoid(id,"metalium",2);
        await buildRoid(id,"carbonum",2);
        await buildRoid(id,"plutonium",1);
      }
    }
    await ensureClassicBots(db,sys,0);
  }
  assert.equal(await db.planet.count({where:{isBot:true}}),20);
  const initial=await people();
  for(const p of initial){
    const pending=(await missionsView(p.id,true)).filter(m=>m.rewardPending);
    assert.equal(pending.length,p.slot===3?6:7);
    const net=production(p).net;
    const values=items.map((k,i)=>p[k]+(net[k]??0)+pending.reduce((acc,m)=>acc+(m.reward[names[i]]??0),0));
    asExpected.set(p.id,{values,keys:pending.map(m=>m.key).sort()});
  }
  await advance(0);
  assert.deepEqual((await people()).map(amounts),initial.map(amounts));
  assert.equal(await winners(),0);
  console.log("OK · 21h59min59s999 · tick 0, 30 jogadores e 20 bots, nenhum prêmio antecipado.");
  const opening=!transient && !errorMode ? await scheduledCheck("setTimeout",1) : null;
  clock=BETA2_START;
  if(errorMode){
    await db.$executeRawUnsafe("CREATE TRIGGER simular_pausa BEFORE UPDATE OF missionsDone ON Planet WHEN (SELECT count(*) FROM Planet WHERE missionsDone <> '[]' AND isBot=0) >= 10 BEGIN SELECT RAISE(ABORT,'teste de interrupcao'); END");
    await advance(1);
    assert.equal(await winners(),10);
    await db.$executeRawUnsafe("DROP TRIGGER simular_pausa");
    console.log("OK · retomada no tick 1 após 10 pagamentos completos.");
  }
  if(transient){
    await db.$executeRawUnsafe("CREATE TRIGGER simular_falha BEFORE UPDATE OF missionsDone ON Planet WHEN OLD.id='p1' BEGIN SELECT RAISE(ABORT,'falha isolada'); END");
    const check=await scheduledCheck("setInterval",5000);
    assert.equal(await winners(),29);
    await db.$executeRawUnsafe("DROP TRIGGER simular_falha");
    await check();
    assert.equal(await winners(),30);
    console.log("OK · falha isolada recuperada com o relógio em 22h, sem reinício.");
  }else if(errorMode){
    await advance(1);
  }else{
    await opening();
    const opened=await db.gameState.findUniqueOrThrow({where:{id:1}});
    assert.equal(opened.tickNumber,1);
    assert.equal(opened.lastTickAt.getTime(),BETA2_START);
  }
  assert.equal(await winners(),30);
  for (const p of await people()){
    const expected=asExpected.get(p.id);
    assert.deepEqual(keys(p),expected.keys);
    assert.deepEqual(amounts(p),expected.values);
  }
  const first=(await people()).map(amounts);
  const countNews=()=>db.news.count({where:{message:{contains:"Missão cumprida"}}});
  assert.equal(await countNews(),200);
  assert.equal(await db.planet.count({where:{isBot:true,missionsDone:{not:"[]"}}}),0);
  console.log("OK · 22h · tick 1 · 200 recompensas, saldos e roids conferidos sem login.");
  clock=BETA2_START+1799999;
  await advance(1);
  assert.deepEqual((await people()).map(amounts),first);
  clock++;
  await advance(2);
  assert.equal(await countNews(),200);
  for(const p of await people())assert.deepEqual(keys(p),asExpected.get(p.id).keys);
  console.log("OK · 22h30 · tick 2 sem repetir recompensas.");
}finally{
  stopTickEngine();Date.now=realNow;
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
