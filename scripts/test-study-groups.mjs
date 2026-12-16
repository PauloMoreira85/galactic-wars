import {launchFixture} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {TECHS,TECH_BY_KEY,reqsMet} from '../server/src/game/tech.ts';

const tech=TECHS.map(t=>({
  ...t,ticks:t.baseTicks,cost:t.baseCost,maxed:t.category==="mineracao",level:t.category==="mineracao"?1:0,
  reqsMet:t.category==="mineracao" || reqsMet(t,{}),
  requires:t.requires.map(r=>({name:TECH_BY_KEY[r.key].name,level:r.level})),
}));

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {TechnologyMap} from "./src/pages/TechnologyMap";
import "./src/pages/game-pages.css";
import "./src/styles.css";
import "./src/light-theme.css";
import "./src/theme-orbital-dashboard.css";
const labels={mineracao:"Mineração",tec:"Deslocamento",espionagem:"Inteligência",sabotagem:"Sabotagem",naves:"Naves"};
const tech=${JSON.stringify(tech)};
createRoot(document.querySelector("#root")).render(<div className="layout command-ui planet-overview" style={{display:"block",padding:16}}>
  <TechnologyMap labels={labels} branches={Object.keys(labels)} view={{tech,queue:[],planet:{resources:{metalium:1000000,carbonum:1000000,plutonium:1000000}}}}
    available={t=>!t.maxed && t.reqsMet} busy={null} upgrade={key=>window.started=key}/>
</div>);
`);
try{
 for(const width of [390,1366]){
  const {page,context,errors}=await fixture.open(width,850);
  await page.goto("http://localhost/");
  await page.locator(".study-map").waitFor();
  assert.equal(await page.locator(".study-nodes button").count(),TECHS.length);
  for(const [label,kind] of [["Pesquisas","research"],["Construções","building"]]){
    const group=page.getByRole("group",{name:"Deslocamento · "+label});
    const items=TECHS.filter(t=>t.category==="tec" && t.kind===kind);
    assert.equal(await group.locator("button").count(),items.length);
    await group.locator("button").first().click();
    assert.equal(await page.locator(".study-order button").isEnabled(),kind==="research");
  }
  await page.getByRole("group",{name:"Naves · Pesquisas"}).locator("button").first().click();
  const order=page.locator(".study-order button");
  const name=page.locator(".study-copy h3");
  assert.equal(await name.innerText(),"Sistema de Múltiplos Propulsores");
  assert.match(await page.locator(".study-copy").innerText(),/Conclua primeiro Indústrias de Naves/);
  assert(await order.isDisabled());
  await page.locator(".study-links button").first().click();
  assert.equal(await name.innerText(),"Indústrias de Naves");
  await order.click();
  assert.equal(await page.evaluate(()=>window.started),"fundicaoCacas");
  for(const step of ["Sistema de Múltiplos Propulsores","Fabricação de Corvetas"]){
    await page.locator(".study-links button").last().click();
    assert.equal(await name.innerText(),step);
    assert(await order.isDisabled());
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.mouse.move(1,1);
  await page.waitForTimeout(300);
  if(process.env.GW_CAPTURE)await page.screenshot({path:"study-"+width+".jpg"});
  await page.getByRole("searchbox").fill("construção");
  assert.equal(await page.getByRole("group",{name:/Deslocamento · Pesquisas/}).count(),0);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(width,"OK");
 }
}finally{await fixture.close()}
