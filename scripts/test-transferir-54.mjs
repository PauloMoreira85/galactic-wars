// Testa as duas rotas em um banco temporário. Rode node scripts/test-transferir-54.mjs.
import assert from "node:assert/strict";
import {copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync,spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const dir=mkdtempSync(join(tmpdir(),"gw-54-"));
const database=join(dir,"teste.db"), schema=join(dir,"schema.prisma");
Object.assign(process.env,{DATABASE_URL:"file:"+database.replaceAll("\\","/"),
  DOTENV_CONFIG_PATH:join(dir,"unused.env"),NODE_ENV:"test",DAILY_SCHEDULE:"false",
  ROUND_TICKS:"1500",RUR_PREFILL:"false",RUR_BOTS_PER_GALAXY:"0",VAPID_PUBLIC:"",VAPID_PRIVATE:"",SMTP_HOST:""});
copyFileSync(new URL("../server/prisma/schema.prisma",import.meta.url),schema);
writeFileSync(database,"");
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "db","push","--schema",schema,"--skip-generate"],{cwd:dir});
const {prisma:db,TX_OPTS}=await import("../server/dist/db.js");
const {backupBeforeEnrollment,checkEnrollmentSchema}=await import("../server/dist/game/enrollmentBackup.js");
const {preview,transfer}=await import("./transferir-sistema.mjs");
const runPreview=()=>db.$transaction(tx=>preview(tx,"54"),TX_OPTS);
const apply=token=>db.$transaction(tx=>transfer(tx,"54",token),TX_OPTS);
const planets=()=>db.planet.findMany({orderBy:{id:"asc"}});
const group={galaxy:28,isPrivate:true,name:"Privada",ownerPlanetId:"p1",cgPlanetId:"p2",
  mgPlanetId:"p3",mePlanetId:"p4",mdPlanetId:"p5",flag:"original",taxRate:15,fundMetalium:70077};
