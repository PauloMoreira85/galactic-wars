// node scripts/test-bot-support-ui.mjs · navegação local, sem usar contas reais.
import {launchFixture} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {Mensagens} from "./src/pages/Mensagens";
import {Galaxy} from "./src/pages/Galaxy";
import {api} from "./src/api";
import "./src/theme-orbital-galaxy.css";
import "./src/pages/communication.css";
import "./src/styles.css";
const view={planet:{coords:"1:3:1",score:5000,resources:{plutonium:30000}},game:{tickNumber:114},tech:[],queue:[],race:{table:"Humana"},units:[]};
Object.assign(api,{
  markSeen:async()=>{},privateView:async()=>({invites:[]}),spyReports:async()=>({reports:[]}),fleets:async()=>({fleets:[]}),
  galaxy:async(galaxy,system)=>({galaxy,system,name:"Sistema "+system,autonomous:system===4,slots:
    ["Lua","Sol","Mar","Vórtice","Bastião"].map((name,i)=>({name,slot:i+1,occupied:true,commander:name,score:5000,skin:"terra",isBot:system===4||i>=3}))}),
});
function Test(){
  const [pm,setPM]=React.useState();
  return <div className="command-ui"><main className="content">
    {pm ? <Mensagens initialTo={pm.coords} botDefense={pm.defense}/> :
      <Galaxy view={view} gotoCoords={location.search?"1:4:1":"1:3:1"} onChanged={()=>{}} onMessage={(coords,defense)=>setPM({coords,defense})}/>}
  </main></div>;
}
createRoot(document.getElementById("root")).render(<Test/>);`);
try{
 for (const width of [360,1366]){
   const {page,context,errors}=await fixture.open(width,840);
   page.setDefaultTimeout(4500);
   let message;
   const reply="Enviei 65 Vulcano para 1:3:1. Chegada no tick #122.";
   await page.route('**/api/game/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/pm')){ message=route.request().postDataJSON(); return route.fulfill({json:{}}); }
    if(path.endsWith('/conversations'))return route.fulfill({json:{conversations:message?[{otherId:'bot',name:'Bastião',coords:'1:3:5',last:reply,lastAt:new Date().toISOString(),unread:0}]:[]}});
    if(path.endsWith('/conversation/bot'))return route.fulfill({json:{messages:[{id:'m',mine:false,fromName:'Bastião',body:reply,at:new Date().toISOString()}]}});
    return route.fulfill({json:{members:[]}});
   });
   const buttons=page.getByRole("button",{name:/Pedir defesa a /});
   await page.goto("http://localhost/?vizinho");
   await page.locator(".stellar-roster").waitFor();
   await page.getByText(/Sistema de IA ·/).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await buttons.count(),0);
   await page.goto("http://localhost/");
   await buttons.first().waitFor();
   assert.equal(await page.getByText(/Sistema de IA ·/).count(),0);
   assert.equal(await buttons.count(),2);
   await page.getByRole("button",{name:"Pedir defesa a Bastião"}).click();
   await page.locator(".pm-defense select").selectOption({label:"Contra cruzador"});
   assert.equal(await page.locator("textarea").inputValue(),"Preciso de defesa anti-cruzador.");
   await page.getByRole("button",{name:"Enviar",exact:true}).click();
   await page.locator('.pm-history').getByText(/65 Vulcano/).first().waitFor();
   assert.equal(message.to,'1:3:5');assert.equal(message.anonymous,false);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log('OK',width,'px. Defesa anti-cruzador, confirmação, acesso pelo sistema.');
   await context.close();
 }
}finally{await fixture.close()}
