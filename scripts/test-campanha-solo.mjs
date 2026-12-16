// node scripts/test-campanha-solo.mjs [--ui]
// O motor usa memória descartável. O teste de interface usa outro perfil,
// sem servidor e sem permitir conexões externas.
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import vm from "node:vm";

const root = new URL("../campanha/",import.meta.url);
const races = {
  humanos:  {right:1, order:{Artemis:3}},
  daharan:  {right:1, order:{Isis:3, Seth:1}},
  rakshasa: {right:0, order:{Thor:3}},
  mech:     {right:1, order:{Caillech:3}},
  insecta:  {right:0, order:{Formiga:14}},
};

function motor() {
  const data = new Map();
  const env = {
    console, URL, document:{getElementById(){},addEventListener(){}}, addEventListener(){},
    localStorage:{
      getItem:k=>data.get(k)??null,
      setItem:(k,v)=>data.set(k,v),
      removeItem:k=>data.delete(k),
    }
  };
  env.window=env;
  vm.createContext(env);
  for (const file of ["data","units","combat","agents","engine","nucleo","missoes","resgate"]) {
    const js=readFileSync(new URL("js/"+file+".js",root),"utf8");
    vm.runInContext(js,env,{filename:file+".js"});
  }
  return env.G;
}

// Chegar ao relatório usando produção, custos, tempo de viagem e recompensas reais.
function patrulha(race, order, rescue) {
  const g=motor();
  g.newGame("Órion",race,1);
  const s=g.S;
  if(rescue) s.roids.metalium++;
  s.tutorialDone=true;
  s.flags.visitTab_planeta=s.flags.visitTab_estaleiro=true;
  const collect=()=>{
    g.checkMissions();
    for(const m of g.storyMissions().slice(0,10)){
      if(g.missionReady(m.id)) assert(g.claimMission(m.id),m.id);
    }
  };
  const until=ready=>{
    while(!ready()){
      assert(s.tick<60,race+" excedeu 60 ticks");
      g.advance();
      collect();
    }
  };
  collect();
  while(s.roids.metalium<5) assert(g.buyRoid("metalium"));
  collect();
  assert(g.startResearch("centroMineracao"));
  assert(g.startResearch("mecanicaQuantica"));
  collect();
  until(()=>g.techDone("centroMineracao"));
  assert(g.startResearch("fundicaoCacas"));
  until(()=>g.techDone("fundicaoCacas"));
  for (const [name,n] of Object.entries(order)) assert(g.queueShips(name,n),name);
  until(()=>!s.build.length);
  assert(g.buyFleetSlot());
  const f=s.fleets[0];
  for(const [name,n] of Object.entries(s.home)){
    if(race==="daharan" && !order[name]) continue;
    assert(g.transferShips(f.id,name,n,true));
  }
  collect();
  assert.equal(g.nextStepMission().id,"m006");
  assert(g.sendFleet(f.id,g.missionFromCampaign()));
  until(()=>s.reports.length);
  const report=s.reports[0];
  assert(report.win,race+" "+report.title);
  assert.equal(s.camp,1);
  assert(g.missionReady("m006"));
  if(race==="daharan"){
    assert.equal(report.battle.official,"indefinido");
    assert.equal(s.stats.neutralized,2);
    assert(!s.stats.killed);
    assert(!g.operationSuccess("humanos",report.battle));
    const noRoider=g.combat(g.playerSide({Isis:3}),{race:"humanos",units:{Artemis:2}});
    assert(!g.operationSuccess("daharan",noRoider));
  }
}

for (const [race,{right,order}] of Object.entries(races)) {
  const g=motor();
  assert(!g.tryRescue(race,1-right).ok,race);
  assert(g.tryRescue(race,right).ok,race);
  assert(!g.S);
  patrulha(race,order,false);
  patrulha(race,order,true);
  // Exercita os 20 objetivos de setor com uma frota ampla, sem medir balanceamento.
  g.newGame("Vega",race,1);
  for(let i=0;i<20;i++){
    const mission=g.missionFromCampaign();
    const units=Object.fromEntries(g.raceUnits().map(u=>[u.nome,2000]));
    assert(g.resolveMission({mission,units}).win,race+" "+mission.name);
    assert.equal(g.S.camp,i+1);
  }
  assert(g.S.campaignDone);
  g.S.stats.killed=0;
  g.S.stats.neutralized=200;
  assert.equal(g.MISSION_BY_ID.m043.check(g.S),race==="daharan");
}
const g=motor();
g.newGame("Carreira antiga","daharan",1);
assert(!g.storyMissions().some(m=>m.type==="link"));
assert(g.trackMissions("social").some(m=>m.id==="m061"));
assert(g.trackMissions("funil").some(m=>m.id==="m063"));
const m=g.S.missions;
m.chapter=7;
m.claimed.m061=true;
for(const mi of g.storyMissions().filter(x=>x.cap<7)) m.claimed[mi.id]=true;
g.save();
assert(g.loadSlot(1));
assert.equal(g.S.missions.chapter,9);
assert(g.S.missions.claimed.m061);
assert(!g.allMissionsDone());
for(const mi of g.storyMissions()) g.S.missions.claimed[mi.id]=true;
assert(g.allMissionsDone());
console.log("Solo OK · 5 raças, 10 aberturas, 10 patrulhas, 100 batalhas de setor e migração");

