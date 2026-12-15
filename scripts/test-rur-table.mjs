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
  assert.ok(!main.includes('RUR_UNIT_TABLE'));
  assert.match(rur,/RUR_UNIT_TABLE: "2010"/);
  for(const variant of ['main','main-guard','rur']){
    execFileSync(process.execPath,['--import','tsx',fileURLToPath(import.meta.url),variant],{
      stdio:'inherit',env:{...process.env,RUR_PREFILL:String(variant==='rur'),
        RUR_UNIT_TABLE:variant==='main'?'':'2010',SHIP_COST_REBALANCE_F:variant==='rur'?'0':'0.5'}
    });
  }
}else{
  const {UNIT_TABLE:units,useRur2010}=await import('../server/src/game/unitTable.ts');
  const {unitByName,unitsOfRace,nativeRoiderName}=await import('../server/src/game/catalog.ts');
  const {fleetTec,fuelByDistance}=await import('../server/src/game/travel.ts');
  const {orderRefund}=await import('../server/src/game/fleet.ts');
  globalThis.window={location:{hostname:mode==='rur'?'rur.galacticwar.com.br':'galacticwar.com.br'}};
  const {SHIP_CLASS}=await import('../client/src/shipClass.ts');
  assert.equal(useRur2010,mode==='rur');
  assert.equal(new Set(units.map(u=>u.nome)).size,60);
  for(const race of ['humanos','daharan','rakshasa','mech','insecta']){
    assert.equal(unitsOfRace(race).length,12);
    assert.ok(nativeRoiderName(race));
  }
  for(const u of units){
    assert.equal(SHIP_CLASS[u.nome],u.classe,u.nome);
    if(useRur2010)assert.equal(fleetTec({[u.nome]:1},4),u.tec,u.nome);
  }
  if(!useRur2010){
    // Snapshot da tabela principal anterior à mudança, com o mesmo fator do Compose.
    assert.equal(createHash('sha256').update(JSON.stringify(units)).digest('hex'),
      '84d35e29acc965db70a095f1f8d1be6880e126cc47fc0bcb538664e2264e3922');
    assert.equal(fleetTec({Rainha:1},4),5);
  }else{
    assert.equal(unitByName('Amon-Rá').qarm,190);
    assert.equal(unitByName('Rainha').fusel,900);
    assert.equal(unitByName('Macha').roider,true);
    assert.equal(unitByName('Besouro').classe,'Fr');
    assert.equal(unitByName('Hercules').ticks,4);
    assert.deepEqual(unitByName('Artemis').alvos,['Ca','Co']);
    assert.equal(fleetTec({Rainha:1,Cupim:2},4),4);
    assert.deepEqual(fuelByDistance({Hercules:1}),{0:9,2:13,4:17});
    const ship={kind:'ship',shipClass:'Hercules',quantity:1,startTick:0,completeTick:24};
    assert.equal(orderRefund(ship,12).metalium,15000);
    assert.equal(orderRefund({...ship,targetTier:2010,completeTick:4},2).metalium,500);
  }
  console.log(mode,'OK');
}
