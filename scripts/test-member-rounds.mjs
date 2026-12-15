// node --import tsx scripts/test-member-rounds.mjs [--rur]
// Migra apenas um SQLite temporário, com um associado já existente.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {copyFileSync,cpSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import express from "express";

const rur=process.argv.includes("--rur");
const dir=mkdtempSync(fileURLToPath(new URL("../.gw-member-rounds-",import.meta.url)));
const root=fileURLToPath(new URL("../server/prisma/",import.meta.url));
const schema=join(dir,"schema.prisma");
const migration="20261215160000_member_rounds";
Object.assign(process.env,{
  DATABASE_URL:"file:"+join(dir,"test.db").replaceAll("\\","/"), DOTENV_CONFIG_PATH:join(dir,"unused.env"),
  NODE_ENV:"test", JWT_SECRET:"member-test-only", ADMIN_USERS:"Equipe", DAILY_SCHEDULE:String(rur),
  TICK_INTERVAL_SECONDS:rur?"5":"3600", ROUND_TICKS:"2400", SLOTS_PER_SYSTEM:rur?"3":"7",
  RUR_BOTS_PER_GALAXY:rur?"2":"0", RUR_PREFILL:String(rur), UNIT_TABLE:"2010", VAPID_PUBLIC:"", VAPID_PRIVATE:"",
});
const deploy=()=>execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "migrate","deploy","--schema",schema],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {signToken}=await import("../server/src/auth.ts");
const {BETA2_START}=await import("../server/src/game/beta2.ts");
const {softResetRound}=await import("../server/src/game/round.ts");
const realNow=Date.now;
let now=BETA2_START;
Date.now=()=>now;
const server=express().use(express.json()).use("/game",gameRouter).listen(0,"127.0.0.1");
await once(server,"listening");
async function call(id,path,body,status=200) {
  const res=await fetch("http://127.0.0.1:"+server.address().port+"/game/"+path,{
    headers:{Authorization:"Bearer "+signToken(id),"Content-Type":"application/json"},
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000),
  });
  const data=await res.json();
  assert.equal(res.status,status,path+" "+(data.error??""));
  return data;
}
const user=(id,slot,associado)=>db.user.create({data:{
  id,username:id,email:id+"@example.invalid",password:"unused",associado,raceRound:new Date(BETA2_START),
  planet:{create:{id,name:"Vega"+id,slot,metalium:10000,carbonum:10000,plutonium:10000}},
}});
const tick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
const me=id=>call(id,"me");
const joinMember=id=>call(id,"associado/join",{});
const count=id=>db.memberRound.count({where:{userId:id}});
try {
  writeFileSync(join(dir,"test.db"),"");
  copyFileSync(join(root,"schema.prisma"),schema);
  cpSync(join(root,"migrations"),join(dir,"migrations"),{recursive:true,filter:path=>!path.endsWith(migration)});
  deploy();
  await db.gameState.create({data:{id:1,roundStartAt:new Date(BETA2_START)}});
  await user("Antigo",1,true);
  await user("Novo",2,false);
  await db.$disconnect();
  cpSync(join(root,"migrations",migration),join(dir,"migrations",migration),{recursive:true});
  deploy();
  deploy();
  assert.equal(await db.user.count(),2);
  assert.equal(await db.memberRound.count(),0);
  assert.equal((await me("Antigo")).memberRounds,0);
  await tick(1);
  if(rur) {
    await me("Antigo");
    const joined=await joinMember("Novo");
    assert.equal(joined.associado,true);
    assert.equal(joined.memberRounds,0);
    assert.equal(await db.memberRound.count(),0);
    console.log("OK · RUR preserva benefícios, sem conceder brasões.");
  } else {
    now=BETA2_START-1;
    assert.equal((await me("Antigo")).memberRounds,0);
    now=BETA2_START;
    await db.planet.update({where:{id:"Antigo"},data:{galaxy:1001}});
    assert.equal((await me("Antigo")).memberRounds,0);
    await db.planet.update({where:{id:"Antigo"},data:{galaxy:1,isBot:true}});
    assert.equal((await me("Antigo")).memberRounds,0);
    await db.planet.update({where:{id:"Antigo"},data:{isBot:false,pendingDeleteTick:3}});
    await call("Antigo","me",null,404);
    assert.equal(await count("Antigo"),0);
    await db.planet.update({where:{id:"Antigo"},data:{pendingDeleteTick:0}});
    assert.equal((await me("Novo")).memberRounds,0);
    const before=await call("Novo","associado");
    const initial=await me("Antigo");
    assert.equal(initial.memberRounds,1);
    await Promise.all([joinMember("Novo"),joinMember("Novo"),me("Novo"),me("Antigo")]);
    assert.equal(await count("Antigo"),1);
    assert.equal(await count("Novo"),1);
    const joined=await call("Novo","associado");
    assert.deepEqual(joined.shield,before.shield);
    assert.equal(joined.memberRounds,1);
    const after=await me("Novo");
    assert.equal(after.planet.score,initial.planet.score);
    assert.deepEqual(after.planet.protection,initial.planet.protection);
    const topic=await call("Novo","forum/topics/geral",{title:"Associação",body:"Teste"});
    await call("Novo","associado/rename",{name:"Renomeado"});
    await call("Novo","associado/rename-planet",{name:"VegaNova"});
    await user("Outro",3,false);
    await db.user.update({where:{id:"Outro"},data:{username:"Novo"}});
    const index=(await call("Outro","forum")).forums.find(f=>f.key==="geral");
    assert.equal(index.last.memberRounds,1);
    assert.equal((await call("Outro","forum/topics/geral")).topics[0].memberRounds,1);
    const post=(await call("Outro","forum/topic/"+topic.id)).posts[0];
    assert.equal(post.memberRounds,1);
    assert(!("authorId" in post));
    const rank=(await call("Outro","ranking")).ranking;
    assert.equal(rank.find(r=>r.username==="Renomeado").memberRounds,1);
    assert.equal(rank.find(r=>r.username==="Novo").memberRounds,0);
    const system=await call("Outro","galaxy/1/1");
    assert.equal(system.slots[1].memberRounds,1);
    assert.equal(system.slots[2].memberRounds,0);
    assert.equal(system.slots[1].race,null);
    await tick(2400);
    await db.user.update({where:{id:"Outro"},data:{associado:true}});
    assert.equal((await me("Outro")).memberRounds,0);
    // O jogador pula um round, volta no seguinte e escolhe raça duas vezes.
    for(const season of [1,2]) {
      now=BETA2_START+season*110*86400000;
      await softResetRound(new Date(now));
      await tick(1);
      assert.equal((await me("Novo")).memberRounds,1);
      assert.equal(await count("Antigo"),1);
    }
    await call("Novo","account/race",{race:"humanos"});
    await call("Novo","account/race",{race:"mech"});
    assert.equal((await me("Novo")).memberRounds,2);
    assert.equal((await call("Novo","associado")).memberRounds,2);
    assert.equal((await call("Novo","forum/topic/"+topic.id)).posts[0].memberRounds,2);
    await db.user.update({where:{id:"Novo"},data:{id:"NovaChave"}});
    assert.equal(await count("NovaChave"),2);
    console.log("OK · migração, entrada, adesões simultâneas, elegibilidade, ranking, Galáxia, fórum, renomeação e rounds alternados.");
  }
} finally {
  Date.now=realNow;
  server.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
