// Run from the repository root with node scripts/test-galaxy.mjs (Playwright + Chromium).
// No game account, API server or database. All browser requests are intercepted.
import assert from 'node:assert/strict';
import { launchFixture } from './browser-fixture.mjs';

const source = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { DisplayContext, DisplayPanel, useDisplaySettings } from './src/pages/DisplaySettings';
import './src/pages/classic.css';
import './src/pages/preferencias.css';
import { Galaxy } from './src/pages/Galaxy';
import { CargoCG } from './src/pages/Governo';
import { Frotas } from './src/pages/Frotas';
import { api } from './src/api';
import './src/styles.css';
import './src/light-theme.css';
import './src/theme-tokens.css';
import './src/theme-orbital.css';
import './src/theme-orbital-dashboard.css';
import './src/theme-orbital-galaxy.css';

const view = {planet:{coords:'3:1:1',score:5000,resources:{plutonium:30000}},
  game:{tickNumber:500},tech:[],queue:[],race:{table:'Humana'},units:[]};
view.planet.fleetSlots=1;
const galaxies = [[3,1],[4,2]].map(([setor,paralelo])=>({
  setor, paralelo, coord:setor+':'+paralelo, planets:2, name:'Sistema '+setor,
  distanceTicks:setor===3?0:4
}));
window.sent = [];
const standings={attackLimit:{minimum:2500,percent:50},ranking:[
  {coords:'3:1:1',you:true,inRange:false,attackBlock:'Seu planeta'},
  {coords:'3:1:2',inRange:false,attackBlock:'Mesmo sistema'},
  {coords:'4:2:1',inRange:false,attackBlock:'Pacto de não agressão'},
  {coords:'4:2:2',inRange:true,attackBlock:null},
]};
window.mapRequests=0;
const gov={iAmCG:true,galaxyCoord:'3:1',cgId:'cg',members:[{id:'cg',commander:'Luna'}],
  fund:{metalium:0,carbonum:0,plutonium:0},flag:localStorage.getItem('test-flag')};
