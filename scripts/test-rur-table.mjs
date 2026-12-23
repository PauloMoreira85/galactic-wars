// node --import tsx scripts/test-rur-table.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';

const mode=process.argv[2];
if(!mode){
  const compose=readFileSync(new URL('../docker-compose.yml',import.meta.url),'utf8');
  const [main,rur]=compose.split('  app-rur:');
  assert.match(main,/^ +ROUND_TICKS: "1500"/m);
  assert.match(main,/^ +TICK_INTERVAL_SECONDS: "1800"/m);
  assert.match(rur,/^ +ROUND_TICKS: "1200"/m);
  assert.match(rur,/^ +TICK_INTERVAL_SECONDS: "5"/m);
  for(const service of [main,rur]) assert.match(service,/^ +UNIT_TABLE: "2010"/m);
  assert.doesNotMatch(main,/RUR_PREFILL: "true"/);
  assert.match(rur,/RUR_PREFILL: "true"/);
  for(const variant of ['2007','default','beta1','main','rur']){
    execFileSync(process.execPath,['--import','tsx',fileURLToPath(import.meta.url),variant],{
      stdio:'inherit',env:{...process.env,RUR_PREFILL:String(variant==='rur'),
        UNIT_TABLE:variant==='default'?'':variant==='2007'?'2007':'2010',
        ROUND_TICKS:variant==='beta1'?'1525':variant==='rur'?'1200':'1500',
        SHIP_COST_REBALANCE_F:variant==='rur'?'0':'0.5'}
    });
  }
}else{
  const {UNIT_TABLE:units,unitTableYear}=await import('../server/src/game/unitTable.ts');
  const {table2010}=await import('../server/src/game/unitTable2010.ts');
  const {unitByName,unitsOfRace,nativeRoiderName,isUnitUnlocked}=await import('../server/src/game/catalog.ts');
  const {startingPlanet}=await import('../server/src/game/round.ts');
  const {scoreOfUnits,planetScore,nextFleetSlotScore}=await import('../server/src/game/score.ts');
  const {fleetTec,fuelByDistance}=await import('../server/src/game/travel.ts');
  const {orderRefund}=await import('../server/src/game/fleet.ts');
  const {SHIP_CLASS}=await import('../client/src/shipClass.ts');
  assert.equal(unitTableYear,mode==='2007'?2007:2010);
  assert.equal(scoreOfUnits({Hercules:1}),['beta1','2007'].includes(mode)?5400:140);
  const start=startingPlanet();
  assert.equal(planetScore({...start,fleetSlots:5},{})-planetScore(start,{}),mode==='beta1'?0:781000);
  assert.deepEqual(nextFleetSlotScore(start),mode==='beta1'?null:{points:1000,change:900});
  if(mode==='rur') assert.notEqual(start.tech,'{}');
  else {
    assert.equal(start.tech,'{}');
    assert.deepEqual([start.metalium,start.carbonum,start.plutonium],[10000,10000,10000]);
    assert.equal(start.units,'{}');
  }
  assert.equal(new Set(units.map(u=>u.nome)).size,60);
  for(const race of ['humanos','daharan','rakshasa','mech','insecta']){
    assert.equal(unitsOfRace(race).length,12);
    assert.ok(nativeRoiderName(race));
    assert.deepEqual(unitsOfRace(race).filter(u=>isUnitUnlocked(race,u,{})).map(u=>u.nome),[nativeRoiderName(race)]);
  }
  if(unitTableYear===2007){
    // Snapshot da tabela principal anterior à mudança, com o mesmo fator do Compose.
    assert.equal(createHash('sha256').update(JSON.stringify(units)).digest('hex'),
      '84d35e29acc965db70a095f1f8d1be6880e126cc47fc0bcb538664e2264e3922');
    assert.equal(fleetTec({Rainha:1},4),5);
  }else{
    assert.deepEqual(units,table2010);
    for(const u of units){
      assert.equal(SHIP_CLASS[u.nome],u.classe,u.nome);
      assert.equal(fleetTec({[u.nome]:1},4),u.tec,u.nome);
      assert.equal(fleetTec({[u.nome]:1},0),u.tec+4,u.nome);
    }
    assert.equal(isUnitUnlocked('humanos',unitByName('Hercules'),{fundicaoCacas:1}),true);
    assert.equal(isUnitUnlocked('insecta',unitByName('Rainha'),{fundicaoCacas:1}),false);
    assert.equal(isUnitUnlocked('insecta',unitByName('Rainha'),{estaleirosOrbitais:1}),true);
    assert.equal(unitByName('Amon-Rá').qarm,190);
    assert.equal(unitByName('Rainha').fusel,900);
    assert.equal(unitByName('Macha').roider,true);
    assert.equal(unitByName('Besouro').classe,'Fr');
    const vulcano=unitByName('Vulcano');
    assert.equal(vulcano.classe,'De');
    assert.deepEqual(vulcano.alvos,['Cr']);
    assert.deepEqual([vulcano.m,vulcano.c,vulcano.p,vulcano.ticks,vulcano.comb,vulcano.tec],[3200,1300,0,16,41,4]);
    for(const ship of units.filter(u=>u.classe==='De')) assert.equal(ship.ticks,16,ship.nome);
    assert.equal(isUnitUnlocked('humanos',vulcano,{montagemFragatas:1}),false);
    assert.equal(isUnitUnlocked('humanos',vulcano,{fabricaDestroyers:1}),true);
    const {simulateCombat}=await import('../server/src/game/combat.ts');
    // Ares mira Destroyers, Perseu mira Fragatas. A Vulcano continua mirando Cruzadores.
    assert.equal(simulateCombat({Ares:100},{Vulcano:1},1).ticks[0].dAfter,0);
    assert.equal(simulateCombat({Perseu:100},{Vulcano:1},1).ticks[0].dAfter,1);
    assert.equal(simulateCombat({Vulcano:100},{Hermes:1},1).ticks[0].dAfter,0);
    assert.equal(unitByName('Hercules').ticks,4);
    assert.deepEqual(unitByName('Artemis').alvos,['Ca','Co']);
    assert.equal(fleetTec({Rainha:1,Cupim:2},4),4);
    assert.deepEqual(fuelByDistance({Hercules:1}),{0:9,2:13,4:17});
    const ship={kind:'ship',shipClass:'Hercules',quantity:1,startTick:0,completeTick:24};
    assert.deepEqual(orderRefund(ship,12),mode==='rur'
      ? {metalium:15000,carbonum:12000,plutonium:0}
      : {metalium:14250,carbonum:12750,plutonium:0});
    assert.deepEqual(orderRefund({...ship,targetTier:2010,completeTick:4},2),
      {metalium:500,carbonum:200,plutonium:0});
  }
  console.log(mode,'OK');
}
