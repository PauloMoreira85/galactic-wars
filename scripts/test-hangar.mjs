import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";
import {shipModels} from "../client/src/shipModels.ts";
import {SHIP_CLASS} from "../client/src/shipClass.ts";
import {UNIT_TABLE} from "../server/src/game/unitTable.ts";
assert.equal(shipModels.size,60);
assert.deepEqual([...shipModels.keys()].sort(),UNIT_TABLE.map(u=>u.nome).sort());
assert.equal(new Set(shipModels.values()).size,shipModels.size);
for(const name of shipModels.keys())assert.ok(SHIP_CLASS[name],name);
const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import ShipScene from "./src/components/ShipScene";
import "./src/styles.css";
import "./src/theme-orbital-dashboard.css";
function Test(){
 const [model,change]=React.useState("amon-ra");
 window.change=change;
 return <div className="command-ui" data-model={model}><ShipScene key={model} model={model} skin="lunar" fallback={<span>Foto</span>}/></div>
}
createRoot(document.querySelector("#root")).render(<Test/>);
`);
try {
 for(const lite of [true,false]){
  const {page,context,errors}=await fixture.open(1024,860);
  page.setDefaultTimeout(20000);
  if(lite)await page.addInitScript(()=>{
    localStorage.setItem("gw-light-maps-v1","1");
    window.attempts=0;
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(type.includes("webgl")){window.attempts++;return null}
      return get.call(this,type,...args)
    };
  });
  await page.goto('http://localhost/');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  if(lite){
    for(const model of [...shipModels.values()].filter(m=>m!=="amon-ra").concat("amon-ra")){
      await page.waitForFunction(()=>window.change!==undefined);
      await page.evaluate(m=>window.change(m),model);
      await page.waitForFunction(m=>{
        const canvas=document.querySelector('[data-model="'+m+'"] canvas[aria-label="Modelo 3D interativo"]');
        if(!canvas || canvas.width<=300)return false;
        const ctx=canvas.getContext('2d');
        return ctx.getImageData(canvas.width/2-100,canvas.height*.46-90,200,180).data.some((v,i)=>i%4===3&&v>0);
      },model);
      if(process.env.GW_SHEET)await page.locator('.hangar-view').screenshot({path:process.env.GW_SHEET+'/'+model+'.jpg'});
      console.log(model,"OK");
    }
    await click("Pausar");
    const canvas=page.locator("canvas").first();
    if(process.env.GW_CAPTURE)await canvas.screenshot({path:"hull-view.jpg"});
    const before=await canvas.screenshot();
    await page.mouse.move(350,300);await page.mouse.down();await page.mouse.move(470,330,{steps:5});await page.mouse.up();
    await page.waitForTimeout(150);
    assert.notDeepEqual(await canvas.screenshot(),before);
  }else{
    await page.waitForFunction(()=>!!document.querySelector("canvas")?.getContext("webgl2"));
  }
  await click("Ver decolagem");
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Decolagem 3D"]')?.width>300);
  if(process.env.GW_CAPTURE && lite){
    await page.waitForTimeout(5000);
    await page.locator(".hangar-view").screenshot({path:"hull-flight.jpg"});
  }
  await click("Explorar em 3D");
  await click("Ver imagem");
  await page.getByText("Foto",{exact:true}).waitFor();
  if(lite)assert.equal(await page.evaluate(()=>window.attempts),0);
  assert.deepEqual(errors,[]);
  await context.close();
 }
}finally{await fixture.close()}
