import {launchFixture} from "./browser-fixture.mjs";
import assert from "node:assert/strict";
const fixture=await launchFixture(`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {api} from './src/api';
import {Route3D} from './src/components/Route3D';
import {systemFlights} from './src/components/liveRoutes';
import GalaxyMap3D from './src/components/GalaxyMap3D';
import {SoftwareSector} from './src/components/SoftwareMaps';
import './src/styles.css';
import './src/theme-orbital-galaxy.css';
const ships={Osíris:5000,Geb:4467};
const origin='3:1:1';
const base={origin,mission:'attack',status:'outbound',travelTicks:7};
const fleets=systemFlights('3:1',[
 {...base,id:'a',name:'Frota 3',target:'4:1:1',ticksRemaining:5,units:ships,totalShips:9467},
 {...base,id:'b',name:'Frota 4',target:'4:2:2',ticksRemaining:1,units:{Isis:1186},totalShips:1186}
],[
 {origin:"2:1:3",target:origin,mission:"defense",status:"garrison",ships:58,ticks:0},
 {origin:"4:1:5",target:origin,mission:"attack",status:"outbound",ships:19,ticks:2},
 {origin:"6:1:7",target:origin,mission:"attack",status:"outbound",ships:0,ticks:3}
]);
api.galaxy=async()=>({slots:[{slot:1,occupied:true,skin:'terra'}]});
const Scene=location.search?SoftwareSector:GalaxyMap3D;
function Test(){
 const [map,show]=React.useState(false);
 return map?<Scene name="Sistema 3:1" planets={[{coord:origin,name:"Rastafari",slot:1,status:"self",skin:"terra",roids:42,commander:"Jah",shipyard:true,producing:true}]} fleets={fleets}/>:
 <><button onClick={()=>show(true)}>Mapa</button><Route3D label="Frota 3" from={origin} to="4:1:1" units={ships} count={9467} liveProgress={0} returning={location.search.includes("return")} attack/></>;
}
createRoot(document.querySelector('#root')).render(<Test/>);
`);
try{
 for(const lite of [false,true]){
  const {page,context,errors}=await fixture.open(1280,820);
  const models=new Set();
  page.on('response',res=>{
    const match=res.url().match(/ships3d\/([^/]+)\.glb$/);
    if(match && res.ok())models.add(match[1]);
  });
  if(lite)await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes("webgl")?null:get.call(this,type,...args)};
  });
  await page.goto('http://localhost/'+(lite?'?lite':''));
  await page.getByText("Rota 3D").click();
  await page.locator(lite?'canvas[aria-label="Rota orbital simplificada"]':'dialog canvas').first().waitFor();
  await page.getByText("Posição estimada pelo tick").waitFor();
  await page.getByRole("button",{name:/Decolagem/}).waitFor();
  for(let i=0;i<100 && models.size<2;i++)await page.waitForTimeout(100);
  assert.deepEqual([...models].sort(),["geb","osiris"]);
  if(process.env.GW_CAPTURE){
    await page.waitForTimeout(lite?1200:4800);
    await page.screenshot({path:'launch-'+lite+'.jpg'});
  }
  await page.getByRole('button',{name:'Visão geral',exact:true}).click();
  await page.getByRole('button',{name:'Seguir frota',exact:true}).click();
  await page.getByText("Simular viagem").click();
  await page.getByText("Pausar",{exact:true}).click();
  await page.getByText("Travessia",{exact:false}).first().click();
  assert.equal(await page.locator('dialog input[type=range]').inputValue(),'400');
  assert.equal(await page.getByText('Tentar WebGL').count(),lite?1:0);
  if(process.env.GW_CAPTURE)await page.waitForTimeout(300);
    if(process.env.GW_CAPTURE)await page.screenshot({path:'route-'+lite+'.jpg'});
  await page.getByText("Ver chegada",{exact:true}).click();
  await page.waitForFunction(()=>Number(document.querySelector('dialog input[type=range]').value)>630);
  await page.getByText("Pausar",{exact:true}).click();
  await page.getByRole("button",{name:/Órbita/}).click();
  await page.locator('dialog input[type=range]').press('End');
  await page.waitForFunction(()=>document.querySelector('dialog input[type=range]').value==='1000');
  if(process.env.GW_CAPTURE){
    await page.waitForTimeout(1300);
    await page.screenshot({path:'arrival-'+lite+'.jpg'});
    if(!lite && process.env.GW_UHD){
      const download=page.waitForEvent('download',{timeout:60000});
      await page.getByRole("button",{name:"Salvar 4K"}).click();
      await (await download).saveAs(process.env.GW_UHD);
    }
  }
  await page.getByText('Voltar à posição atual').click();
  await page.waitForFunction(()=>document.querySelector('dialog input[type=range]').value==='0');
  await page.getByText('Fechar',{exact:true}).click();
  await page.getByText('Mapa',{exact:true}).click();
  await page.locator('.flight-label').first().waitFor();
  const labels=page.locator('.flight-label[data-side="-1"]');
  assert.equal(await labels.count(),2);
  assert.match(await labels.first().innerText(),/4:1:1.*\s9\.467 naves/);
  assert.match(await labels.last().innerText(),/4:2:2.*\s1\.186 naves/);
  if(process.env.GW_CAPTURE){
    await page.waitForTimeout(1500);
    await page.screenshot({path:'two-'+lite+'.jpg'});
  }
  await page.getByRole("button",{name:/Focar Rastafari/}).click();
  const panel=page.locator(".orbit-panel");
  await panel.waitFor();
  assert.match(await panel.innerText(),/em produção/);
  assert.equal(await panel.locator('[aria-label="Partidas"] .orbit-entry').count(),2);
  assert.match(await panel.locator('[aria-label="Em órbita"]').innerText(),/58 naves visíveis/);
  assert.match(await panel.locator('[aria-label="Chegadas"]').innerText(),/19 naves visíveis/);
  assert.doesNotMatch(await panel.innerText(),/6:1:7/);
  if(process.env.GW_CAPTURE){
    await page.waitForTimeout(2400);
    await page.screenshot({path:"orbit-"+lite+".jpg"});
  }
  await page.getByRole("button",{name:"Voltar ao sistema"}).click();
  await page.locator('.flight-label').first().waitFor();
  assert.deepEqual(errors,[]);
  console.log('OK',lite?'software':'WebGL');
  await context.close();
 }
 const {page,errors}=await fixture.open(375,812);
 await page.addInitScript(()=>localStorage.setItem("gw-light-maps-v1","1"));
 await page.goto("http://localhost/?return");
 await page.getByText("Rota 3D").click();
 assert.match(await page.locator(".voyage-info").innerText(),/4:1:1\s*→\s*3:1:1/);
 await page.getByText("Ver retorno à base").click();
 await page.getByRole("button",{name:/Aproximação/}).click();
 assert.match(await page.locator('.voyage-steps button:last-child').innerText(),/3:1:1/);
 assert.ok(await page.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 await page.getByText("Fechar",{exact:true}).click();
 await page.getByText("Mapa",{exact:true}).click();
 await page.getByRole("button",{name:/Focar Rastafari/}).click();
 const mobilePanel=page.locator(".orbit-panel");
 await mobilePanel.waitFor();
 assert.ok(await mobilePanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await mobilePanel.getByText(/Para 4:2:2/).scrollIntoViewIfNeeded();
 await page.getByRole("button",{name:"Voltar ao sistema"}).click();
 await page.locator(".flight-label").first().waitFor();
 assert.deepEqual(errors,[]);
 console.log("OK retorno em tela estreita");
}finally{await fixture.close()}
