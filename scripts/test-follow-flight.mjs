import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {FleetMap} from "./src/components/FleetMap";
import {api} from "./src/api";
import "./src/styles.css";
import "./src/theme-orbital-galaxy.css";
const fleet={id:"1",name:"Aurora",origin:"3:1:1",target:"4:2:2",mission:"defense",
  status:"outbound",travelTicks:6,ticksRemaining:6,units:{Artemis:6},totalShips:6};
api.galaxy=async(galaxy,system)=>({galaxy,system,slots:[{occupied:true,slot:galaxy===3?1:2,name:"Teste",skin:"terra"}]});
api.universe=async()=>({galaxies:[[3,1],[4,2]].map(([setor,paralelo])=>({coord:setor+":"+paralelo,setor,paralelo,planets:1,distanceTicks:4}))});
function Test(){
  const [state,set]=React.useState(fleet);
  window.advance=(status,ticksRemaining)=>set({...fleet,status,ticksRemaining});
  return <FleetMap fleet={state} fleets={[state]} home={fleet.origin} tick={state.ticksRemaining}/>;
}
createRoot(document.querySelector("#root")).render(<Test/>);
`);
try{
  const {page,errors}=await fixture.open(1280,800);
  await page.goto("http://localhost/");
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  await click("Seguir frota");
  for(const [status,ticks,coord] of [
    ["outbound",6,"3:1"],["outbound",2,"4:2"],["garrison",0,"4:2"],["returning",1,"3:1"]
  ]){
    await page.evaluate(([s,t])=>window.advance(s,t),[status,ticks]);
    await page.locator(".g3d-title").filter({hasText:coord}).waitFor();
    await page.locator("#fleet-map canvas").first().waitFor();
    await page.waitForFunction(()=>!!document.querySelector("#fleet-map canvas")?.getContext("webgl2"));
    if(process.env.GW_CAPTURE){
      await page.waitForTimeout(2200);
      await page.locator("#fleet-map canvas").first().screenshot({path:"follow-"+status+ticks+".jpg"});
    }
  }
  await click("Visão geral");
  await page.locator("#fleet-map .mission-panel").waitFor({state:"attached"});
  assert.deepEqual(errors,[]);
  console.log("OK: follow departure, approach, orbit and return");
}finally{await fixture.close();}
