// node --import tsx scripts/test-map-expansion.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const rur=process.argv.includes("--rur");
if (!rur) execFileSync(process.execPath,["--import","tsx",fileURLToPath(import.meta.url),"--rur"],{stdio:"inherit"});

const root=p=>fileURLToPath(new URL("../"+p,import.meta.url));
const dir=mkdtempSync(root(".gw-map-"));
const file=join(dir,"test.db");
const schema=join(dir,"schema.prisma");
Object.assign(process.env,{
  NODE_ENV:"test",DATABASE_URL:"file:"+file.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"empty.env"),
  JWT_SECRET:"isolated-test",RUR_BOTS_PER_GALAXY:"0",RUR_PREFILL:"false",DAILY_SCHEDULE:"false",
  TICK_INTERVAL_SECONDS:"1800",ROUND_TICKS:"1500",SLOTS_PER_SYSTEM:"7",UNIT_TABLE:"2010",
  VAPID_PUBLIC:"",VAPID_PRIVATE:"",SMTP_HOST:"",
});
if (rur) Object.assign(process.env,{DAILY_SCHEDULE:"true",RUR_PREFILL:"true",RUR_BOTS_PER_GALAXY:"3"});
writeFileSync(file,"");
copyFileSync(root("server/prisma/schema.prisma"),schema);
cpSync(root("server/prisma/migrations"),join(dir,"migrations"),{recursive:true});
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),"migrate","deploy","--schema",schema],{cwd:dir});
const {prisma:db, TX_OPTS}=await import("../server/src/db.ts");
const {BETA2_START}=await import("../server/src/game/beta2.ts");
const {previewAutonomousSystems,applyAutonomousSystems,existingAutonomousSystems}=
  await import("../server/src/game/autonomousSystems.ts");
