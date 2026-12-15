// node --import tsx scripts/test-ranking.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-ranking-'));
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
  const {viewSystem,createFleet,dispatchFleet}=await import('../server/src/game/galaxy.ts');
  const {roundResults,snapshotHallOfFame}=await import('../server/src/game/hall.ts');
  const {MISSIONS}=await import('../server/src/game/missions.ts');
  async function get(path,userId='A'){
    const handler=gameRouter.stack.find(r=>r.route?.path===path).route.stack[0].handle;
    const res={json(data){this.data=data},status(code){this.code=code;return this}};
    await handler({userId,query:{}},res);
    assert.ok(res.data,path);
    return res.data;
  }
  await db.gameState.create({data:{id:1,tickNumber:500}});
  const missionsDone=JSON.stringify(MISSIONS.map(m=>m.key));
  async function player(id,galaxy,slot,metalium,isBot=false,system=1){
    await db.user.create({data:{id,username:id,email:id+'@example.invalid',password:'unused'}});
    await db.planet.create({data:{id,userId:id,name:id,galaxy,system,slot,metalium,isBot,missionsDone,
      carbonum:0,plutonium:0,roidMetalium:0,roidCarbonum:0,roidPlutonium:0,units:'{}',agents:'{}',tech:'{}'}});
  }
  // Ordem de criação invertida, com empate entre sistemas, alianças e planetas.
  for(const [id,sector,tag] of [['C',3,'ZUL'],['B',2,'BRV'],['A',1,'ALF']]){
    await player(id,sector,1,id==='A'?0:13000);
    await db.alliance.create({data:{id,name:id,tag,members:{create:{planetId:id}}}});
  }
  await db.fleet.create({data:{ownerPlanetId:'A',originGalaxy:1,originSystem:1,originSlot:1,
    targetGalaxy:2,targetSystem:1,targetSlot:1,departTick:499,arriveTick:505,status:'outbound',units:'{"Artemis":1}'}});
  await player('waiting',1000,1,900000);
  const planets=await get('/ranking');
  assert.equal(planets.tick,500);
  assert.equal(planets.ranking.find(p=>p.you).score,130);
  assert.deepEqual(planets.ranking.map(r=>r.planet),['A','B','C']);
  assert.ok((await get('/ranking','waiting')).ranking.every(r=>!r.you));
  assert.equal((await get('/me','waiting')).planet.rank,null);
  const systems=(await get('/tools/galaxy-ranking')).ranking;
  assert.equal(systems.length,3);
  const alliances=(await get('/ranking/alliances')).ranking;
  assert.deepEqual(alliances.map(a=>a.tag),['ALF','BRV','ZUL']);
  assert.deepEqual(systems.map(g=>g.coord),['1:1','2:1','3:1']);
  const results=await roundResults(db,'A');
  assert.deepEqual(results.top.map(p=>p.planet),planets.ranking.map(p=>p.planet));
  assert.deepEqual(results.galaxies.map(p=>p.code),systems.map(g=>g.coord));
  assert.deepEqual(results.alliances.map(p=>p.code),alliances.map(a=>a.tag));
  for(const [index,p] of planets.ranking.entries()){
    const system=await viewSystem(Number(p.coords.split(':')[0]),1);
    assert.equal(system.rank,index+1);
    assert.equal(system.slots[0].rank,index+1);
    assert.equal((await get('/me',p.planet)).planet.rank,index+1);
  }
  await db.planet.update({where:{id:'C'},data:{metalium:13100}});
  await db.gameState.update({where:{id:1},data:{tickNumber:501}});
  const updated=await get('/ranking');
  assert.equal(updated.tick,501);
  assert.equal(updated.ranking[0].planet,'C');
  await player('bot',4,1,500000,true);
  await db.allianceMember.createMany({data:['bot','waiting'].map(planetId=>({planetId,allianceId:'B'}))});
  assert.equal((await get('/ranking')).ranking[0].planet,'bot');
  assert.equal((await get('/tools/galaxy-ranking')).ranking[0].coord,'4:1');
  const live=(await get('/ranking/alliances')).ranking[0];
  assert.deepEqual([live.tag,live.score,live.members],['BRV',5130,2]);
  const final=await roundResults(db,'A');
  assert.equal(final.total,3);
  assert.equal(final.personal.position,2);
  assert.deepEqual(final.alliances.map(t=>t.code),['ZUL','ALF','BRV']);
  assert.deepEqual(final.galaxies.map(g=>g.code),['3:1','1:1','2:1']);
  const old=await db.hallOfFame.create({data:{round:8,position:1,commander:'Antigo',planet:'Arquivo',coords:'2:1:2',score:999}});
  await snapshotHallOfFame();
  await snapshotHallOfFame();
  assert.deepEqual(await db.hallOfFame.findUnique({where:{id:old.id}}),old);
  assert.equal(await db.hallPodium.count(),1);
  assert.equal(await db.hallOfFame.count({where:{round:9}}),3);
  const saved=await db.hallPodium.findUniqueOrThrow({where:{round:9}});
  assert.deepEqual(saved.alliances,final.alliances);
  assert.deepEqual(saved.galaxies,final.galaxies);
  const first=await db.hallOfFame.findFirstOrThrow({where:{round:9,position:1}});
  assert.equal(first.planet,'C');
  assert.equal(first.score,131);
  await player('slot10',1,10,13000);
  await player('slot2',1,2,13000);
  assert.deepEqual((await get('/ranking')).ranking.filter(p=>p.coords.startsWith('1:1:')).map(p=>p.planet),['A','slot2','slot10']);
  await db.planet.update({where:{id:'slot10'},data:{system:2,slot:1}});
  for(let i=0;i<30;i++){
    const galaxy=1+Math.floor(i/6),system=1+i%6;
    if(system===1 && galaxy<=4 || galaxy===1 && system===2) continue;
    await player('extra'+i,galaxy,1,100,false,system);
  }
  assert.equal((await get('/tools/galaxy-ranking')).ranking.length,30);
  // A compra troca pontos de estoque por vagas. Movimentar naves não compra outra vaga.
  await db.planet.update({where:{id:'C'},data:{
    metalium:3905000,carbonum:3905000,plutonium:199,roidMetalium:2,
    units:'{"Artemis":2}',agents:'{"AE":2,"CE":1}',tech:'{"centroMineracao":1,"laboratorio":1}',
  }});
  const totals=[0,1000,6000,31000,156000,781000];
  let before=(await get('/me','C')).planet;
  assert.deepEqual(before.scoreBreakdown.points,{ships:260,stored:78101,agents:150,roids:500,research:800,fleetSlots:0});
  for(let i=1;i<totals.length;i++){
    const points=totals[i]-totals[i-1];
    assert.deepEqual(before.nextFleetSlotScore,{points,change:points*0.9});
    await createFleet('C');
    const after=(await get('/me','C')).planet;
    assert.equal(after.score-before.score,before.nextFleetSlotScore.change);
    assert.equal(after.scoreBreakdown.points.fleetSlots,totals[i]);
    assert.equal(after.scoreBreakdown.counts.fleetSlots,i);
    assert.equal(after.score,Object.values(after.scoreBreakdown.points).reduce((a,b)=>a+b,0));
    before=after;
  }
  assert.equal(before.nextFleetSlotScore,null);
  await assert.rejects(createFleet('C'),/maximo de frotas/);
  const expected=781000+260+1+500+150+800;
  const mine=await get('/ranking','C');
  assert.equal(mine.ranking[0].score,expected);
  assert.deepEqual(mine.myScoreBreakdown,before.scoreBreakdown);
  assert.equal(mine.myScoreBreakdown.total,expected);
  const observer=await get('/ranking','A');
  assert.equal(observer.myScoreBreakdown.points.ships,130);
  assert.equal(observer.myScoreBreakdown.points.fleetSlots,0);
  assert.deepEqual(Object.keys(observer.ranking[0]).sort(),[
    'username','memberRounds','planet','coords','score','roids','you','inRange','attackBlock','sameGalaxy','ally','iAttack','attacksMe','attacksMyGalaxy',
  ].sort());
  assert.equal((await get('/ranking','waiting')).myScoreBreakdown,undefined);
  assert.equal((await get('/tools/galaxy-ranking')).ranking[0].score,expected);
  assert.equal((await get('/tools/planets')).planets.find(p=>p.name==='C').score,expected);
  assert.equal((await get('/ranking/alliances')).ranking[0].score,expected);
  assert.equal((await viewSystem(3,1)).slots[0].score,expected);
  assert.equal((await roundResults(db,'C')).personal.score,expected);
  assert.equal((await db.hallOfFame.findFirstOrThrow({where:{round:9,position:1}})).score,131);
  // Teste a mesma ordem no ranking e na transação. Ataques bloqueados não debitam combustível.
  const target={galaxy:2,system:1,slot:1};
  const ship=await db.fleet.findFirstOrThrow({where:{ownerPlanetId:'A'}});
  await db.fleet.update({where:{id:ship.id},data:{status:'idle'}});
  const change=(id,data)=>db.planet.update({where:{id},data});
  await change('A',{plutonium:7100});
  await change('B',{metalium:10000});
  const check=async reason=>{
    const board=await get('/ranking','A');
    const row=board.ranking.find(r=>r.planet==='B');
    assert.deepEqual(board.attackLimit,{minimum:101,percent:50});
    assert.equal(row.attackBlock,reason);
    assert.equal(row.inRange,reason===null);
    if(reason){
      await assert.rejects(dispatchFleet('A',ship.id,target,'attack',3,true,2),e=>e.message.includes(reason));
      const me=await db.planet.findUniqueOrThrow({where:{id:'A'}});
      assert.equal(me.plutonium,7100);
    }
  };
  await db.gameState.update({where:{id:1},data:{tickNumber:71}});
  await check('Proteção inicial até o tick 72');
  await db.gameState.update({where:{id:1},data:{tickNumber:501}});
  await check('Abaixo de 50%');
  await change('B',{metalium:10100});
  await check(null);
  await db.allianceMember.update({where:{planetId:'B'},data:{allianceId:'A'}});
  await check('Mesma aliança');
  await db.allianceMember.update({where:{planetId:'B'},data:{allianceId:'B'}});
  const {galaxyId}=await import('../server/src/game/geo.ts');
  await db.galaxyTreaty.create({data:{galaxyA:galaxyId(1,1),galaxyB:galaxyId(2,1),status:'active',startTick:502,endTick:503,proposedBy:1}});
  await check(null);
  const tick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
  await tick(502);
  await check('Pacto de não agressão');
  await tick(503);
  await check(null);
  await change('B',{onVacation:true});
  await check('Em férias');
  await change('B',{onVacation:false,pendingDeleteTick:500});
  await check('Aguardando exclusão');
  await change('B',{pendingDeleteTick:0,shieldUntilTick:504});
  await check('Alvo protegido');
  await tick(504);
  await change('A',{shieldUntilTick:505});
  await check('Sua proteção está ativa');
  await tick(505);
  await db.planetEffect.create({data:{planetId:'A',kind:'fleetlock',expiresTick:506}});
  await check('Isolamento militar por mais 1t');
  await tick(506);
  const escort=await db.fleet.create({data:{ownerPlanetId:'A',status:'scheduled',mission:'transport',
    originGalaxy:1,originSystem:1,originSlot:1,targetGalaxy:2,targetSystem:1,targetSlot:1,departTick:507,arriveTick:510}});
  await check('Você já defende este planeta');
  await db.fleet.update({where:{id:escort.id},data:{status:'returning'}});
  await change('A',{plutonium:7200});
  await check(null); // 202 vs. 101, exatamente 50%.
  const local=(await get('/ranking')).ranking.find(r=>r.planet==='slot2');
  assert.equal(local.attackBlock,'Mesmo sistema');
  await assert.rejects(dispatchFleet('A',ship.id,{galaxy:1,system:1,slot:2},'attack'),/Mesmo sistema/);
  await dispatchFleet('A',ship.id,target,'attack',3,false,1);
  assert.equal((await db.fleet.findUniqueOrThrow({where:{id:ship.id}})).status,'scheduled');
  const {config}=await import('../server/src/config.ts');
  await tick(config.roundTicks);
  assert.ok((await get('/ranking')).ranking.every(p=>!p.inRange && p.attackBlock==='Round encerrado'));
  console.log('OK: alcance, pontuação, frotas, empates, virada de tick e pódio do Museu');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