if (process.argv.includes("--ui")) await testUI();

async function testUI(){
  const {chromium}=await import("playwright");
  const browser=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:"chrome",args:["--disable-webgl"]});
  try {
    const page=await browser.newPage({viewport:{width:1360,height:840},reducedMotion:"reduce"});
    page.setDefaultTimeout(5000);
    const errors=[],requests=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.host!=="solo.test") return route.fulfill({json:[]});
      const local=new URL(url.pathname.slice(1)||"index.html",root);
      const path=fileURLToPath(local);
      requests.push(url.pathname);
      if(!local.href.startsWith(root.href)||!existsSync(path)){
        errors.push(url.pathname);
        return route.fulfill({status:404});
      }
      return route.fulfill({path});
    });
    const click=selector=>page.locator(selector).first().click();
    const fits=async()=>assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await page.goto("https://solo.test/");
    await fits();
    assert(!requests.some(p=>p.endsWith(".glb") || p.endsWith("/ship3d.js")));
    await click("#enable-3d");
    assert.match(await page.locator("#enable-3d").innerText(),/indisponível/);
    await click("#cta-play");
    for (const [race,{right}] of Object.entries(races)){
      const width=["mech","daharan"].includes(race)?360:1360;
      await page.setViewportSize({width,height:820});
      await fits();
      await click("[data-faction="+race+"]");
      await page.fill("#cname","Teste "+race);
      await click("button[type=submit]");
      await click("[data-launch='"+(1-right)+"']");
      assert.equal(await page.evaluate(()=>localStorage.getItem(G.SAVE_PREFIX+1)),null);
      await click("[data-finish]");
      await click("[data-launch='"+right+"']");
      await fits();
      await click("[data-finish]");
      await page.locator(".planet-scene").waitFor();
      assert.deepEqual(await page.evaluate(()=>[G.S.race,G.S.roids.metalium,G.production().metalium,G.S.camp]),[race,4,1000,0]);
      await click(".nextstep [data-act=goto]");
      await click(".nextstep [data-act=claim]");
      await click(".nextstep [data-act=goto]");
      assert.equal(await page.locator(".vessel").count(),12);
      await click(".hangar-head [data-act=tabela]");
      await click(".modal [data-act=close]");
      for(const tab of await page.evaluate(()=>G.tabsNow().map(t=>t[0]))){
        await click("#tabs [data-tab="+tab+"]");
        await fits();
        assert.equal(await page.locator("#content").getAttribute("data-page"),tab);
      }
      await click("#tabs [data-tab=pesquisa]");
      await click('[data-act=research][data-key=centroMineracao]');
      await click('[data-act=techcat][data-cat=tec]');
      await click('[data-act=research][data-key=mecanicaQuantica]');
      assert(await page.evaluate(()=>Boolean(G.S.building && G.S.research)));
      await click('[data-act=exit]');
      await click('[data-act=exit-pause]');
      await page.reload();
      await click('[data-act=load]');
      assert.deepEqual(await page.evaluate(()=>[G.S.name,G.S.roids.metalium,G.S.missions.claimed.m001,G.S.paused]),["Teste "+race,4,true,true]);
      await page.evaluate(()=>{
        G.resolveMission({mission:G.missionFromCampaign(),units:Object.fromEntries(G.raceUnits().map(u=>[u.nome,300]))});
        G.render();
      });
      const link=await page.locator(".mp-invite .primary").getAttribute("href");
      assert.equal(new URL(link).hostname,"rur.galacticwar.com.br");
      assert.equal(new URL(link).searchParams.get("tab"),"cadastro");
      await page.evaluate(()=>{G.stopClock();localStorage.clear()});
      await page.reload();
    }
    await click("[data-skip]");
    assert.equal(await page.evaluate(()=>G.S.roids.metalium),3);
    await page.reload();
    await click("[data-act=new]");
    await click("[data-faction=insecta]");
    await click("[data-skip]");
    assert.deepEqual(await page.evaluate(()=>[G.slotInfo(1).race,G.slotInfo(2).race]),["humanos","insecta"]);
    assert.deepEqual(errors,[]);
    console.log("Interface OK · navegação, repetição, economia, gravação, retomada e convite para o RUR");
  }finally{
    await browser.close();
  }
}
