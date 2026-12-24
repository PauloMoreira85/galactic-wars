// node --import tsx scripts/test-admin-round.mjs [--carga]
// SQLite descartável e servidor local criado pelo próprio teste.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFileSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {once} from "node:events";
import express from "express";

const dir = mkdtempSync(join(tmpdir(),"gw-round-admin-"));
const schema = join(dir,"schema.prisma");
const database = join(dir,"test.db");
Object.assign(process.env,{
  DATABASE_URL:"file:"+database.replaceAll("\\","/"), DOTENV_CONFIG_PATH:join(dir,"unused.env"),
  NODE_ENV:"test", JWT_SECRET:"isolated-admin-fixture", ADMIN_USERS:"Diretoria", DAILY_SCHEDULE:"false",
  TICK_INTERVAL_SECONDS:"3600", ROUND_TICKS:"2400", RUR_BOTS_PER_GALAXY:"0", RUR_PREFILL:"false",
  UNIT_TABLE:"2010", SLOTS_PER_SYSTEM:"7",
});
copyFileSync(fileURLToPath(new URL("../server/prisma/schema.prisma",import.meta.url)),schema);
writeFileSync(database,"");
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "db","push","--schema",schema,"--skip-generate"],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {adsRouter}=await import("../server/src/routes/ads.ts");
const {BETA2_OPEN,BETA2_START}=await import("../server/src/game/beta2.ts");
const {adminRound}=await import("../server/src/game/adminRound.ts");
const {RACE_KEYS}=await import("../server/src/game/races.ts");
const {signToken}=await import("../server/src/auth.ts");
const server=express().use("/game",gameRouter).use("/ads",adsRouter).listen(0,"127.0.0.1");
await once(server,"listening");
const start=new Date(BETA2_START);
const admin=signToken("admin");
const now=Date.now();
async function get(path,token,status=200) {
  const res=await fetch("http://127.0.0.1:"+server.address().port+path,{
    headers:token?{Authorization:"Bearer "+token}:{}, signal:AbortSignal.timeout(20000),
  });
  assert.equal(res.status,status,path);
  if (status===200 && path.startsWith("/ads/admin/")) assert.match(res.headers.get("cache-control"),/private, no-store/);
  return res.json();
}
function user(i,age=0) {
  return {id:"u"+i,username:"Piloto"+i, email:"piloto"+i+"@example.invalid",password:"unused",
    fullName:"Nome Fictício "+i, whatsapp:"+5511900000000",lastSeen:new Date(now-age),race:RACE_KEYS[i%5],raceRound:start};
}
function planet(i) {
  return {id:"p"+i,userId:"u"+i,name:"Planeta "+i,galaxy:Math.floor(i/42)+1,system:Math.floor(i/7)%6+1,slot:i%7+1};
}

async function loadTest() {
  const count=210, parallel=12;
  const ids=Array.from({length:count},(_,i)=>i);
  const tokens=ids.map(i=>signToken("u"+i));
  const samples={};
  const errors=[];
  let next=0;
  async function sample(path,token,validate) {
    const before=performance.now();
    try {
      validate(await get(path,token));
      (samples[path]??=[]).push(performance.now()-before);
    } catch (e) { errors.push(path+" "+e.message); }
  }
  const before=performance.now();
  await Promise.all(Array.from({length:parallel},async ()=>{
    while(next<count){
      const i=next++;
      await sample("/game/me",tokens[i],r=>assert.equal(r.planet.id,"p"+i));
      await sample("/game/ranking",tokens[i],r=>assert.equal(r.ranking.length,count));
      if (i%10===0) await sample("/ads/admin/round",admin,r=>assert.equal(r.enrolled,count));
    }
  }));
  console.log(count+" jogadores locais, "+parallel+" fluxos simultâneos, "+errors.length+" falhas, "+
    ((performance.now()-before)/1000).toFixed(2)+" s");
  for(const [path,values] of Object.entries(samples)){
    values.sort((a,b)=>a-b);
    const pct=p=>Math.round(values[Math.ceil(values.length*p)-1]);
    console.log(path,values.length,"leituras, p50",pct(.5),"ms, p95",pct(.95),"ms, máx",pct(1),"ms");
  }
  assert.equal(errors.length,0,errors.slice(0,3).join("\n"));
  assert.equal((await get("/ads/admin/round",admin)).online,count);
}

