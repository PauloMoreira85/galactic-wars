// node --import tsx scripts/test-missions.mjs
// Catálogos reais, estados de planeta em memória e navegação local sem servidor.
import assert from "node:assert/strict";
import {MISSIONS} from "../server/src/game/missions.ts";
import {TECHS,TECH_BY_KEY,upgradeCost,upgradeTicks,reqsMet,espionageLevel} from "../server/src/game/tech.ts";
import {STARTING,nextRoidCost,nextFleetSlotCost} from "../server/src/game/constants.ts";
import {AGENTS} from "../server/src/game/agents.ts";
import {unitsOfRace,isUnitUnlocked} from "../server/src/game/catalog.ts";
import {RACE_KEYS} from "../server/src/game/races.ts";
import {missionPlan} from "../client/src/pages/missionPlan.ts";
import {launchFixture} from "./browser-fixture.mjs";

const missions=MISSIONS.map(({done,...m})=>({...m,done:false}));
const stock={metalium:STARTING.metalium,carbonum:STARTING.carbonum,plutonium:STARTING.plutonium};
function planet(levels={},race="humanos"){
  const tech=TECHS.map(t=>{
    const level=levels[t.key]??0;
    const maxed=level>=t.max;
    const cost=upgradeCost(t,level);
    const affordable=Object.keys(cost).every(k=>cost[k]<=stock[k]);
    const ok=reqsMet(t,levels);
    return {...t,level,maxed,cost,affordable,reqsMet:ok,ticks:upgradeTicks(t,level),
      requires:t.requires.map(r=>({name:TECH_BY_KEY[r.key].name,level:r.level})),canStart:!maxed && affordable && ok};
  });
  const units=unitsOfRace(race).map(u=>({name:u.nome,total:0,unlocked:isUnitUnlocked(race,u,levels),
    cost:{metalium:u.m,carbonum:u.c,plutonium:u.p},ticks:u.ticks}));
  return {tech,units,queue:[],sabotageEffects:[],agents:{counts:{}},effects:{espionage:espionageLevel(levels)},
    game:{roundStartAt:null,tickNumber:0,roundEnded:false},
    planet:{id:"demo",resources:stock,protection:{active:true,ticksLeft:72},fleetSlots:0,nextFleetSlotCost:nextFleetSlotCost(0),
      roids:{total:6},nextRoidCost:{metalium:nextRoidCost("metalium",3).metalium,
        carbonum:nextRoidCost("carbonum",2).carbonum,plutonium:nextRoidCost("plutonium",1).plutonium}}};
}
const techOrder=key=>({kind:"tech",key,techKind:TECH_BY_KEY[key].kind,ticksRemaining:9});
const start=planet();
const plan=(view,preview=false)=>missionPlan(missions,view,preview);
assert.equal(plan(start).remaining.length,24);
assert.equal(plan(start,true).next,undefined);
assert(plan(start,true).remaining.every(t=>!t.action));
assert.equal(plan(start).next.action.target,"centroMineracao");
assert.match(plan(start).next.detail,/2\.500 Metalium .*2\.500 Carbonum .*12 ticks/);
const building={...start,queue:[techOrder("centroMineracao")]};
assert.equal(plan(building).next.action.target,"mecanicaQuantica");
assert.equal(plan(building).byKey.get("m_fabrica").status,"waiting");
const both={...start,queue:[...building.queue,techOrder("mecanicaQuantica")]};
assert.equal(plan(both).next.key,"m_news");
assert.equal(plan(both).remaining.filter(t=>t.status==="running").length,2);
assert.equal(plan({...start,queue:[techOrder("mecanicaQuantica")]}).next.key,"m_fundicao");
for(const key of ["m_envio","m_combate","m_sabotar","m_espionar"]){
  assert.equal(plan(start).byKey.get(key).action,undefined);
  assert.match(plan(start).byKey.get(key).hint,/72 ticks/);
}
for(const race of RACE_KEYS){
  const native=planet({},race);
  const ship=plan(native).byKey.get("m_nave1");
  assert(ship.detail.startsWith(native.units.find(u=>u.unlocked).name));
  native.queue=[{kind:"ship",ticksRemaining:2,label:"1 nave"}];
  assert.equal(plan(native).byKey.get("m_nave1").status,"running");
}
const empty=planet();
empty.planet.resources={metalium:0,carbonum:0,plutonium:0};
for(const row of empty.tech) {row.affordable=false;row.canStart=false;}
assert.equal(plan(empty).next.key,"m_news");
for(const key of ["m_fundicao","m_desloc","m_roids5","m_nave1","m_frota"]) assert(!plan(empty).byKey.get(key).action);
const allBut=key=>missions.map(m=>({...m,done:m.key!==key}));
const last=missionPlan(allBut("m_envio"),start,false);
assert.equal(last.next,undefined);
assert.equal(last.remaining.length,1);
assert.equal(last.focus.status,"waiting");
const full=planet({centroMineracao:1,extracaoCristal:1,minaCristal:1});
full.planet.resources={metalium:50000,carbonum:50000,plutonium:50000};
for(const t of full.tech) {t.affordable=true;t.canStart=t.reqsMet && !t.maxed;}
assert.equal(plan(full).byKey.get("m_plutonium").action.target,"fusaoEonio");
assert.equal(plan(full).byKey.get("m_intel").action.target,"pesqEscolaEspionagem");
const intel=planet({pesqEscolaEspionagem:1,centralInteligencia:1,pesqTreinamentoPadrao:1,servicoSecreto:1});
intel.planet.protection={active:false,ticksLeft:0};
intel.agents.counts.P=1;
assert.equal(plan(intel).byKey.get("m_sabotar").action.target,"pesqTaticasSabotagem");
assert.equal(plan(intel).byKey.get("m_espionar").action.target,"spy-training");
const training={...intel,queue:[{kind:"agent",shipClass:"AE",label:"1 CO",ticksRemaining:3}]};
assert.equal(plan(training).byKey.get("m_agente").status,"running");
assert.equal(plan(training).byKey.get("m_espionar").action,undefined);
assert.equal(plan({...intel,agents:{counts:{AE:1,P:1}}}).byKey.get("m_espionar").action.target,"spy");
assert.equal(plan({...intel,queue:[{kind:"agent",shipClass:"CE",label:"1 CE",ticksRemaining:4}]}).byKey.get("m_ce").status,"running");
console.log("OK · 24 missões, filas, proteção, estoque, requisitos e roiders das 5 raças");

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {NextMission, Missoes, useMissions} from "./src/pages/Missoes";
import {Inteligencia} from "./src/pages/Inteligencia";
import "./src/styles.css";
import "./src/theme-orbital-dashboard.css";
import "./src/pages/game-pages.css";
function Demo(){
  const [view,setView]=React.useState(null);
  const [target,open]=React.useState("");
  window.setView=setView;
  const feed=useMissions(view,true,true);
  const onOpen=(dest,key)=>{document.body.dataset.target=key;if(dest==="intel")open(key);};
  return <div className="layout gw-dash-orbital command-ui planet-overview" style={{display:"block"}}><main className="content sec-missoes">
    {target?<Inteligencia guide={{target,onBack:()=>open(""),onDismiss:()=>open("")}} onChanged={()=>{}}/>:<>
      <NextMission feed={feed} onOpen={onOpen} onList={()=>{}}/>
      <Missoes feed={feed} groupUrl="https://chat.whatsapp.com/test" onOpen={onOpen}/>
    </>}
  </main></div>
}
createRoot(document.querySelector("#root")).render(<Demo/>);
`);
try {
  for(const width of [390,1366]){
    const {page,context,errors}=await fixture.open(width,850);
    let rows=missions;
    await page.route("**/api/game/missions",route=>route.fulfill({json:{missions:rows}}));
    await page.route("**/api/game/agents",route=>route.fulfill({json:{
      catalog:Object.values(AGENTS).map(a=>({...a,count:a.key==="P"?1:0,cost:stock,unlocked:a.level<=2})),
      training:[],protection:{ce:0,roids:6,needed:3},resources:stock,
    }}));
    await page.goto("http://localhost/");
    await page.waitForFunction(()=>!!window.setView);
    const update=view=>page.evaluate(v=>window.setView(v),view);
    await update({...start,game:{...start.game,roundEnded:true}});
    await page.getByText(/Round encerrado/).waitFor();
    assert.equal(await page.locator(".mission-chapter button,.next-mission").count(),0);
    assert.match(await page.getByRole("link",{name:/Entrar no grupo/}).getAttribute("href"),/^https:\/\/chat.whatsapp.com\//);
    const waiting={...start.game,preparing:true,roundStartAt:new Date(Date.now()+3600000).toISOString()};
    await update({...start,game:waiting});
    await page.getByText(/recompensas entram a partir do tick 1/).waitFor();
    await page.locator(".next-mission button").last().click();
    assert.equal(await page.locator("body").getAttribute("data-target"),"centroMineracao");
    rows=missions.map(m=>m.key==="m_news"?{...m,rewardPending:true}:m);
    await update({...both,game:waiting});
    await page.getByText(/Pagamento no tick 1/).waitFor();
    assert.equal(await page.getByText(/Recebido/).count(),0);
    await page.locator(".next-mission").getByText("Explore a galáxia").waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    rows=missions;
    await update({...start,game:waiting,progressResetAt:"2026-12-16T19:30:00.000Z"});
    await page.locator(".next-mission").getByText("Construa a Fundição de Metalium").waitFor();
    assert.equal(await page.getByText(/Pagamento no tick 1/).count(),0);
    await update(building);
    await page.locator(".next-mission").getByText(/Pesquise Propulsores/).waitFor();
    await page.locator(".next-mission button").last().click();
    assert.equal(await page.locator("body").getAttribute("data-target"),"mecanicaQuantica");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await update(both);
    await page.locator(".next-mission").getByText("Leia as Notícias").waitFor();
    rows=allBut("m_espionar");
    await update(intel);
    await page.locator(".next-mission").getByText("Treine um Coordenador de Operação").waitFor();
    await page.locator(".next-mission button").last().click();
    await page.locator('[data-guide-action=true]').getByText("Coordenador de Operação (CO)").waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(width,"OK · encerramento, preparação, prêmios pendentes, filas e guia de espionagem");
  }
} finally {await fixture.close();}
