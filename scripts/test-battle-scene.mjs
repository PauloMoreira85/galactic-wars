import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";
import {battleFrame,combatPair,duration} from "../client/src/components/battleScene.ts";
const attacker=[{name:"Amon-Rá",before:12}],defender=[{name:"Artemis",before:400}];
const log=[
  {ship:"Amon-Rá",side:"a",target:"Artemis",count:3,amount:38,shots:90,action:"destroy"},
  {ship:"Artemis",side:"d",target:"Amon-Rá",count:2,amount:1,shots:2,action:"pem"},
  {ship:"Cernunnos",side:"a",target:"Artemis",count:1,amount:2,shots:1,action:"assim"},
];
const pair=combatPair(log[1],attacker,defender);
assert.equal(pair.right.count,2);
assert.ok(pair.left.scale>pair.right.scale);
assert.ok(battleFrame(log[1],duration*1.3).from.x>0);
assert.equal(battleFrame(log[2],duration*2.3).bolts.length,1);
assert.equal(battleFrame({...log[0],amount:0},duration*.55).hit,false);
const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import BattleReplay from "./src/components/BattleReplay";
import {api} from "./src/api";
import "./src/styles.css";
import "./src/components/voyage.css";
api.galaxy=async()=>({slots:[{slot:1,occupied:true,skin:"terra"}]});
const data=${JSON.stringify({log,attacker,defender})};
createRoot(document.querySelector("#root")).render(<dialog open className="route-dialog">
  <BattleReplay {...data} coord="3:1:1"/></dialog>);
`);
try{
 for(const lite of [true,false]){
  const {page,context,errors}=await fixture.open(lite?390:1366,lite?844:860);
  if(lite)await page.addInitScript(()=>{
    localStorage.setItem("gw-light-maps-v1","1");
    const old=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...rest){
      if(type.includes("webgl"))throw Error("WebGL em modo leve");
      return old.call(this,type,...rest);
    };
  });
  const models=new Set();
  page.on("response",res=>{if(res.ok()&&res.url().endsWith(".glb"))models.add(res.url().split("/").at(-1));});
  await page.goto("http://localhost/");
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  await page.locator("canvas").first().waitFor();
  await click("Pausar");
  await click("Próximo");
  await page.getByText(/Paralisia por PEM/).waitFor();
  await click("Anterior");
  await page.getByText(/Destruição/).waitFor();
  if(process.env.GW_CAPTURE){
    await page.waitForTimeout(lite?900:4400);
    await page.screenshot({path:"battle-"+lite+".jpg"});
    if(!lite && process.env.GW_UHD){
      const capture=page.waitForEvent("download",{timeout:60000});
      await click("Salvar 4K");
      await (await capture).saveAs(process.env.GW_UHD);
    }
  }
  await click("Próximo");await click("Próximo");
  await page.getByText(/Assimilação/).waitFor();
  await click("Continuar");
  await page.getByRole("button",{name:"Repetir"}).waitFor({timeout:60000});
  await click("Repetir");
  await page.getByText(/Destruição/).waitFor();
  assert.equal(await page.getByRole("button",{name:"Salvar 4K"}).count(),lite?0:1);
  assert.deepEqual([...models].sort(),["amon-ra.glb","artemis.glb","cernunnos.glb"]);
  if(!lite){
    await click("Pausar");
    await page.locator("canvas").first().evaluate(el=>el.dispatchEvent(new Event("webglcontextlost",{cancelable:true})));
    await page.locator('canvas[aria-label="Combate em modo leve"]').waitFor();
    await page.getByText(/Destruição/).waitFor();
    await click("Próximo");
    await page.getByText(/Paralisia por PEM/).waitFor();
  }
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(lite?"Leve OK":"WebGL OK");
 }
}finally{await fixture.close();}
