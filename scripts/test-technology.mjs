// node --import tsx scripts/test-technology.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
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
  const {startUpgrade,processBuildOrders,cancelOrder,orderRefund,refundEarlyShipResearch}=await import('../server/src/game/fleet.ts');
  const {TECHS,TECH_BY_KEY,canBuildShip,reqsMet}=await import('../server/src/game/tech.ts');
  const {BETA2_START}=await import('../server/src/game/beta2.ts');
  const initial=TECHS.filter(t=>reqsMet(t,{}));
  assert.deepEqual(initial.filter(t=>t.kind==='building').map(t=>t.key),['centroMineracao','fundicaoCacas']);
  assert.deepEqual(initial.filter(t=>t.kind==='research').map(t=>t.key),['mecanicaQuantica','pesqEscolaEspionagem','pesqTaticasSabotagem']);
  for(const area of new Set(TECHS.map(t=>t.category))){
    const track=TECHS.filter(t=>t.category===area);
    const completed={};
    for(const [i,def] of track.entries()){
      assert(reqsMet(def,completed),def.name);
      if(i){
        const previous=track[i-1];
        assert.notEqual(def.kind,previous.kind);
        assert(!reqsMet(def,{...completed,[previous.key]:0}),def.name);
      }
      completed[def.key]=1;
    }
  }
  // As duas ordens sugeridas em cada passo devem estar livres ANTES de executar a linha.
  const guide=readFileSync(fromRoot('server/src/game/almirante/base-conhecimento/04-primeiros-passos.md'),'utf8');
  const steps=guide.split(/\r?\n/).filter(line=>/^\| \d+ \|/.test(line));
  assert.equal(steps.length,13);
  const learned={};
  for(const step of steps){
    const pair=step.split('|').slice(2,4).map(cell=>TECHS.find(t=>t.name===cell.split(' [')[0].trim()));
    assert.deepEqual(pair.map(t=>t?.kind),['building','research'],step);
    for(const t of pair) assert(!learned[t.key] && reqsMet(t,learned),step);
    for(const t of pair) learned[t.key]=1;
  }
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
  // Uma pesquisa de Deslocamento e uma obra de Mineração podem ocupar as duas filas,
  // em qualquer ordem. Cancelar uma não pode cancelar nem reiniciar a outra.
  const shipResearch='pesqMultiplosPropulsores';
  for(const [first,second] of [['centroMineracao','mecanicaQuantica'],['mecanicaQuantica','centroMineracao']]){
    await db.planet.update({where:{id},data:{...money(5000),tech:'{}'}});
    const a=await start(first);
    await assert.rejects(start(first==='mecanicaQuantica'?'pesqEscolaEspionagem':'fundicaoCacas'),/andamento/);
    const b=await start(second);
    assert.equal(a.completeTick,b.completeTick);
    assert.deepEqual(await balance(),money(0));
    await cancelOrder(id,b.id);
    assert.deepEqual(await balance(),money(TECH_BY_KEY[second].baseCost.metalium));
    assert.deepEqual(await db.buildOrder.findMany({where:{planetId:id}}),[a]);
    await cancelOrder(id,a.id);
    assert.deepEqual(await balance(),money(5000));
  }
  // A pesquisa sozinha não substitui as Indústrias. As duas conclusões devem
  // ser preservadas quando pesquisa e construção terminam no mesmo tick.
  await db.planet.update({where:{id},data:{...money(50000),tech:JSON.stringify({[shipResearch]:1})}});
  const levels=async()=>JSON.parse((await db.planet.findUniqueOrThrow({where:{id}})).tech);
  assert.equal(canBuildShip(await levels(),'caca'),false);
  await assert.rejects(start('producaoCorvetas'),/requisitos/);
  await db.planet.update({where:{id},data:{tech:'{}'}});
  await assert.rejects(start(shipResearch),/requisitos/);
  const factory=await start('fundicaoCacas');
  await tick(factory.completeTick-1);
  await processBuildOrders(factory.completeTick-1);
  await assert.rejects(start(shipResearch),/requisitos/);
  assert.deepEqual(await balance(),money(47500));
  await tick(factory.completeTick);
  await processBuildOrders(factory.completeTick);
  assert.equal(canBuildShip(await levels(),'caca'),true);
  await assert.rejects(start('producaoCorvetas'),/requisitos/);
  const propulsion=await start(shipResearch);
  await assert.rejects(start('producaoCorvetas'),/requisitos/);
  const foundry=await start('centroMineracao');
  assert.equal(foundry.completeTick,propulsion.completeTick);
  await tick(propulsion.completeTick);
  await processBuildOrders(propulsion.completeTick);
  assert.deepEqual(await levels(),{fundicaoCacas:1,centroMineracao:1,[shipResearch]:1});
  assert.equal(canBuildShip(await levels(),'corveta'),false);
  const corvettes=await start('producaoCorvetas');
  await tick(corvettes.completeTick);
  await processBuildOrders(corvettes.completeTick);
  assert.equal(canBuildShip(await levels(),'corveta'),true);

  // Uma pesquisa regular, uma rodada diferente e o tick 1 ficam intocados.
  await tick(0);
  const setStart=ms=>db.gameState.update({where:{id:1},data:{roundStartAt:new Date(ms)}});
  await setStart(BETA2_START);
  await db.planet.update({where:{id},data:{...money(10000),tech:JSON.stringify({fundicaoCacas:1})}});
  const valid=await start(shipResearch);
  assert.equal(await refundEarlyShipResearch(),0);
  await db.planet.update({where:{id},data:{tech:'{}'}});
  await tick(1);
  assert.equal(await refundEarlyShipResearch(),0);
  await tick(0);
  await setStart(BETA2_START-3600000);
  assert.equal(await refundEarlyShipResearch(),0);
  assert.deepEqual(await db.buildOrder.findMany(),[valid]);
  assert.deepEqual(await balance(),money(2500));
  await setStart(BETA2_START);
  const queuedFactory=await start('fundicaoCacas');
  assert.deepEqual(await Promise.all([refundEarlyShipResearch(),refundEarlyShipResearch()]),[1,0]);
  assert.deepEqual(await db.buildOrder.findMany(),[queuedFactory]);
  assert.deepEqual(await balance(),money(7500));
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
