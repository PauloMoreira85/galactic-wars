import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {GameCanvas} from "./src/components/GameCanvas";
import {Vessel} from "./src/components/ShipScene";
import {useFrame} from "@react-three/fiber";
import {SoftwareBattle} from "./src/components/SoftwareBattle";
import "./src/styles.css";
window.framesDrawn=0;
function Probe(){
  useFrame(({clock})=>{window.framesDrawn++;window.clock=clock.elapsedTime});
  return null;
}
function Loaded({name}){
  React.useEffect(()=>{window.ready=name},[name]);
  return null;
}
function Models(){
  const [name,setName]=React.useState("thor");
  window.model=setName;
  return <>
    <React.Suspense fallback={null}><Vessel model="artemis" moving={false}/></React.Suspense>
    <React.Suspense key={name} fallback={null}>
      <Vessel model={name} moving={false}/><Loaded name={name}/>
    </React.Suspense>
  </>;
}
const pair={left:{name:"Amon-Rá",scale:1,count:3},right:{name:"Artemis",scale:.34,count:2}};
const event={side:"a",ship:"Amon-Rá",target:"Artemis",amount:1,shots:2,action:"destroy"};
const time={current:.2};
function Test(){
  const [mode,set]=React.useState("gpu");
  window.show=set;
  return <div style={{height:2400}}><div style={{width:340,height:210}}>
    {mode==="gpu" && <GameCanvas><Probe/></GameCanvas>}
    {mode==="models" && <GameCanvas frameloop="demand"><Models/></GameCanvas>}
    {mode==="lite" && <SoftwareBattle event={event} pair={pair} index={0} playing={false} time={time} change={()=>{}}/>}
  </div></div>;
}
const clear=CanvasRenderingContext2D.prototype.clearRect;
CanvasRenderingContext2D.prototype.clearRect=function(...args){
  if(this.canvas.isConnected)window.framesDrawn++;
  return clear.apply(this,args);
};
createRoot(document.querySelector("#root")).render(<Test/>);
`);
try{
  const {page,errors}=await fixture.open(960,600);
  await page.goto("http://localhost/");
  async function sample(label){
    await page.waitForTimeout(400);
    const start=await page.evaluate(()=>window.framesDrawn);
    await page.waitForTimeout(800);
    const n=await page.evaluate(()=>window.framesDrawn)-start;
    console.log(label,n);
    return n;
  }
  await page.waitForFunction(()=>window.framesDrawn>=4);
  const clock=await page.evaluate(()=>{window.scrollTo(0,1400);return window.clock});
  const off=await sample("WebGL fora da tela");
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForFunction(c=>window.clock>c,clock);
  const visible=await sample("WebGL visível");
  await page.evaluate(()=>window.show("lite"));
  await page.locator('[aria-label="Combate em modo leve"]').waitFor();
  await page.waitForTimeout(700);
  const paused=await sample("Combate pausado");
  for(let i=0;i<3;i++){
    await page.evaluate(()=>window.show("closed"));
    await page.locator("canvas").waitFor({state:"detached"});
    await page.evaluate(()=>window.show("lite"));
    await page.locator("canvas").waitFor();
  }
  await page.evaluate(()=>window.show("closed"));
  assert.equal(await sample("Após fechar"),0);
  const requests=[];
  page.on("request",r=>{if(r.url().endsWith(".glb"))requests.push(r.url().split("/").at(-1));});
  await page.evaluate(()=>window.show("models"));
  await page.waitForFunction(()=>window.ready==="thor");
  for(const name of ["artemis","geb","ares","isis","zeus","artemis","thor"]){
    await page.evaluate(n=>window.model(n),name);
    await page.waitForFunction(n=>window.ready===n,name);
  }
  assert.equal(requests.filter(n=>n==="artemis.glb").length,1,"modelo em uso deve continuar no cache");
  assert.equal(requests.filter(n=>n==="thor.glb").length,2,"modelo antigo deve sair do cache");
  console.log("Cache de modelos compartilhados OK");
  assert.deepEqual(errors,[]);
  assert.ok(visible>0);
  assert.equal(off,0);
  assert.equal(paused,0);
}finally{await fixture.close()}
