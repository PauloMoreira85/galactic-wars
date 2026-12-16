// node --import tsx scripts/test-technology.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-technology-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  copyFileSync(fromRoot('server/prisma/schema.prisma'),schema);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  const {startUpgrade,processBuildOrders,cancelOrder,orderRefund}=await import('../server/src/game/fleet.ts');
  const {TECH_BY_KEY,canBuildShip}=await import('../server/src/game/tech.ts');
  const id='me';
  const money=n=>({metalium:n,carbonum:n,plutonium:0});
  const balance=()=>db.planet.findUniqueOrThrow({where:{id},select:{metalium:true,carbonum:true,plutonium:true}});
  const tick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
  await db.gameState.create({data:{id:1,tickNumber:500}});
  await db.user.create({data:{id,username:id,email:'me@example.invalid',password:'unused'}});
  await db.planet.create({data:{id,name:id,userId:id,galaxy:3,system:1,slot:1,...money(50000),tech:'{}'}});
  const start=key=>startUpgrade(id,key);
  await assert.rejects(start('extracaoCristal'),/requisitos/);
  const building=await start('centroMineracao');
  const research=await start('mecanicaQuantica');
  assert.equal(building.completeTick,512);
  assert.equal(research.completeTick,512);
  await assert.rejects(start('centroMineracao'),/andamento/);
  await assert.rejects(start('mecanicaQuantica'),/andamento/);
  assert.deepEqual(await balance(),money(45000));
  assert.deepEqual(await cancelOrder(id,research.id),money(2500));
  await assert.rejects(cancelOrder(id,research.id),/encontrada/);
  assert.deepEqual(await balance(),money(47500));
  await processBuildOrders(511);
  assert.equal(await db.buildOrder.count(),1);
  await tick(512);
  await assert.rejects(cancelOrder(id,building.id),/prazo/);
  await processBuildOrders(512);
  await processBuildOrders(513);
  assert.equal(await db.buildOrder.count(),0);
  await assert.rejects(start('centroMineracao'),/maximo/);
  const next=await start('extracaoCristal');
  await tick(524);
  await processBuildOrders(next.completeTick);
  assert.deepEqual(JSON.parse((await db.planet.findUniqueOrThrow({where:{id}})).tech),{centroMineracao:1,extracaoCristal:1});
  assert.deepEqual(await balance(),money(40000));
  await db.planet.update({where:{id},data:{tech:JSON.stringify({fusaoEonio:1})}});
  const reactor=await start('labEonio');
  await tick(535);
  assert.deepEqual(orderRefund(reactor,535),money(16250));
  assert.deepEqual(await cancelOrder(id,reactor.id),money(16250));
  assert.deepEqual(await balance(),money(26250));
  await assert.rejects(start('labEonio'),/insuficientes/);
  // Uma pesquisa de Naves e uma obra de Mineração podem ocupar as duas filas,
  // em qualquer ordem. Cancelar uma não pode cancelar nem reiniciar a outra.
  const shipResearch='pesqMultiplosPropulsores';
  for(const [first,second] of [['centroMineracao',shipResearch],[shipResearch,'centroMineracao']]){
    await db.planet.update({where:{id},data:{...money(10000),tech:'{}'}});
    const a=await start(first);
    await assert.rejects(start(first===shipResearch?'mecanicaQuantica':'fundicaoCacas'),/andamento/);
    const b=await start(second);
    assert.equal(a.completeTick,b.completeTick);
    assert.deepEqual(await balance(),money(0));
    await cancelOrder(id,b.id);
    assert.deepEqual(await balance(),money(TECH_BY_KEY[second].baseCost.metalium));
    assert.deepEqual(await db.buildOrder.findMany({where:{planetId:id}}),[a]);
    await cancelOrder(id,a.id);
    assert.deepEqual(await balance(),money(10000));
  }
  // A pesquisa sozinha não substitui as Indústrias. As duas conclusões devem
  // ser preservadas quando pesquisa e construção terminam no mesmo tick.
  await db.planet.update({where:{id},data:{...money(50000),tech:'{}'}});
  const foundry=await start('centroMineracao');
  await start(shipResearch);
  await tick(foundry.completeTick);
  await processBuildOrders(foundry.completeTick);
  const levels=async()=>JSON.parse((await db.planet.findUniqueOrThrow({where:{id}})).tech);
  assert.deepEqual(await levels(),{centroMineracao:1,[shipResearch]:1});
  assert.equal(canBuildShip(await levels(),'caca'),false);
  await assert.rejects(start('producaoCorvetas'),/requisitos/);
  const factory=await start('fundicaoCacas');
  await tick(factory.completeTick);
  await processBuildOrders(factory.completeTick);
  assert.equal(canBuildShip(await levels(),'caca'),true);
  assert.equal(canBuildShip(await levels(),'corveta'),false);
  const corvettes=await start('producaoCorvetas');
  await cancelOrder(id,corvettes.id);
  await db.planet.update({where:{id},data:{tech:JSON.stringify({fundicaoCacas:1})}});
  await assert.rejects(start('producaoCorvetas'),/requisitos/);
  for(const def of Object.values(TECH_BY_KEY)){
    const completeTick=def.baseTicks;
    for(let t=0;t<=completeTick;t++){
      const amount=BigInt(def.baseCost.metalium)*BigInt(completeTick-t)/BigInt(completeTick);
      assert.deepEqual(orderRefund({...reactor,techKey:def.key,startTick:0,completeTick},t),money(Number(amount)),def.key+' tick '+t);
    }
  }
  console.log('OK: fila, requisitos, prazos e reembolsos de '+Object.keys(TECH_BY_KEY).length+' tecnologias');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
