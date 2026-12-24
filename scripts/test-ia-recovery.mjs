// node --import tsx scripts/test-ia-recovery.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root=p=>fileURLToPath(new URL("../"+p,import.meta.url));
const dir=mkdtempSync(root(".gw-recovery-"));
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
const {prisma:db, TX_OPTS}=await import("../server/src/db.ts");
const {BETA2_START}=await import("../server/src/game/beta2.ts");
const {previewAutonomousSystems,applyAutonomousSystems,existingAutonomousSystems,strategyOf}=
  await import("../server/src/game/autonomousSystems.ts");
const {createClassicBot,ensureClassicBots}=await import("../server/src/game/classicSystems.ts");
const {protectedProgress}=await import("../server/src/game/protectedBot.ts");
const {isProtected}=await import("../server/src/game/constants.ts");
const {startingPlanet}=await import("../server/src/game/round.ts");
const {galaxyId}=await import("../server/src/game/geo.ts");
const {processProduction}=await import("../server/src/game/economy.ts");
const {processBuildOrders}=await import("../server/src/game/fleet.ts");
const {decayAndClampMorale,MORALE_DECAY_EVERY}=await import("../server/src/game/morale.ts");
const {runClassicBots}=await import("../server/src/game/classicBots.ts");

const preview=()=>db.$transaction(previewAutonomousSystems,TX_OPTS);
const apply=token=>db.$transaction(tx=>applyAutonomousSystems(tx,token),TX_OPTS);
const state=data=>db.gameState.update({where:{id:1},data});
const start=new Date(BETA2_START);
const interval=1800_000;
let clock=BETA2_START;
const setTick=async tickNumber=>{
  clock=BETA2_START+(tickNumber-1)*interval+1000;
  await state({tickNumber});
};
const bots=tx=>tx.planet.findMany({where:{galaxy:{in:[6,7]},isBot:true},orderBy:[{galaxy:"asc"},{system:"asc"},{slot:"asc"}],
  include:{user:{select:{race:true}},buildOrders:true}});
