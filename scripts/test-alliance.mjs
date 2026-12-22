// node scripts/test-alliance.mjs
import assert from 'node:assert/strict';
import { launchFixture } from './browser-fixture.mjs';

const source=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {api,REFRESH_MS} from './src/api';
import {Aliancas} from './src/pages/Aliancas';
import {Ferramentas} from './src/pages/Ferramentas';
import './src/styles.css';
import './src/light-theme.css';
import './src/theme-tokens.css';
import './src/theme-orbital.css';
import './src/theme-orbital-dashboard.css';
import './src/theme-orbital-galaxy.css';
window.role=location.search.slice(1);
window.refresh=REFRESH_MS;
window.calls=0;
const intel=['Vega','Orion'].map((targetName,i)=>({
  id:String(i),agent:'M',targetName,targetCoords:'4:2:'+(i+1),tick:100+i,
  spyHash:'TEST000'+i,sharedBy:'Luna',at:'2026-01-01T12:00:00Z'
}));
Object.assign(api,{
  alliance:async()=>{
    if(window.role!=='solo')return {inAlliance:true,id:'gw',name:'Grupo GW',tag:'GW',myRole:window.role,maxMembers:5,
      members:Array.from({length:window.size??0},(_,i)=>({planetId:'m'+i,name:'Planeta '+i,commander:'Piloto '+i,coords:'1:1:'+(i+1),role:i?'recruta':'lider'})),
      canInvite:['lider','alto_comando'].includes(window.role),pending:window.applicants??[]};
    if(window.holdRefresh)await new Promise(resolve=>{window.releaseRefresh=resolve});
    return {inAlliance:false,maxMembers:5,myRequests:[
      {requestId:'r1',allianceId:'a',name:'Grupo Alfa',tag:'GA'},
      {requestId:'r2',allianceId:'b',name:'Grupo Beta',tag:'GB'},
    ]};
  },
  allianceFleets:async()=>{
    window.calls++;
    return {attacks:[{target:'3:1:2',ships:35,ticksLeft:1,attacker:'Atlas',attackerCoords:'4:3:2'}],
      memberFleets:[],traffic:[]};
  },
  spyReports:async()=>({reports:[]}),
  allianceIntel:async()=>({intel}),
  spyLookup:async hash=>{
    const report=intel.find(r=>r.spyHash===hash);
    if(!report)throw Error('Unexpected scan');
    return {...report,intel:{race:'Humana',ships:[{name:'Artemis',count:report.id==='0'?12:347}]}};
  },
  markSeen:async what=>{if(what==='alliance')window.visits=(window.visits??0)+1},
  ranking:async()=>({ranking:[],tick:101}),
  toolUnits:async()=>({units:[{name:'Artemis',race:'Humana',classe:'Caça',alvos:[]}]}),
});
document.body.className='gw-orbital-ui';
createRoot(document.querySelector('#root')).render(
  location.pathname==='/ferramentas'?<Ferramentas onClose={()=>{}}/>:
  <div className="layout gw-dash-orbital command-ui" style={{display:'block'}}>
    <main className="content sec-aliancas" style={{margin:0,width:'100%'}}><Aliancas myPlanetId="p1"/></main>
  </div>);
