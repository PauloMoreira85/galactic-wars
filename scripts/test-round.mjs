// node --import tsx scripts/test-round.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
if(!process.argv[2]){
  for(const mode of ['normal','rur']){
    execFileSync(process.execPath,['--import','tsx',process.argv[1],mode],{stdio:'inherit'});
  }
  process.exit(0);
}
const rur=process.argv[2]==='rur';
Object.assign(process.env,{RUR_PREFILL:String(rur),RUR_BOTS_PER_GALAXY:rur?'2':'0',SLOTS_PER_SYSTEM:rur?'3':'7',
  RUR_BOT_TOTAL:'40',RUR_START_RESOURCES:'2000000'});
const dir=mkdtempSync(fromRoot('.gw-round-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  copyFileSync(fromRoot('server/prisma/schema.prisma'),schema);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  const {gameRouter}=await import('../server/src/routes/game.ts');
  const {authRouter}=await import('../server/src/routes/auth.ts');
  const {softResetRound}=await import('../server/src/game/round.ts');
  const {isProtected}=await import('../server/src/game/constants.ts');
  const {prefillTechPenultimate}=await import('../server/src/game/tech.ts');
  const old=new Date('2026-01-01T08:00:00Z'),start=new Date('2026-02-01T08:00:00Z');
  const gs=()=>db.gameState.findUniqueOrThrow({where:{id:1}});
  const planet=id=>db.planet.findUniqueOrThrow({where:{id}});
  const user=id=>db.user.findUniqueOrThrow({where:{id}});
  const setTick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
  async function request(router,path,userId,body){
    const handler=router.stack.find(r=>r.route?.path===path).route.stack[0].handle;
    const res={code:200,json(data){this.data=data},status(code){this.code=code;return this}};
    await handler({userId,body,query:{}},res);
    return res;
  }
  const choose=id=>request(gameRouter,'/account/race',id,{race:'humanos'});
  await db.gameState.create({data:{id:1,tickNumber:900,lastTickAt:old,roundStartAt:old}});
  for(const [i,id] of ['A','B','C'].entries()){
    await db.user.create({data:{id,username:id,email:id+'@example.invalid',password:'unused',raceRound:old,associado:true}});
    await db.planet.create({data:{id,userId:id,name:id,galaxy:[1,1000,1001][i],system:1,slot:1,skin:'lava',
      createdAt:new Date(old.getTime()+i),onVacation:true,shieldUsed:true,shieldUntilTick:950,createdTick:300,
      missionsDone:'["old"]',toolsSeenAt:old,galaxySeenAt:old,metalium:9000000,tech:'{"old":1}',morale:12,units:'{"Artemis":5}'}});
  }
  await db.forumTopic.create({data:{authorId:'A',authorName:'A',title:'teste',forum:'geral'}});
  await db.news.create({data:{planetId:'A',tick:900,message:'old'}});
  // Falha no último passo da transação. Nenhum dado do round pode ser perdido.
  await db.$executeRawUnsafe("CREATE TRIGGER fail_reset BEFORE UPDATE ON GameState BEGIN SELECT RAISE(ABORT, 'test rollback'); END");
  await assert.rejects(softResetRound(start));
  assert.equal((await gs()).tickNumber,900);
  assert.equal((await planet('A')).metalium,9000000);
  assert.equal(await db.news.count(),1);
  assert.equal(await db.hallOfFame.count(),0);
  await db.$executeRawUnsafe("DROP TRIGGER fail_reset");
  assert.equal(await softResetRound(start),3);
  assert.equal((await gs()).tickNumber,0);
  assert.equal(await db.forumTopic.count(),1);
  assert.equal(await db.news.count(),0);
  assert.equal(await db.hallOfFame.count(),1);
  assert.equal((await db.hallOfFame.findFirstOrThrow()).score,90850);
  const initial=rur?2000000:10000;
  const checkStock=p=>{
    assert.deepEqual([p.metalium,p.carbonum,p.plutonium],[initial,initial,initial]);
    assert.deepEqual([p.roidMetalium,p.roidCarbonum,p.roidPlutonium],[3,2,1]);
    assert.deepEqual(JSON.parse(p.tech),rur?prefillTechPenultimate():{});
  };
  const a=await planet('A');
  checkStock(a);
  assert.deepEqual([a.units,a.morale,a.createdTick,a.shieldUsed,a.shieldUntilTick,a.onVacation,a.missionsDone,a.toolsSeenAt,a.galaxySeenAt],
    ['{}',100,0,false,0,false,'[]',null,null]);
  assert.equal(a.skin,'lava');
  assert.equal((await user('A')).associado,true);
  assert.equal(await db.planet.count({where:{isBot:true}}),rur?40:0);
  assert.equal(a.galaxy,rur?1000:1);
  await setTick(71);
  await request(gameRouter,'/me','A');
  assert.equal((await planet('A')).missionsDone,'[]');
  const choices=await Promise.all(['A','B'].map(choose));
  assert.deepEqual(choices.map(r=>r.code),[200,200]);
  for(const id of ['A','B']){
    const p=await planet(id);
    checkStock(p);
    assert.equal(p.slot,1);
    assert.equal(isProtected(p,71),true);
    assert.equal(isProtected(p,72),false);
  }
  await setTick(80);
  assert.equal((await choose('A')).code,400);
  const signup=await request(authRouter,'/register',null,{email:'nova@example.invalid',username:'nova',password:'fixture-only',
    race:'humanos',fullName:'Teste Local',whatsapp:'11912345678'});
  assert.equal(signup.code,200);
  const newcomer=await db.planet.findFirstOrThrow({where:{user:{username:'nova'}}});
  checkStock(newcomer);
  assert.equal(newcomer.createdTick,rur?0:80);
  if(rur){
    await db.galaxyState.createMany({data:Array.from({length:30},(_,i)=>({galaxy:i+1,isPrivate:true}))});
    assert.equal((await choose('C')).code,409);
    assert.equal((await user('C')).raceRound,null);
    assert.equal((await planet('C')).galaxy,1002);
    await db.galaxyState.delete({where:{galaxy:4}});
  }
  assert.equal((await choose('C')).code,200);
  assert.equal(isProtected(await planet('C'),80),false);
  assert.equal(await softResetRound(start),0);
  assert.equal((await gs()).tickNumber,80);
  assert.equal(await db.hallPodium.count(),1);
  const {activateShield}=await import('../server/src/game/associados.ts');
  assert.equal((await activateShield('A')).shieldUntilTick,152);
  await assert.rejects(activateShield('A'),/neste round/);
  const following=new Date('2026-03-01T08:00:00Z');
  assert.equal(await softResetRound(following),4);
  assert.equal(await db.planet.count({where:{isBot:true}}),rur?40:0);
  assert.equal(await db.hallPodium.count(),2);
  assert.equal((await planet('A')).shieldUsed,false);
  assert.equal((await planet('A')).shieldUntilTick,0);
  assert.equal((await choose('A')).code,200);
  assert.equal((await activateShield('A')).start,72);
  const before=await planet('A');
  const {galaxyId}=await import('../server/src/game/geo.ts');
  const galaxy=galaxyId(before.galaxy,before.system);
  await db.galaxyState.upsert({where:{galaxy},create:{galaxy,cgPlanetId:'A'},update:{cgPlanetId:'A'}});
  await db.galaxyVote.createMany({data:['A','B'].map(voterPlanetId=>({voterPlanetId,candidatePlanetId:'A',galaxy}))});
  await db.galaxyBanVote.createMany({data:[
    {voterPlanetId:'A',targetPlanetId:'B',galaxy},{voterPlanetId:'B',targetPlanetId:'A',galaxy}
  ]});
  await db.battleReport.create({data:{tick:0,attackerPlanetId:'A',defenderPlanetId:'B',attackerName:'A',
    defenderName:'B',attackerCoords:'1:1:1',defenderCoords:'1:1:2',winner:'defender',report:'{}',createdAt:old}});
  await db.spyReport.create({data:{hash:'ANTIGO',spyPlanetId:'A',targetName:'B',targetCoords:'1:1:2',
    agent:'P',tick:0,data:'{}',createdAt:old}});
  await db.planet.update({where:{id:'A'},data:{
    units:'{"Hera":3}',agents:'{"CE":4}',tech:'{"custom":1}',metalium:37,roidMetalium:10,
    onVacation:true,morale:52,stealth:79,missionsDone:'["m_fundicao"]',toolsSeenAt:old,autoExiles:1,
    newsSeenAt:old,galaxySeenAt:old,allianceSeenAt:old,
  }});
  const reset=await request(gameRouter,'/account/reset-planet','A',{
    confirm:true,planetId:'A',roundStartAt:following.toISOString(),
  });
  assert.equal(reset.code,200);
  const fresh=await planet('A');
  checkStock(fresh);
  assert(fresh.progressResetAt instanceof Date);
  assert.deepEqual(fresh,{...before,shieldUsed:false,shieldUntilTick:0,autoExiles:1,progressResetAt:fresh.progressResetAt});
  assert.deepEqual(await db.galaxyVote.findMany(),[{voterPlanetId:'B',candidatePlanetId:'A',galaxy}]);
  assert.deepEqual(await db.galaxyBanVote.findMany(),[{voterPlanetId:'B',targetPlanetId:'A',galaxy}]);
  assert.equal((await db.galaxyState.findUniqueOrThrow({where:{galaxy}})).cgPlanetId,'A');
  assert.deepEqual((await request(gameRouter,'/combats','A')).data.combats,[]);
  assert.equal((await request(gameRouter,'/combats','B')).data.combats.length,1);
  assert.deepEqual((await request(gameRouter,'/spy-reports','A')).data.reports,[]);
  assert.equal(await db.spyReport.count({where:{hash:'ANTIGO'}}),1);
  const {missionsView}=await import('../server/src/game/missions.ts');
  const replayed=(await missionsView('A',true)).filter(m=>['m_combate','m_envio','m_espionar','m_voto','m_news'].includes(m.key));
  assert(replayed.every(m=>!m.done && !m.rewardPending));
  assert.equal((await user('A')).associado,true);
  assert.equal((await gs()).tickNumber,0);
  console.log('OK:',process.argv[2],'dois resets, pódio, proteção, cadastro, escolha e rollback');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
