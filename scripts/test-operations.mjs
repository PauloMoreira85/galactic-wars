// node --import tsx scripts/test-operations.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-operations-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  const before=readFileSync(fromRoot('server/prisma/schema.prisma'),'utf8')
    .replace(/^  (stealth|alertBonus|roidMoraleTick|roidMoraleGain|moraleHistory|launchStealth) .+$/gm,'');
  writeFileSync(schema,before);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  await db.$executeRawUnsafe("INSERT INTO SabotageOrder (id,saboteurPlanetId,targetGalaxy,targetSystem,targetSlot,key,launchTick,resolveTick) VALUES ('old','me',4,1,1,'forjar_ordem',495,500)");
  const migration=readFileSync(fromRoot('server/prisma/migrations/20261214230000_planet_intelligence/migration.sql'),'utf8');
  for(const statement of migration.split(';').filter(s=>s.trim())) await db.$executeRawUnsafe(statement);
  const old=await db.sabotageOrder.delete({where:{id:'old'}});
  assert.equal(old.launchStealth,100);
  assert.equal(old.resolveTick,500);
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
  assert.equal(sabotageOdds({key:'forjar_ordem',morale:100,stealth:100,targetRace:'humanos',targetMorale:100,targetReadiness:50},'humanos').ticks,5);
  const sent=await Promise.allSettled([send(),send()]);
  assert.equal(sent.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await me()).plutonium,320000);
  const first=await order();
  assert.equal(first.resolveTick,505);
  assert.equal(first.launchStealth,100);
  assert.equal((await me()).stealth,75);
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
    assert.equal(saved[0].intel.readiness,87);
    assert.equal(saved[0].intel.morale,100);
    assert.equal(saved[0].intel.stealth,undefined);
    await send();
    Math.random=()=>0.99;
    await tick(512);
    await resolveSabotages(512,'recall');
    assert.equal((await request('/sabotage')).history[0].success,false);
    assert.equal((await me()).plutonium,68000);

    const {spySuccessChance}=await import('../server/src/game/agents.ts');
    const {recoverOperations,decayAndClampMorale,addMorale}=await import('../server/src/game/morale.ts');
    assert.equal(spySuccessChance(50,100,100,200,'humanos'),0.5);
    assert.equal(spySuccessChance(0,100,0,100,'humanos'),0);
    assert.equal(spySuccessChance(1,100,0,100,'humanos'),0.95);
    assert.ok(spySuccessChance(50,200,100,200,'humanos')<0.5);
    assert.ok(spySuccessChance(50,100,100,200,'rakshasa')<0.5);
    const scenario={key:'forjar_ordem',morale:100,stealth:75,targetRace:'humanos',targetMorale:100,targetReadiness:50};
    assert.equal(sabotageOdds(scenario,'insecta').success,0.45);
    assert.equal(sabotageOdds({...scenario,targetReadiness:70},'insecta').success,0.35);
    assert.equal((await request('/tools/sabotage-sim',scenario)).success,sabotageOdds(scenario,'humanos').success);
    assert.ok((await request('/tools/sabotage-sim',{...scenario,stealth:101})).error);
    const other=()=>db.planet.findUniqueOrThrow({where:{id:'other'}});
    await db.planet.update({where:{id:'me'},data:{agents:'{}',stealth:14,tech:'{"sabRedeBoatos":1,"sabIntrigas":1}',plutonium:150000}});
    await db.planet.update({where:{id:'other'},data:{agents:'{"CE":100000}',alertBonus:0,tech:'{}'}});
    await assert.rejects(executeSabotage('me',target,'intrigas'),/Furtividade/);
    assert.equal((await me()).plutonium,150000);
    await db.planet.update({where:{id:'me'},data:{stealth:100}});
    await executeSabotage('me',target,'intrigas');
    await tick(514);
    await executeSabotage('me',target,'boatos');
    assert.equal((await me()).stealth,80);
    await tick(522);
    // Sem CO contra 100 mil CE. Dois sucessos no mesmo tick renovam o alerta uma vez.
    Math.random=()=>0.01;
    await resolveSabotages(522);
    assert.equal((await other()).morale,85);
    assert.equal((await other()).alertBonus,15);
    await recoverOperations();
    assert.equal((await other()).alertBonus,12);
    assert.equal((await me()).stealth,82);
    await db.planet.update({where:{id:'me'},data:{onVacation:true, morale:45}});
    await recoverOperations();
    await decayAndClampMorale(525);
    assert.equal((await me()).morale,45);
    assert.equal((await me()).stealth,82);
    assert.equal((await other()).morale,84);
    await addMorale('other',-150,'teste',526);
    await decayAndClampMorale(530);
    assert.equal((await other()).morale,1);
    assert.equal(JSON.parse((await other()).moraleHistory).at(-1).delta,1);
    for(let t=535;t<=600;t+=5) await decayAndClampMorale(t);
    assert.equal(JSON.parse((await other()).moraleHistory).length,12);
    const {buildRoid}=await import('../server/src/game/roids.ts');
    await db.planet.update({where:{id:'me'},data:{onVacation:false,metalium:10000000,carbonum:10000000,plutonium:10000000}});
    await buildRoid('me','metalium',4);
    await buildRoid('me','carbonum',4);
    assert.equal((await me()).morale,50);

    // Mesmo sorteio e mesma missão. A prontidão na conclusão muda o resultado.
    await db.user.update({where:{id:'me'},data:{race:'insecta'}});
    for (const alertBonus of [0,15]) {
      await db.planet.update({where:{id:'other'},data:{morale:100,alertBonus:0}});
      await db.planet.update({where:{id:'me'},data:{stealth:75,morale:100}});
      await executeSabotage('me',target,'boatos');
      await db.planet.update({where:{id:'other'},data:{alertBonus}});
      await db.planet.update({where:{id:'me'},data:{stealth:100}});
      const current=await order();
      Math.random=()=>0.72;
      await resolveSabotages(current.resolveTick);
      assert.equal((await other()).morale,alertBonus ? 100 : 95);
      await tick(current.resolveTick);
    }
  } finally {Math.random=random}
  console.log('OK: Forjar Ordem em 5 ticks, cobrança, cancelamentos, recuo e relatórios');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