async function player(id,galaxy,system,slot) {
  await db.user.create({data:{id:"u"+id,username:"User"+id,email:id+"@example.invalid",password:"!",
    planet:{create:{id,name:"Planeta "+id,galaxy,system,slot,metalium:99999,autoExiles:1,createdTick:3,
      missionsDone:'["intro"]',tech:'{"a":1}',roidCarbonum:45}}}});
}
try {
  const cli=spawnSync(process.execPath,["--input-type=module","-","54"],{cwd:fileURLToPath(new URL(".",import.meta.url)),
    input:readFileSync(new URL("transferir-sistema.mjs",import.meta.url)),encoding:"utf8"});
  assert.equal(cli.status,1);
  assert.match(cli.stderr,/serviço app do Clássico/);
  await checkEnrollmentSchema(db);
  await db.gameState.create({data:{id:1,classicBots:true,roundStartAt:new Date(),tickNumber:85}});
  for(let i=1;i<=5;i++)await player("p"+i,5,4,i);
  await player("out",5,3,1);
  await db.galaxyState.create({data:{...group,isPrivate:false}});
  await assert.rejects(runPreview(),/privado/);
  const state=await db.galaxyState.update({where:{galaxy:28},data:{isPrivate:true}});
  await db.planet.update({where:{id:"p3"},data:{system:2}});
  const spare=await runPreview();
  assert.deepEqual(spare.planets.map(p=>p.slot),[1,2,4,5]);
  await db.attackTarget.create({data:{id:"ghost",galaxy:5,system:4,slot:3,createdBy:"Outro",allianceId:"a"}});
  await assert.rejects(runPreview(),/slot vazio/);
  await db.attackTarget.delete({where:{id:"ghost"}});
  await db.planet.update({where:{id:"p3"},data:{system:4}});
  await assert.rejects(apply(spare.token),/mudou/);
  const first=await runPreview();
  assert.deepEqual(first.to,{galaxy:6,system:3});
  await player("other",6,3,2);
  await assert.rejects(apply(first.token),/mudou/);
  assert.equal((await runPreview()).to.system,4);
  await db.galaxyState.create({data:{galaxy:34,isPrivate:true,ownerPlanetId:"other"}});
  await db.chatMessage.create({data:{room:"gal-35",authorName:"Outro",body:"Sala anterior"}});
  await assert.rejects(runPreview(),/Sem destino livre/);
  await db.chatMessage.updateMany({where:{room:"gal-35"},data:{room:"gal-33"}});
  console.log("OK · Entrada do contêiner, proteção de ambiente, origem privada, três destinos e prévia desatualizada.");
  await db.galaxyVote.create({data:{galaxy:28,voterPlanetId:"p1",candidatePlanetId:"p2"}});
  await db.galaxyBanVote.create({data:{galaxy:28,voterPlanetId:"p1",targetPlanetId:"p4"}});
  await db.galaxyInvite.create({data:{galaxy:28,planetId:"out"}});
  await db.donationLog.create({data:{galaxy:28,fromName:"A",toName:"B",metalium:33,tick:1}});
  await db.chatMessage.create({data:{room:"gal-28",authorName:"A",body:"Privado"}});
  await db.forumTopic.create({data:{forum:"gal-28",authorId:"u1",authorName:"A",title:"Privado"}});
  await db.galaxyTreaty.createMany({data:[
    {galaxyA:28,galaxyB:30,proposedBy:28,status:"active"},
    {galaxyA:15,galaxyB:28,proposedBy:15,status:"proposed"},
  ]});
  await db.alliance.create({data:{id:"a",name:"Aliados",tag:"AL",members:{create:{planetId:"p1",role:"lider"}}}});
  await db.buildOrder.create({data:{planetId:"p2",kind:"tech",startTick:78,completeTick:91}});
  await db.attackTarget.create({data:{galaxy:5,system:4,slot:4,createdBy:"Outro",allianceId:"a"}});
  await db.sabotageOrder.create({data:{saboteurPlanetId:"out",targetGalaxy:5,targetSystem:4,targetSlot:5,
    key:"Teste",launchTick:84,resolveTick:89}});
  await db.sabotageLog.create({data:{saboteurPlanetId:"out",targetGalaxy:5,targetSystem:4,targetSlot:5,
    targetName:"p5",key:"Teste",success:false,detail:"Histórico",tick:81}});
  const base={ownerPlanetId:"out",originGalaxy:5,originSystem:3,originSlot:1,targetGalaxy:5,
    targetSystem:4,targetSlot:5,departTick:80,arriveTick:87,travelTicks:7,fuelPaid:234,units:'{"Artemis":14}'};
  for (const status of ["scheduled","outbound","engaged","returning","garrison"]) {
    await db.fleet.create({data:{...base,id:status,status,mission:status==="garrison"?"transport":"attack"}});
  }
  await db.fleet.create({data:{...base,id:"mine",ownerPlanetId:"p3",originSystem:4,originSlot:3,
    targetSystem:3,targetSlot:1,status:"outbound"}});
  await db.fleet.create({data:{...base,id:"idle",ownerPlanetId:"p5",originSystem:4,originSlot:5,status:"idle"}});
  const before=await planets();
  const fleets=()=>db.fleet.findMany({orderBy:{id:"asc"}});
  const beforeFleets=await fleets();
  const plan=await runPreview();
  assert.deepEqual(plan.to,{galaxy:6,system:5});
  assert.deepEqual(await planets(),before);
  await db.gameState.update({where:{id:1},data:{tickNumber:86}});
  assert.equal((await runPreview()).token,plan.token);
  const backup=await backupBeforeEnrollment(db,dir);
  assert.ok(backup.startsWith(dir));
  // Um erro depois de atualizar o governo e quatro planetas deve desfazer tudo.
  await db.$executeRawUnsafe("CREATE TRIGGER abort_move BEFORE UPDATE OF galaxy ON Planet WHEN OLD.id='p5' BEGIN SELECT RAISE(ABORT, 'teste'); END");
  await assert.rejects(apply(plan.token));
  assert.deepEqual(await planets(),before);
  assert.deepEqual(await fleets(),beforeFleets);
  assert.deepEqual(await db.galaxyState.findUnique({where:{galaxy:28}}),state);
  await db.$executeRawUnsafe("DROP TRIGGER abort_move");
  console.log("OK · Prévia sem gravação, virada de tick, backup íntegro e reversão integral de falha simulada.");
  await apply(plan.token);
  assert.deepEqual(await planets(),before.map(p=>p.system===4 ? {...p,...plan.to}:p));
  assert.deepEqual(await db.galaxyState.findUnique({where:{galaxy:35}}),{...state,galaxy:35});
  for(const table of ["galaxyVote","galaxyBanVote","galaxyInvite","donationLog"])
    assert.equal((await db[table].findFirst()).galaxy,35);
  assert.equal((await db.forumTopic.findFirst()).forum,"gal-35");
  assert.equal((await db.chatMessage.findFirst({where:{room:"gal-35"}})).body,"Privado");
  assert.equal(await db.chatMessage.count({where:{room:"gal-33"}}),1);
  assert.equal((await db.allianceMember.findFirst()).planetId,"p1");
  assert.equal((await db.buildOrder.findFirst()).completeTick,91);
  assert.deepEqual((await db.galaxyTreaty.findMany({orderBy:{galaxyA:"asc"}})).map(t=>
    [t.galaxyA,t.galaxyB,t.proposedBy,t.status]),[[15,35,15,"proposed"],[30,35,35,"active"]]);
  assert.deepEqual(await fleets(),beforeFleets.map(f=>({...f,
    ...(f.ownerPlanetId!=="out"?{originGalaxy:6,originSystem:5}:{}),
    ...(f.targetSystem===4?{targetGalaxy:6,targetSystem:5}:{})})));
  assert.equal(await db.attackTarget.count({where:{...plan.to,slot:4}}),1);
  assert.equal(await db.sabotageOrder.count({where:{targetGalaxy:6,targetSystem:5,targetSlot:5}}),1);
  assert.equal(await db.sabotageLog.count({where:{targetGalaxy:5,targetSystem:4,targetSlot:5}}),1);
  await assert.rejects(apply(plan.token),/privado/);
  assert.equal((await db.gameState.findFirst()).tickNumber,86);
  console.log("OK · 5:4 → 6:5 com os cinco slots, governo, fundo, votos, pactos, alianças, filas e operações preservados. Repetição bloqueada.");

  // O grupo anterior fica em 6:5. Em 6:3 há um planeta no slot 2 e uma sala de chat.
  const from={galaxy:6,system:3},to={galaxy:7,system:3};
  const preview63=()=>db.$transaction(tx=>preview(tx,"63"),TX_OPTS);
  const apply63=token=>db.$transaction(tx=>transfer(tx,"63",token),TX_OPTS);
  await assert.rejects(db.$transaction(tx=>preview(tx,"73"),TX_OPTS),/desconhecida/);
  await assert.rejects(preview63(),/6:3 não é um sistema privado/);
  const home=await db.galaxyState.create({data:{galaxy:33,isPrivate:true,ownerPlanetId:"other",
    cgPlanetId:"other",name:"Sistema 63",fundPlutonium:97531,flag:"bandeira"}});
  const partial=await preview63();
  assert.deepEqual(partial.planets.map(p=>p.slot),[2]);
  for(const i of [1,3,4,5]) await player("s"+i,6,3,i);
  await assert.rejects(apply63(partial.token),/mudou/);
  await assert.rejects(apply63(plan.token),/mudou/);
  const fixed=await preview63();
  assert.deepEqual(fixed.origin,from);
  assert.deepEqual(fixed.options,[{p:to,reason:null}]);
  await db.galaxyState.create({data:{galaxy:39,isPrivate:true}});
  await assert.rejects(apply63(fixed.token),/7:3 .*reservado/);
  await db.galaxyState.delete({where:{galaxy:39}});
  await db.planet.update({where:{id:"out"},data:to});
  await assert.rejects(apply63(fixed.token),/7:3 .*ocupado/);
  await db.planet.update({where:{id:"out"},data:{galaxy:5,system:3}});
  await db.chatMessage.create({data:{room:"gal-39",authorName:"Outro",body:"Anterior"}});
  await assert.rejects(preview63(),/7:3 .*chat/);
  await db.chatMessage.deleteMany({where:{room:"gal-39"}});
  assert.equal(await db.planet.count({where:from}),5);
  assert.deepEqual(await db.galaxyState.findUnique({where:{galaxy:33}}),home);
  console.log("OK · 6:3 só aceita 7:3. Bloqueados grupo alterado, código de outra rota, reserva, ocupação e histórico no destino.");

  // As operações criadas depois da prévia também seguem o planeta, sem recalcular prazos.
  await db.galaxyTreaty.create({data:{galaxyA:33,galaxyB:35,proposedBy:33,status:"active",endTick:134}});
  const flight=await db.fleet.create({data:{...base,id:"to63",status:"outbound",mission:"attack",
    targetGalaxy:6,targetSystem:3,targetSlot:2,arriveTick:104}});
  const defense=await db.fleet.create({data:{...base,id:"internal",status:"engaged",mission:"defense",
    ownerPlanetId:"s1",originGalaxy:6,originSystem:3,targetGalaxy:6,targetSystem:3,targetSlot:2}});
  await db.gameState.update({where:{id:1},data:{tickNumber:97}});
  const snapshot=await planets();
  assert.equal((await preview63()).token,fixed.token);
  await apply63(fixed.token);
  assert.deepEqual(await planets(),snapshot.map(p=>p.galaxy===6 && p.system===3 ? {...p,...to} : p));
  assert.equal(await db.galaxyState.findUnique({where:{galaxy:33}}),null);
  assert.deepEqual(await db.galaxyState.findUnique({where:{galaxy:39}}),{...home,galaxy:39});
  assert.equal((await db.chatMessage.findFirst({where:{room:"gal-39"}})).body,"Sala anterior");
  assert.equal(await db.galaxyTreaty.count({where:{galaxyA:35,galaxyB:39,proposedBy:39,status:"active",endTick:134}}),1);
  assert.deepEqual(await db.fleet.findUnique({where:{id:flight.id}}),{...flight,targetGalaxy:7});
  assert.deepEqual(await db.fleet.findUnique({where:{id:defense.id}}),{...defense,originGalaxy:7,targetGalaxy:7});
  await assert.rejects(apply63(fixed.token),/privado/);
  assert.equal((await db.gameState.findFirst()).tickNumber,97);
  console.log("OK · 6:3 → 7:3 preserva slots, demais sistemas, governo, fundo, bandeira, sala, pacto, ataque e defesa interna.");
} finally {
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