`;

async function checkReport(context,page){
  await page.getByRole('button',{name:'Scans',exact:true}).click();
  const row=page.locator('.alliance-scans article').filter({hasText:'Orion'});
  await row.getByRole('button',{name:'Ver',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('347',{exact:true}).first().waitFor();
  assert.match(await dialog.innerText(),/Orion · 4:2:2 · Tick #101/);
  assert.match(await dialog.innerText(),/Artemis/);
  await dialog.getByRole('button',{name:'Fechar',exact:true}).click();
  const [calc]=await Promise.all([context.waitForEvent('page'),row.getByRole('button',{name:'Calculadora',exact:true}).click()]);
  await calc.waitForFunction(()=>document.querySelector('[aria-label="Defesa Artemis"]')?.value==='347');
  assert.equal(await calc.getByLabel('Ataque Artemis',{exact:true}).inputValue(),'');
  assert.equal(await calc.evaluate(()=>location.hash),'');
  await calc.close();
}

const fixture=await launchFixture(source);
try {
  for(const [width,height] of [[1366,768],[390,844]]){
    const {context,page,errors}=await fixture.open(width,height);
    await page.clock.install();
    await page.goto('http://localhost/?solo');
    let selection;
    await page.route('**/api/game/alliance/request/cancel',route=>{
      selection=route.request().postDataJSON();
      return route.fulfill({json:{inAlliance:false,myRequests:[
        {requestId:'r1',allianceId:'a',name:'Grupo Alfa',tag:'GA'},
      ]}});
    });
    const cancel=tag=>page.getByRole('button',{name:'Cancelar pedido para '+tag});
    await cancel('GB').waitFor();
    assert(await page.getByText(/até 5 planetas, incluindo o seu/).isVisible());
    await page.evaluate(()=>window.holdRefresh=true);
    await page.clock.fastForward(await page.evaluate(()=>window.refresh+50));
    await cancel('GB').click();
    await cancel('GB').waitFor({state:'detached'});
    assert.deepEqual(selection,{requestId:'r2'});
    await page.evaluate(()=>window.releaseRefresh());
    await page.clock.fastForward(100);
    assert.equal(await cancel('GB').count(),0);
    assert(await cancel('GA').isVisible());
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('Cancelamento individual OK',width);
  }
  for(const role of ['lider','alto_comando','dc','ac','scanner','porta_voz','recruta']){
    const mobile=['alto_comando','dc','recruta'].includes(role);
    const {context,page,errors}=await fixture.open(mobile?390:1366,mobile?844:768);
    await page.clock.install();
    await page.goto('http://localhost/?'+role);
    await page.locator('.alliance-nav').waitFor();
    if(['lider','alto_comando'].includes(role)){
      await page.evaluate(()=>{
        window.size=5;
        window.applicants=[{planetId:'p2',name:'Solar',commander:'Lua'}];
      });
      await page.getByRole('button',{name:'Pedidos (0)'}).click();
      await page.getByRole('button',{name:'Pedidos (1)'}).waitFor();
      assert(await page.getByText('Lua',{exact:true}).isVisible());
      await page.getByText(/5\/5 membros/).waitFor();
      const accept=page.getByRole('button',{name:'aceitar',exact:true});
      assert(await accept.isDisabled());
      assert(await page.getByRole('button',{name:'recusar',exact:true}).isEnabled());
      await page.evaluate(()=>window.size=4);
      await page.clock.fastForward(await page.evaluate(()=>window.refresh+50));
      await page.getByText(/4\/5 membros/).waitFor();
      assert(await accept.isEnabled());
    }
    const movement=page.getByRole('button',{name:'Movimentação',exact:true});
    if(['lider','alto_comando','dc','ac'].includes(role)){
      await page.locator('.alliance-alert').waitFor();
      await movement.click();
      await page.locator('.alliance-threats summary').click();
      await page.getByText(/Atlas/).waitFor();
      await page.evaluate(()=>window.role='recruta');
      await page.clock.fastForward(await page.evaluate(()=>window.refresh+50));
      await movement.waitFor({state:'detached'});
      assert.equal(await page.locator('.movement-panel,.alliance-alert').count(),0);
    }else{
      await page.clock.fastForward(await page.evaluate(()=>window.refresh+50));
      assert.equal(await movement.count(),0);
      assert.equal(await page.evaluate(()=>window.calls),0);
    }
    if(role==='scanner'||role==='recruta')await checkReport(context,page);
    assert.equal(await page.evaluate(()=>window.visits),1);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(role,'OK');
  }
} finally {await fixture.close();}
