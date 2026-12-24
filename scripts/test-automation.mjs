// node --import tsx scripts/test-automation.mjs
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {copyFileSync,cpSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import express from "express";
import {analyzeAutomation} from "../server/src/game/automationAnalysis.ts";

const day=86400000, hour=3600000;
const base=Date.parse("2026-12-10T00:00:00-03:00");
const event=(kind,ms,extra={})=>({kind,at:new Date(base+ms),tick:100,recent:false,push:false,...extra});
const overDays=(n,fn)=>Array.from({length:n},(_,i)=>fn(i*day)).flat();
const ordinary=overDays(3,t=>[0,24000,20*hour,20*hour+99000].map(ms=>event("roids",t+ms)));
assert.equal(analyzeAutomation(ordinary).score,0,"duas sessões curtas não são 20 horas de jogo");
const wave=analyzeAutomation([event("incoming",0),event("incoming",800),event("infiltration",900),
  event("spy",920),event("recall",1250),event("shield",1800)]);
assert.deepEqual([wave.alerts,wave.matches,wave.medianMs,wave.score],[1,1,1250,0]);
assert.equal(analyzeAutomation([event("incoming",0),event("transfer",300001)]).matches,0);
assert.equal(analyzeAutomation([event("researchDone",0),event("building",800)]).matches,0);
const rapid=overDays(3,t=>[event("incoming",t),event("recall",t+1200),
  event("infiltration",t+hour),event("transfer",t+hour+2400)]);
assert.equal(analyzeAutomation(rapid).medianMs,1800);
assert.equal(analyzeAutomation(rapid).score,45);
assert.equal(analyzeAutomation(rapid.slice(0,8)).score,0);
assert.equal(analyzeAutomation(rapid.map(p=>({...p,push:true}))).score,25);
assert.equal(analyzeAutomation(rapid.map(p=>({...p,recent:true}))).score,25);
assert.equal(analyzeAutomation(rapid.map(p=>({...p,kind:({incoming:"researchDone",recall:"research",
  infiltration:"buildingDone",transfer:"building"})[p.kind]}))).score,20);
const cadence=overDays(3,t=>Array.from({length:7},(_,i)=>event("ships",t+i*30000)));
assert.equal(analyzeAutomation(cadence).score,35);
const irregular=overDays(3,t=>[0,20,70,108,148,200,235].map(sec=>event("ships",t+sec*1000)));
assert.equal(analyzeAutomation(irregular).score,0);
const pattern=overDays(3,t=>[0,hour].flatMap(offset=>[event("spy",t+offset),
  event("attack",t+offset+4600),event("agents",t+offset+10300)]));
assert.equal(analyzeAutomation(pattern).score,25);
assert.equal(analyzeAutomation(overDays(4,t=>Array.from({length:22},(_,h)=>event("spy",t+h*hour)))).score,0);
console.log("OK · madrugada, rajadas, contexto de push, reação, filas, cadência e sequências.");

const root=p=>fileURLToPath(new URL("../"+p,import.meta.url));
const dir=mkdtempSync(join(tmpdir(),"gw-automation-"));
const schema=join(dir,"schema.prisma"), database=join(dir,"isolated.db");
const rur=process.argv.includes("--rur");
Object.assign(process.env,{
  NODE_ENV:"test",DATABASE_URL:"file:"+database.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"isolated.env"),
  JWT_SECRET:"only-this-test",ADMIN_USERS:"Equipe",ALLOW_MULTI_ACCOUNT:"true",
  RUR_BOTS_PER_GALAXY:rur?"2":"0",RUR_PREFILL:"false",DAILY_SCHEDULE:rur?"true":"false",
  TICK_INTERVAL_SECONDS:"1800",ROUND_TICKS:"1500",SLOTS_PER_SYSTEM:"5",UNIT_TABLE:"2010",
  VAPID_PUBLIC:"",VAPID_PRIVATE:"",SMTP_HOST:"",
});
const {prisma:db,withWrite}=await import("../server/src/db.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {adsRouter}=await import("../server/src/routes/ads.ts");
const {signToken}=await import("../server/src/auth.ts");
const {launchScheduledFleets}=await import("../server/src/game/galaxy.ts");
const {processBuildOrders}=await import("../server/src/game/fleet.ts");
const {expireAutomationEvents,observeAlert}=await import("../server/src/game/automationLog.ts");
const {UNIT_TABLE}=await import("../server/src/game/unitTable.ts");
const {startingPlanet}=await import("../server/src/game/round.ts");
const server=express().use(express.json()).use("/game",gameRouter).use("/ads",adsRouter).listen(0,"127.0.0.1");
await once(server,"listening");
const endpoint="/ads/admin/automation";
async function request(path,id,status=200,body) {
  const res=await fetch("http://127.0.0.1:"+server.address().port+path,{
    method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(id?{Authorization:"Bearer "+signToken("u"+id)}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000),
  });
  const data=await res.json();
  assert.equal(res.status,status,path+" "+JSON.stringify(data).slice(0,160));
  if (path.startsWith(endpoint) && status===200) assert.match(res.headers.get("cache-control"),/private, no-store/);
  await withWrite(async()=>{});
  return data;
}
const migration="20261224170000_automation_events";
const migrate=()=>execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "migrate","deploy","--schema",schema],{cwd:dir});
async function seed(id,galaxy,bot=false) {
  await db.user.create({data:{id:"u"+id,username:id,email:id+"@example.invalid",password:"!",
    loginName:"private-"+id,lastSeen:new Date(Date.now()-day),
    planet:{create:{...startingPlanet(),id,name:"Planeta "+id,isBot:bot,galaxy,system:1,slot:1,
      metalium:1e6,carbonum:1e6,plutonium:1e6,fleetSlots:3,tech:'{"sabSistemasMineracao":1}'}}}});
}
async function check() {
  writeFileSync(database,"");
  copyFileSync(root("server/prisma/schema.prisma"),schema);
  cpSync(root("server/prisma/migrations"),join(dir,"migrations"),{recursive:true,filter:path=>!path.endsWith(migration)});
  migrate();
  await db.gameState.create({data:{id:1,tickNumber:99}});
  await db.user.create({data:{id:"uadmin",username:"Equipe",email:"admin@example.invalid",password:"!"}});
  await seed("a",1); await seed("b",2); await seed("npc",3,true);
  const planets=()=>db.planet.findMany({orderBy:{id:"asc"}});
  // Mesmo se a coleta estiver indisponível, o servidor aceita a ordem.
  const order={resource:"metalium",count:1};
  const warn=console.warn;
  const warnings=[];
  try {
    console.warn=(...args)=>warnings.push(args.join(" "));
    await request("/game/roids/build","a",200,order);
  } finally { console.warn=warn; }
  assert.equal(warnings.length,rur?0:1);
  if (!rur) assert.match(warnings[0],/\[monitor\]/);
  const before=await planets();
  await db.$disconnect();
  cpSync(root("server/prisma/migrations/"+migration),join(dir,"migrations",migration),{recursive:true});
  migrate();
  assert.deepEqual(await planets(),before);
  await request(endpoint,null,401);
  await request(endpoint,"a",403);
  if (rur) {
    await request(endpoint,"admin",404);
    await request("/game/roids/build","a",200,order);
    observeAlert("a",99,"incoming");
    await withWrite(async()=>{});
    assert.equal(await db.automationEvent.count(),0);
    return;
  }
  await request(endpoint+"?days=365","admin",400);
  const report=()=>request(endpoint,"admin");
  const empty=await report();
  assert.equal(empty.rows.length,2);
  assert.equal(empty.firstAt,null);
  await request("/game/news/seen","a",200,{});
  await request("/game/roids/build","a",400,{resource:"no"});
  await request("/game/roids/build","npc",200,order);
  observeAlert("npc",99,"incoming");
  await withWrite(async()=>{});
  assert.equal(await db.automationEvent.count(),0);
  const target={galaxy:2,system:1,slot:1,mission:"attack"};
  const invisible=UNIT_TABLE.find(u=>u.tipo==="Invisivel").nome;
  for(const n of [1,2,3]) await db.fleet.create({data:{
    id:"a"+n,ownerPlanetId:"a",name:"a"+n,originGalaxy:1,originSystem:1,originSlot:1,
    targetGalaxy:1,targetSystem:1,targetSlot:1,mission:"attack",status:"idle",
    units:JSON.stringify({[n===3?invisible:"Artemis"]:5}),departTick:0,arriveTick:0,
  }});
  await request("/game/fleets/a1/dispatch","a",200,{...target,launchDelay:2});
  await request("/game/fleets/a2/dispatch","a",200,{...target,launchDelay:3});
  await request("/game/fleets/a2/recall","a",200,{});
  assert.equal(await db.automationEvent.count(),0);
  await launchScheduledFleets(101);
  await withWrite(async()=>{});
  const kinds=async planetId=>(await db.automationEvent.findMany({where:{planetId},orderBy:{id:"asc"}})).map(e=>e.kind);
  assert.deepEqual(await kinds("b"),["incoming"]);
  assert.deepEqual(await kinds("a"),[]);
  await db.gameState.update({where:{id:1},data:{tickNumber:101}});
  await request("/game/fleets/a2/dispatch","a",200,target);
  await request("/game/fleets/a3/dispatch","a",200,target);
  await request("/game/fleets/a2/recall","a",200,{});
  await request("/game/sabotage","a",200,{...target,key:"explosao_mina"});
  assert.deepEqual(await kinds("a"),["attack","attack","recall","sabotage"]);
  assert.deepEqual(await kinds("b"),["incoming","incoming","infiltration"]);
  assert.equal(await db.activityLog.count(),0,"sem registro duplicado no log legado do Clássico");
  await request("/game/upgrade","b",200,{key:"centroMineracao"});
  await request("/game/upgrade","b",400,{key:"centroMineracao"});
  await processBuildOrders(120);
  await withWrite(async()=>{});
  assert.deepEqual((await kinds("b")).slice(-2),["building","buildingDone"]);
  const now=Date.now();
  const history=rapid.map(e=>({...e,planetId:"a",at:new Date(now-4*day+e.at.getTime()-base)}));
  await db.automationEvent.createMany({data:[...history,
    {...history[0],at:new Date(now-16*day)}, {...history[0],at:new Date(now-10*day)}]});
  const snapshot=await planets();
  const result=await report();
  const r=result.rows[0];
  assert.deepEqual([r.commander,r.status,r.score,r.medianMs,r.alerts],["a","review",45,1800,6]);
  assert.equal((await request(endpoint+"?days=14","admin")).rows[0].alerts,7);
  assert.doesNotMatch(JSON.stringify(result),/@example|private-|password|notifOff|npc/);
  assert.deepEqual(await planets(),snapshot);
  await request("/game/roids/build","a",200,order);
  assert.equal((await kinds("a")).at(-1),"roids");
  expireAutomationEvents();
  await withWrite(async()=>{});
  assert.equal(await db.automationEvent.count({where:{at:{lt:new Date(now-14*day)}}}),0);
  assert.equal(await db.automationEvent.count({where:{at:{lt:new Date(now-7*day)}}}),1);
  await db.planet.delete({where:{id:"a"}});
  assert.equal(await db.automationEvent.count({where:{planetId:"a"}}),0);
}
try {
  await check();
  console.log(rur?"OK · RUR sem coleta e sem painel.":"OK · migração, acesso administrativo, filtros, radar, sabotagem, filas, retenção e jogador sinalizado sem bloqueio.");
} finally {
  server.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
