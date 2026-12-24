// node --import tsx scripts/test-autonomous-systems.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import express from "express";

const root=p=>fileURLToPath(new URL("../"+p,import.meta.url));
const dir=mkdtempSync(root(".gw-ia-"));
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
const {previewAutonomousSystems,applyAutonomousSystems}=await import("../server/src/game/autonomousSystems.ts");
const {assessDefense}=await import("../server/src/game/botIntelligence.ts");
const {executeSabotage}=await import("../server/src/game/sabotage.ts");
const {runClassicBots}=await import("../server/src/game/classicBots.ts");
const {startingPlanet}=await import("../server/src/game/round.ts");
const {viewSystem,launchScheduledFleets}=await import("../server/src/game/galaxy.ts");
const {ensureClassicBots}=await import("../server/src/game/classicSystems.ts");
const {galaxyId}=await import("../server/src/game/geo.ts");
const {relocate}=await import("../server/src/game/relocation.ts");
const {roundResults}=await import("../server/src/game/hall.ts");
const {adminRound}=await import("../server/src/game/adminRound.ts");
const {authRouter,allocateSlot}=await import("../server/src/routes/auth.ts");
const start=new Date(Date.now()+86400000);
const app=express().use(express.json()).use("/auth",authRouter).listen(0,"127.0.0.1");
await once(app,"listening");
const preview=()=>db.$transaction(previewAutonomousSystems,TX_OPTS);
const apply=token=>db.$transaction(tx=>applyAutonomousSystems(tx,token),TX_OPTS);
const state=data=>db.gameState.update({where:{id:1},data});
const tick=async tickNumber=>{await state({tickNumber}); await runClassicBots(tickNumber)};
const get=id=>db.planet.findUniqueOrThrow({where:{id}});
const edit=(id,data)=>db.planet.update({where:{id},data});
const locations=[{galaxy:6,system:1},{galaxy:6,system:2},{galaxy:7,system:1},{galaxy:7,system:2}];
const group=(index,slot)=>db.planet.findUniqueOrThrow({where:{galaxy_system_slot:{...locations[index-1],slot}}});
const addPlayer=async i=>{
  const coords=await allocateSlot();
  assert.ok(coords && coords.slot<=3);
  const system=galaxyId(coords.galaxy,coords.system);
  assert.ok(system>=1 && system<=30);
  return db.$transaction(async tx=>{
    await tx.user.create({data:{username:"Piloto"+i,email:i+"@example.invalid",password:"!",raceRound:start,race:"humanos",
      planet:{create:{...startingPlanet(),...coords,id:"p"+i,name:"Lua"+i,missionsDone:'["a"]'}}}});
    await ensureClassicBots(tx,system,0);
  },TX_OPTS);
};
const errors=[];
const log=console.error;
console.error=(...args)=>{errors.push(args);log(...args)};
try {
  await db.gameState.create({data:{id:1,roundStartAt:start}});
  await assert.rejects(preview(),/tick 0/);
  await state({classicBots:true});
  await addPlayer(1);
  const old=await get("p1");
  await db.alliance.create({data:{name:"Alfa",tag:"ALF",members:{create:{planetId:old.id,role:"lider"}}}});
  const plan=await preview();
  assert.deepEqual(plan.groups.map(g=>g.id),[31,32,37,38]);
  assert.equal(plan.token,(await preview()).token);
  assert.equal((await adminRound(false)).available,89);
  assert.equal(await db.planet.count(),3);
  await state({roundStartAt:new Date(Date.now()-1000)});
  await assert.rejects(apply(plan.token),/tick 0/);
  await state({roundStartAt:start,tickNumber:1});
  await assert.rejects(apply(plan.token),/tick 0/);
  await state({tickNumber:0});
  await db.galaxyState.createMany({data:[{galaxy:13,isPrivate:true},{galaxy:14,fundMetalium:10},{galaxy:15,name:"Legado"}]});
  assert.deepEqual((await preview()).groups.map(g=>g.id),[31,32,37,38]);
  assert.equal((await preview()).capacity,132);
  await assert.rejects(apply(plan.token),/mudaram/);
  await assert.rejects(db.$transaction(async tx=>{
    await tx.galaxyState.createMany({data:[{galaxy:31,isPrivate:true},{galaxy:32,fundMetalium:10},{galaxy:38,name:"Legado"}]});
    await previewAutonomousSystems(tx);
  },TX_OPTS),/quatro sistemas.*6:1, 6:2, 7:2/);
  await db.galaxyState.deleteMany({where:{galaxy:{in:[13,14,15]}}});
  await assert.rejects(db.$transaction(async tx=>{
    await applyAutonomousSystems(tx,plan.token);
    throw new Error("rollback");
  },TX_OPTS),/rollback/);
  assert.equal(await db.planet.count(),3);
  await addPlayer(2);
  await assert.rejects(apply(plan.token),/mudaram/);
  const current=await preview();
  assert.deepEqual([current.capacity,current.bots],[130,20]);
  await apply(current.token);
  await assert.rejects(apply(current.token),/Já existem/);
  assert.deepEqual(await get("p1"),old);
  assert.equal(await db.allianceMember.count({where:{planetId:"p1"}}),1);
  assert.equal((await roundResults(db)).total,2);
  await assert.rejects(relocate("p1",31),/reservado/);
  await assert.rejects(relocate("p1",33),/reservado/);
  for (const [i,profile] of ["omega","atlas","solaris","fantasma"].entries()) {
    const members=await db.planet.findMany({where:locations[i],orderBy:{slot:"asc"},include:{user:true}});
    assert.deepEqual(members.map(p=>p.botProfile),[profile,"raider","turtle","raider","turtle"]);
    assert.equal(new Set(members.map(p=>p.user.race)).size,5);
    for(const p of members){
      assert.ok(p.isBot && p.botActive);
      for (const [k,v] of Object.entries(startingPlanet())) assert.equal(p[k],v,k);
    }
    const view=await viewSystem(locations[i].galaxy,locations[i].system,old);
    assert.ok(view.autonomous && view.slots.every(s=>s.isBot && s.race===null));
  }
  assert.equal((await viewSystem(1,1)).autonomous,false);
  assert.equal((await adminRound(false)).available,88);
  for(let i=3;i<=89;i++)await addPlayer(i);
  assert.equal((await adminRound(false)).available,1);
  const responses=await Promise.all(["Luna","Nova","Gaia"].map((name,i)=>fetch("http://127.0.0.1:"+app.address().port+"/auth/register",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      username:name,fullName:"Maria do "+name,race:"humanos",password:"teste-local",email:name+"@example.invalid",whatsapp:"1198765432"+i}),
  })));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409,409]);
  assert.equal(await allocateSlot(),null);
  const panel=await adminRound(true);
  assert.deepEqual([panel.enrolled,panel.contacts.length,panel.available,panel.systems.filter(s=>s.autonomous).length],[90,90,0,4]);
  assert.equal(await db.planet.count({where:{isBot:true}}),80);
  console.log("OK · prévia, transação, reservas, 20 novos bots, 90 jogadores, última vaga e Museu.");

  const omega=await group(1,1), wing=await group(1,2), solaris=await group(3,1), ghost=await group(4,1);
  await tick(0);
  assert.equal(await db.buildOrder.count(),0);
  await tick(1);
  for (const p of [omega,wing,solaris,ghost]) {
    assert.equal(await db.buildOrder.count({where:{planetId:p.id,kind:"tech"}}),2);
    assert.ok((await get(p.id)).metalium<10000);
  }
  assert.equal(await db.fleet.count(),0);
  const ready={metalium:1000000,carbonum:1000000,plutonium:1000000,units:'{"Artemis":100}',shieldUntilTick:0};
  await db.planet.updateMany({data:{botActive:false,shieldUntilTick:500}});
  await edit(omega.id,{...ready,botActive:true});
  await edit(wing.id,{...ready,botActive:true,tech:'{"geradorSubvacuo":1}'});
  await edit("p1",{...ready,createdTick:20});
  await tick(89);
  assert.equal(await db.fleet.count(),0);
  await tick(107);
  const wave=await db.fleet.findMany({where:{mission:"attack"},orderBy:{originSlot:"asc"}});
  assert.equal(wave.length,2);
  assert.deepEqual(wave.map(f=>f.status),["outbound","scheduled"]);
  assert.equal(wave[0].arriveTick,wave[1].arriveTick);
  assert.equal(wave[1].launchTick,108);
  assert.ok(wave.every(f=>f.targetGalaxy===1 && f.targetSystem===1 && f.targetSlot===1 && f.fuelPaid>0));
  for(const f of wave)assert.ok((await get(f.ownerPlanetId)).plutonium<=1000000-f.fuelPaid);
  await state({tickNumber:108});
  await launchScheduledFleets(108);
  assert.equal(await db.fleet.count({where:{status:"outbound"}}),2);
  const arrival=wave[0].arriveTick;
  await db.battleReport.create({data:{attackerPlanetId:omega.id,defenderPlanetId:"p1",attackerName:"Ômega",defenderName:"Lua1",
    attackerCoords:"6:1:1",defenderCoords:"1:1:1",winner:"engaged",tick:arrival,report:'{"yourSide":[{"before":62}]}' }});
  await db.fleet.update({where:{id:wave[0].id},data:{status:"engaged",battleStartTick:arrival,units:'{"Artemis":10}'}});
  await tick(arrival);
  assert.equal((await db.fleet.findUniqueOrThrow({where:{id:wave[0].id}})).status,"returning");
  await db.fleet.updateMany({data:{status:"idle",units:"{}"}});
  await edit(omega.id,ready);
  await tick(125);
  assert.equal(await db.fleet.count({where:{status:{not:"idle"}}}),0);
  console.log("OK · proteção individual, chegada conjunta com TEC diferente, recuo e intervalo entre ataques.");

  await db.planet.updateMany({where:{isBot:true},data:{botActive:false,shieldUntilTick:500}});
  await db.planet.updateMany({where:{galaxy:6,system:2},data:{...ready,botActive:true}});
  // Usar um tick sem ofensivas próprias de Atlas para isolar a resposta do radar.
  const incoming=await db.fleet.create({data:{ownerPlanetId:"p1",originGalaxy:1,originSystem:1,originSlot:1,
    targetGalaxy:6,targetSystem:2,targetSlot:1,mission:"attack",status:"outbound",units:'{"Thor":80}',departTick:127,arriveTick:136}});
  await tick(127);
  assert.equal(await db.fleet.count({where:{mission:"transport"}}),0);
  await db.fleet.update({where:{id:incoming.id},data:{units:'{"Artemis":80}'}});
  await tick(128);
  const reinforcements=await db.fleet.findMany({where:{mission:"transport"}});
  assert.equal(reinforcements.length,3);
  assert.ok(reinforcements.every(f=>f.originSystem===2 && f.targetSlot===1 && f.arriveTick<=136));
  console.log("OK · radar Rakshasa e três reforços internos em Atlas.");

  await db.planet.updateMany({where:{isBot:true},data:{botActive:false,shieldUntilTick:500}});
  const tech=JSON.stringify({centralInteligencia:1,servicoSecreto:1,agentesMilitares:1,sabSistemasMineracao:1});
  await edit(ghost.id,{...ready,botActive:true,tech,agents:'{"AE":10,"M":1}'});
  assert.equal(assessDefense("M",'{"Thor":99,"Artemis":4}',[]).size,4);
  assert.equal(assessDefense("D",'{"Thor":99}',[{status:"idle",units:'{"Thor":2}'},{status:"outbound",units:'{"Thor":5}'}]).size,101);
  await edit("p1",{shieldUntilTick:300});
  // A janela de ataque do Fantasma é deslocada de acordo com o ID do sistema.
  await tick(150);
  assert.equal(JSON.parse((await get(ghost.id)).agents).M,1);
  await edit("p1",{...ready,units:'{"Artemis":10}'});
  await assert.rejects(executeSabotage(ghost.id,{galaxy:1,system:1,slot:1},"explosao_mina",
    {id:"outro",tick:150}),/mudou/);
  assert.equal(await db.sabotageOrder.count(),0);
  await tick(176);
  const after=await get(ghost.id);
  assert.equal(JSON.parse(after.agents).M??0,0);
  const order=await db.sabotageOrder.findFirstOrThrow({where:{saboteurPlanetId:ghost.id}});
  assert.equal(order.key,"explosao_mina");
  assert.equal(order.resolveTick,180);
  const attack=await db.fleet.findFirstOrThrow({where:{ownerPlanetId:ghost.id}});
  assert.equal(after.plutonium,ready.plutonium-25000-attack.fuelPaid);
  assert.equal(after.stealth,90);
  assert.deepEqual(errors,[]);
  console.log("OK · escudo, agentes, invisibilidade, custo e tempo de preparação da sabotagem.");
} finally {
  console.error=log;
  app.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
