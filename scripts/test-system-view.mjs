// node scripts/test-system-view.mjs · uses the local art and synthetic radar data.
import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import GalaxyMap3D from "./src/components/GalaxyMap3D";
import {SoftwareSector} from "./src/components/SoftwareMaps";
import {systemFlights} from "./src/components/liveRoutes";
import "./src/styles.css";
import "./src/light-theme.css";
import "./src/theme-tokens.css";
import "./src/theme-orbital.css";
import "./src/theme-orbital-dashboard.css";
import "./src/theme-orbital-galaxy.css";
import "./src/pages/galaxy.css";
document.body.className="gw-orbital-ui";
const Scene=location.search.includes("lite")?SoftwareSector:GalaxyMap3D;
const planets=["Rastafari","Is Back","Brasa","Berwangerland","Valinor","Zoeira","Nêmesis"]
  .slice(0,location.search.includes("seven")?7:5).map((name,i)=>({
    name, slot:i+1, coord:"3:1:"+(i+1), commander:i===0?"JaH":"Luna",
    status:i===0?"self":"ally", score:9969427, online:true, roids:[326,215,180,425,119,250,480][i],
    skin:["terra","vulcanico","anelado","oceanico","gelo","gas","toxico"][i]
  }));
const fleets=systemFlights("3:1",[
  {id:"a",name:"Frota 3",origin:"3:1:1",target:"4:2:2",mission:"attack",units:{Geb:1186},
    totalShips:1186,status:"outbound",travelTicks:7,ticksRemaining:3}
],[
  {origin:"1:2:2",target:"3:1:3",mission:"attack",status:"outbound",ships:960,ticks:2},
  {origin:"2:3:5",target:"3:1:3",mission:"defense",status:"garrison",ships:132,ticks:0},
  {origin:"5:1:2",target:"3:1:2",mission:"attack",status:"outbound",ships:0,ticks:1}
]);
createRoot(document.getElementById("root")).render(
  <div className="command-ui gw-dash-orbital gw-galaxy-orbital">
    <div className="stellar-page"><Scene name="Sistema 3:1 · Aposentados"
      planets={planets} fleets={fleets} prepareFleet={()=>{}} retry={()=>{}}
      back={<button className="u3d-back">‹ Voltar à galáxia</button>}/></div>
  </div>);
`);

async function check(page,width,height,mode){
  await page.setViewportSize({width,height});
  const map=page.locator(".orbit-system");
  const labels=map.locator(".system-labels button");
  const picker=map.locator(".g3d-picker button");
  const button=name=>map.getByRole("button",{name,exact:true});
  const capture=async suffix=>{
    if(!process.env.GW_CAPTURE)return;
    await page.waitForTimeout(mode==="lite"?500:1800);
    await map.screenshot({path:mode+"-"+width+suffix+".png"});
  };
  await labels.last().waitFor();
  await page.waitForFunction(()=>document.querySelector(".system-space canvas")?.clientWidth===document.querySelector(".system-space")?.clientWidth);
  await page.waitForTimeout(450);
  await capture("");
  assert.equal(await picker.count(),5);
  assert.equal(await map.locator("[data-attack]").count(),1);
  assert.match(await picker.nth(2).getAttribute("aria-label"),/Brasa.*180 roids.*sob ataque/);
  assert.equal(await labels.evaluateAll(els=>els.every(el=>parseFloat(getComputedStyle(el.querySelector("b")).fontSize)>=18)),true);
  assert.ok(await picker.evaluateAll(els=>els.every(el=>el.clientHeight>=44 && el.clientWidth>=42)));
  assert.ok(await map.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.querySelector("header").scrollWidth<=el.clientWidth+1));
  const rects=await labels.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()));
  const box=await map.locator(".system-space").boundingBox();
  for(const [i,a] of rects.entries()){
    assert.ok(a.width && a.top>=box.y && a.bottom<=box.y+box.height && a.left>=box.x && a.right<=box.x+box.width,"visible slot "+(i+1));
    for(const b of rects.slice(i+1))
      assert.ok(a.right<=b.left || a.left>=b.right || a.bottom<=b.top || a.top>=b.bottom,JSON.stringify([a,b]));
  }
  const before=await labels.nth(3).evaluate(el=>el.style.transform);
  await button("Aproximar").click();
  await page.waitForFunction(previous=>document.querySelector('[data-slot="4"]').style.transform!==previous,before);
  await button("Enquadrar sistema").click();
  await button("Ver Brasa em 3:1:3").click();
  const panel=map.locator(".orbit-panel");
  assert.match(await panel.innerText(),/9\.969\.427/);
  assert.match(await panel.innerText(),/960 naves visíveis/);
  assert.ok(await panel.evaluate(el=>el.clientWidth>=250 && el.scrollWidth<=el.clientWidth+1));
  await capture("-planet");
  await button("Voltar ao sistema").click();
  await picker.first().click();
  assert.equal(await button("Preparar frota").count(),0);
  await button("Voltar ao sistema").click();
  await labels.last().waitFor();
  console.log("OK",mode,width,height);
}
try{
  for(const mode of ["lite","webgl"]){
    const {page,context,errors}=await fixture.open(1280,850);
    await page.route("**/landing/assets/solar-aia-4096.jpg",route=>route.fulfill({path:"client/public/landing/assets/solar-aia-4096.jpg"}));
    await page.goto("http://localhost/?"+mode);
    if(mode==="webgl")await page.locator("canvas[data-engine]").waitFor();
    await check(page,1280,850,mode);
    await check(page,390,844,mode);
    await page.goto("http://localhost/?"+mode+"&seven");
    await page.getByRole("button",{name:/Focar Nêmesis/}).click();
    await page.locator(".orbit-panel").getByText("3:1:7").waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
  }
}finally{await fixture.close()}
