// node --import tsx scripts/test-private-systems.mjs
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {copyFileSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import express from "express";

const dir=mkdtempSync(join(tmpdir(),"gw-privadas-"));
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
const {gameRouter}=await import("../server/src/routes/game.ts");
const {adminRound}=await import("../server/src/game/adminRound.ts");
const server=express().use(express.json()).use("/game",gameRouter).listen(0,"127.0.0.1");
await once(server,"listening");

const {galaxyWhere}=await import("../server/src/game/geo.ts");
const {viewSystem}=await import("../server/src/game/galaxy.ts");
const {ensureClassicBots,previewPrivateSlots}=await import("../server/src/game/classicSystems.ts");
const {createPrivateGalaxy}=await import("../server/src/game/privategalaxy.ts");
const {signToken}=await import("../server/src/auth.ts");
const start = new Date(BETA2_START);
const realNow = Date.now;
let now = BETA2_START-1;
Date.now=()=>now;
const call=(n,action,body,status)=>game(n,"/private"+action,body,status);
async function game(n,action,body,status=200) {
  const res=await fetch("http://127.0.0.1:"+server.address().port+"/game"+action,{
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+signToken("u"+n)},
    signal:AbortSignal.timeout(12000),
  });
  const data=await res.json();
  if (status) assert.equal(res.status,status,action+" "+(data.error??""));
  return {ok:res.ok,...data};
}
const advance=async tick=>{
  await startTickEngine();
  stopTickEngine();
  const state=await db.gameState.findUniqueOrThrow({where:{id:1}});
  assert.equal(state.tickNumber,tick);
};
const member=n=>db.planet.findUniqueOrThrow({where:{id:"p"+n}});
const snapshot=()=>db.planet.findMany({orderBy:{id:"asc"}});
try {
  await db.gameState.create({data:{id:1,tickNumber:0,roundStartAt:start,lastTickAt:start,classicBots:true}});
  for (let i=1;i<=6;i++) {
    await db.user.create({data:{id:"u"+i,username:"Teste"+i,email:i+"@example.invalid",password:"!",raceRound:start,race:"humanos",
      planet:{create:{...startingPlanet(),id:"p"+i,name:"Terra"+i,galaxy:1,system:Math.ceil(i/3),slot:(i-1)%3+1,metalium:10000+i}}}});
  }
  for(const id of [1,2]) await ensureClassicBots(db,id,0);
  assert.deepEqual((await viewSystem(1,1)).slots.map(s=>s.isBot),[false,false,false,true,true]);
  await advance(0);
  assert.equal((await call(1,"")).creationLocked,true);
  assert.match((await call(1,"/create",{name:"Cedo"},400)).error,/tick 1/);
  now=BETA2_START;
  assert.match((await call(1,"/recreate",{},400)).error,/tick 1/);
  assert.match((await call(1,"/create",{name:"Cedo"},400)).error,/tick 1/);
  assert.equal(await db.galaxyState.count({where:{isPrivate:true}}),0);
  await advance(1);
  assert.equal((await call(1,"")).creationLocked,false);
  await assert.rejects(createPrivateGalaxy("ausente","Falha"),/encontrado/);
  assert.equal(await db.galaxyState.count({where:{isPrivate:true}}),0);
  const race=await Promise.all([1,2].map(i=>call(1,"/create",{name:"Nova"+i},0)));
  assert.equal(race.filter(r=>r.ok).length,1);
  const {owned,capacity}=race.find(r=>r.ok);
  assert.equal(capacity,5);
  const galaxy=owned.galaxy;
  const dest=galaxyWhere(galaxy);
  assert.ok([6,7].includes(dest.galaxy) && dest.system>=3 && dest.system<=6);
  const map=()=>viewSystem(dest.galaxy,dest.system);
  const vacant=await map();
  assert.ok(vacant.privateSystem && vacant.slots.length===5);
  assert.equal(vacant.slots.filter(s=>!s.occupied&&!s.reservedBot).length,4);
  assert.equal(await db.planet.count({where:{...dest,isBot:true}}),0);
  assert.equal((await member(1)).metalium,10001+750);
  console.log("OK · Criação só após o tick 1, transação sem reserva órfã, limite de uma privada e quatro vagas livres.");
  await call(2,"/join",{galaxy},400);
  const bot=await db.planet.findFirstOrThrow({where:{isBot:true},include:{user:true}});
  await call(1,"/invite",{username:bot.user.username},400);
  const colors={accent:7,tone:3,navigation:5};
  const defaults={accent:0,tone:0,navigation:0};
  assert.deepEqual((await game(2,"/me")).appearance,{colors:null,revision:0});
  for(const invalid of [{accent:8},{tone:4},{navigation:-1},{tone:0.5},{size:2}])
    await game(2,"/account/colors",{colors:{...colors,...invalid}},400);
  await game(2,"/account/colors",{colors,userId:"u1"},400);
  await game(2,"/account/colors",{colors,initial:true});
  await game(2,"/account/colors",{colors:defaults,initial:true});
  assert.deepEqual((await game(2,"/me")).appearance,{colors,revision:1});
  assert.deepEqual((await game(1,"/me")).appearance,{colors:null,revision:0});
  await game(2,"/account/colors",{colors:defaults});
  assert.deepEqual((await game(2,"/me")).appearance,{colors:defaults,revision:2});
  console.log("OK · Paleta por conta, importação única, restauração e validação dos três canais.");
  await db.user.update({where:{id:"u2"},data:{username:"Órion",loginName:"Teste2"}});
  await call(1,"/invite",{username:"Teste2"},400);
  await call(1,"/invite",{username:"  óRION "});
  await call(1,"/invite",{username:"ÓRION".normalize("NFD")});
  const expected=[{galaxy,name:owned.name,coords:dest.galaxy+":"+dest.system}];
  assert.deepEqual((await game(2,"/me")).privateInvites,expected);
  assert.deepEqual((await call(2,"")).invites,expected);
  assert.deepEqual((await game(3,"/me")).privateInvites,[]);
  assert.equal(await db.news.count({where:{planetId:"p2",message:{contains:owned.name}}}),1);
  await call(2,"/decline",{galaxy});
  assert.deepEqual((await game(2,"/me")).privateInvites,[]);
  await call(1,"/invite",{username:"óRiOn"});
  for(let i=3;i<=6;i++)await call(1,"/invite",{username:"tEsTe"+i});
  for(let i=2;i<=4;i++)await call(i,"/join",{galaxy});
  assert.deepEqual((await game(2,"/me")).privateInvites,[]);
  console.log("OK · Nome público, caixa mista, acentos, convite único, aviso privado, recusa e aceite.");
  const previous=await Promise.all([5,6].map(member));
  const last=await Promise.all([5,6].map(i=>call(i,"/join",{galaxy},0)));
  const loser=last.findIndex(r=>!r.ok);
  assert.equal(last.filter(r=>r.ok).length,1);
  assert.match(last[loser].error,/cheio/);
  assert.deepEqual(await member(5+loser),previous[loser]);
  assert.equal((await call(5+loser,"")).invites.length,1);
  assert.ok((await map()).slots.every(s=>s.occupied&&!s.isBot));
  const panel=await adminRound(false);
  assert.deepEqual([panel.slots,panel.privateSlots,panel.available],[3,5,30*3-1]);
  assert.equal(panel.systems.filter(s=>s.reservedFor==="private").length,7);
  assert.equal(panel.systems.filter(s=>s.reservedFor==="ia").length,4);
  assert.equal(panel.systems[galaxy-1].players,5);
  assert.equal(await db.planet.count({where:{isBot:true}}),4);
  console.log("OK · Pública 3+2, privada 5+0, convite obrigatório e disputa pela quinta vaga sem mover o sexto jogador.");
  const old=loser+5;
  await db.galaxyState.upsert({where:{galaxy:2},create:{galaxy:2,isPrivate:true,ownerPlanetId:"p"+old},
    update:{isPrivate:true,ownerPlanetId:"p"+old}});
  const before=await snapshot();
  const check=await db.$transaction(previewPrivateSlots);
  assert.equal(check.rows.length,2);
  assert.deepEqual(check.rows.find(r=>r.sistema==="1:2"),{sistema:"1:2",jogadores:1,bots:2,slotsEmRevisao:"4, 5",livres:2,livresAposRevisao:4,outrosBots:0});
  assert.deepEqual(await snapshot(),before);
  const prior=await call(old,"");
  assert.deepEqual([prior.owned.members.length,prior.capacity,prior.legacyBots],[1,3,2]);
  now+=1800000;
  await advance(2);
  assert.equal(await db.planet.count({where:{...dest,isBot:true}}),0);
  console.log("OK · Prévia sem alterações, bots antigos preservados, tick 2 às 22h30.");
} finally {
  stopTickEngine();
  Date.now=realNow;
  server.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
