// node --import tsx scripts/test-economy.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-economy-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  copyFileSync(fromRoot('server/prisma/schema.prisma'),schema);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  const {production,processProduction,tradeResources}=await import('../server/src/game/economy.ts');
  const {setTax,setTaxPerResource,contributeToFund,donate,setMarketLocked,setMarketFee}=await import('../server/src/game/governance.ts');
  const {buildRoid}=await import('../server/src/game/roids.ts');
  const {galaxyId}=await import('../server/src/game/geo.ts');
  const galaxy=galaxyId(3,1);
  const money=(metalium=0,carbonum=0,plutonium=0)=>({metalium,carbonum,plutonium});
  const state=()=>db.galaxyState.findUniqueOrThrow({where:{galaxy}});
  const planet=(id='me')=>db.planet.findUniqueOrThrow({where:{id}});
  const update=(id,data)=>db.planet.update({where:{id},data});
  async function balance(id='me'){
    const p=await planet(id);
    return money(p.metalium,p.carbonum,p.plutonium);
  }
  async function fund(){
    const g=await state();
    return money(g.fundMetalium,g.fundCarbonum,g.fundPlutonium);
  }
  await db.gameState.create({data:{id:1,tickNumber:500}});
  for(const [i,id] of ['me','away','outside'].entries()){
    await db.user.create({data:{id,username:id,email:id+'@example.invalid',password:'unused'}});
    await db.planet.create({data:{id,name:id,userId:id,galaxy:3,system:i===2?2:1,slot:i+1,
      ...money(1000,1000,1000),onVacation:id==='away',morale:50,
      roidMetalium:4,roidCarbonum:1,roidPlutonium:2,tech:JSON.stringify({centroMineracao:1})}});
  }
  await db.galaxyState.create({data:{galaxy,mePlanetId:'me'}});
  await setTaxPerResource('me',money(10,0,25));
  const preview=production(await planet(),await state());
  assert.deepEqual(preview.gross,money(3400,212,425));
  assert.deepEqual(preview.tax,money(340,0,106));
  assert.deepEqual(preview.net,money(3060,212,319));
  assert.deepEqual(production(await planet('away'),await state()).net,money());
  await processProduction(4);
  assert.deepEqual(await balance(),money(13240,1848,2276));
  assert.deepEqual(await fund(),money(1360,0,424));
  assert.deepEqual(await balance('away'),money(1000,1000,1000));
  assert.deepEqual(await balance('outside'),money(14600,1848,2700));
  await setTax('me',10);
  await update('me',{metalium:30_000_000});
  await processProduction(1);
  assert.deepEqual(await balance(),money(30_000_000,2039,2659));
  assert.deepEqual(await fund(),money(1700,21,466));
  assert.deepEqual(await balance('away'),money(1000,1000,1000));
  console.log('OK: produção, moral, bônus, férias, teto, impostos e lote de ticks');

  await update('me',{...money(10999,5000,3000)});
  await buildRoid('me','metalium',2);
  assert.equal((await planet()).roidMetalium,5);
  await buildRoid('me','carbonum',2);
  await buildRoid('me','plutonium',1);
  await assert.rejects(buildRoid('me','metalium'),/insuficientes/);
  assert.deepEqual(await balance(),money(5999));
  assert.equal((await planet()).morale,54);
  console.log('OK: mineração parcial, custo progressivo e moral');

  await db.gameState.update({where:{id:1},data:{tickNumber:0}});
  await assert.rejects(contributeToFund('me',money(1000)),/tick 1/);
  await assert.rejects(donate('me','me',money(500)),/tick 1/);
  await assert.rejects(tradeResources('me','metalium','carbonum',10,true),/tick 1/);
  assert.equal(await db.donationLog.count(),0);
  assert.deepEqual(await balance(),money(5999));
  assert.deepEqual(await fund(),money(1700,21,466));
  await db.gameState.update({where:{id:1},data:{tickNumber:1}});
  await contributeToFund('me',money(1000));
  assert.deepEqual(await balance(),money(4999));
  assert.deepEqual(await fund(),money(2700,21,466));
  await assert.rejects(donate('me','outside',money(1)),/galaxia/);
  await donate('me','me',money(500));
  await assert.rejects(donate('me','me',money(1000)),/janela/);
  assert.deepEqual(await balance(),money(5499));
  assert.deepEqual(await fund(),money(2200,21,466));
  assert.equal(await db.donationLog.count(),2);
  console.log('OK: contribuição, teto de doações e livro-caixa');

  const trade=(amount,useFund=true)=>tradeResources('me','metalium','carbonum',amount,useFund);
  await setMarketFee('me',10);
  await setMarketLocked('me',true);
  await assert.rejects(trade(20),/fechou/);
  await trade(100,false);
  assert.deepEqual(await balance(),money(5399,75));
  await setMarketLocked('me',false);
  await assert.rejects(trade(30),/fundo/);
  await trade(20);
  assert.deepEqual(await balance(),money(5379,93));
  assert.deepEqual(await fund(),money(2220,3,466));
  await update('me',{carbonum:29_999_999});
  for(const useFund of [true,false]){
    await assert.rejects(trade(1,useFund),/baixa/);
    await assert.rejects(trade(3,useFund),/estoque/);
    await assert.rejects(trade(6000,useFund),/insuficiente/);
  }
  assert.deepEqual(await balance(),money(5379,29_999_999));
  assert.deepEqual(await fund(),money(2220,3,466));
  console.log('OK: mercado do fundo e Mercado Negro, taxas, bloqueio e limites');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
