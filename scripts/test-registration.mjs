// node --import tsx scripts/test-registration.mjs
// Exercita a API HTTP de ponta a ponta, com SQLite descartável e dados fictícios.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {once} from "node:events";
import express from "express";
import bcrypt from "bcryptjs";

const root = path=>fileURLToPath(new URL("../"+path,import.meta.url));
const dir=mkdtempSync(root(".gw-registration-"));
const schema=join(dir,"schema.prisma");
const database=join(dir,"test.db");
Object.assign(process.env,{
  DATABASE_URL:"file:"+database.replaceAll("\\","/"), DOTENV_CONFIG_PATH:join(dir,"unused.env"),
  NODE_ENV:"test", JWT_SECRET:"isolated-fixture-only", ADMIN_USERS:"Diretoria,Equipe", DAILY_SCHEDULE:"false",
  TICK_INTERVAL_SECONDS:"3600", ROUND_TICKS:"2400", RUR_BOTS_PER_GALAXY:"0", RUR_PREFILL:"false",
  UNIT_TABLE:"2010", SHIP_COST_REBALANCE_F:"0.5", SLOTS_PER_SYSTEM:"7",
});
copyFileSync(root("server/prisma/schema.prisma"),schema);
cpSync(root("server/prisma/migrations"),join(dir,"migrations"),{recursive:true});
writeFileSync(database,"");
// O deploy usa as migrações versionadas. db push mascarava tabelas ausentes.
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),"migrate","deploy","--schema",schema],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {authRouter,allocateSlot}=await import("../server/src/routes/auth.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {adsRouter}=await import("../server/src/routes/ads.ts");
const {campaignRouter}=await import("../server/src/routes/campaign.ts");
const {backupBeforeEnrollment,checkEnrollmentSchema}=await import("../server/src/game/enrollmentBackup.ts");
const {beta2Registration,BETA1_FINAL_TICK,BETA2_START,BETA2_OPEN}=await import("../server/src/game/beta2.ts");
const oldDeadline=Date.parse("2026-12-22T14:00:00-03:00");
const {adminRound}=await import("../server/src/game/adminRound.ts");
const {changeName}=await import("../server/src/game/associados.ts");
const {signToken}=await import("../server/src/auth.ts");
const {clearForRegistration}=await import("../server/src/game/round.ts");
const {startTickEngine,stopTickEngine}=await import("../server/src/game/tick.ts");
const app=express().use(express.json()).use("/auth",authRouter).use("/game",gameRouter).use("/ads",adsRouter).use("/campaign",campaignRouter);
const server=app.listen(0,"127.0.0.1");
await once(server,"listening");
async function request(path,body,token){
  const res=await fetch("http://127.0.0.1:"+server.address().port+path,{
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
    headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
    signal:AbortSignal.timeout(8000),
  });
  return {status:res.status,data:await res.json()};
}
async function call(path,expected,body,token){
  const {status,data}=await request(path,body,token);
  assert.equal(status,expected,path+" "+(data.error??""));
  return data;
}
const input={username:"Luar",planetName:"Vega",race:"humanos",email:" LUAR@Example.invalid ",
  fullName:" Ana   D’Ávila-Souza ",whatsapp:"(11) 91234-5678",password:"teste-local"};
async function balanceSystems(){
  const originalNow=Date.now;
  Date.now=()=>BETA2_OPEN+3600000;
  const coords=(system,slot)=>({galaxy:1,system,slot});
  const positions=[coords(1,1),coords(1,2),coords(1,4),coords(1,7),coords(2,1)];
  const current=()=>db.planet.findMany({select:{galaxy:true,system:true,slot:true},orderBy:[{system:"asc"},{slot:"asc"}]});
  const signup=i=>call("/auth/register",200,{...input,username:"Piloto"+i,email:"piloto"+i+"@example.invalid",
    fullName:"Jogador "+String.fromCharCode(65+i),whatsapp:String(11922345600+i)});
  try {
    assert.deepEqual(await allocateSlot(),coords(1,1));
    for(const [i,position] of positions.entries()){
      await db.user.create({data:{id:"original"+i,username:"Original"+i,email:"original"+i+"@example.invalid",
        password:"unused",planet:{create:{...position,name:"Base"+i}}}});
      if(i===0) assert.deepEqual(await allocateSlot(),coords(2,1));
    }
    assert.deepEqual(await allocateSlot(),coords(2,2));
    await Promise.all([signup(0),signup(1),signup(2)]);
    assert.deepEqual(await current(),[...positions,coords(2,2),coords(2,3),coords(2,4)]);
    // Os jogadores anteriores conservam exatamente os mesmos slots, inclusive os não consecutivos.
    for(const [i,position] of positions.entries()){
      assert.deepEqual(await db.planet.findUnique({where:{userId:"original"+i},
        select:{galaxy:true,system:true,slot:true}}),position);
    }
    assert.deepEqual(await allocateSlot(),coords(1,3));
    await signup(3);
    assert.deepEqual(await allocateSlot(),coords(2,5));
    await Promise.all([4,5,6,7,8].map(signup));
    assert.deepEqual(await current(),[1,2].flatMap(system=>Array.from({length:7},(_,i)=>coords(system,i+1))));
    assert.deepEqual(await allocateSlot(),coords(3,1));
    await db.galaxyState.create({data:{galaxy:3,isPrivate:true}});
    assert.deepEqual(await allocateSlot(),coords(4,1));
    await db.galaxyState.delete({where:{galaxy:3}});
    console.log("OK · 4×1 → 4×4 → 7×7, sem realocar jogadores ou ocupar sistemas privados.");
  } finally {
    Date.now=originalNow;
    await db.accountIp.deleteMany();
    await db.user.deleteMany();
  }
}
async function lastSlot() {
  // Simula a semana de inscrições apenas dentro deste processo e do banco de teste.
  const originalNow=Date.now;
  const offset=BETA2_OPEN+3600000-originalNow();
  Date.now=()=>originalNow()+offset;
  try {
    const form=i=>({...input,username:"Teste"+i,email:"teste"+i+"@example.invalid",
      fullName:"Teste "+String.fromCharCode(65+i),whatsapp:String(11912345600+i)});
    await db.galaxyState.create({data:{galaxy:30,isPrivate:true}});
    const ids=Array.from({length:202},(_,i)=>"fixture-"+i);
    await db.user.createMany({data:ids.map(id=>({id,username:id,email:id+"@example.invalid",password:"unused",raceRound:new Date(BETA2_START)}))});
    await db.planet.createMany({data:ids.map((userId,i)=>({
      userId,name:userId,galaxy:Math.floor(i/42)+1,system:Math.floor(i/7)%6+1,slot:i%7+1,
    }))});
    const status=async()=>(await call("/auth/registration",200)).registration;
    assert.equal((await status()).phase,"open");
    assert.equal((await adminRound(false)).available,1);
    const results=await Promise.all(Array.from({length:12},(_,i)=>request("/auth/register",form(i))));
    const winners=results.filter(r=>r.status===200);
    const declined=results.filter(r=>r.status!==200);
    console.log("Disputa pela última vaga pública ·",results.map(r=>r.status).sort().join(" "));
    assert.equal(winners.length,1);
    assert.equal(await db.user.count(),203);
    assert.equal(await db.planet.count(),203);
    const last=await db.planet.findFirstOrThrow({where:{user:{username:winners[0].data.username}}});
    assert.deepEqual([last.galaxy,last.system,last.slot],[5,5,7]);
    for (const r of declined) {
      assert.equal(r.status,409);
      assert.match(r.data.error,/cheio|sem vagas/i);
    }
    const full=await status();
    assert.equal(full.phase,"full");
    assert.match(full.title,/Sem vagas/);
    assert.deepEqual(Object.keys(full).sort(),["canRegister","closesAt","detail","opensAt","phase","startsAt","title"]);
    assert.equal(full.canRegister,false);
    assert.doesNotMatch(full.detail,/até|14h/);
    const admin=await adminRound(false);
    assert.equal(admin.available,0);
    assert.deepEqual(admin.beta,full);
    await call("/game/me",200,null,winners[0].data.token);
    Date.now=()=>oldDeadline;
    assert.equal((await status()).phase,"full");
    await call("/auth/register",409,form(19));
    Date.now=()=>BETA2_START+99*3600000;
    await db.gameState.update({where:{id:1},data:{tickNumber:100}});
    assert.equal((await status()).phase,"full");
    assert.equal((await adminRound(false)).beta.canRegister,false);
    await call("/auth/register",409,form(19));
    await db.galaxyState.delete({where:{galaxy:30}});
    assert.equal((await status()).phase,"live");
    assert.equal((await status()).canRegister,true);
    assert.equal((await adminRound(false)).available,7);
    const pair=await Promise.all([request("/auth/register",form(20)),request("/auth/register",form(20))]);
    assert.deepEqual(pair.map(r=>r.status).sort(),[200,409]);
    assert.equal(await db.planet.count(),204);
    assert.equal((await db.planet.findFirstOrThrow({where:{user:{username:form(20).username}}})).createdTick,100);
    await db.gameState.update({where:{id:1},data:{tickNumber:0}});
    await db.user.deleteMany({where:{OR:[{id:{in:ids}},{username:{in:[winners[0].data.username,form(20).username]}}]}});
    assert.equal(await db.planet.count(),0);
  } finally {
    Date.now=originalNow;
  }
}
try {
  await checkEnrollmentSchema(db);
  const actualStart=new Date(BETA2_START);
  const frozen={tickNumber:BETA1_FINAL_TICK,roundStartAt:null};
  const ready={tickNumber:0,roundStartAt:actualStart};
  assert.equal(beta2Registration(frozen,2400,BETA2_OPEN),null);
  assert.equal(beta2Registration(frozen,BETA1_FINAL_TICK,BETA2_OPEN-1).phase,"scheduled");
  assert.equal(beta2Registration(frozen,BETA1_FINAL_TICK,BETA2_OPEN).phase,"preparing");
  assert.equal(beta2Registration(ready,BETA1_FINAL_TICK,BETA2_OPEN).phase,"preparing");
  for (const [time,phase] of [[BETA2_OPEN-1,"open"],[BETA2_OPEN,"open"],[oldDeadline-1,"open"],
    [oldDeadline,"open"],[BETA2_START-1,"open"],[BETA2_START,"live"],[BETA2_START+86400000,"live"]]){
    const result=beta2Registration(ready,2400,time);
    assert.equal(result.phase,phase);
    assert.equal(result.canRegister,true);
    assert.equal(result.closesAt,null);
  }
  assert.equal(beta2Registration(ready,2400,BETA2_OPEN).title,"Inscrições abertas");
  assert.match(beta2Registration(ready,2400,BETA2_OPEN).detail,/22\/12 às 22h de Brasília/);
  assert.equal(beta2Registration({...ready,tickNumber:2399},2400,BETA2_START).canRegister,true);
  assert.equal(beta2Registration({...ready,tickNumber:2400},2400,BETA2_START).canRegister,false);
  await db.gameState.create({data:{id:1,...ready}});
  const status=await call("/auth/registration",200);
  assert.deepEqual(Object.keys(status.registration).sort(),["canRegister","closesAt","detail","opensAt","phase","startsAt","title"]);
  assert.equal(status.registration.startsAt,BETA2_START);
  await balanceSystems();
  await lastSlot();
  await db.gameState.update({where:{id:1},data:{roundStartAt:null}});
  assert.deepEqual(await call("/auth/registration",200),{registration:null});
  for(const fields of [{email:undefined},{email:"email"},{fullName:undefined},{fullName:"A"},
    {fullName:"SóNome"},{fullName:"1 2"},{whatsapp:undefined},{whatsapp:"12345678"},{whatsapp:"11 3456-7890"},
    {whatsapp:"ABC11912345678"},{whatsapp:"99999999999"},{race:undefined,fullName:""}]){
    await call("/auth/register",400,{...input,...fields});
  }
  await call("/auth/register",409,{...input,username:" dIREtoria "});
  assert.equal(await db.user.count(),0);
  const {token}=await call("/auth/register",200,input);
  const u=await db.user.findUniqueOrThrow({where:{username:"Luar"},include:{planet:true}});
  assert.equal(u.email,"luar@example.invalid");
  assert.equal(u.fullName,"Ana D’Ávila-Souza");
  assert.equal(u.whatsapp,"+5511912345678");
  assert(u.planet);
  const other={...input,username:"Outro",email:"outro@example.invalid",whatsapp:"11912345679",fullName:"Outra Pessoa"};
  for(const fields of [{fullName:"  ANA   D'avila-SOUZA "},{whatsapp:"+55 (11) 91234-5678"},{email:"LUAR@EXAMPLE.INVALID"}]) {
    await call("/auth/register",409,{...other,...fields});
  }
  assert.equal(await db.user.count(),1);
  const concurrent=await Promise.all([request("/auth/register",other),request("/auth/register",{
    ...other,fullName:"Terceira Pessoa",username:"Terceira",email:"terceira@example.invalid",whatsapp:"+5511912345679",
  })]);
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
  await call("/game/account/profile",409,{whatsapp:"11 91234-5679"},token);
  assert.equal((await call("/game/account",200,null,token)).whatsapp,u.whatsapp);
  await db.user.deleteMany({where:{whatsapp:"+5511912345679"}});
  const catalog=await call("/game/tools/units",200,null,token);
  assert.equal(catalog.year,2010);
  assert.equal(catalog.units.length,60);
  const hangar=(await call("/game/me",200,null,token)).units;
  assert.equal(hangar.length,12);
  assert.deepEqual(hangar.filter(s=>s.unlocked).map(s=>s.name),["Hera"]);
  for(const ship of hangar){
    const row=catalog.units.find(u=>u.name===ship.name);
    assert.equal(row.classe,ship.classeLabel);
    assert.deepEqual(row.alvos,ship.alvos);
    assert.deepEqual([row.m,row.c,row.p,row.ticks],[ship.cost.metalium,ship.cost.carbonum,ship.cost.plutonium,ship.ticks]);
    for(const [key,value] of Object.entries(ship.stats)) assert.equal(row[key],value);
    assert.equal(ship.travelTec,row.tec+4);
  }
  const result=await call("/game/tools/combat-sim",200,{attacker:{Macha:2},defender:{Hera:1},ticks:1},token);
  assert.equal(result.ticks[0].raidCapacity,6);
  console.log("OK · tabela de 2010, Hangar inicial e calculadora.");
  await call("/auth/register",409,{...input,username:"Outro",email:"luar@example.invalid"});
  await call("/auth/login",200,{login:"luar@example.invalid",password:input.password});
  await call("/game/account/profile",400,{whatsapp:""},token);
  await call("/game/account/profile",400,{whatsapp:"(11) 1234 1234"},token);
  await call("/game/account/profile",200,{whatsapp:"+55 55 91234-5678"},token);
  assert.equal((await call("/game/account",200,null,token)).whatsapp,"+5555912345678");
  await call("/game/account/email",400,{email:"",password:input.password},token);
  await db.user.update({where:{id:u.id},data:{associado:true}});
  await assert.rejects(changeName(u.id,"DIRETORIA"),/reservado/);
  await call("/ads/admin/contacts",403,null,token);
  const hash=await bcrypt.hash("senha-antiga",4);
  const admin=await db.user.create({data:{email:"diretoria@example.invalid",username:"Diretoria",password:hash}});
  const list=await call("/ads/admin/contacts",200,null,signToken(admin.id));
  const contact=list.contacts.find(c=>c.username==="Luar");
  assert.deepEqual([contact.fullName,contact.email,contact.whatsapp],[u.fullName,u.email,"+5555912345678"]);
  const saved=await db.user.create({data:{email:"save@example.invalid",username:"Campanha",password:hash,
    campaignSave:{create:{data:'{"nivel":8}'}}}});
  const thread=await db.forumTopic.create({data:{authorId:saved.id,authorName:saved.username,forum:"geral",title:"Tópico mantido"}});
  await db.forumPost.create({data:{topicId:thread.id,authorId:u.id,authorName:u.username,body:"Post mantido"}});
  await db.gameState.update({where:{id:1},data:{tickNumber:2400}});
  const backup=await backupBeforeEnrollment(db,dir);
  assert(backup.startsWith(dir));
  await call("/auth/register",403,{...input,username:"Late",email:"late@example.invalid"});
  const start=new Date(Math.ceil(Date.now()/3600000)*3600000+7*86400000);
  const reset=()=>db.$transaction(tx=>clearForRegistration(tx,2400,start));
  await db.$executeRawUnsafe("CREATE TRIGGER fail_user_reset BEFORE DELETE ON User BEGIN SELECT RAISE(ABORT, 'test rollback'); END");
  await assert.rejects(reset(),/test rollback|Foreign key|constraint/i);
  assert.equal(await db.planet.count(),1);
  assert.equal(await db.user.count(),3);
  assert.equal(await db.hallOfFame.count(),0);
  await db.$executeRawUnsafe("DROP TRIGGER fail_user_reset");
  const report=await reset();
  assert.equal(report.removed,1);
  assert.equal(report.retained,2);
  assert.equal(report.saves,1);
  assert.equal(await db.campaignSave.count(),1);
  assert.equal(await db.planet.count(),0);
  assert.equal(await db.hallOfFame.count(),1);
  assert.equal(await db.hallPodium.count(),1);
  assert.equal((await db.gameState.findUniqueOrThrow({where:{id:1}})).tickNumber,0);
  await assert.rejects(reset(),/round mudou/);
  assert.equal(await db.forumPost.count(),1);
  assert.equal(await db.forumTopic.count(),1);
  await call("/ads/admin/contacts",401,null,signToken(admin.id));
  await call("/campaign/load",401,null,signToken(saved.id));
  for(const account of [admin,saved]){
    const form={...input,username:account.username,email:account.email,
      fullName:account===admin?"Maria da Silva":"Carlos de Souza",
      whatsapp:account===admin?"+5511912345670":"+5511912345671"};
    await call("/auth/register",409,form);
    await call("/auth/register",409,{...form,email:"outro@example.invalid",password:"senha-antiga"});
    const verified=await call("/auth/login",200,{login:account.email,password:"senha-antiga"});
    assert.equal(verified.enrollmentEmail,account.email);
    assert.equal(verified.enrollmentLogin,account.username);
    const commander=account===admin?"Orion":"Solaris";
    const registration={...form,password:"senha-antiga",username:commander,loginName:"Equipe"};
    await call("/auth/register",409,{...registration,password:"senha-incorreta"});
    await call("/auth/register",400,{...registration,username:"AB"});
    await call("/auth/register",409,{...registration,username:"eQuIpE"});
    await call("/auth/register",409,{...registration,username:account===admin?"campANHA":"ORION"});
    const join=await call("/auth/register",200,registration);
    assert.equal(join.username,commander);
    await call("/auth/register",409,{...form,password:"senha-antiga"});
    const me=await call("/auth/me",200,null,join.token);
    assert.notEqual(me.id,account.id);
    assert.equal(me.fullName,form.fullName);
    assert.equal(me.whatsapp,form.whatsapp);
    const game=await call("/game/me",200,null,join.token);
    assert.equal(game.commanderTitle,commander+" de Vega");
    assert.equal(game.admin,account===admin);
    const [sector,parallel,slot]=game.planet.coords.split(":");
    const system=await call("/game/galaxy/"+sector+"/"+parallel,200,null,join.token);
    assert.equal(system.slots[slot-1].commander,commander);
    assert(!JSON.stringify(system).includes(account.username));
    const row=await db.user.findUniqueOrThrow({where:{id:me.id}});
    assert.deepEqual([row.loginName,row.nameChanges],[account.username,0]);
    for(const login of [account.username.toUpperCase(),account.email]){
      const again=await call("/auth/login",200,{login,password:"senha-antiga"});
      assert.equal(again.username,commander);
      assert.equal(again.enrollmentEmail,undefined);
    }
    await call("/auth/login",401,{login:commander,password:"senha-antiga"});
    await call("/auth/register",409,{...input,username:account.username.toLowerCase()});
    await call("/ads/admin/contacts",account===admin?200:403,null,join.token);
    if(account===admin) {
      assert.equal((await call("/game/forum/topic/"+thread.id,200,null,join.token)).canDelete,true);
    } else {
      assert.equal((await call("/campaign/load",200,null,join.token)).data,'{"nivel":8}');
      assert.equal((await db.forumTopic.findUniqueOrThrow({where:{id:thread.id}})).authorId,me.id);
    }
  }
  await call("/game/round-results",401,null,token);
  await call("/auth/login",401,{login:"luar@example.invalid",password:input.password});
  const enrolled=await call("/auth/register",200,input);
  await startTickEngine();
  stopTickEngine();
  const view=await call("/game/me",200,null,enrolled.token);
  assert.equal(view.game.tickNumber,0);
  assert.equal(view.game.roundStartAt,start.toISOString());
  assert.equal((await call("/game/tools/units",200,null,enrolled.token)).year,2010);
  assert.equal((await call("/game/fleets/create",200,{name:"Teste"},enrolled.token)).planet.fleetSlots,1);
  await call("/auth/me",401,null,token);
  assert.notEqual((await db.user.findUniqueOrThrow({where:{email:u.email}})).id,u.id);
  const orion=await db.user.findUniqueOrThrow({where:{username:"Orion"}});
  await db.user.update({where:{id:orion.id},data:{associado:true}});
  await assert.rejects(changeName(orion.id,"CAMPANHA"),/em uso/);
  assert.equal((await changeName(orion.id,"Atlas")).nameChanges,1);
  const afterRename=await call("/auth/login",200,{login:"diretoria",password:"senha-antiga"});
  assert.equal(afterRename.username,"Atlas");
  await call("/ads/admin/contacts",200,null,afterRename.token);
  // No recadastro seguinte o administrador pode manter o comandante atual.
  await db.gameState.update({where:{id:1},data:{tickNumber:2400}});
  assert.equal((await reset()).retained,2);
  const next=await call("/auth/login",200,{login:"Diretoria",password:"senha-antiga"});
  assert.deepEqual([next.enrollmentLogin,next.username],["Diretoria","Atlas"]);
  const same=await call("/auth/register",200,{...input,email:admin.email,username:"Atlas",password:"senha-antiga"});
  await call("/ads/admin/contacts",200,null,same.token);
  console.log("OK · comandante escolhido no recadastro, login original, permissões, campanha e trocas preservados.");
  console.log("OK · cadastro, contato no banco, perfil, privacidade, reserva administrativa, recadastro e sessão antiga.");
} finally {
  stopTickEngine();
  server.close();
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
