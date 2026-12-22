// node --import tsx scripts/test-classic-systems.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import express from "express";

const root=p=>fileURLToPath(new URL("../"+p,import.meta.url));
const dir=mkdtempSync(root(".gw-classic-"));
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
const {drawSystems,previewClassicDraw,applyClassicDraw}=await import("../server/src/game/classicDraw.ts");
const {BETA2_START}=await import("../server/src/game/beta2.ts");
const {startingPlanet}=await import("../server/src/game/round.ts");
const {runClassicBots}=await import("../server/src/game/classicBots.ts");
const {viewSystem,createFleet,setFleetComposition}=await import("../server/src/game/galaxy.ts");
const {sendPM,conversation}=await import("../server/src/game/pm.ts");
const {supportRequest,formation,threatsOf,productionChoice}=await import("../server/src/game/botTactics.ts");
const {unitsOfRace}=await import("../server/src/game/catalog.ts");
const {govView,vote,appoint,banVote}=await import("../server/src/game/governance.ts");
const {authRouter,allocateSlot}=await import("../server/src/routes/auth.ts");
const {adminRound}=await import("../server/src/game/adminRound.ts");
const {roundResults}=await import("../server/src/game/hall.ts");
const {relocate}=await import("../server/src/game/relocation.ts");
const {processBuildOrders}=await import("../server/src/game/fleet.ts");
const {processProduction}=await import("../server/src/game/economy.ts");
const app=express().use(express.json()).use("/auth",authRouter).listen(0,"127.0.0.1");
await once(app,"listening");
const start=new Date(Date.now()+86400000);
const clock=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
const apply=token=>db.$transaction(tx=>applyClassicDraw(tx,token),TX_OPTS);
const tick=async n=>{await clock(n);await runClassicBots(n)};
const find=id=>db.planet.findUniqueOrThrow({where:{id}});
const slot=(system,slot)=>db.planet.findUniqueOrThrow({where:{galaxy_system_slot:{galaxy:1,system,slot}}});
try {
  const sample=Array.from({length:91},(_,i)=>({id:"p"+i,name:"P"+i,galaxy:1,system:Math.floor(i/7)+1,slot:i%7+1}));
  const betaDraw=drawSystems(sample.slice(0,22),new Set(),new Date(BETA2_START));
  assert.deepEqual(betaDraw.map(g=>[g.id,...g.players.map(p=>p.order)]),
    [[1,10,15,9],[2,1,2,14],[3,8,7,13],[4,5,19,3],[7,12,4,22],[8,20,11,17],[9,18,21],[10,6,16]]);
  for(let n=1;n<=90;n++){
    const groups=drawSystems(sample.slice(0,n),new Set(),start);
    assert.equal(groups.length,Math.ceil(n/3));
    assert.equal(new Set(groups.flatMap(g=>g.players.map(p=>p.id))).size,n);
    assert.ok(groups.every(g=>g.players.length<=3));
  }
  assert.throws(()=>drawSystems(sample,new Set(),start),/suficientes/);
  assert.equal(drawSystems(sample.slice(0,5),new Set([1]),start)[0].players.length,5);
  assert.throws(()=>drawSystems(sample.slice(0,6),new Set([1]),start),/privado/);
  const privateDraw=drawSystems(sample.slice(4,15),new Set([1]),start);
  assert.deepEqual(privateDraw.find(g=>g.private).players.map(p=>p.id),["p4","p5","p6"]);
  await db.gameState.create({data:{id:1,roundStartAt:start}});
  for(const p of sample.slice(0,22)){
    await db.user.create({data:{username:"Piloto"+p.id,email:p.id+"@example.invalid",password:"!",raceRound:start,
      race:"humanos",planet:{create:{...startingPlanet(),...p,autoExiles:1,missionsDone:'["a"]'}}}});
  }
  assert.equal((await viewSystem(1,1)).slots.length,7);
  const plan=await previewClassicDraw(db);
  assert.equal(plan.token,(await previewClassicDraw(db)).token);
  assert.deepEqual(plan.groups.map(g=>g.players.length),[3,3,3,3,3,3,2,2]);
  assert.equal(await db.planet.count(),22);
  const moved=plan.changed[0];
  const id=moved.id;
  await db.alliance.create({data:{name:"Alfa",tag:"ALF",members:{create:{planetId:id,role:"lider"}}}});
  await db.buildOrder.create({data:{planetId:id,kind:"tech",techKey:"centroMineracao",startTick:0,completeTick:12,quantity:1}});
  const fleet=await createFleet(id);
  const old=await find(id);
  await vote(id,id);
  await assert.rejects(apply("outra-previa"),/mudaram/);
  await clock(1);
  await assert.rejects(apply(plan.token),/tick 0/);
  await clock(0);
  await assert.rejects(db.$transaction(async tx=>{await applyClassicDraw(tx,plan.token);throw new Error("rollback")},TX_OPTS),/rollback/);
  assert.deepEqual(await find(id),old);
  assert.equal(await db.planet.count(),22);
  await apply(plan.token);
  await assert.rejects(apply(plan.token),/única vez/);
  assert.deepEqual(await find(id),{...old,...moved.to});
  assert.equal((await db.allianceMember.findUniqueOrThrow({where:{planetId:id}})).role,"lider");
  assert.equal(await db.buildOrder.count({where:{planetId:id}}),1);
  assert.equal(await db.galaxyVote.count({where:{voterPlanetId:id}}),0);
  const ship=await db.fleet.findUniqueOrThrow({where:{id:fleet.id}});
  assert.deepEqual([ship.originGalaxy,ship.originSystem,ship.originSlot],Object.values(moved.to));
  assert.equal(await db.planet.count({where:{isBot:true}}),16);
  const map=await viewSystem(1,1);
  assert.deepEqual(map.slots.map(p=>p.isBot),[false,false,false,true,true]);
  const panel=await adminRound(true);
  assert.deepEqual([panel.slots,panel.available,panel.enrolled,panel.contacts.length],[3,68,22,22]);
  assert.equal((await roundResults(db)).total,22);
  const [a,b,c,bot]=map.slots.map(p=>p.planetId);
  await vote(a,a);
  await appoint(a,"mg",b);
  await appoint(a,"me",c);
  const gov=await govView(a);
  assert.deepEqual([gov.members.length,gov.banNeeded,gov.mdId],[3,2,null]);
  await assert.rejects(vote(a,bot),/Bots/);
  await assert.rejects(appoint(a,"md",bot),/Bots/);
  await assert.rejects(appoint(a,"md",a),/acumular/);
  await assert.rejects(banVote(a,bot),/Bots/);
  await assert.rejects(relocate(bot,11),/fixa/);
  await assert.rejects(relocate((await slot(2,1)).id,1),/cheio/);
  console.log("OK · sorteio, rollback, 22 humanos + 16 bots, cargos, filas, alianças, Museu e 68 vagas.");

  await tick(0);
  assert.equal(await db.buildOrder.count({where:{planet:{isBot:true}}}),0);
  await tick(1);
  assert.equal(await db.buildOrder.count({where:{planetId:bot,kind:"tech"}}),2);
  assert.ok((await find(bot)).metalium<10000);
  for(let t=5;t<=69;t+=4) {
    await processProduction(4);
    await processBuildOrders(t);
    await tick(t);
  }
  assert.ok(JSON.parse((await find(bot)).tech).fundicaoCacas);
  assert.ok(Object.keys(JSON.parse((await find(bot)).units)).length>0);
  assert.equal(await db.fleet.count({where:{status:"outbound"}}),0);
  console.log("OK · crescimento pelas filas e custos do Clássico, sem ataques na proteção.");

  // No tick 89 o atacante de 1:1 entra no seu ciclo. Só existe um alvo elegível.
  const target=await slot(2,1), guard=await slot(2,5);
  await db.planet.updateMany({data:{shieldUntilTick:150}});
  await db.planet.updateMany({where:{id:{in:[bot,guard.id,target.id]}},data:{shieldUntilTick:0,metalium:100000,carbonum:100000,plutonium:100000,units:'{"Artemis":100}' }});
  await db.planet.update({where:{id:guard.id},data:{botActive:false}});
  await db.planet.update({where:{id:target.id},data:{createdTick:18,metalium:20000000}});
  await db.planet.update({where:{id:guard.id},data:{shieldUntilTick:150}});
  await tick(89);
  assert.equal(await db.fleet.count({where:{ownerPlanetId:bot,status:"outbound"}}),0);
  await tick(113);
  const attack=await db.fleet.findFirstOrThrow({where:{ownerPlanetId:bot,status:"outbound",mission:"attack"}});
  assert.deepEqual([attack.targetGalaxy,attack.targetSystem,attack.targetSlot],[1,2,1]);
  assert.ok(attack.fuelPaid>0);
  await db.planet.update({where:{id:guard.id},data:{botActive:true,shieldUntilTick:0}});
  await tick(114);
  const defense=await db.fleet.findFirstOrThrow({where:{ownerPlanetId:guard.id,status:"outbound",mission:"transport"}});
  assert.deepEqual([defense.targetGalaxy,defense.targetSystem,defense.targetSlot],[1,2,1]);
  console.log("OK · proteção individual, escudo, ataque, consumo e defesa de um jogador.");
  for (const [i,name] of ["Sol","Lua","Mar"].entries()) {
    const coords=await allocateSlot();
    assert.ok(coords.slot<=3);
    const response=await fetch("http://127.0.0.1:"+app.address().port+"/auth/register",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({username:name,fullName:"Maria do "+name,race:"humanos",password:"teste-local",
        email:name+"@example.invalid",whatsapp:"1198765432"+i}),
    });
    const json=await response.json();
    assert.equal(response.status,200,json.error);
  }
  assert.equal(await db.planet.count({where:{isBot:true}}),18);
  assert.equal(await db.planet.count({where:{isBot:true,createdTick:114}}),2);
  assert.equal(await db.planet.count({where:{isBot:false,slot:{gt:3}}}),0);
  console.log("OK · 23º e 24º preenchem vagas humanas, 25º abre outro sistema com dois bots.");

  for (const [text,key] of [["anti caça","Ca"],["defesa anti-corveta","Co"],["contra fragatas","Fr"],
    ["reforço anti-destroyer","De"],["me manda naves anti cruzador","Cr"],["defesa anti-nave-mãe","Na"],
    ["Estou sofrendo um ataque, manda naves anti-cruzador","Cr"],
    ["Preciso de reforço.","any"],["não envie reforço",null],["ataque 1:2:3",null],["anti caça e anti cruzador",null]]) {
    assert.equal(supportRequest(text),key,text);
  }
  const player=await slot(3,1), defender=await slot(3,5), outsider=await slot(4,1);
  const pm=(who=player,body="Me manda naves anti-cruzador",anonymous=false)=>
    sendPM(who.userId,who.name,"1:3:5","",body,anonymous);
  const lastReply=async()=> (await conversation(player.userId,defender.userId)).at(-1).body;
  await assert.rejects(pm(outsider),/mesmo sistema/);
  await assert.rejects(pm(player,"reforço",true),/Identifique/);
  await pm();
  assert.match(await lastReply(),/proteção/);
  await db.planet.updateMany({where:{id:{in:[player.id,defender.id]}},data:{shieldUntilTick:0,tech:"{}",metalium:100000,carbonum:100000,plutonium:100000}});
  await db.planet.update({where:{id:defender.id},data:{units:JSON.stringify({Artemis:100,Vulcano:100})}});
  const idle=await createFleet(defender.id);
  await setFleetComposition(defender.id,idle.id,{Artemis:50});
  const incoming=await db.fleet.create({data:{
    ownerPlanetId:outsider.id,originGalaxy:1,originSystem:4,originSlot:1,targetGalaxy:1,targetSystem:3,targetSlot:1,
    mission:"attack",status:"outbound",units:'{"Thor":80}',departTick:114,arriveTick:124,
  }});
  assert.equal(threatsOf([incoming]).length,0);
  await pm();
  assert.match(await lastReply(),/Não há ataque visível/);
  assert.equal((await db.fleet.findUniqueOrThrow({where:{id:idle.id}})).status,"idle");
  await db.fleet.update({where:{id:incoming.id},data:{units:'{"Hermes":50}'}});
  assert.equal(threatsOf([{...incoming,units:'{"Hermes":50}',battleStartTick:90}])[0].arrival,124);
  // Outra onda chega cedo demais. A defesa ainda deve atender a de tick 124.
  await db.fleet.create({data:{
    ownerPlanetId:outsider.id,originGalaxy:1,originSystem:4,originSlot:1,targetGalaxy:1,targetSystem:3,targetSlot:1,
    mission:"attack",status:"outbound",units:'{"Artemis":10}',departTick:107,arriveTick:115,
  }});
  await pm(player,"Não envie reforço");
  assert.match(await lastReply(),/Para pedir ajuda/);
  await Promise.all([pm(),pm()]);
  const reinforcement=await db.fleet.findUniqueOrThrow({where:{id:idle.id}});
  assert.equal(reinforcement.status,"outbound");
  assert.deepEqual(JSON.parse(reinforcement.units),{Vulcano:65});
  assert.deepEqual(JSON.parse((await find(defender.id)).units),{Vulcano:35,Artemis:100});
  assert.equal(reinforcement.arriveTick,122);
  assert.equal(await db.fleet.count({where:{ownerPlanetId:defender.id}}),1);
  assert.match(await lastReply(),/65 Vulcano/);
  assert.match(await lastReply(),/122/);
  assert.equal(formation({Vulcano:100},defender,player,0,100000,0.6,{against:"Cr",inTicks:2}),null);
  assert.equal(formation({Artemis:100},defender,player,0,100000,0.6,{against:"Cr",inTicks:10}),null);
  assert.equal(formation({Vulcano:100},defender,player,0,0,0.6,{against:"Cr",inTicks:10}),null);
  console.log("OK · pedido privado anti-cruzador, reserva, prazo, combustível, pedido repetido, origem, escudo e invisibilidade.");

  const choices=unitsOfRace("humanos").filter(u=>["Vulcano","Artemis","Hera"].includes(u.nome));
  assert.equal(productionChoice(choices,{Artemis:100},false).nome,"Vulcano");
  assert.equal(productionChoice(choices,{Artemis:100},true).nome,"Hera");
  // Sem mensagens e sem ameaças locais, os dois perfis também tomam a iniciativa.
  const raider=await slot(4,4), bastion=await slot(4,5);
  const rich=await slot(1,2), other=await slot(2,2);
  await db.planet.updateMany({data:{shieldUntilTick:200}});
  await db.planet.updateMany({where:{isBot:true},data:{botActive:false}});
  await db.planet.updateMany({where:{id:{in:[raider.id,bastion.id]}},data:{botActive:true,shieldUntilTick:0,
    metalium:100000,carbonum:100000,plutonium:100000,units:'{"Artemis":100}',tech:'{"centralInteligencia":1}',agents:"{}"}});
  await db.planet.updateMany({where:{id:{in:[rich.id,other.id]}},data:{shieldUntilTick:0,roidMetalium:80}});
  await db.planet.update({where:{id:rich.id},data:{roidMetalium:160}});
  await tick(116);
  const raid=await db.fleet.findFirstOrThrow({where:{ownerPlanetId:raider.id,mission:"attack",status:"outbound"}});
  assert.deepEqual([raid.targetSystem,raid.targetSlot,JSON.parse(raid.units).Artemis],[1,2,55]);
  await tick(117);
  assert.ok(await db.buildOrder.count({where:{planetId:raider.id,kind:"agent",shipClass:"CE",quantity:{gt:0}}}));
  await tick(136);
  const patrol=await db.fleet.findFirstOrThrow({where:{ownerPlanetId:bastion.id,mission:"attack",status:"outbound"}});
  assert.deepEqual([patrol.targetSystem,patrol.targetSlot,JSON.parse(patrol.units).Artemis],[2,2,25]);
  console.log("OK · ofensivas autônomas dos dois perfis, alvos distintos, reservas, roiders e contraespionagem.");
} finally {
  app.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
