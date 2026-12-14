// node --import tsx scripts/test-travel.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-travel-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  // Start with the pre-migration Fleet shape, then exercise the production SQL.
  writeFileSync(schema,readFileSync(fromRoot('server/prisma/schema.prisma'),'utf8').replace(/  fuelPaid Int\?/,''));
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  await db.$executeRawUnsafe(readFileSync(fromRoot('server/prisma/migrations/20261214210000_fleet_fuel_paid/migration.sql'),'utf8'));
  const {dispatchFleet,launchScheduledFleets}=await import('../server/src/game/galaxy.ts');
  const {recallFleet}=await import('../server/src/game/combat.ts');
  const {fuelByDistance,travelTime}=await import('../server/src/game/travel.ts');
  const {galaxyId}=await import('../server/src/game/geo.ts');
  const tick=500;
  await db.gameState.create({data:{id:1,tickNumber:tick}});
  await db.user.create({data:{id:'u',username:'Teste',email:'u@example.invalid',password:'unused'}});
  await db.planet.create({data:{userId:'u',id:'p',name:'Vega',galaxy:3,system:1,slot:1,plutonium:1000}});
  const units={Artemis:3};
  assert.deepEqual(fuelByDistance(units),{0:15,2:23,4:30});
  await db.fleet.create({data:{id:'f',ownerPlanetId:'p',originGalaxy:3,originSystem:1,originSlot:1,
    targetGalaxy:3,targetSystem:2,targetSlot:2,departTick:502,arriveTick:510,status:'scheduled',units:JSON.stringify(units)}});
  const balance=async()=>(await db.planet.findUniqueOrThrow({where:{id:'p'}})).plutonium;
  const fleet=async()=>db.fleet.findUniqueOrThrow({where:{id:'f'}});
  const send=(galaxy,system,delay=0)=>dispatchFleet('p','f',{galaxy,system,slot:2},'transport',3,false,delay);
  await recallFleet('f','p',tick);
  assert.equal(await balance(),1030,'legacy scheduled fleet paid full price');
  const initial=await balance();
  for(const [sector,parallel,cost,extra] of [[3,1,15,0],[3,2,23,2],[4,1,30,4],[4,2,30,4]]){
    assert.equal(travelTime(galaxyId(3,1),galaxyId(sector,parallel),{...units,Perseu:1},4),3+extra);
    for(const delay of [0,2]){
      await send(sector,parallel,delay);
      const f=await fleet();
      assert.equal(f.fuelPaid,cost);
      assert.equal(f.arriveTick,tick+delay+6+extra);
      assert.equal(await balance(),initial-cost);
      await recallFleet('f','p',tick);
      assert.equal(await balance(),initial);
      assert.equal((await fleet()).status,'idle');
    }
    console.log('3:1:1 -> '+sector+':'+parallel+':2 OK',cost,'P',6+extra,'ticks');
  }
  await send(3,2,2);
  await db.planetEffect.create({data:{planetId:'p',kind:'fleetlock',expiresTick:510}});
  await launchScheduledFleets(502);
  assert.equal(await balance(),initial);
  assert.equal((await fleet()).status,'idle');
  await db.planetEffect.deleteMany({where:{planetId:'p'}});
  await db.planet.update({where:{id:'p'},data:{plutonium:22}});
  await assert.rejects(send(3,2),/insuficiente/);
  assert.equal(await balance(),22);
  assert.equal((await fleet()).status,'idle');
  await send(3,1,2);
  await launchScheduledFleets(502);
  assert.equal(await balance(),7);
  await recallFleet('f','p',503);
  assert.equal(await balance(),7);
  console.log('OK: migration, refunds, balance and scheduling');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