let first = true;
Object.assign(api,{
  gov:async()=>gov,
  govFlag:async flag=>{
    localStorage.setItem('test-flag',flag);
    return {...gov,flag};
  },
  markSeen:async()=>{}, privateView:async()=>({invites:[]}), spyReports:async()=>({reports:[]}),
  trafficAt:async()=>({fleets:[]}),
  fleets:async()=>({fleets:[...(location.pathname==='/fleets'?[]:[{
    id:'f2',name:'Aurora',idle:false,units:{Artemis:5},totalShips:5,
    status:'outbound',origin:'3:1:1',target:'4:2:2',mission:'defense',travelTicks:7,ticksRemaining:2
  }]),{id:'f1',name:'Atlas',idle:true,units:{Artemis:12},totalShips:12,
    captured:{metalium:0,carbonum:0,plutonium:0},travel:{galaxia:3,setor:5,universo:7,fuel:10,costs:{0:10,2:15,4:20}}}]}),
  universe:async()=>{
    window.mapRequests++;
    if(first && location.search){first=false; throw new Error('Offline');}
    return {galaxies};
  },
  galaxy:async(galaxy,system)=>({galaxy,system,sectors:7,autonomous:galaxy===6 && system===1,
    privateSystem:galaxy===7 && system===3,reservedFor:galaxy===7 && system===1?'ia':galaxy===7 && system===4?'private':undefined,
    name:'Sistema '+galaxy,flag:gov.flag,slots:
    ['Vega','Orion'].map((name,i)=>({name,slot:i+1,occupied:true,commander:'Luna',score:5000,skin:'terra'}))}),
  travel:async(g,s,slot)=>{
    if(window.failTravel){window.failTravel=false;throw new Error('Offline');}
    if(slot===1) await new Promise(done=>window.releaseTravel=done);
    return {penalty:slot===1?2:4};
  },
  dispatchFleet:async(id,payload)=>window.sent.push({id,...payload})
});
document.body.className='gw-orbital-ui';
function Fixture(){
  const display=useDisplaySettings();
  return <DisplayContext.Provider value={display}>
  {location.search==='?flag' ? <CargoCG/> : location.search==='?appearance' ?
    <div className="command-ui"><main className="content"><div className="pref-center"><DisplayPanel {...display}/></div></main></div> :
  <div className="layout command-ui gw-dash-orbital" style={{display:'block'}}>
    <main className="content sec-galaxia" style={{margin:0,width:'100%'}}>
      {location.pathname==='/fleets' ? <Frotas view={view} standings={standings} onChanged={()=>{}}/> : <Galaxy view={view} standings={standings} gotoCoords={new URLSearchParams(location.search).get("goto") || undefined} onChanged={()=>{}}/>}
    </main>
  </div>}
  </DisplayContext.Provider>
}
createRoot(document.querySelector('#root')).render(<Fixture/>);
`;
// Sample the rendered canvas itself, so surrounding labels can't mask a blank map.
async function checkScene(page,light){
  const selector=light?'.software-map canvas':'.g3d-wrap canvas[data-engine]';
  await page.locator(selector).first().waitFor();
  await page.waitForFunction(sel=>{
    const canvas=document.querySelector(sel);
    if(!canvas || canvas.width<100 || canvas.height<100)return false;
    const sample=document.createElement('canvas');
    sample.width=128; sample.height=80;
    const ctx=sample.getContext('2d');
    ctx.drawImage(canvas,0,0,128,80);
    const pixels=ctx.getImageData(0,0,128,80).data;
    let min=255,max=0;
    for(let i=0;i<pixels.length;i+=4){
      const value=Math.max(pixels[i],pixels[i+1],pixels[i+2]);
      min=Math.min(min,value); max=Math.max(max,value);
    }
    return max-min>40;
  },selector,{polling:'raf',timeout:10000});
}
async function run(browser,width,height,light){
  const {page,errors,context}=await browser.open(width,height);
  await page.addInitScript(noWebGL=>{
    window.glAttempts=0;
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(!type.includes('webgl'))return get.call(this,type,...args);
      window.glAttempts++;
      if(noWebGL)return null;
      // Keep the last WebGL frame readable after compositing in the test only.
      return get.call(this,type,{...args[0],preserveDrawingBuffer:true});
    };
  },light);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('http://localhost/'+(light?'?retry':''));
  if(light)await click('Tentar novamente');
  await checkScene(page,light);
  await page.locator('.mission-panel option[value="f2"]').waitFor({state:'attached'});
  if(!light){
    const canvas=page.locator('.g3d-wrap canvas[data-engine]').first();
    await canvas.dispatchEvent('webglcontextlost',{bubbles:false,cancelable:true});
    await checkScene(page,true);
  }
  await page.reload();
  if(light)await click('Tentar novamente');
  await checkScene(page,true);
  assert.equal(await page.evaluate(()=>window.glAttempts),0,'no GPU initialization after reload');
  await page.locator('.software-map select[aria-label="Traçar rota"]').selectOption('4:2');
  await page.locator('.u3d-sys-card button').last().click();
  await page.locator('.g3d-picker button').first().waitFor();
  await checkScene(page,true);
  assert.equal(await page.evaluate(()=>window.glAttempts),0,'system inherits light mode');
  if(!light){
    await click('Tentar WebGL');
    await checkScene(page,false);
    assert.ok(await page.evaluate(()=>window.glAttempts)>0);
  }
  assert.equal(await page.getByLabel('Setor',{exact:true}).inputValue(),'4');
  assert.equal(await page.getByLabel('Paralelo',{exact:true}).inputValue(),'2');
  await page.locator('.g3d-picker button').nth(1).click();
  await click('Preparar frota');
  await page.getByText('Enviar frota → 4:2:2 (Orion)').waitFor();
  assert.equal(await page.evaluate(()=>window.sent.length),0,'preparing from the map does not issue orders');
  await click('cancelar');
  await click('Voltar ao sistema');
  await click('Sistema');
  const targets=page.locator('.stellar-actions').getByRole('button',{name:'Frota',exact:true});
  assert.match(await page.locator('.stellar-roster .attack-limit').innerText(),/2\.500 pts/);
  assert.deepEqual(await page.locator('.stellar-range').allTextContents(),['Pacto de não agressão','No alcance']);
  await targets.nth(0).click();
  await page.waitForFunction(()=>!!window.releaseTravel);
  await page.getByText(/TEC pendente/).waitFor();
  await page.evaluate(()=>window.failTravel=true);
  await targets.nth(1).click();
  await page.getByText(/TEC indisponível/).waitFor();
  await click('Tentar novamente');
  await page.getByText(/chega em 7t/).waitFor();
  await page.evaluate(async()=>{
    window.releaseTravel();
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });
  assert.match(await page.locator('.roid-row').innerText(),/chega em 7t.*20 plutonium/);
  await page.locator('.roid-row button').click();
  const sent=await page.evaluate(()=>window.sent);
  assert.equal(sent.length,1);
  assert.deepEqual([sent[0].id,sent[0].galaxy,sent[0].system,sent[0].slot],['f1',4,2,2]);
  await page.evaluate(()=>window.releaseTravel=null);
  await targets.first().click();
  await page.waitForFunction(()=>!!window.releaseTravel);
  await page.evaluate(()=>window.releaseTravel());
  await page.getByText(/chega em 5t/).waitFor();
  assert.ok(await page.locator('.roid-row button').isDisabled());
  await page.locator('select[title^="Falso"]').selectOption('transport');
  assert.ok(await page.locator('.roid-row button').isEnabled());
  // Separate entry point used by the alliance board. The preset must be consumed once.
  await page.evaluate(()=>localStorage.setItem('gw_fleet_target',JSON.stringify({coord:'4:2:2',at:Date.now()})));
  await page.goto('http://localhost/fleets');
  const slot = page.locator('#fg-enviar input[title="Slot"]');
  await slot.waitFor();
  for(const [title,value] of [['Setor','4'],['Paralelo','2'],['Slot','2']]){
    assert.equal(await page.locator('#fg-enviar input[title="'+title+'"]').inputValue(),value);
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('gw_fleet_target')),null);
  await page.locator('#fg-enviar select').filter({has:page.locator('option[value="f1"]')}).selectOption('f1');
  const send=page.locator('#fg-enviar').getByRole('button',{name:/enviar$/i});
  assert.ok(await send.isEnabled());
  await slot.fill('1');
  assert.match(await page.locator('#fg-enviar .attack-limit').innerText(),/Pacto de não agressão/);
  assert.ok(await send.isDisabled());
  const mission=page.locator('#fg-enviar select[title^="Falso"]');
  await mission.selectOption('attack_fake');
  assert.ok(await send.isDisabled());
  await mission.selectOption('transport');
  assert.ok(await send.isEnabled());
  await mission.selectOption('attack');
  await slot.fill('3');
  assert.match(await page.locator('#fg-enviar .attack-limit').innerText(),/Sem planeta/);
  assert.ok(await send.isDisabled());
  const preview=page.locator('#fg-enviar .cost').filter({hasText:'plutonium'});
  for(const [sector,parallel,tec,fuel] of [[4,2,7,20],[4,1,5,15],[3,2,5,15],[3,1,3,10]]){
    await page.locator('#fg-enviar input[title="Setor"]').fill(String(sector));
    await page.locator('#fg-enviar input[title="Paralelo"]').fill(String(parallel));
    await slot.fill(sector===4?'1':'2');
    const text=await preview.innerText();
    if(sector===4 && parallel===1)assert.match(text,/mesmo paralelo/);
    assert.ok(text.includes('viagem '+tec+'t') && text.includes(fuel+' plutonium'),text);
  }
  await page.reload();
  await slot.waitFor();
  assert.equal(await slot.inputValue(),'');
  await page.goto('http://localhost/?appearance');
  const selected=async name=>assert.equal(await page.getByRole('button',{name,exact:true}).getAttribute('aria-pressed'),'true');
  await selected('Moderno');
  await selected(light?'Modo leve':'WebGL');
  await selected('Mapa da galáxia');
  await click('Lista do sistema');
  await page.reload();
  await selected('Lista do sistema');
  await selected('Moderno');
  await page.goto('http://localhost/');
  await page.locator('.stellar-world').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>[window.glAttempts,window.mapRequests]),[0,0]);
  assert.equal(await page.locator("canvas").count(),0);
  await page.goto('http://localhost/?appearance');
  await selected(light?'Modo leve':'WebGL');
  await click('Modo leve');
  await click('Claro');
  await click('Coral');
  await click('Clássico');
  await page.reload();
  await selected('Clássico');
  await selected('Modo leve');
  await selected('Claro');
  await selected('Coral');
  await page.goto('http://localhost/');
  await page.locator('.stellar-world').first().waitFor();
  assert.equal(await page.locator('.stellar-world img,canvas').count(),0);
  await click('Galáxia 3D');
  await checkScene(page,true);
  assert.equal(await page.evaluate(()=>window.glAttempts),0);
  await page.goto('http://localhost/?appearance');
  await click('Moderno');
  await page.reload();
  await selected('Moderno');
  await selected('Coral');
  await selected('Lista do sistema');
  await click('Mapa da galáxia');
  await page.goto('http://localhost/');
  await checkScene(page,true);
  assert.equal(await page.evaluate(()=>window.glAttempts),0);
  assert.deepEqual(errors,[]);
  console.log(width,height,light?'sem WebGL':'WebGL','OK');
  await context.close();
}
async function flagUpload(browser){
  const {page,context,errors}=await browser.open(390,844);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  // GIF89a with two single-pixel frames, black and white.
  const gif=Buffer.from('47494638396101000100800000000000ffffff'+
    '21f904000a0000002c0000000001000100000202440100'+
    '21f904000a0000002c00000000010001000002024c01003b','hex');
  const original='data:image/gif;base64,'+gif.toString('base64');
  await page.goto('http://localhost/?flag');
  await page.getByText('Nome e bandeira do sistema').click();
  const input=page.locator('input[type=file]');
  const preview=page.getByAltText('Prévia da nova bandeira');
  const upload=buffer=>input.setInputFiles({name:'bandeira.gif',mimeType:'image/gif',buffer});
  await upload(Buffer.concat([gif,Buffer.alloc(43*1024)]));
  await page.getByRole('alert').filter({hasText:/ultrapassa 43 KB/}).waitFor();
  assert.equal(await preview.count(),0);
  const png=await page.evaluate(()=>document.createElement('canvas').toDataURL());
  await input.setInputFiles({name:'foto.png',mimeType:'image/png',buffer:Buffer.from(png.split(',')[1],'base64')});
  assert.match(await preview.getAttribute('src'),/^data:image\/(webp|jpeg);base64,/);
  await click('Descartar');
  await upload(gif);
  assert.equal(await preview.getAttribute('src'),original);
  await click('Salvar bandeira');
  assert.equal(await page.getByAltText('Bandeira atual').getAttribute('src'),original);
  for(const mode of ['Moderno','Clássico','Compacto']){
    await page.goto('http://localhost/?appearance');
    await click(mode);
    await page.goto('http://localhost/?goto=3:1:1');
    const flag=page.getByAltText('Bandeira do Sistema');
    await flag.waitFor();
    assert.equal(await flag.getAttribute('src'),original);
    assert.ok(await flag.evaluate(async img=>{await img.decode();return img.naturalWidth===1;}));
    assert.equal(await page.locator('.stellar-world img').count(),mode==='Moderno'?2:0);
  }
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('OK bandeira animada · prévia, envio, limite e os três layouts');
}
async function rurMenu(browser,width,height){
  const {page,context,errors}=await browser.open(width,height);
  await page.addInitScript(()=>{
    window.glAttempts=0;
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(type.includes("webgl")){window.glAttempts++;return null;}
      return get.call(this,type,...args);
    };
  });
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  await page.goto("http://rur.localhost/?appearance");
  await page.getByText(/No RUR a lista abre primeiro/).waitFor();
  assert.equal(await page.getByRole("button",{name:"Mapa da galáxia"}).count(),0);
  for(const suffix of ["","?goto=4:2:2","?goto=3:1:1%23123"]){
    await page.goto("http://rur.localhost/"+suffix);
    await page.locator(".stellar-world").first().waitFor();
    assert.equal(await page.getByRole("button",{name:"Sistema",exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await page.locator("canvas").count(),0);
    assert.deepEqual(await page.evaluate(()=>[window.glAttempts,window.mapRequests]),[0,0]);
    if(suffix.includes("4:2"))assert.match(await page.locator(".stellar-summary").innerText(),/Sistema 4/i);
  }
  await click("Sistema 3D");
  await checkScene(page,true);
  await click("Sistema");
  await page.locator(".stellar-world").first().waitFor();
  assert.equal(await page.locator("canvas").count(),0);
  await page.goto("http://rur.localhost/");
  await page.locator(".stellar-world").first().waitFor();
  assert.deepEqual(await page.evaluate(()=>[window.glAttempts,window.mapRequests]),[0,0]);
  await click("Galáxia 3D");
  await checkScene(page,true);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log("RUR",width,"lista sem WebGL e mapas sob demanda OK");
}
async function expandedMap(browser,width) {
  const {context,page,errors}=await browser.open(width,850);
  await page.goto("http://localhost/?goto=6:1:1");
  const summary=page.locator(".stellar-summary");
  await summary.getByText(/Sistema de IA/).waitFor();
  assert.doesNotMatch(await summary.innerText(),/Privado por convite/);
  await page.getByRole("button",{name:"Próximo setor"}).click();
  await page.getByText(/Aguardando ativação/).waitFor();
  assert.ok(await page.getByRole("button",{name:"Próximo setor"}).isDisabled());
  assert.equal(await page.locator(".stellar-vacant").count(),0);
  await page.getByLabel("Paralelo",{exact:true}).fill("3");
  await summary.getByText(/Privado por convite/).waitFor();
  await page.getByRole("button",{name:"Próximo paralelo"}).click();
  await page.getByText(/Espaço para um sistema privado/).waitFor();
  assert.equal(await page.locator(".stellar-vacant").count(),0);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log("OK · setores 6 e 7, IA, reservas e privadas em",width,"px");
}
const browser=await launchFixture(source);
try {
  await expandedMap(browser,390);
  await expandedMap(browser,1366);
  await flagUpload(browser);
  await rurMenu(browser,1366,768);
  await rurMenu(browser,390,844);
  await run(browser,1366,768,false);
  await run(browser,390,844,true);
  await run(browser,844,390,true);
} finally {await browser.close();}