try {
  await db.gameState.create({data:{id:1,roundStartAt:start}});
  await db.user.create({data:{id:"admin",username:"Diretoria",password:"unused",email:"admin@example.invalid"}});
  const empty=await get("/ads/admin/round",admin);
  assert.equal(empty.enrolled,0);
  assert.equal(empty.available,210);
  assert.equal(empty.systems.length,42);
  assert.equal(empty.systems.filter(s=>s.reservedFor).length,12);
  assert.equal(empty.races.length,5);
  assert.equal(empty.startsAt,BETA2_START);
  for (const [time,phase] of [[BETA2_OPEN,"open"],[BETA2_START-1,"open"],[BETA2_START,"live"]]) {
    const {beta}=await adminRound(false,time);
    assert.equal(beta.phase,phase);
    assert.equal(beta.canRegister,true);
  }
  await db.galaxyState.create({data:{galaxy:2,isPrivate:true}});
  await db.user.createMany({data:[user(0,299999),user(1,300000),user(2),user(3),user(4),
    {...user(5),raceRound:null},user(7,86400000)]});
  await db.planet.createMany({data:[planet(0),planet(1),{...planet(2),isBot:true},{...planet(3),pendingDeleteTick:8},
    {...planet(4),galaxy:99},planet(5),planet(7)]});
  for(const path of ["/ads/admin/round","/ads/admin/contacts"]) {
    await get(path,null,401);
    await get(path,signToken("u0"),403);
  }
  const summary=await get("/ads/admin/round",admin);
  assert.doesNotMatch(JSON.stringify(summary),/contacts|username|fullName|email|whatsapp|lastSeen|Fictício|Piloto|example.invalid/);
  const s=await adminRound(true,now);
  assert.equal(s.enrolled,3);
  assert.equal(s.online,1);
  assert.equal(s.active,2);
  assert.equal(s.available,210-7-5);
  assert.equal(s.privateSlots,5);
  assert.deepEqual(s.systems[0],{coord:"1:1",private:false,autonomous:false,players:2,occupied:5});
  assert.deepEqual(s.systems[1],{coord:"1:2",private:true,autonomous:false,players:1,occupied:1});
  assert.deepEqual(s.races.map(r=>r.players),[1,1,1,0,0]);
  const detail=await get("/ads/admin/contacts",admin);
  assert.equal(detail.contacts.length,7);
  assert.equal(detail.contacts.filter(c=>c.registered).length,3);
  assert(!detail.contacts.some(c=>c.username==="Piloto2"));
  const contact=detail.contacts.find(c=>c.username==="Piloto7");
  assert.equal(contact.coords,"1:2:1");
  assert.equal(contact.whatsapp,"+5511900000000");
  assert.equal(contact.fullName,"Nome Fictício 7");
  assert.equal(contact.email,"piloto7@example.invalid");
  assert(contact.registeredAt && contact.createdAt && contact.lastSeen);
  assert(!("password" in contact));
  assert.equal(detail.contacts.find(c=>c.username==="Diretoria").registered,false);
  console.log("OK · permissões, privacidade, inscrições, atividade, sistemas privados e vagas.");
  if(process.argv.includes("--carga")) {
    // Recria um mapa cheio apenas no SQLite efêmero deste processo.
    await db.user.deleteMany({where:{id:{startsWith:"u"}}});
    await db.galaxyState.delete({where:{galaxy:2}});
    const ids=Array.from({length:210},(_,i)=>i);
    await db.user.createMany({data:ids.map(i=>user(i,90000000))});
    await db.planet.createMany({data:ids.map(planet)});
    const full=await get("/ads/admin/round",admin);
    assert.equal(full.enrolled,210);
    assert.equal(full.available,0);
    assert.equal(full.active,0);
    assert(full.races.every(r=>r.players===42));
    await loadTest();
  }
} finally {
  server.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