const untouched=async tx=>({
  mixed:await tx.planet.findMany({where:{galaxy:1},orderBy:{id:"asc"},include:{buildOrders:true}}),
  alliances:await tx.alliance.findMany({include:{members:true}}),
  reserved:await tx.galaxyState.findMany({where:{galaxy:{in:[1,14]}},orderBy:{galaxy:"asc"}}),
  news:await tx.news.count(),fleets:await tx.fleet.count(),state:await tx.gameState.findMany(),
});
const progress=p=>({
  resources:[p.metalium,p.carbonum,p.plutonium],
  roids:[p.roidMetalium,p.roidCarbonum,p.roidPlutonium,p.roidMoraleTick,p.roidMoraleGain],
  morale:p.morale, history:JSON.parse(p.moraleHistory), tech:JSON.parse(p.tech),
  units:JSON.parse(p.units), agents:JSON.parse(p.agents),
  queue:p.buildOrders.map(({id,planetId,...order})=>order)
    .sort((a,b)=>a.completeTick-b.completeTick||a.kind.localeCompare(b.kind)||
      (a.techKey??"").localeCompare(b.techKey??"")),
});
const realNow=Date.now;
const errors=[];
const log=console.error;
try {
  Date.now=()=>clock;
  await db.gameState.create({data:{id:1,roundStartAt:start,classicBots:true}});
  await db.user.create({data:{username:"Piloto",email:"p@example.invalid",password:"!",raceRound:start,race:"humanos",
    planet:{create:{...startingPlanet(),galaxy:1,system:1,slot:1,id:"p1",name:"Lua",missionsDone:'["a"]'}}}});
  await db.$transaction(tx=>ensureClassicBots(tx,1,0),TX_OPTS);
  await db.alliance.create({data:{name:"Alfa",tag:"ALF",members:{create:{planetId:"p1",role:"lider"}}}});
  await db.galaxyState.createMany({data:[{galaxy:14,isPrivate:true},{galaxy:1,fundMetalium:365}]});
  await db.buildOrder.create({data:{planetId:"p1",kind:"tech",techKey:"fundicaoCacas",targetLevel:1,startTick:0,completeTick:12}});
  await setTick(71);
  const last=await preview();
  clock+=interval;
  await assert.rejects(apply(last.token),/proteção inicial terminou/);
  await setTick(72);
  await assert.rejects(preview(),/proteção inicial terminou/);
  await setTick(44);
  const stale=await preview();
  clock+=interval;
  await assert.rejects(preview(),/relógio/);
  await setTick(45);
  await assert.rejects(apply(stale.token),/mudaram/);
  await state({roundStartAt:new Date(BETA2_START-interval)});
  await assert.rejects(preview(),/Beta 2/);
  await state({roundStartAt:start});
  const before=await untouched(db);
  assert.deepEqual(await existingAutonomousSystems(db),[]);
  assert.throws(()=>protectedProgress(before.mixed.find(p=>p.id==="p1"),"humanos",undefined,45),/novos bots/);
  const plan=await preview();
  assert.deepEqual(plan.groups.map(g=>g.id),[31,32,37,38]);
  assert.equal(plan.tick,45);
  assert.equal(await db.planet.count(),3);
  // Nem uma instalação parcial permite gerar outro lote ou reaproveitar a prévia.
  await assert.rejects(db.$transaction(async tx=>{
    await createClassicBot(tx,13,2,0,"Teste","raider","humanos");
    assert.deepEqual(await existingAutonomousSystems(tx),[{id:13,estrategista:"Ausente",bots:1,ativos:1}]);
    await applyAutonomousSystems(tx,plan.token);
  },TX_OPTS),/Já existem/);
  assert.deepEqual(await existingAutonomousSystems(db),[]);
  let recovered;
  // Guardar as 20 raças sorteadas, depois desfazer a simulação para usar o motor normal como referência.
  await assert.rejects(db.$transaction(async tx=>{
    await applyAutonomousSystems(tx,plan.token);
    recovered=await bots(tx);
    assert.equal(recovered.length,20);
    for(const b of recovered) {
      assert.ok(isProtected(b,71) && !isProtected(b,72));
      assert.ok(b.buildOrders.every(o=>o.startTick<=45 && o.completeTick>45));
    }
    assert.deepEqual(await untouched(tx),before);
    const existing=await existingAutonomousSystems(tx);
    assert.deepEqual(existing.map(g=>g.estrategista),["Ômega","Atlas","Solaris","Fantasma"]);
    assert.ok(existing.every(g=>g.bots===5 && g.ativos===5));
    await assert.rejects(previewAutonomousSystems(tx),/Já existem/);
    throw new Error("rollback controlado");
  },TX_OPTS),/rollback controlado/);
  assert.equal(await db.planet.count(),3);
  await db.$transaction(async tx=>{
    for (const b of recovered) {
      await createClassicBot(tx,galaxyId(b.galaxy,b.system),b.slot,0,b.name.slice(0,-5),b.botProfile,b.user.race);
    }
  },TX_OPTS);
  const initial=await bots(db);
  Date.now=realNow;
  console.error=(...args)=>{errors.push(args);log(...args)};
  for(let t=1;t<=71;t++) {
    await processProduction(1);
    await processBuildOrders(t);
    if(t%MORALE_DECAY_EVERY===0) await decayAndClampMorale(t);
    await setTick(t);
    await runClassicBots(t);
    if (![1,45,71].includes(t)) continue;
    const live=await bots(db);
    assert.equal(live.length,20);
    for(const [i,b] of initial.entries()) {
      const stats=protectedProgress(b,b.user.race,strategyOf(b.botProfile),t);
      const expected=progress(live[i]);
      assert.deepEqual(progress({...stats,buildOrders:stats.buildOrders.create}),expected);
      if(t===45) assert.deepEqual(progress(recovered[i]),expected);
    }
    const ships=live.reduce((sum,b)=>sum+Object.values(JSON.parse(b.units)).reduce((n,v)=>n+v,0),0);
    const orders=live.reduce((sum,b)=>sum+b.buildOrders.length,0);
    if(t===45) assert.ok(ships>0 && orders>0);
    console.log("Tick",t,"· 20 bots idênticos ao motor normal · naves",ships,"· ordens pendentes",orders);
  }
  assert.deepEqual(errors,[]);
  console.log("OK · janela de ativação, duplicação, dados dos jogadores e evolução dos bots.");
} finally {
  Date.now=realNow;
  console.error=log;
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
