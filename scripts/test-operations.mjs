// node --import tsx scripts/test-operations.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-operations-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  copyFileSync(fromRoot('server/prisma/schema.prisma'),schema);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  const {executeSabotage,cancelSabotage,sabotageRefund,resolveSabotages,sabotageCatalog,sabotageOdds}=await import('../server/src/game/sabotage.ts');
  const {gameRouter}=await import('../server/src/routes/game.ts');
  // Test the game handlers with a local fixture, without an HTTP listener.
  async function request(path,body){
    const handler=gameRouter.stack.find(r=>r.route?.path===path).route.stack[0].handle;
    const response={status(code){this.code=code;return this},json(data){this.data=data;return this}};
    await handler({userId:'me',body},response);
    return response.data;
  }
  const tick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
  await db.gameState.create({data:{id:1,tickNumber:500}});
  const target={galaxy:4,system:1,slot:1};
  for(const id of ['me','other']){
    await db.user.create({data:{id,username:id,email:id+'@example.invalid',password:'unused'}});
    await db.planet.create({data:{id,userId:id,name:id,...target,galaxy:id==='me'?3:4,plutonium:500000,
      tech:JSON.stringify({sabProducaoAvancada:1,centralInteligencia:1,servicoSecreto:1}),
      agents:JSON.stringify(id==='me'?{AE:100,P:1}:{})}});
  }
  const me=()=>db.planet.findUniqueOrThrow({where:{id:'me'}});
  const send=()=>executeSabotage('me',target,'forjar_ordem');
  const order=()=>db.sabotageOrder.findFirstOrThrow();
  assert.equal(sabotageCatalog().find(x=>x.key==='forjar_ordem').ticks,5);
  assert.equal(sabotageOdds('forjar_ordem',100,100,'humanos',0).ticks,5);
  const sent=await Promise.allSettled([send(),send()]);
  assert.equal(sent.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await me()).plutonium,320000);
  const first=await order();
  assert.equal(first.resolveTick,505);
  assert.equal(sabotageRefund({...first,resolveTick:506},502),120000);
  await tick(502);
  const pending=(await request('/sabotage')).pending[0];
  assert.equal(pending.tec,3);
  assert.equal(pending.refund,108000);
  await assert.rejects(cancelSabotage('me',first.id,501),/mudou/);
  const cancelled=await Promise.allSettled([cancelSabotage('me',first.id,502),cancelSabotage('me',first.id,502)]);
  assert.equal(cancelled.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await me()).plutonium,428000);
  await send();
  const second=await order();
  await db.fleet.create({data:{id:'f',ownerPlanetId:'other',originGalaxy:4,originSystem:1,originSlot:1,
    targetGalaxy:3,targetSystem:1,targetSlot:1,departTick:502,arriveTick:512,status:'outbound',units:'{"Artemis":3}'}});
  const fleet=()=>db.fleet.findUniqueOrThrow({where:{id:'f'}});
  await resolveSabotages(506,'recall');
  assert.equal((await fleet()).status,'outbound');
  await tick(507);
  await assert.rejects(cancelSabotage('me',second.id),/terminou/);
  const random=Math.random;
  try {
    Math.random=()=>0.01;
    await resolveSabotages(507,'recall');
    assert.equal((await fleet()).status,'returning');
    assert.equal((await fleet()).arriveTick,512);
    await resolveSabotages(507,'rest');
    assert.equal(await db.sabotageOrder.count(),0);
    const history=(await request('/sabotage')).history;
    assert.equal(history.length,1);
    assert.equal(history[0].tick,507);
    assert.equal(history[0].success,true);
    const spy=()=>request('/spy',{...target,agent:'P'});
    const reports=await Promise.all([spy(),spy()]);
    assert.equal(reports.filter(r=>r.hash).length,1);
    assert.equal(JSON.parse((await me()).agents).P??0,0);
    const saved=(await request('/spy-reports')).reports;
    assert.equal(saved.length,1);
    assert.equal(saved[0].hash,reports.find(r=>r.hash).hash);
    assert.equal(saved[0].tick,507);
    await send();
    Math.random=()=>0.99;
    await tick(512);
    await resolveSabotages(512,'recall');
    assert.equal((await request('/sabotage')).history[0].success,false);
    assert.equal((await me()).plutonium,68000);
  } finally {Math.random=random}
  console.log('OK: Forjar Ordem em 5 ticks, cobrança, cancelamentos, recuo e relatórios');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
