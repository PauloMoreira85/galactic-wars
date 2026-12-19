// node --import tsx scripts/test-beta2-start.mjs [--retomada]
// A mesma partida com o relógio normal ou com interrupções durante o round.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {copyFileSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import express from "express";

const dir=mkdtempSync(join(tmpdir(),"gw-beta2-start-"));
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
const {BETA2_OPEN,BETA2_START}=await import("../server/src/game/beta2.ts");
const {startTickEngine,stopTickEngine}=await import("../server/src/game/tick.ts");
const {authRouter}=await import("../server/src/routes/auth.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {adminRound}=await import("../server/src/game/adminRound.ts");
const server=express().use(express.json()).use("/auth",authRouter).use("/game",gameRouter).listen(0,"127.0.0.1");
await once(server,"listening");
const hour=3600000;
const tickMs=1800000;
const start=Date.parse("2026-12-22T22:00:00-03:00");
const races=["humanos","daharan","rakshasa","mech","insecta"];
const catchUp=process.argv.includes("--retomada");
const realNow=Date.now;
let now=BETA2_OPEN;
Date.now=()=>now;
const players=[];
async function call(path,player,body,expected=200) {
  const res=await fetch("http://127.0.0.1:"+server.address().port+path,{
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
    headers:{"Content-Type":"application/json",...(player?{Authorization:"Bearer "+player.token}:{})},
    signal:AbortSignal.timeout(10000),
  });
  const value=await res.json();
  assert.equal(res.status,expected,path+" "+(value.error??""));
  if(path==="/game/ranking/races") assert.match(res.headers.get("cache-control")??"",/no-store/);
  return value;
}
async function advance(time,tick) {
  now=time;
  await startTickEngine();
  stopTickEngine();
  const state=await db.gameState.findUniqueOrThrow({where:{id:1}});
  assert.equal(state.tickNumber,tick);
  assert.equal(state.lastTickAt.getTime(),start+Math.max(0,tick-1)*tickMs);
}
const me=p=>call("/game/me",p);
const missions=async p=>(await call("/game/missions",p)).missions.filter(m=>m.done).map(m=>m.key).sort();
const resources=(metalium,carbonum,plutonium)=>({metalium,carbonum,plutonium});
const protection=t=>({active:t<72,ticksLeft:Math.max(0,72-t),source:t<72?"novato":null});
const stock=resources(10000,10000,10000);
const rate=resources(750,500,250);
const techs=["centroMineracao","mecanicaQuantica"];

try {
  assert.equal(BETA2_START,start);
  // Mesmo relógio armado pela inscrição. Nenhum reset, e nenhum banco externo ao teste.
  await db.gameState.create({data:{id:1,tickNumber:0,roundStartAt:new Date(start),lastTickAt:new Date(start)}});
  for (const [i,race] of races.entries()) {
    now=BETA2_OPEN+Math.floor((start-8*hour-BETA2_OPEN)*i/(races.length-1));
    const form={race,username:"Piloto"+i,email:"sim"+i+"@example.invalid",password:"teste-local",
      fullName:"Teste Simulado "+race,whatsapp:"1191234567"+i,planetName:"Orbe"+i};
    const result=await call("/auth/register",null,form);
    players.push({race,token:result.token,login:form.email,password:form.password});
    assert.deepEqual(await call("/game/ranking/races",players[0]),{total:0,dist:[]});
  }
  assert.equal((await call("/game/ranking",players[0])).ranking.length,5);
  assert((await adminRound(false)).races.every(r=>r.players===1));
  for(const p of players){
    const view=await me(p);
    assert.equal(view.game.preparing,true);
    assert.equal(view.mustChooseRace,false);
    assert.equal(view.race.key,p.race);
    assert.equal(view.game.roundStartAt,new Date(start).toISOString());
    assert.deepEqual(view.planet.resources,stock);
    assert.deepEqual(view.planet.roids,{...resources(3,2,1),total:6});
    assert.deepEqual(view.planet.productionPerTick,rate);
    assert.deepEqual(view.planet.protection,protection(0));
    assert.equal(view.planet.morale,100);
    assert(view.tech.length>0 && view.tech.every(t=>t.level===0));
    assert.equal(view.units.length,12);
    assert(view.units.every(u=>u.total===0));
    const unlocked=view.units.filter(u=>u.unlocked);
    assert.equal(unlocked.length,1);
    assert(unlocked[0].roider);
    assert.deepEqual(view.queue,[]);
    assert.deepEqual(await missions(p),[]);
    console.log(p.race,"·",view.planet.coords,"· roider inicial",unlocked[0].name);
  }
  assert.equal(await db.buildOrder.count(),0);
  // Um jogador prepara tudo durante as inscrições. Os demais começam no tick 1.
  const early=players.pop();
  const joined=await call("/game/associado/join",early,{});
  const skin=joined.skins.find(s=>s.key!==joined.skin).key;
  assert.equal((await call("/game/associado/skin",early,{skin})).skin,skin);
  await call("/game/associado/rename-planet",early,{name:"Orbe Azul"});
  const resetPath="/game/account/reset-planet";
  const neighbor=await call("/game/upgrade",players[0],{key:techs[0]});
  const original=await me(early);
  const buildings=original.tech.filter(t=>t.category==="sabotagem" && t.kind==="building");
  assert.equal(buildings.length,10);
  assert.equal(buildings.flatMap(t=>t.unlocksSabotages).length,11);
  assert.deepEqual(buildings[4].unlocksSabotages,["Vírus Industrial","Forjar Ordem"]);
  const resetRequest={confirm:true,planetId:original.planet.id,roundStartAt:original.game.roundStartAt};
  const owner=await db.planet.findUniqueOrThrow({where:{id:original.planet.id}});
  const otherPlanet=await db.planet.findUniqueOrThrow({where:{id:neighbor.planet.id}});
  const neighborNews=await call("/game/news",players[0]);
  const pm={fromUserId:owner.userId,toUserId:otherPlanet.userId,fromName:original.commander,subject:"Assunto",body:"Mensagem anterior"};
  await db.privateMessage.create({data:pm});
  const retained=await call("/game/alliance/create",early,{name:"Pioneiros",tag:"Pio"});
  assert.equal(retained.myRole,"lider");
  await call("/game/galaxy/vote",early,{candidatePlanetId:owner.id});
  await call("/game/news/seen",early,{});
  await call("/game/seen/tools",early,{});
  await call("/game/seen/alliance",early,{});
  await call("/game/associado/shield",early,{});
  await call("/game/roids/build",early,{resource:"plutonium"});
  await call("/game/fleets/create",early,{});
  await call("/game/upgrade",early,{key:techs[0]});
  await call("/game/units/build",early,{name:original.units.find(u=>u.unlocked).name,quantity:1});
  await call("/game/seen/galaxy",early,{});
  const prepared=await me(early);
  assert.equal(prepared.planet.fleetSlots,1);
  assert.equal(prepared.planet.roids.total,7);
  assert.equal(prepared.queue.length,2);
  assert(prepared.newsUnread>0);
  const pendingKeys=async()=> (await call("/game/missions",early)).missions.filter(m=>m.rewardPending).map(m=>m.key).sort();
  assert.deepEqual(await pendingKeys(),["m_alianca","m_calc","m_frota","m_galaxia","m_msg","m_news","m_voto"]);
  const oldNews=await call("/game/news",early);
  await call(resetPath,early,{...resetRequest,confirm:false},400);
  await call(resetPath,early,{...resetRequest,planetId:neighbor.planet.id},404);
  await call(resetPath,early,{...resetRequest,roundStartAt:new Date(start-hour).toISOString()},409);
  assert.deepEqual((await me(early)).queue,prepared.queue);
  // Uma falha na última escrita deve preservar tanto a fila quanto a frota.
  const {resetOwnPlanet}=await import("../server/src/game/round.ts");
  await db.$executeRawUnsafe("CREATE TRIGGER fail_planet BEFORE UPDATE OF metalium ON Planet BEGIN SELECT RAISE(ABORT,'test rollback'); END");
  try {
    await assert.rejects(resetOwnPlanet(owner.userId,owner.id,resetRequest.roundStartAt));
    assert.deepEqual((await me(early)).queue,prepared.queue);
    assert.equal(await db.fleet.count({where:{ownerPlanetId:owner.id}}),1);
    assert.deepEqual(await call("/game/news",early),oldNews);
    assert.equal(await db.galaxyVote.count({where:{voterPlanetId:owner.id}}),1);
  } finally { await db.$executeRawUnsafe("DROP TRIGGER fail_planet"); }
  const reset=await call(resetPath,early,resetRequest);
  assert.deepEqual(reset.planet,original.planet);
  assert.deepEqual(reset.queue,[]);
  assert.deepEqual(reset.units,original.units);
  assert.deepEqual(reset.tech,original.tech);
  assert.deepEqual(reset.agents,original.agents);
  assert.equal(reset.race.key,early.race);
  assert.equal(reset.commander,original.commander);
  assert.equal((await call("/game/associado",early)).shield.used,false);
  assert(reset.progressResetAt);
  assert.equal(reset.newsUnread,0);
  assert.equal((await me(early)).newsUnread,0);
  assert.deepEqual(await call("/game/news",early),{news:[]});
  assert.deepEqual(await call("/game/news",players[0]),neighborNews);
  assert.equal(await db.galaxyVote.count({where:{voterPlanetId:owner.id}}),0);
  assert.equal(await db.galaxyState.count({where:{cgPlanetId:owner.id}}),0);
  const stillMember=await call("/game/alliance",early);
  assert.equal(stillMember.id,retained.id);
  assert.equal(stillMember.myRole,"lider");
  assert.equal((await call("/game/pm",early)).sent.length,1);
  assert.deepEqual(await pendingKeys(),[]);
  assert.deepEqual(await missions(early),[]);
  await call("/game/seen/alliance",early,{});
  assert.deepEqual(await pendingKeys(),["m_alianca"]);
  await db.privateMessage.create({data:{...pm,body:"Mensagem nova"}});
  assert.deepEqual(await pendingKeys(),["m_alianca","m_msg"]);
  const contribution=await call("/game/galaxy/contribute",early,resources(1000,0,0),400);
  assert.match(contribution.error,/tick 1/);
  const trade={from:"metalium",to:"carbonum",amount:1000};
  const denied=await call("/game/market/fund-trade",early,trade,400);
  assert.match(denied.error,/tick 1/);
  const localTrade=await call("/game/market/trade",early,trade);
  assert.deepEqual(localTrade.planet.resources,resources(9000,10750,10000));
  // O primeiro voto criou o governo do sistema. O reset só retirou o voto.
  assert.deepEqual(reset.galaxyFund,{...prepared.galaxyFund,iAmCG:false});
  assert.deepEqual(localTrade.galaxyFund,reset.galaxyFund);
  for(const key of techs) await call("/game/upgrade",early,{key});
  assert.deepEqual((await me(early)).queue.map(o=>o.techKind).sort(),["building","research"]);
  const secondReset=await call(resetPath,early,resetRequest);
  assert.deepEqual(secondReset.planet.resources,stock);
  assert.deepEqual(secondReset.queue,[]);
  assert.deepEqual(secondReset.tech,original.tech);
  assert.equal(secondReset.newsUnread,0);
  assert.deepEqual(await pendingKeys(),[]);
  assert.equal((await call("/game/pm",early)).sent.length,2);
  assert.equal((await call("/game/alliance",early)).myRole,"lider");
  assert.deepEqual((await me(players[0])).queue,neighbor.queue);
  await call("/game/queue/"+neighbor.queue[0].id+"/cancel",players[0],{});
  console.log("OK · reset individual, confirmação, isolamento, rollback e novo preparo no tick 0.");
  const shield=await call("/game/associado/shield",early,{});
  assert.equal(shield.shield.startsIn,72);
  const trial=await call("/game/upgrade",early,{key:techs[0]});
  assert.equal(trial.tech.find(t=>t.key==="fundicaoCacas").canStart,false);
  assert.equal(trial.tech.find(t=>t.key===techs[1]).canStart,true);
  await call("/game/upgrade",early,{key:"fundicaoCacas"},400);
  const propulsion="pesqMultiplosPropulsores";
  const locked=trial.tech.find(t=>t.key===propulsion);
  assert.equal(locked.canStart,false);
  assert.equal(locked.reqsMet,false);
  assert.deepEqual(locked.requires,[{name:"Indústrias de Naves",level:1}]);
  await call("/game/upgrade",early,{key:propulsion},400);
  assert.deepEqual((await me(early)).planet.resources,trial.planet.resources);
  // Simula a ordem antiga, já paga, ao lado da Fundição de Metalium.
  const planetId=trial.planet.id;
  await db.planet.update({where:{id:planetId},data:{metalium:{decrement:7500},carbonum:{decrement:7500}}});
  await db.buildOrder.create({data:{planetId,kind:"tech",techKey:propulsion,targetLevel:1,startTick:0,completeTick:12}});
  for(let i=0;i<2;i++){
    await advance(now,0);
    const corrected=await me(early);
    assert.deepEqual(corrected.queue,trial.queue);
    assert.deepEqual(corrected.planet.resources,resources(7500,7500,10000));
  }
  console.log("OK · estorno único de Múltiplos Propulsores, preservando a construção e o Plutonium.");
  const pair=await call("/game/upgrade",early,{key:techs[1]});
  assert.deepEqual(pair.queue.map(q=>q.techKind).sort(),["building","research"]);
  assert(pair.queue.every(q=>q.ticksRemaining===12));
  assert.deepEqual(pair.planet.resources,resources(5000,5000,10000));
  assert(!pair.tech.some(t=>t.canStart));
  const researchId=pair.queue.find(q=>q.key===techs[1]).id;
  const single=await call("/game/queue/"+researchId+"/cancel",early,{});
  assert.deepEqual(single.queue,trial.queue);
  assert.deepEqual(single.planet.resources,trial.planet.resources);
  const canceled=await call("/game/queue/"+trial.queue[0].id+"/cancel",early,{});
  assert.deepEqual(canceled.planet.resources,stock);
  assert.equal(canceled.tech.find(t=>t.key==="fundicaoCacas").canStart,true);
  for(const key of techs) await call("/game/upgrade",early,{key});
  await call("/game/upgrade",early,{key:techs[0]},400);
  await call("/game/upgrade",early,{key:"extracaoCristal"},400);
  // É possível mudar de ideia sem perder as duas filas. Só as encomendas
  // de naves confirmadas pelo próprio jogador devem ser canceladas e pagas.
  const change="/game/account/race";
  const beforeShips=await me(early);
  const approval=v=>({roundStartAt:v.game.roundStartAt,shipOrderIds:v.queue.filter(o=>o.kind==="ship").map(o=>o.id)});
  const ship=beforeShips.units.find(u=>u.unlocked);
  const orderShip=()=>call("/game/units/build",early,{name:ship.name,quantity:1});
  const first=await orderShip();
  const both=await orderShip();
  const request={race:"humanos",preparation:approval(both)};
  await call(change,early,{race:"humanos"},409);
  await call(change,early,{race:"humanos",preparation:approval(first)},409);
  await call(change,early,{race:"humanos",preparation:{...approval(both),roundStartAt:new Date(start-hour).toISOString()}},409);
  const unchanged=await call(change,early,{...request,race:early.race});
  assert.deepEqual(unchanged.queue,both.queue);
  assert.deepEqual(unchanged.planet.resources,both.planet.resources);
  const switched=await call(change,early,request);
  assert.equal(switched.race.key,"humanos");
  assert.equal(switched.units.find(u=>u.unlocked).name,"Hera");
  assert.equal(switched.mustChooseRace,false);
  assert.deepEqual(switched.queue,beforeShips.queue);
  assert.deepEqual(switched.planet.resources,beforeShips.planet.resources);
  assert.deepEqual((await call(change,early,request)).planet.resources,beforeShips.planet.resources);
  await call("/game/units/build",early,{name:ship.name,quantity:1},400);
  assert.deepEqual(await call("/game/ranking/races",players[0]),{total:0,dist:[]});
  await call("/game/roids/build",early,{resource:"metalium"});
  await call("/game/roids/build",early,{resource:"metalium"},400);
  await call("/game/seen/galaxy",early,{});
  const pre=await me(early);
  assert.deepEqual(pre.planet.resources,resources(1000,5000,10000));
  assert.deepEqual(pre.planet.roids,{...resources(4,2,1),total:7});
  assert.deepEqual(pre.queue.map(o=>o.key).sort(),techs);
  assert(pre.queue.every(o=>o.ticksRemaining===12));
  await advance(start-8*hour,0);
  assert.equal((await call("/auth/registration")).registration.canRegister,true);
  await call("/game/news/seen",early,{});
  await advance(start-1,0);
  const lastChoice={race:early.race,preparation:approval(pre)};
  const returned=await call(change,early,lastChoice);
  assert.equal(returned.race.key,early.race);
  assert.equal(returned.planet.id,pre.planet.id);
  assert.equal(returned.planet.coords,pre.planet.coords);
  assert.deepEqual(returned.planet.roids,pre.planet.roids);
  assert.deepEqual(returned.planet.resources,pre.planet.resources);
  assert.deepEqual(returned.queue,pre.queue);
  const saved=await call("/game/associado",early);
  assert(saved.associado && saved.skin===skin && saved.planetName==="Orbe Azul");
  assert.equal(saved.memberRounds,0);
  assert.equal(saved.shield.startsIn,72);
  const checkPrep=async()=>{
    const view=await me(early);
    assert.equal(view.game.preparing,true);
    assert.deepEqual(view.planet.resources,pre.planet.resources);
    assert.deepEqual(view.queue,pre.queue);
    assert(view.planet.protection.active);
    const {missions:list}=await call("/game/missions",early);
    assert.deepEqual(list.filter(m=>m.rewardPending).map(m=>m.key).sort(),["m_galaxia","m_news"]);
    assert(!list.some(m=>m.done));
  };
  await checkPrep();
  now=start;
  await checkPrep(); // relógio na abertura, motor ainda no tick 0
  assert.deepEqual(await call("/game/ranking/races",players[0]),{total:0,dist:[]});
  await advance(start,1);
  await advance(start,1);
  // Sem /me após a abertura. Uma produção e dois prêmios, mesmo offline.
  const offline=await db.planet.findUniqueOrThrow({where:{id:pre.planet.id}});
  assert.deepEqual([offline.metalium,offline.carbonum,offline.plutonium],[15000,18500,10250]);
  assert.deepEqual(JSON.parse(offline.missionsDone).sort(),["m_galaxia","m_news"]);
  const opened=await me(early);
  assert.equal(opened.game.preparing,false);
  await call(resetPath,early,resetRequest,409);
  // Uma confirmação aberta no tick 0 não pode reiniciar o planeta no tick 1.
  await call(change,early,{race:"daharan",preparation:approval(pre)},409);
  const afterLateRequest=await me(early);
  assert.equal(afterLateRequest.race.key,early.race);
  assert.deepEqual(afterLateRequest.planet.resources,opened.planet.resources);
  assert.deepEqual(afterLateRequest.queue,opened.queue);
  console.log("OK · trocas até a abertura, cancelamento confirmado, reembolso único e bloqueio da confirmação antiga.");
  assert.deepEqual(opened.planet.resources,resources(15000,18500,10250));
  assert.equal(opened.queue.length,2);
  assert(opened.queue.every(o=>o.ticksRemaining===11));
  assert.deepEqual(await missions(early),["m_galaxia","m_news"]);
  const liveMember=await call("/game/associado",early);
  assert.equal(liveMember.memberRounds,1);
  assert.equal(liveMember.shield.startsIn,71);
  console.log("OK · preparação, benefícios, prazos e prêmios únicos no tick 1.");
  await db.user.create({data:{username:"SemPlaneta",email:"solo@example.invalid",password:"unused"}});
  const distribution=await call("/game/ranking/races",players[0]);
  assert.equal(distribution.total,5);
  assert.deepEqual(distribution.dist.map(r=>r.key).sort(),[...races].sort());
  assert(distribution.dist.every(r=>r.count===1 && r.pct===20));
  console.log("OK · raças ocultas até o processamento do tick 1 e disponíveis depois.");
  const panel=await adminRound(false);
  assert.equal(panel.tick,1);
  assert.equal(panel.enrolled,5);
  assert.equal(panel.beta.phase,"live");
  assert(panel.races.every(r=>r.players===1));
  for(const p of players) {
    const view=await me(p);
    assert.deepEqual(view.planet.resources,resources(10750,10500,10250));
    assert.deepEqual(view.planet.protection,protection(1));
    assert.deepEqual(await missions(p),[]);
    await call("/game/upgrade",p,{key:"extracaoCristal"},400);
    for (const key of techs) await call("/game/upgrade",p,{key});
    const queued=await me(p);
    assert.deepEqual(queued.queue.map(o=>o.key).sort(),techs);
    assert(queued.queue.every(o=>o.ticksRemaining===12));
    assert.deepEqual(queued.planet.resources,resources(5750,5500,10250));
  }
  await advance(start+tickMs-1,1);
  assert.deepEqual((await me(players[0])).planet.resources,resources(5750,5500,10250));
  console.log("OK · 22h, tick 1 pago uma vez, uma construção e uma pesquisa simultâneas por raça.");

  // Oráculo independente. Produção antes das entregas, desgaste a cada cinco ticks.
  const expected=resources(5750,5500,10250);
  let morale=100;
  for(let t=2;t<=72;t++){
    const perThousand=700+3*morale;
    expected.metalium+=Math.floor((t>13?3750:750)*perThousand/1000);
    expected.carbonum+=Math.floor(500*perThousand/1000);
    expected.plutonium+=Math.floor(250*perThousand/1000);
    if(t===13){morale=100;expected.metalium+=25000;}
    if(t%5===0) morale--;
    if(catchUp && (t===12 || t===13 || (t>14 && t<71))) continue;
    await advance(start+(t-1)*tickMs,t);
    if(![2,5,6,11,12,13,14,71,72].includes(t)) continue;
    if(t===11 || t===12) {
      const v=await me(early);
      assert.equal(v.queue.length,t===11?2:0);
      assert.deepEqual(v.tech.filter(x=>x.level).map(x=>x.key).sort(),t===12?techs:[]);
    }
    for(const p of players) {
      const view=await me(p);
      assert.equal(view.game.tickNumber,t);
      assert.deepEqual(view.planet.protection,protection(t));
      assert.deepEqual(view.planet.resources,expected,p.race+" · saldo no tick "+t);
      assert.equal(view.planet.morale,morale);
      assert.deepEqual(view.tech.filter(x=>x.level).map(x=>x.key).sort(),t>=13?techs:[]);
      assert.equal(view.queue.length,t<13?2:0);
      assert.deepEqual(await missions(p),t<13?[]:["m_desloc","m_fundicao"]);
      if(t===13 || t===14) assert.deepEqual((await me(p)).planet.resources,expected);
    }
    if(t===71 || t===72) {
      const {ranking}=await call("/game/ranking",players[0]);
      const other=ranking.find(r=>!r.sameGalaxy && r.coords!==pre.planet.coords);
      assert.equal(other.inRange,t===72,other.attackBlock);
      assert.equal(now,Date.parse(t===72?"2026-12-24T09:30:00-03:00":"2026-12-24T09:00:00-03:00"));
    }
    console.log("OK · tick",t,expected,"· moral",morale,"· proteção",protection(t).ticksLeft);
  }
  const lateForm={race:"humanos",username:"Tardio",email:"tardio@example.invalid",password:"teste-local",
    fullName:"Piloto Tardio",whatsapp:"11912345689",planetName:"Nova"};
  const late=await call("/auth/register",null,lateForm);
  const newcomer=await me(late);
  assert.equal(newcomer.game.tickNumber,72);
  assert.equal(newcomer.game.preparing,false);
  assert.deepEqual(newcomer.planet.resources,stock);
  assert.deepEqual(newcomer.planet.protection,protection(0));
  assert.equal((await adminRound(false)).enrolled,6);
  // Retomada perto do fim. Ainda há inscrições no penúltimo tick.
  const finish=Date.parse("2027-01-23T03:30:00-03:00");
  assert.equal(finish,start+1499*tickMs);
  await db.gameState.update({where:{id:1},data:{tickNumber:1498,lastTickAt:new Date(finish-2*tickMs)}});
  await advance(finish-tickMs,1499);
  // O token emitido durante as inscrições já expirou no fim do round.
  early.token=(await call("/auth/login",null,{login:early.login,password:early.password})).token;
  const beforeEnd=await me(early);
  assert.equal(beforeEnd.game.roundTicks,1500);
  assert.equal(beforeEnd.game.roundEnded,false);
  assert.equal((await call("/auth/registration")).registration.canRegister,true);
  await advance(finish+(catchUp?3*tickMs:0),1500);
  const ended=await me(early);
  assert.equal(ended.game.roundEnded,true);
  now=finish+4*tickMs;
  await startTickEngine();
  stopTickEngine();
  const frozen=await me(early);
  assert.equal(frozen.game.tickNumber,1500);
  assert.deepEqual(frozen.planet.resources,ended.planet.resources);
  console.log("OK · Beta 2 encerra no tick 1.500 em 23/01/2027 às 3h30 de Brasília.");
  assert.equal((await call("/auth/registration")).registration.canRegister,false);
  assert.equal((await adminRound(false)).ended,true);
  await call("/auth/register",null,{...lateForm,username:"Final",email:"fim@example.invalid"},403);
  await call("/game/roids/build",early,{resource:"metalium"},403);
  await call("/game/associado/rename-planet",early,{name:"Bloqueado"},403);
  console.log("OK · Beta 2",catchUp?"com retomada":"a cada 30 minutos","· 5 raças, 72 ticks.");
} finally {
  stopTickEngine();
  Date.now=realNow;
  server.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
