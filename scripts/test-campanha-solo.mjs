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

function motor(random = Math.random) {
  const data = new Map();
  const env = {
    Math:Object.assign(Object.create(Math),{random}),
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
function patrulha(race, order, rescue, accelerated=false) {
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
      if (accelerated) {
        const event=g.tutorialEvent();
        assert(event,race+" sem próximo evento no tick "+s.tick);
        g.advanceTutorial(event.at);
        assert.equal(s.tick,event.at+event.ticks);
      } else g.advance();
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
  until(()=>f.status==="base");
  assert.equal(g.tutorialEvent(),null);
  return JSON.stringify([s.tick,s.roids,s.res,s.tech,f.units,s.stats.built]);
}

for (const [race,{right,order}] of Object.entries(races)) {
  const g=motor();
  assert(!g.tryRescue(race,1-right).ok,race);
  assert(g.tryRescue(race,right).ok,race);
  assert(!g.S);
  patrulha(race,order,false);
  assert.equal(patrulha(race,order,true,true),patrulha(race,order,true),race+" com e sem aceleração");
  // Exercita os 20 objetivos de setor com uma frota ampla, sem medir balanceamento.
  g.newGame("Vega",race,1);
  for(let i=0;i<20;i++){
    const mission=g.missionFromCampaign();
    const units=Object.fromEntries(g.raceUnits().map(u=>[u.nome,2000]));
    if (mission.boss) {
      const npc=g.npcFor(mission),spec=g.sectorBosses[g.campaignMission(i).sector.id];
      assert.deepEqual(npc.detachment,spec.formation);
      for(const [ship,n] of Object.entries(spec.formation)) {
        assert(npc.ships[ship]>=n);
        assert.equal(npc.base[ship],npc.ships[ship]);
      }
    }
    const victory=g.resolveMission({mission,units});
    assert(victory.win,race+" "+mission.name);
    assert.equal(victory.summary.campIndex,i);
    assert.equal(g.S.camp,i+1);
  }
  assert(g.S.campaignDone);
  g.S.stats.killed=0;
  g.S.stats.neutralized=200;
  assert.equal(g.MISSION_BY_ID.m043.check(g.S),race==="daharan");
}
{
  const engine=motor();
  engine.newGame("Pioneiro","humanos",1);
  const s=engine.S;
  assert.equal(engine.tutorialEvent(),null);
  assert(engine.startResearch("centroMineracao"));
  assert(engine.startResearch("mecanicaQuantica"));
  const expected=engine.tutorialEvent();
  assert.equal(expected.ticks,Math.min(s.building.left,s.research.left));
  engine.isOwner=()=>false;
  engine.advanceTutorial(0);
  assert.equal(s.tick,0);
  engine.isOwner=()=>true;
  s.paused=true;
  engine.advanceTutorial(0);
  assert.equal(s.tick,0);
  s.paused=false;
  s.lastTickAt=Date.now()-engine.TICK_MS;
  engine.advanceTutorial(0);
  assert.equal(s.tick,1,"a virada real tem precedência");
  engine.advanceTutorial(0);
  assert.equal(s.tick,1,"descarta clique repetido");
  s.tick=engine.NEWBIE_PROTECTION_TICKS;
  assert.equal(engine.tutorialEvent(),null);
  const target={kind:"camp",idx:4};
  const npc=engine.npcFor(target);
  delete npc.detachment;
  npc.ships={Ares:1};
  engine.save();
  assert(engine.loadSlot(1));
  assert.equal(JSON.stringify(engine.npcFor(target).ships),'{"Ares":1}',"mantém o chefe da carreira antiga");
}
{
  const sim=motor();
  sim.newGame("Vega","humanos",1);
  sim.checkMissions();
  const s=sim.S, yesterday=new Date();
  yesterday.setDate(yesterday.getDate()-1);
  s.stats.lastVisitReward=sim.localDayKey(yesterday);
  s.stats.visitStreak=1;
  const before=s.res.plutonium;
  const daily=sim.periodState("daily");
  assert.equal(new Set(daily.picks).size,3);
  assert(daily.picks.includes("t01"));
  assert(sim.claimPeriodMission("t01"));
  assert.equal(s.res.plutonium,before+500);
  assert.equal(s.stats.visitStreak,2);
  assert.equal(sim.visitBonus(12),3000);
  assert(!sim.claimPeriodMission("t01"));
  s.camp=1;
  s.incidentAt=s.tick=1;
  s.offline=true;
  sim.incidentTick();
  assert(!s.incident);
  s.offline=false;
  sim.incidentTick();
  assert(s.incident && s.incident.kind!=="invasao");
  assert(sim.respondIncident(s.incident.id,"skip"));
  const roids=s.roids.metalium;
  s.incident={kind:"campo",id:31,resource:"metalium"};
  assert(!sim.respondIncident(30,"mine"));
  assert(sim.respondIncident(31,"mine"));
  assert(!sim.respondIncident(31,"mine"));
  assert.equal(s.roids.metalium,roids+1);
  s.incident={kind:"resgate",id:32};
  s.res.plutonium=999;
  assert(!sim.respondIncident(32,"rescue"));
  assert(sim.respondIncident(32,"relay"));
  s.incident={kind:"invasao",id:33};
  assert(!sim.respondIncident(33,"intercept"));
  s.tick=sim.NEWBIE_PROTECTION_TICKS;
  assert(sim.respondIncident(33,"intercept"));
  assert.equal(s.raids.length,1);
  assert.equal(s.raids[0].left,4);
  console.log("Diário OK · sequência, coleta única, resgate, mineração e defesa opcional");
}

// Forçar o sorteio comum a falhar. Só o roteiro pode iniciar a primeira defesa.
function defenseSave(tick,race="humanos") {
  const g=motor(()=>0.5);
  g.newGame("Vega",race,1);
  const s=g.S;
  s.tick=tick;
  s.camp=2;
  s.tutorialDone=true;
  for(const mi of g.chapterMissions(1)) if(mi.id!=="m011"){
    s.missions.done[mi.id]=tick;
    s.missions.claimed[mi.id]=true;
  }
  g.save();
  assert(g.loadSlot(1));
  assert.equal(g.nextStepMission().id,"m011");
  return g;
}
for (const race of Object.keys(races)) {
  const g=defenseSave(70,race);
  g.S.home=Object.fromEntries(g.raceUnits().map(u=>[u.nome,50]));
  g.advance();
  assert.equal(g.S.raids.length,0);
  g.advance();
  assert.equal(g.S.tick,72);
  assert.equal(g.S.raid.left,4);
  assert(g.S.flags.radarSeen);
  assert(g.loadSlot(1));
  for(const left of [3,2,1]){
    g.advance();
    assert.equal(g.S.raids.length,1);
    assert.equal(g.S.raid.left,left);
    assert(!g.missionReady("m011"));
  }
  g.advance();
  assert.equal(g.S.tick,76);
  assert.equal(g.S.stats.raidsHeld,1,race);
  assert(g.missionReady("m011"));
  assert(g.claimMission("m011"));
  assert(!g.claimMission("m011"));
  assert(g.S.missions.chapter>1);
  g.advance();
  assert.equal(g.S.raids.length,0);
}
{
  const g=defenseSave(99);
  delete g.S.stats.raidsHeld;
  delete g.S.stats.raidsLost;
  g.save();
  assert(g.loadSlot(1));
  g.S.roids.metalium=25; // alvo com roids suficientes para permitir saque mesmo com a guarnição aliada
  assert(!g.retryFirstDefense());
  g.advance();
  assert.equal(g.S.raid.left,4);
  for(let i=0;i<4;i++)g.advance();
  assert.equal(g.S.stats.raidsLost,1);
  assert(!g.missionReady("m011"));
  assert(g.loadSlot(1));
  g.S.paused=true;
  assert(!g.retryFirstDefense());
  g.S.paused=false;
  g.isOwner=()=>false;
  assert(!g.retryFirstDefense());
  g.isOwner=()=>true;
  g.S.home={Artemis:400,Perseu:200};
  assert(g.retryFirstDefense());
  assert(!g.retryFirstDefense());
  assert.equal(g.S.raids.length,1);
  assert.equal(g.S.raid.left,4);
  for(let i=0;i<4;i++)g.advance();
  assert(g.missionReady("m011"));
  assert(!g.retryFirstDefense());
}
{
  const g=defenseSave(70);
  g.S.lastTickAt=Date.now()-29*g.TICK_MS;
  g.catchUp(true);
  assert.equal(g.S.tick,99);
  assert.equal(g.S.stats.raidsLost,0);
  assert.equal(g.S.raids.length,0);
  g.npcFor({kind:"camp",idx:2}).morale=20;
  g.S.lastTickAt=Date.now()-6*g.TICK_MS;
  g.catchUp(false);
  assert.equal(g.S.raid.left,4);
  assert.notEqual(g.S.raid.src,"c2");
  const other=defenseSave(99);
  const incoming=other.launchRaid(other.raidSource(),3);
  other.advance();
  assert.equal(other.S.raids.length,1);
  assert.equal(other.S.raid.id,incoming.id);
  const earlier=defenseSave(99);
  delete earlier.S.missions.claimed.m010;
  earlier.advance();
  assert.equal(earlier.S.raids.length,0);
  earlier.S.stats.raidsHeld=1;
  assert(earlier.claimMission("m010"));
  earlier.advance();
  assert(earlier.missionReady("m011"));
  assert.equal(earlier.S.raids.length,0);
}
console.log("Defesa OK · ticks 72 e 76, cinco raças, carreira no tick 99, retorno, nova tentativa e recompensa única");

const g=motor();
g.newGame("Carreira antiga","daharan",1);
assert(!g.storyMissions().some(m=>m.type==="link"));
assert(g.trackMissions("social").some(m=>m.id==="m061"));
assert(g.trackMissions("funil").some(m=>m.id==="m063"));
assert.equal(g.trackMissions("funil")[0].id,"m067");
assert.equal(new URL(g.LINKS.round).searchParams.get("tab"),"cadastro");
g.cloud={isLogged:()=>true};
assert.equal(new URL(g.LINKS.round).searchParams.get("tab"),"entrar");
delete g.cloud;
const m=g.S.missions;
m.chapter=7;
m.claimed.m061=true;
m.claimed.m063=true;
for(const mi of g.storyMissions().filter(x=>x.cap<7)) m.claimed[mi.id]=true;
g.save();
assert(g.loadSlot(1));
assert.equal(g.S.missions.chapter,9);
assert(g.S.missions.claimed.m061);
assert(g.S.missions.claimed.m063);
assert(!g.S.missions.claimed.m067);
assert(!g.allMissionsDone());
for(const mi of g.storyMissions()) g.S.missions.claimed[mi.id]=true;
assert(g.allMissionsDone());
console.log("Solo OK · 5 raças, 10 aberturas, 15 patrulhas, 100 batalhas de setor e migração");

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
    const classic=async(selector,source,tab="cadastro")=>{
      const url=new URL(await page.locator(selector).getAttribute("href"));
      assert.equal(url.origin+url.pathname,"https://galacticwar.com.br/jogar");
      assert.equal(url.searchParams.get("tab"),tab);
      assert.equal(url.searchParams.get("utm_source"),"campanha");
      assert.equal(url.searchParams.get("utm_campaign"),source);
    };
    await page.goto("https://solo.test/");
    await fits();
    assert.deepEqual(await page.locator(".act-cards a").evaluateAll(items=>items.map(a=>a.id)),["act-cl","act-rur"]);
    await classic("#act-cl","multijogador");
    assert.match(await page.locator("#act-rur").innerText(),/5 segundos/);
    await page.evaluate(()=>localStorage.setItem("gw_conta_token","fake-local"));
    await page.reload();
    await classic("#act-cl","multijogador","entrar");
    await page.evaluate(()=>localStorage.removeItem("gw_conta_token"));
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
      await classic(".mp-invite a[data-link=round]","aurora");
      assert.equal(await page.locator(".mp-invite a[data-link=rur]").count(),0);
      const advanced=await page.evaluate(()=>{
        const div=document.createElement("div");
        div.innerHTML=G.trackList("funil");
        return [div.querySelector("a").dataset.link,div.querySelector("details").open,
          div.querySelector("details a").dataset.link];
      });
      assert.deepEqual(advanced,["round",false,"rur"]);
      assert.equal(await page.locator("[data-act=tutorial-next]").count(),0);
      const snapshot=()=>page.evaluate(()=>JSON.stringify([G.S.tick,G.S.res,G.S.home,G.S.fleets,G.S.npc,G.S.camp]));
      const before=await snapshot();
      await click("[data-training]");
      await click('[data-plan="0"]');
      await page.locator(".drill-options .missed").waitFor();
      await click('[data-plan="1"]');
      await click('.drill [data-act=close]');
      await page.reload();
      await click('[data-act=load]');
      await click("[data-training]");
      await click('[data-plan="2"]');
      await click('[data-continue]');
      await click('[data-plan="0"]');
      await classic('.drill-result a[data-link=round]',"aurora-concluida");
      await click(".drill-result button");
      assert(await page.evaluate(()=>G.academyComplete() && G.S.badges.includes("Insígnia da Aurora")));
      await classic(".mp-invite a.primary","planeta");
      assert.equal(await page.locator(".mp-invite a[data-link=rur]").count(),0);
      await click('#tabs [data-tab=mapa]');
      assert.equal(await page.locator('.orbit-stop.taken').count(),1);
      for (const sector of [1,2,3,0]){
        await click('[data-sector="'+sector+'"]');
        await click('.command-post');
        await page.locator('.boss-intel').waitFor();
        assert.equal(await page.locator('.dossier [data-act=mission-camp]').count(),0);
        await fits();
      }
      assert.equal(await snapshot(),before,"treino e consulta não alteram economia, frotas ou defesas");
      await click('[data-destination="0"]');
      await click('[data-review]');
      await click('[data-v=skip]');
      await page.locator(".victory-record").waitFor();
      await classic(".cta-line a[data-link=round]","pos-vitoria");
      await click(".victory-record [data-locate]");
      await page.locator('.orbit-stop.current[aria-pressed=true]').waitFor();
      const links=await page.evaluate(()=>{
        G.S.camp=G.campaignTotal();
        const div=document.createElement("div");
        div.innerHTML=G.multiplayerPanel();
        return Array.from(div.querySelectorAll("a"),a=>[a.dataset.link,a.classList.contains("primary")]);
      });
      assert.deepEqual(links,[["round",true],["rur",false]]);
      await page.evaluate(()=>{G.stopClock();localStorage.clear()});
      await page.reload();
    }
    await click("[data-skip]");
    assert.equal(await page.evaluate(()=>G.S.roids.metalium),3);
    await click('#tabs [data-tab=diario]');
    assert.equal(await page.locator('.day-task').count(),3);
    await click('[data-guide]');
    await click('#tabs [data-tab=comando]');
    assert.equal(await page.locator(".lyra").count(),0);
    await click('#tabs [data-tab=diario]');
    await click('[data-guide]');
    await click('#tabs [data-tab=comando]');
    assert.equal(await page.locator(".lyra").count(),1);
    await click('#tabs [data-tab=pesquisa]');
    await click('[data-act=research][data-key=centroMineracao]');
    await click('[data-act=tutorial-next]');
    await page.locator(".solo-reward").waitFor();
    assert.equal(await page.evaluate(()=>G.S.tick),3);
    await page.reload();
    await click("[data-act=new]");
    await click("[data-faction=insecta]");
    await click("[data-skip]");
    assert.deepEqual(await page.evaluate(()=>[G.slotInfo(1).race,G.slotInfo(2).race]),["humanos","insecta"]);
    for (const width of [360,1360]) {
      await page.setViewportSize({width,height:820});
      await page.evaluate(()=>{
        G.stopClock();
        G.newGame("Vega","humanos",1);
        const s=G.S;
        s.camp=2; s.tick=99; s.tutorialDone=true;
        s.roids.metalium=25;
        for(const m of G.chapterMissions(1)) if(m.id!=="m011"){
          s.missions.done[m.id]=s.tick;
          s.missions.claimed[m.id]=true;
        }
        G.save();
        G.loadSlot(1);
        G.ui.tab="comando";
        G.render();
      });
      const defense=page.locator(".nextstep");
      assert.match(await defense.innerText(),/próximo tick \(100\)/);
      await page.evaluate(()=>{G.advance();G.render()});
      assert.match(await defense.innerText(),/Ataque no tick 104/);
      await page.evaluate(()=>{for(let i=0;i<4;i++)G.advance();G.render()});
      await fits();
      await click('[data-act="retry-defense"]');
      assert.equal(await page.locator('[data-act="retry-defense"]').count(),0);
      assert.match(await defense.innerText(),/Ataque no tick 108/);
      await page.evaluate(()=>{
        G.S.home={Artemis:400,Perseu:200};
        for(let i=0;i<4;i++)G.advance();
        G.render();
      });
      await click('.nextstep [data-act="claim"][data-id="m011"]');
      assert(await page.evaluate(()=>G.S.missions.chapter>1));
      await fits();
    }
    assert.deepEqual(errors,[]);
    console.log("Interface OK · navegação, repetição, economia, gravação, retomada, Clássico e RUR avançado");
  }finally{
    await browser.close();
  }
}