const {galaxyWhere}=await import("../server/src/game/geo.ts");
const {adminRound}=await import("../server/src/game/adminRound.ts");
const {startingPlanet}=await import("../server/src/game/round.ts");
const {createPrivateGalaxy,privateView}=await import("../server/src/game/privategalaxy.ts");
const {ensureClassicBots}=await import("../server/src/game/classicSystems.ts");
const {viewSystem}=await import("../server/src/game/galaxy.ts");
const {allocateSlot}=await import("../server/src/routes/auth.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {galaxyPenalty}=await import("../server/src/game/travel.ts");
const start=new Date(BETA2_START);
const now=Date.now;
const preview=()=>db.$transaction(previewAutonomousSystems,TX_OPTS);
const apply=token=>db.$transaction(tx=>applyAutonomousSystems(tx,token),TX_OPTS);
const snapshot=async()=>({
  state:await db.gameState.findMany(),
  players:await db.planet.findMany({where:{OR:[{isBot:false},{galaxy:{lte:5}}]},orderBy:{id:"asc"},
    include:{buildOrders:true,fleets:true}}),
  systems:await db.galaxyState.findMany({where:{OR:[{isPrivate:true},{galaxy:{lte:30}}]},orderBy:{galaxy:"asc"}}),
  alliances:await db.allianceMember.findMany(),votes:await db.galaxyVote.findMany(),
  news:await db.news.count(),
});
async function get(path) {
  const route=gameRouter.stack.find(r=>r.route?.path===path).route.stack[0].handle;
  const res={json(data){this.data=data},status(code){this.code=code;return this}};
  await route({userId:"u1",query:{}},res);
  assert.ok(res.data,path);
  return res.data;
}
async function player(i,id,slot) {
  await db.user.create({data:{id:"u"+i,email:"p"+i+"@example.invalid",username:"Piloto"+i,password:"!",
    raceRound:start,race:"humanos",planet:{create:{...startingPlanet(),id:"p"+i,name:"Lua"+i,...galaxyWhere(id),slot,
      missionsDone:'["primeira"]',metalium:23500+i,autoExiles:1}}}});
}
try {
  Date.now=()=>BETA2_START+69*1800_000+2000;
  await db.gameState.create({data:{id:1,tickNumber:70,roundStartAt:start,classicBots:!rur}});
  await player(1,1,1);
  if (rur) {
    assert.equal((await get("/universe")).galaxies.length,30);
    assert.equal((await adminRound(false)).systems.length,30);
    await assert.rejects(preview(),/Clássico/);
    console.log("OK · RUR preservado com 30 sistemas.");
  } else {
    // Os trinta sistemas originais estão ocupados. Em oito deles um dos dois
    // jogadores cria uma privada antes da ativação da IA.
    for(let i=2;i<=30;i++) await player(i,i,1);
    for(let i=1;i<=8;i++) await player(i+30,i,2);
    for(let i=1;i<=30;i++) await ensureClassicBots(db,i,0);
    await db.galaxyState.create({data:{galaxy:1,name:"Sistema atual",cgPlanetId:"p1",fundMetalium:8000}});
    await db.galaxyVote.create({data:{galaxy:1,voterPlanetId:"p1",candidatePlanetId:"p1"}});
    await db.alliance.create({data:{tag:"ABC",name:"Alfa",members:{create:{planetId:"p1",role:"lider"}}}});
    await db.buildOrder.create({data:{planetId:"p1",kind:"tech",techKey:"fundicaoCacas",targetLevel:1,startTick:68,completeTick:80}});
    const old=await snapshot();
    const stale=await preview();
    assert.deepEqual(stale.groups.map(g=>g.id),[31,32,37,38]);
    assert.deepEqual(await snapshot(),old);
    const map=await get("/universe");
    assert.deepEqual([map.setores,map.paralelos,map.galaxies.length],[7,6,42]);
    assert.equal((await viewSystem(6,1)).reservedFor,"ia");
    assert.equal((await viewSystem(7,6)).reservedFor,"private");
    for(let i=1;i<=8;i++) await createPrivateGalaxy("p"+(30+i),"Privada "+i);
    const privateIds=(await db.galaxyState.findMany({where:{isPrivate:true},orderBy:{galaxy:"asc"}})).map(g=>g.galaxy);
    assert.deepEqual(privateIds,[33,34,35,36,39,40,41,42]);
    await assert.rejects(createPrivateGalaxy("p1","Extra"),/Sem galáxia/);
    assert.equal((await privateView("p31")).canRecreate,false);
    await assert.rejects(apply(stale.token),/mudaram/);
    assert.deepEqual(await existingAutonomousSystems(db),[]);
    const before=await snapshot();
    const plan=await preview();
    assert.deepEqual([plan.tick,plan.bots,plan.capacity],[70,20,130]);
    await apply(plan.token);
    assert.deepEqual(await snapshot(),before);
    assert.equal((await db.planet.count({where:{isBot:true,galaxy:{gte:6}}})),20);
    assert.equal((await db.planet.count({where:{isBot:true,galaxy:{lte:5}}})),60);
    assert.equal((await get("/ranking")).ranking.length,118);
    assert.equal((await get("/tools/galaxy-ranking")).ranking.length,42);
    const panel=await adminRound(false);
    assert.deepEqual([panel.enrolled,panel.available,panel.systems.length],[38,60,42]);
    assert.equal(panel.systems.filter(s=>s.autonomous).length,4);
    assert.ok((await allocateSlot()).galaxy<=5);
    assert.deepEqual([galaxyPenalty(31,37),galaxyPenalty(31,36),galaxyPenalty(31,42)],[2,2,4]);
    assert.equal((await viewSystem(7,1)).autonomous,true);
    assert.equal((await viewSystem(7,6)).privateSystem,true);
    await assert.rejects(apply(plan.token),/Já existem/);
    console.log("OK · 30 sistemas ocupados, 8 privadas, 4 IAs, prévia desatualizada, mapa, ranking, TEC e dados anteriores intactos no tick 70.");
  }
} finally {
  Date.now=now;
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
