// node --import tsx scripts/test-fleets.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-fleets-'));
import {launchFixture} from './browser-fixture.mjs';

const source=`
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Frotas } from './src/pages/Frotas';
import { api } from './src/api';
import './src/styles.css';
import './src/light-theme.css';
import './src/theme-tokens.css';
import './src/theme-orbital.css';
import './src/theme-orbital-dashboard.css';
import './src/theme-orbital-galaxy.css';


api.fleets=window.loadFleets;
api.transferFleet=window.moveUnits;
function Test(){
  const [units,setUnits]=React.useState(null);
  const refresh=()=>window.loadBase().then(setUnits);
  React.useEffect(()=>{refresh()},[]);
  const view={units,planet:{coords:'3:1:1',fleetSlots:4,resources:{plutonium:5000,metalium:0,carbonum:0},
    nextFleetSlotCost:{metalium:3125000,carbonum:3125000,plutonium:0},nextFleetSlotScore:{points:625000,change:562500}},
    game:{tickNumber:800},tech:[],queue:[],race:{table:'Humana'}};
  return units && <div className="layout command-ui gw-dash-orbital" style={{display:'block'}}>
    <main className="content sec-frotas" style={{margin:0,width:'100%'}}>
      <Frotas view={view} onChanged={refresh}/>
    </main>
  </div>;
}
document.body.className='gw-orbital-ui';
createRoot(document.querySelector('#root')).render(<Test/>);
`;
let db,fixture;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  copyFileSync(fromRoot('server/prisma/schema.prisma'),schema);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  const {transferUnits,recallPreview}=await import('../server/src/game/galaxy.ts');
  const {fuelByDistance}=await import('../server/src/game/travel.ts');
  const start={Artemis:1400,Perseu:20};
  await db.user.create({data:{id:'u',username:'Teste',email:'u@example.invalid',password:'unused'}});
  await db.planet.create({data:{userId:'u',id:'p',name:'Vega',galaxy:3,system:1,slot:1}});
  async function reset(){
    await db.planet.update({where:{id:'p'},data:{units:JSON.stringify(start)}});
    await db.fleet.deleteMany({where:{ownerPlanetId:'p'}});
    for(const [id,status,units] of [['Atlas','idle',{Artemis:15}],['Luna','idle',{Perseu:7}],
      ['Orion','outbound',{Artemis:51}],['Vega','scheduled',{Perseu:30}]]){
      await db.fleet.create({data:{id,name:id,ownerPlanetId:'p',status,units:JSON.stringify(units),
        originGalaxy:3,originSystem:1,originSlot:1,targetGalaxy:4,targetSystem:1,targetSlot:2,
        departTick:status==='outbound'?798:800,arriveTick:810}});
    }
  }
  const base=async()=>JSON.parse((await db.planet.findUniqueOrThrow({where:{id:'p'}})).units);
  const list=async()=>db.fleet.findMany({where:{ownerPlanetId:'p'},orderBy:{name:'asc'}});
  const move=(from,to,units)=>transferUnits('p',from,to,units);
  async function verify(expected){
    assert.deepEqual(await base(),expected);
    const total={...expected};
    for(const f of await list()){
      const units=JSON.parse(f.units);
      if(f.id==='Orion')assert.deepEqual(units,{Artemis:51});
      if(f.id==='Vega')assert.deepEqual(units,{Perseu:30});
      for(const [key,value] of Object.entries(units))total[key]=(total[key]??0)+value;
    }
    assert.deepEqual(total,{Artemis:1466,Perseu:57});
  }
  await reset();
  await assert.rejects(move('base','Atlas',{Artemis:10,Perseu:21}),/insuficientes/);
  await assert.rejects(move('Luna','Luna',{Perseu:1}),/iguais/);
  for(const id of ['Orion','Vega']){
    await assert.rejects(move(id,'base',{Artemis:1}),/paradas/);
    await assert.rejects(move('base',id,{Artemis:1}),/paradas/);
  }
  await verify(start);
  const concurrent=await Promise.allSettled(['Atlas','Luna'].map(id=>move('base',id,{Perseu:20})));
  assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1);
  await verify({Artemis:1400});
  console.log('OK: insufficient units, unavailable fleets and concurrent transfers');

  fixture=await launchFixture(source);
  for(const [width,height] of [[1366,768],[390,844],[844,390]]){
    await reset();
    const {context,page,errors}=await fixture.open(width,height);
    const moves=[];
    let failLuna=false;
    await page.exposeFunction('moveUnits',async(from,to,units)=>{
      moves.push([from,to,units]);
      if(failLuna && from==='Luna')throw new Error('Falha simulada');
      return move(from,to,units);
    });
    await page.exposeFunction('loadBase',async()=>{
      const counts=await base();
      return Object.keys(start).map(name=>({name,count:counts[name]??0,race:'Humana',classe:'Ca',classeLabel:'Caça',alvos:[]}));
    });
    await page.exposeFunction('loadFleets',async()=>({fleets:(await list()).map(f=>{
      const units=JSON.parse(f.units), costs=fuelByDistance(units);
      return {id:f.id,name:f.name,status:f.status,idle:f.status==='idle',scheduled:f.status==='scheduled',
        origin:'3:1:1',target:'4:1:2',mission:'transport',launchIn:2,ticksRemaining:10,
        canRecall:f.status!=='idle',recall:recallPreview(f,800,0),
        units,totalShips:Object.values(units).reduce((n,v)=>n+v,0),travel:{galaxia:6,setor:8,universo:10,costs,fuel:costs[4]},
        captured:{metalium:0,carbonum:0,plutonium:0}};
    })}));
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    const waitTotal=async value=>{
      await page.waitForFunction(v=>document.querySelector('[aria-label="Total na base"]')?.textContent===v,value);
      const total=page.locator('[aria-label="Total na base"]:visible, .fleet-totals .fleet-base-col strong:visible');
      assert.equal(await total.first().innerText(),value);
      assert.equal(await page.locator('.fleet-reserve header strong').innerText(),value+' naves');
    };
    await page.goto('http://localhost/fleets');
    await click('Lado a lado');
    await waitTotal('1.420');
    assert.match(await page.locator('#fg-criar').innerText(),/Vaga \+625\.000 pts · Estoque −62\.500 pts · Saldo \+562\.500 pts/);
    for(const [label,expected] of [['↩ recuar',/tick #802 .*Sem reembolso/],['✖ cancelar',/Retorno imediato.*Reembolso de [\d.]+ Plutonium/]]){
      let message='';
      page.once('dialog',async dialog=>{message=dialog.message();await dialog.dismiss();});
      await click(label);
      assert.match(message,expected);
    }
    const compact=await page.locator('.fleet-comparison').isVisible();
    if(compact){
      await click('« Mover naves »');
      await click('Mover Artemis da base para Atlas');
    }else{
      await page.locator('.fleet-grid tr').filter({hasText:'Artemis'}).locator('button[title*="da Base → esta frota"]').first().click();
    }
    await waitTotal('20');
    await verify({Perseu:20});
    const form=page.locator('#fg-transferir');
    await form.locator('select').first().selectOption('Atlas');
    await form.locator('select').last().selectOption('Luna');
    await form.locator('input[type=number]').first().fill('100');
    await form.getByRole('button',{name:/transferir$/i}).click();
    await page.locator(compact?'.fleet-sum td':'.fleet-totals td').filter({hasText:/107/}).first().waitFor();
    assert.deepEqual(moves.at(-1),['Atlas','Luna',{Artemis:100}]);
    await verify({Perseu:20});
    const unload='Voltar tudo para a base';
    page.once('dialog',dialog=>dialog.dismiss());
    await click(unload);
    assert.equal(moves.length,2);
    failLuna=width===390;
    page.once('dialog',dialog=>dialog.accept());
    await click(unload);
    if(failLuna){
      await waitTotal('1.335');
      await page.getByText(/sem confirmação.*Luna/).waitFor();
      await verify({Artemis:1315,Perseu:20});
      failLuna=false;
      page.once('dialog',dialog=>dialog.accept());
      await click(unload);
    }
    await waitTotal('1.442');
    assert.deepEqual(moves.slice(2).map(m=>m[0]),width===390?['Atlas','Luna','Luna']:['Atlas','Luna']);
    await verify({Artemis:1415,Perseu:27});
    assert.equal(await page.getByRole('button',{name:unload}).isDisabled(),true);
    await click('Uma por vez');
    await page.locator('.fleet-base-col strong').first().waitFor();
    assert.equal(await page.locator('.fleet-base-col strong').first().innerText(),'1.442');
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(width,height,'OK');
  }
} finally {
  await fixture?.close();
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
