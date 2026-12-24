import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";
const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {Galaxy} from "./src/pages/Galaxy";
import {api} from "./src/api";
import "./src/styles.css";
import "./src/theme-orbital-galaxy.css";
const view={planet:{coords:"3:1:1",score:5000,resources:{}},game:{tickNumber:500},tech:[],queue:[],units:[],race:{table:"Humana"}};
const galaxies=Array.from({length:42},(_,i)=>{
  const setor=1+Math.floor(i/6),paralelo=1+i%6;
  return {setor,paralelo,coord:setor+":"+paralelo,planets:1+i%7,name:"Sistema "+setor+"."+paralelo,
    isMine:i===12,hasAlly:[2,11,14].includes(i),distanceTicks:i===12?0:setor===3||paralelo===1?2:4};
});
Object.assign(api,{universe:async()=>({galaxies}),markSeen:async()=>{},privateView:async()=>({invites:[]}),
  trafficAt:async()=>({fleets:[]}),spyReports:async()=>({reports:[]}),fleets:async()=>({fleets:[]}),
  galaxy:async(galaxy,system)=>({galaxy,system,name:"Sistema "+galaxy+"."+system,slots:[
    {slot:1,occupied:true,name:"Vega",commander:"Luna",skin:"terra",score:5000}]})});
const attack={origin:"5:2:2",target:"3:1:5",toMe:false,mission:"attack",status:"outbound",ships:42,ticks:3,own:false};
const radar=[attack,{...attack,ships:0},{...attack,own:true},{...attack,origin:"4:2:1",mission:"transport",status:"garrison"}];
createRoot(document.querySelector("#root")).render(<Galaxy view={view} radar={radar} onChanged={()=>{}}/>);
`);
try{
 for(const [width,height,lite] of [[1600,1190,false],[390,844,true]]){
  const {context,page,errors}=await fixture.open(width,height);
  if(lite)await page.addInitScript(()=>localStorage.setItem("gw-light-maps-v1","1"));
  await page.goto("http://localhost/");
  const map=page.locator(".g3d-wrap").first();
  const trace=page.getByLabel("Traçar rota");
  await trace.waitFor();
  if(!lite)await page.locator(".spiral-id").first().waitFor();
  const panel=page.locator(".mission-panel");
  if(lite){
    await panel.getByText("Ataque · Slot 5",{exact:true}).waitFor();
    await panel.locator("summary").click();
  }
  const select=panel.getByLabel("Acompanhar frota");
  await select.waitFor();
  assert.equal(await select.locator("option").count(),2);
  assert.match(await select.locator("option:checked").innerText(),/Slot 5.*Ataque/);
  assert.match(await panel.innerText(),/5:2:2.*3:1:5/s);
  assert.match(await panel.innerText(),/42 naves visíveis/);
  assert.doesNotMatch(await panel.innerText(),/Rota 3D/);
  await select.selectOption({index:1});
  assert.match(await panel.innerText(),/Em defesa/);
  await select.selectOption({index:0});
  if(lite)await panel.locator("summary").click();
  if(process.env.GW_CAPTURE){
    await page.waitForTimeout(800);
    await map.screenshot({path:process.env.GW_CAPTURE+"-"+width+".png"});
  }
  const marker=page.locator(".spiral-id").filter({hasText:"1:5"});
  let before;
  if(!lite){
    const box=await map.boundingBox();
    const start=await marker.boundingBox();
    await page.mouse.move(box.x+box.width*.52,box.y+box.height*.53);
    await page.mouse.wheel(0,-220);
    await page.waitForTimeout(500);
    before=await marker.boundingBox();
    assert.ok(Math.hypot(before.x-start.x,before.y-start.y)>4,"zoom precisa deslocar os sistemas");
  }
  await trace.selectOption("4:2");
  await page.locator(".u3d-sys-card button").last().click();
  await page.getByRole("button",{name:/Focar Vega/}).waitFor();
  assert.equal(await page.getByLabel("Setor",{exact:true}).inputValue(),"4");
  assert.equal(await page.getByLabel("Paralelo",{exact:true}).inputValue(),"2");
  await page.getByRole("button",{name:/Voltar à galáxia/}).click();
  await trace.waitFor();
  assert.equal(await trace.inputValue(),"4:2");
  await trace.selectOption("");
  if(!lite){
    await marker.waitFor();
    await page.waitForTimeout(850);
    const restored=await marker.boundingBox();
    assert.ok(Math.hypot(before.x-restored.x,before.y-restored.y)<4,
      "a câmera deve preservar o zoom "+JSON.stringify({before,restored}));
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.getByRole("button",{name:"Setor 4",exact:true}).click();
    await page.locator(".u3d-coord").first().waitFor();
    await page.locator(".system-home").click();
    await page.getByRole("button",{name:/Voltar ao setor 4/}).click();
    await page.locator(".u3d-coord").first().waitFor();
    await page.getByRole("button",{name:/voltar à galáxia/}).click();
    await trace.waitFor();
  }
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(width,"OK");
 }
}finally{await fixture.close();}
