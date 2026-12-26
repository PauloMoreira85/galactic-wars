import assert from 'node:assert/strict';
import { launchFixture } from './browser-fixture.mjs';

const app=await launchFixture(`
import React from 'react';
import {createRoot} from 'react-dom/client';
import './src/styles.css';
import './src/light-theme.css';
import './src/theme-tokens.css';
import './src/theme-orbital-dashboard.css';
import './src/pages/classic.css';
import './src/pages/compact.css';
import {Universe,useUniverse} from './src/pages/Universe';
import {useAlertCenter} from './src/pages/AlertCenter';
const mode=new URLSearchParams(location.search).get('mode');
const view={commander:"Orion",memberRounds:0,planet:{id:"1",resources:{}},game:{tickNumber:10}};
function App(){
  const state=useUniverse('1',true);
  const center=useAlertCenter(view,null,0,()=>{}, {},{count:state.count,open:()=>{},read:state.markRead});
  return <div className="layout gw-dash-orbital command-ui planet-overview" data-mode={mode}
    style={{display:'block',padding:10,minHeight:'100vh'}}>
    {center.bell}{center.panel}
    <main className="content sec-forum" style={{margin:0,padding:0}}>
      <Universe state={state} view={view}/>
    </main>
  </div>
}
createRoot(document.getElementById('root')).render(<App/>);`);
try {
  for (const [mode,width] of [['modern',1280],['modern',390],['classic',320],['compact',360]]) {
    const {page,context,errors}=await app.open(width,900);
    let linked=true,read=false;
    const topic={post:18,title:"Preparação para o round",at:1750000000,author:"Vega"};
    await context.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if(path==='/api/universe/read')read=true;
      if(path==='/api/universe/link' && r.request().method()==='DELETE')linked=false;
      return r.fulfill({json:path==='/api/universe' ? {
        enabled:true,linked,profile:linked?'Piloto':null,topics:[topic],
        notices:linked && !read ? [{...topic,reason:'mention'}] : []
      }:{news:[]}});
    });
    await page.goto('http://localhost/?mode='+mode);
    await page.waitForSelector('.universe-topic');
    await page.click('.gw-bell');
    await page.waitForSelector('.alerts-dialog .alerts-entry');
    await page.keyboard.press('Escape');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),mode+' '+width);
    if(process.env.GW_CAPTURE) await page.screenshot({path:process.env.GW_CAPTURE+'/jogo-'+width+'.png'});
    await page.getByText('Marcar como lidos',{exact:true}).click();
    await page.waitForSelector('.gw-bell b',{state:'detached'});
    assert.ok(read);
    await page.click('.universe-account summary');
    await page.getByText('Desvincular perfil',{exact:true}).click();
    await page.getByText('Cancelar',{exact:true}).click();
    assert.ok(linked);
    await page.getByText('Desvincular perfil',{exact:true}).click();
    await page.getByText('Desvincular',{exact:true}).click();
    await page.waitForSelector('.universe-account .universe-actions');
    assert.ok(!linked);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),mode+' '+width);
    if(process.env.GW_CAPTURE) await page.screenshot({path:process.env.GW_CAPTURE+'/vinculo-'+width+'.png'});
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(mode,width,'OK');
  }
} finally {await app.close()}
