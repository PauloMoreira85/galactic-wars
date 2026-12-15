// node --import tsx scripts/test-multi-accounts.mjs [--rur]
import assert from "node:assert/strict";
import {once} from "node:events";
import {execFileSync} from "node:child_process";
import {mkdtempSync,copyFileSync,cpSync,writeFileSync,rmSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {tmpdir} from "node:os";
import express from "express";

const rur=process.argv.includes("--rur");
const dir=mkdtempSync(join(tmpdir(),"gw-pairs-"));
const database=join(dir,"test.db");
const schema=join(dir,"schema.prisma");
const root=fileURLToPath(new URL("../server/prisma/",import.meta.url));
Object.assign(process.env,{
  NODE_ENV:"test",DATABASE_URL:"file:"+database.replaceAll("\\","/"),JWT_SECRET:"local-only",
  DOTENV_CONFIG_PATH:join(dir,"empty.env"),ADMIN_USERS:"Admin",ALLOW_MULTI_ACCOUNT:String(rur),
  RUR_PREFILL:String(rur),RUR_BOTS_PER_GALAXY:rur?"2":"0",DAILY_SCHEDULE:String(rur),
  ROUND_TICKS:"2400",SLOTS_PER_SYSTEM:"7",UNIT_TABLE:"2010",VAPID_PUBLIC:"",VAPID_PRIVATE:"",SMTP_HOST:"",
});
writeFileSync(database,"");
copyFileSync(join(root,"schema.prisma"),schema);
cpSync(join(root,"migrations"),join(dir,"migrations"),{recursive:true});
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "migrate","deploy","--schema",schema],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {isLinked,recordIp,MULTI_BLOCK_MSG}=await import("../server/src/game/ipguard.ts");
const {dispatchFleet,launchScheduledFleets}=await import("../server/src/game/galaxy.ts");
const {sendPM}=await import("../server/src/game/pm.ts");
const {availableSabotages}=await import("../server/src/game/sabotage.ts");
const {TECH_BY_KEY}=await import("../server/src/game/tech.ts");
const {signToken}=await import("../server/src/auth.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {adsRouter}=await import("../server/src/routes/ads.ts");
const server=express().use(express.json()).use("/game",gameRouter).use("/ads",adsRouter).listen(0,"127.0.0.1");
await once(server,"listening");
const review="/ads/admin/pairs";
async function call(path,id,status,body) {
  const response=await fetch("http://127.0.0.1:"+server.address().port+path,{
    headers:{"Content-Type":"application/json",...(id?{Authorization:"Bearer "+signToken(id)}:{})},
    method:body?"POST":"GET",body:JSON.stringify(body),signal:AbortSignal.timeout(8000),
  });
  const data=await response.json();
  assert.equal(response.status,status,path+" "+(data.error??""));
  if(status===200 && path.startsWith(review)) assert.match(response.headers.get("cache-control"),/no-store/);
  return data;
}
const positions={A:[1,1,1],B:[1,1,2],C:[2,1,1],D:[2,1,2]};
const coords=id=>{const [galaxy,system,slot]=positions[id];return {galaxy,system,slot};};
const tech=JSON.stringify(Object.fromEntries(Object.keys(TECH_BY_KEY).map(k=>[k,1])));
const planet=id=>db.planet.findUniqueOrThrow({where:{userId:id}});
const ship=id=>db.fleet.findUniqueOrThrow({where:{id}});
async function setup(){
  await db.gameState.create({data:{id:1,tickNumber:150}});
  await db.user.create({data:{id:"admin",loginName:"Admin",username:"Gestor",email:"staff@example.invalid",password:"unused"}});
  for(const [id,[g,s,n]] of Object.entries(positions)) {
    const old=id==="A" || id==="B";
    await db.user.create({data:{
      id,username:"Piloto"+id,email:id+"@example.invalid",password:"unused",
      fullName:old?(id==="A"?"José da Silva":"JOSE DA SILVA"):null,
      whatsapp:old?(id==="A"?"11912345678":"+5511912345678"):null,
      pixKey:old?"pix-privado":null,
      planet:{create:{id:"p"+id,name:id,...coords(id),plutonium:500000,agents:'{"P":1}',tech}},
    }});
    await db.fleet.create({data:{id,ownerPlanetId:"p"+id,originGalaxy:g,originSystem:s,originSlot:n,
      targetGalaxy:g,targetSystem:s,targetSlot:n,departTick:0,arriveTick:0,units:'{"Artemis":10}'}});
  }
  await db.galaxyState.create({data:{galaxy:1,mePlanetId:"pA",cgPlanetId:"pA",fundMetalium:10000}});
  for(const id of ["A","B","C"]) await recordIp(id,"192.0.2.11");
}
async function exercise(){
  await setup();
  await call(review,null,401);
  await call(review,"A",403);
  assert.equal(await isLinked("A","B"),!rur);
  if(rur){
    await call(review,"admin",409);
    await dispatchFleet("pA","A",coords("B"),"transport");
    assert.equal((await ship("A")).status,"outbound");
    console.log("OK · exceção do RUR preservada.");
    return;
  }
  const before=await planet("A");
  const blocked=async (path,body,status=400)=>{
    assert.equal((await call("/game/"+path,"A",status,body)).error,MULTI_BLOCK_MSG);
  };
  const donation={toPlanetId:"pB",metalium:50,carbonum:0,plutonium:0};
  await blocked("galaxy/vote",{candidatePlanetId:"pB"});
  await blocked("galaxy/ban-vote",{targetPlanetId:"pB"});
  await blocked("galaxy/appoint",{planetId:"pB",role:"mg"});
  await blocked("galaxy/donate",donation);
  await blocked("spy",{...coords("C"),agent:"P"},403);
  await blocked("sabotage",{...coords("C"),key:availableSabotages(tech)[0]});
  for(const mission of ["transport","attack"]) await blocked("fleets/A/dispatch",{...coords("C"),mission},403);
  await assert.rejects(sendPM("A","PilotoA","PilotoB","Teste","Teste",false),{message:MULTI_BLOCK_MSG});
  assert.deepEqual(await planet("A"),before);
  for(const model of ["galaxyVote","galaxyBanVote","sabotageOrder","spyReport","donationLog","donationCooldown","privateMessage"]) {
    assert.equal(await db[model].count(),0,model);
  }
  const state=await db.galaxyState.findUniqueOrThrow({where:{galaxy:1}});
  assert.equal(state.fundMetalium,10000);
  assert.equal(state.mgPlanetId,null);
  console.log("OK · operações bloqueadas sem gasto ou mudança de governo.");

  const data=await call(review,"admin",200);
  assert.equal(data.counts.blocked,3);
  assert.deepEqual(Object.keys(data.rows[0].networks[0].a).sort(),["firstSeen","hits","lastSeen"]);
  assert.doesNotMatch(JSON.stringify(data),/192\.0\.2|912345678|example\.invalid|pix-privado|Silva/);
  assert.deepEqual(data.rows[0].signals.sort(),["Celular","Chave Pix","IP","Nome completo"]);
  const decision={aId:"B",bId:"A",exception:null,allow:true,reason:"Pessoas diferentes confirmadas"};
  await call(review,"A",403,decision);
  await call(review,"admin",400,{...decision,reason:""});
  await call(review,"admin",409,{...decision,aId:"D"});
  await call(review,"admin",200,decision);
  await call(review,"admin",409,decision);
  assert(!await isLinked("A","B") && !await isLinked("B","A"));
  assert(await isLinked("A","C"));
  const allowed=await call(review+"?filter=allowed&search=PilotoA","admin",200);
  assert.equal(allowed.rows.length,1);
  assert.equal(allowed.rows[0].history[0].reviewer,"Gestor");
  await call("/game/galaxy/donate","A",200,donation);
  await call("/game/galaxy/vote","A",200,{candidatePlanetId:"pB"});
  assert.equal(await db.donationLog.count(),1);
  assert.equal(await db.galaxyVote.count(),1);
  await call(review,"admin",200,{...decision,allow:false,exception:allowed.rows[0].exception,reason:"Revisão do par"});
  assert(await isLinked("B","A"));
  assert.equal(await db.pairReview.count(),2);
  console.log("OK · painel privado, histórico, liberação e revogação por par.");

  const results=await Promise.allSettled(["A","B"].map(id=>
    dispatchFleet("p"+id,id,coords("D"),"transport",3,false,1)));
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(results.find(r=>r.status==="rejected").reason.message,MULTI_BLOCK_MSG);
  const winner=results[0].status==="fulfilled"?"A":"B";
  assert((await ship(winner)).fuelPaid>0);
  await recordIp("D","192.0.2.11");
  await launchScheduledFleets(151);
  await launchScheduledFleets(151);
  assert.equal((await ship(winner)).status,"idle");
  assert.equal((await planet(winner)).plutonium,500000);
  assert.equal(await db.fleet.count({where:{status:"idle"}}),4);
  console.log("OK · disputa pelo alvo e vínculo posterior à reserva com devolução única.");
}
try {await exercise();} finally {
  server.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
