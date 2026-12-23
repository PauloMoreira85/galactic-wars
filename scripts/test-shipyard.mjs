// node --import tsx scripts/test-shipyard.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-shipyard-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  copyFileSync(fromRoot('server/prisma/schema.prisma'),schema);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  const {buildUnit,startUpgrade,processBuildOrders,cancelOrder,orderRefund}=await import('../server/src/game/fleet.ts');
  const {pauseShipProduction,processEffects}=await import('../server/src/game/sabotage.ts');
  const id='me';
  const money=n=>({metalium:n,carbonum:n,plutonium:0});
  const balance=()=>db.planet.findUniqueOrThrow({where:{id},select:{metalium:true,carbonum:true,plutonium:true}});
  const tick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
  await db.gameState.create({data:{id:1,tickNumber:500}});
  await db.user.create({data:{id,username:id,email:'me@example.invalid',password:'unused'}});
  await db.planet.create({data:{id,name:id,userId:id,galaxy:3,system:1,slot:1,...money(200000),units:'{}',
    tech:JSON.stringify({fundicaoCacas:1,estaleirosOrbitais:1})}});
  const read=o=>db.buildOrder.findUniqueOrThrow({where:{id:o.id}});
  const units=async()=>JSON.parse((await db.planet.findUniqueOrThrow({where:{id}})).units);
  await assert.rejects(buildUnit(id,'Artemis',0),/Quantidade/);
  await assert.rejects(buildUnit(id,'Zeus',8),/insuficientes/);
  assert.deepEqual(await balance(),money(200000));
  const short=await buildUnit(id,'Artemis',2);
  const cancel=await buildUnit(id,'Artemis',1);
  const long=await buildUnit(id,'Zeus',1);
  const tech=await startUpgrade(id,'centroMineracao');
  assert.equal(short.completeTick,504);
  assert.equal(short.targetTier,2010);
  assert.equal(long.completeTick,524);
  assert.deepEqual(await balance(),{metalium:166600,carbonum:172500,plutonium:0});
  await tick(502);
  await processBuildOrders(506,502);
  await pauseShipProduction(id,502,4);
  assert.equal((await read(short)).completeTick,508);
  assert.equal((await read(long)).completeTick,528);
  assert.equal((await read(tech)).completeTick,512);
  await tick(503);
  const waiting=await buildUnit(id,'Artemis',1);
  assert.equal(waiting.startTick,506);
  await processEffects(8,511);
  await pauseShipProduction(id,504,10);
  assert.equal((await read(short)).completeTick,518);
  assert.equal((await read(long)).completeTick,538);
  assert.equal((await read(waiting)).completeTick,520);
  await tick(510);
  const before=await balance();
  const partial=orderRefund(await read(cancel),510,516);
  assert.deepEqual(partial,{metalium:650,carbonum:0,plutonium:0});
  assert.deepEqual(await cancelOrder(id,cancel.id),partial);
  assert.deepEqual(await cancelOrder(id,waiting.id),{metalium:1300,carbonum:0,plutonium:0});
  assert.deepEqual(await balance(),{...before,metalium:before.metalium+1950});
  await processBuildOrders(515);
  await processEffects(1,516);
  await processBuildOrders(517);
  assert.deepEqual(await units(),{});
  assert.equal(orderRefund(await read(short),517).metalium,650);
  await processBuildOrders(518);
  assert.deepEqual(await units(),{Artemis:2});
  await processBuildOrders(537);
  assert.deepEqual(await units(),{Artemis:2});
  await processBuildOrders(538);
  await processBuildOrders(539);
  assert.deepEqual(await units(),{Artemis:2,Zeus:1});
  assert.equal(await db.buildOrder.count(),0);
  console.log('OK: custos, paralisações acumuladas, reembolsos, prazos e entrega única');

  // Uma encomenda de 12 ticks já em andamento mantém a entrega. As novas levam 16.
  await tick(540);
  await db.planet.update({where:{id},data:{tech:JSON.stringify({fabricaDestroyers:1})}});
  const legacy=await db.buildOrder.create({data:{planetId:id,kind:'ship',shipClass:'Vulcano',
    targetTier:2010,quantity:1,startTick:539,completeTick:551}});
  const vulcano=await buildUnit(id,'Vulcano',2);
  assert.equal(vulcano.completeTick,556);
  assert.equal((await read(legacy)).completeTick,551);
  assert.deepEqual(orderRefund(legacy,545),{metalium:1600,carbonum:650,plutonium:0});
  assert.deepEqual(orderRefund(vulcano,548),{metalium:3200,carbonum:1300,plutonium:0});
  await processBuildOrders(551);
  assert.equal((await units()).Vulcano,1);
  await processBuildOrders(555);
  assert.equal((await units()).Vulcano,1);
  await processBuildOrders(556);
  assert.equal((await units()).Vulcano,3);
  assert.equal(await db.buildOrder.count(),0);
  console.log('OK · Vulcano em 16 ticks, prazos anteriores e reembolsos preservados');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
