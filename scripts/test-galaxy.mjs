// Run from the repository root with node scripts/test-galaxy.mjs (Playwright + Chromium).
// No game account, API server or database. All browser requests are intercepted.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'vite';

const root = fileURLToPath(new URL('../client/', import.meta.url));
const entry = resolve(root, 'test-galaxy.jsx').replaceAll('\\', '/');
const source = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Galaxy } from './src/pages/Galaxy';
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
let first = true;
Object.assign(api,{
  markSeen:async()=>{}, privateView:async()=>({invites:[]}), spyReports:async()=>({reports:[]}),
  trafficAt:async()=>({fleets:[]}),
  fleets:async()=>({fleets:[{id:'f1',name:'Atlas',idle:true,units:{Artemis:12},totalShips:12,
    captured:{metalium:0,carbonum:0,plutonium:0},travel:{galaxia:3,setor:5,universo:7,fuel:10}}]}),
  universe:async()=>{
    if(first && location.search){first=false; throw new Error('Offline');}
    return {galaxies};
  },
  galaxy:async(galaxy,system)=>({galaxy,system,name:'Sistema '+galaxy,slots:
    ['Vega','Orion'].map((name,i)=>({name,slot:i+1,occupied:true,commander:'Luna',score:5000,skin:'terra'}))}),
  travel:async(g,s,slot)=>{
    if(window.failTravel){window.failTravel=false;throw new Error('Offline');}
    if(slot===1) await new Promise(done=>window.releaseTravel=done);
    return {penalty:slot===1?2:4};
  },
  dispatchFleet:async(id,payload)=>window.sent.push({id,...payload})
});
document.body.className='gw-orbital-ui';
createRoot(document.querySelector('#root')).render(
  <div className="layout command-ui gw-dash-orbital" style={{display:'block'}}>
    <main className="content sec-galaxia" style={{margin:0,width:'100%'}}>
      {location.pathname==='/fleets' ? <Frotas view={view} onChanged={()=>{}}/> : <Galaxy view={view} onChanged={()=>{}}/>}
    </main>
  </div>);
`;
const bundle = await build({root, logLevel:'error', build:{write:false, rollupOptions:{input:entry}},
  plugins:[{name:'galaxy-fixture',resolveId(id){if(id===entry)return entry;},load(id){if(id===entry)return source;}}]});
const files = new Map(bundle.output.map(f=>['/'+f.fileName,f]));
const html = `<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<div id="root"></div><link rel="stylesheet" href="/${bundle.output.find(f=>f.fileName.endsWith('.css')).fileName}">
<script type="module" src="/${bundle.output.find(f=>f.isEntry).fileName}"></script>`;
const art = resolve(root,'public/art');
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
  const page = await browser.newPage({viewport:{width,height},serviceWorkers:'block'});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    if(url.origin!=='http://localhost')return route.abort();
    const path = decodeURIComponent(url.pathname);
    if(path==='/' || path==='/fleets')return route.fulfill({contentType:'text/html',body:html});
    const file=files.get(path);
    if(file)return route.fulfill({contentType:file.type==='chunk'?'text/javascript':'text/css',body:file.code??file.source});
    if(path.startsWith('/api/'))errors.push(path);
    const asset = resolve(root,'public',path.slice(1));
    if(asset.startsWith(art+sep) && existsSync(asset))return route.fulfill({path:asset});
    return route.abort();
  });
  await page.addInitScript(noWebGL=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(!type.includes('webgl'))return get.call(this,type,...args);
      if(noWebGL)return null;
      // Keep the last WebGL frame readable after compositing in the test only.
      return get.call(this,type,{...args[0],preserveDrawingBuffer:true});
    };
  },light);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('http://localhost/'+(light?'?retry':''));
  if(light)await click('Tentar novamente');
  await checkScene(page,light);
  if(!light)await click('Usar renderização alternativa');
  await page.locator('.software-map select[aria-label="Traçar rota"]').selectOption('4:2');
  await page.locator('.u3d-sys-card button').last().click();
  await page.locator('.g3d-picker button').first().waitFor();
  await checkScene(page,light);
  assert.equal(await page.getByLabel('Setor',{exact:true}).inputValue(),'4');
  assert.equal(await page.getByLabel('Paralelo',{exact:true}).inputValue(),'2');
  await click('Sistema');
  const targets=page.locator('.stellar-actions').getByRole('button',{name:'Frota',exact:true});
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
  assert.match(await page.locator('.roid-row').innerText(),/chega em 7t/);
  await page.locator('.roid-row button').click();
  const sent=await page.evaluate(()=>window.sent);
  assert.equal(sent.length,1);
  assert.deepEqual([sent[0].id,sent[0].galaxy,sent[0].system,sent[0].slot],['f1',4,2,2]);
  // Separate entry point used by the alliance board. The preset must be consumed once.
  await page.evaluate(()=>localStorage.setItem('gw_fleet_target',JSON.stringify({coord:'4:2:2',at:Date.now()})));
  await page.goto('http://localhost/fleets');
  const slot = page.locator('#fg-enviar input[title="Slot"]');
  await slot.waitFor();
  for(const [title,value] of [['Setor','4'],['Paralelo','2'],['Slot','2']]){
    assert.equal(await page.locator('#fg-enviar input[title="'+title+'"]').inputValue(),value);
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('gw_fleet_target')),null);
  await page.reload();
  await slot.waitFor();
  assert.equal(await slot.inputValue(),'');
  assert.deepEqual(errors,[]);
  console.log(width,height,light?'sem WebGL':'WebGL','OK');
  await page.close();
}
const browser=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:'chrome'});
try {
  await run(browser,1366,768,false);
  await run(browser,390,844,true);
  await run(browser,844,390,true);
} finally {await browser.close();}
