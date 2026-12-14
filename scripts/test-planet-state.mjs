// node --import tsx scripts/test-planet-state.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-planet-state-'));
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
  const {autoExile}=await import('../server/src/game/relocation.ts');
  const {activateShield,associadoView}=await import('../server/src/game/associados.ts');
  const {deleteOwnPlanet,finalizePendingDeletes}=await import('../server/src/game/deleteplanet.ts');
  const {resolveSiege}=await import('../server/src/game/combat.ts');
  const planet=id=>db.planet.findUnique({where:{id}});
  const fleet=id=>db.fleet.findUnique({where:{id}});
  async function vacation(userId,on){
    const handler=gameRouter.stack.find(r=>r.route?.path==='/vacation').route.stack[0].handle;
    const res={status(code){this.code=code;return this},json(data){this.data=data}};
    await handler({userId,body:{on}},res);
    return res.data;
  }
  await db.gameState.create({data:{id:1,tickNumber:500}});
  for(const [id,galaxy,slot] of [['home',1,1],['near',1,2],['enemy',2,1],['ally',3,1]]){
    await db.user.create({data:{id,username:id,email:id+'@example.invalid',password:'unused'}});
    await db.planet.create({data:{id,userId:id,name:id,galaxy,system:1,slot,createdTick:id==='near'?490:1}});
  }
  await activateShield('near');
  const shield=(await associadoView('near')).shield;
  assert.equal(shield.startsIn,62);
  assert.equal(shield.active,false);
  const target={targetGalaxy:1,targetSystem:1,targetSlot:1};
  await db.sabotageOrder.create({data:{saboteurPlanetId:'enemy',...target,key:'forjar_ordem',launchTick:499,resolveTick:504}});
  for(const id of ['enemy','home']){
    assert.match((await vacation(id,true)).error,/sabotagens/);
    assert.equal((await planet(id)).onVacation,false);
  }
  await vacation('near',true);
  assert.equal((await planet('near')).onVacation,true);
  await vacation('near',false);
  const add=(id,ownerPlanetId,originGalaxy,status,mission,slot=1)=>db.fleet.create({data:{
    id,ownerPlanetId,originGalaxy,originSystem:1,originSlot:1,...target,targetSlot:slot,status,mission,
    departTick:492,arriveTick:status==='engaged'?500:507,travelTicks:8,engageTicks:1,
    units:JSON.stringify({Artemis:mission==='attack'?3:200})}});
  await add('attack','enemy',2,'engaged','attack');
  await add('support','ally',3,'garrison','transport');
  await add('other','enemy',2,'outbound','attack',2);
  const {galaxy,system,slot,autoExilesLeft}=await autoExile('home');
  assert.notDeepEqual([galaxy,system],[1,1]);
  assert.equal(autoExilesLeft,2);
  const order=await db.sabotageOrder.findFirst();
  for(const row of [order,await fleet('attack'),await fleet('support')]){
    assert.deepEqual([row.targetGalaxy,row.targetSystem,row.targetSlot],[galaxy,system,slot]);
  }
  assert.equal(order.resolveTick,504);
  assert.equal((await fleet('support')).arriveTick,507);
  assert.match((await vacation('home',true)).error,/sabotagens/);
  await add('adjacent','enemy',2,'outbound','attack');
  await db.fleet.update({where:{id:'adjacent'},data:{targetGalaxy:galaxy,targetSystem:system,targetSlot:slot+1}});
  assert.equal((await deleteOwnPlanet('home')).deleted,false);
  await finalizePendingDeletes(500);
  assert.ok(await planet('home'));
  assert.equal((await fleet('attack')).status,'engaged');
  assert.equal((await fleet('support')).status,'garrison');
  await resolveSiege({galaxy,system,slot},501);
  await finalizePendingDeletes(501);
  assert.equal(await planet('home'),null);
  assert.equal((await fleet('support')).status,'returning');
  assert.equal((await fleet('adjacent')).status,'outbound');
  assert.ok(await db.battleReport.count({where:{defenderPlanetId:'home'}}));
  assert.equal((await fleet('other')).status,'outbound');
  assert.equal((await fleet('other')).targetSlot,2);
  assert.equal((await deleteOwnPlanet('enemy')).deleted,false);
  assert.equal((await fleet('other')).status,'outbound');
  await db.gameState.update({where:{id:1},data:{tickNumber:562}});
  assert.equal((await associadoView('near')).shield.ticksLeft,72);
  console.log('OK: férias, escudo, sabotagem, exílio, combate e exclusão');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
