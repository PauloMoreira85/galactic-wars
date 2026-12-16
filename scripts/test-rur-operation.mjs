// node --import tsx scripts/test-rur-operation.mjs [--ui]
// --ui usa o build em client/dist. Todas as partidas usam SQLite descartável.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { copyFileSync,existsSync,mkdtempSync,rmSync,writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const quick=!process.argv.includes("--main");
const ui=quick && process.argv.includes("--ui");
const file=fileURLToPath(import.meta.url);
if(quick) execFileSync(process.execPath,["--import","tsx",file,"--main"],{stdio:"inherit"});
const dir=mkdtempSync(join(tmpdir(),"gw-rur-guide-"));
const schema=join(dir,"schema.prisma"), database=join(dir,"local.db");
Object.assign(process.env,{
  DATABASE_URL:"file:"+database.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"local.env"),
  NODE_ENV:"test",JWT_SECRET:"isolated-rur-test",UNIT_TABLE:"2010",TICK_INTERVAL_SECONDS:quick?"5":"3600",
  ROUND_TICKS:"1200",DAILY_SCHEDULE:String(quick),RUR_PREFILL:String(quick),
  RUR_BOTS_PER_GALAXY:quick?"2":"0",ALLOW_MULTI_ACCOUNT:"true",
});
copyFileSync(fileURLToPath(new URL("../server/prisma/schema.prisma",import.meta.url)),schema);
writeFileSync(database,"");
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "db","push","--schema",schema,"--skip-generate"],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {signToken}=await import("../server/src/auth.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {startingPlanet}=await import("../server/src/game/round.ts");
const {planetScore}=await import("../server/src/game/score.ts");
const {operationStep,reachable,starterShip}=await import("../client/src/pages/rurPlan.ts");
const app=express();
app.use(express.json());
app.use("/api/game",gameRouter);
const dist=fileURLToPath(new URL("../client/dist/",import.meta.url));
if(ui){
  assert(existsSync(join(dist,"index.html")),"Compile o cliente antes de usar --ui.");
  const {publicRaces}=await import("../server/src/game/races.ts");
  app.get("/api/auth/races",(_,res)=>res.json({races:publicRaces()}));
  app.get("/jogar",(_,res)=>res.sendFile(join(dist,"index.html")));
  app.use(express.static(dist));
}
const listener=app.listen(0,"127.0.0.1");
await once(listener,"listening");
const base="http://127.0.0.1:"+listener.address().port;
const start=new Date(Date.now()-420_000);
async function player(name,galaxy,slot=1){
  const user=await db.user.create({data:{
    username:name,email:name+"@example.invalid",password:"unused",raceRound:start,
    planet:{create:{name:"Órbita "+name,galaxy,system:1,slot,...startingPlanet()}},
  },include:{planet:true}});
  return {id:user.planet.id,token:signToken(user.id)};
}
async function get(path,user,status=200) {
  const res=await fetch(base+"/api/game/"+path,{headers:user?{Authorization:"Bearer "+user.token}:{}});
  const body=await res.json();
  assert.equal(res.status,status,path+" "+(body.error||""));
  return body;
}
const tick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
const attack=(a,b,winner,when,n=0)=>db.battleReport.create({data:{
  attackerPlanetId:a.id,defenderPlanetId:b.id,report:"{}",tick:when,winner,
  attackerName:"A",attackerCoords:"1:1:1",defenderName:"B",defenderCoords:"2:1:1",
  capturedMetalium:n,capturedCarbonum:n,capturedPlutonium:n,
}});

try{
  await db.gameState.create({data:{tickNumber:84,roundStartAt:start}});
  const a=await player("Vega",1),b=await player("Altair",2),c=await player("Orion",1,2);
  await get("round-results",null,401);
  await get("round-results",a,409);
  const view=await get("me",a);
  if(quick){
    assert.equal(view.rur.firstAttackTick,null);
    assert.equal(operationStep(view,1).focus,"ship");
    const ship=starterShip(view);
    assert(ship.unlocked && !ship.captured && !ship.roider);
    assert.equal(operationStep({...view,queue:[{kind:"ship",ticksRemaining:3}]},1).focus,"fg-criar");
    const ready={...view,planet:{...view.planet,fleetSlots:1},units:[{...ship,total:1,count:1}],rur:{...view.rur,docked:1}};
    assert.equal(operationStep(ready,1).focus,"fg-transferir");
    ready.rur.loaded=true;
    assert.equal(operationStep(ready,1).focus,"fg-enviar");
    assert.equal(operationStep(ready,0).page,"galaxia");
    ready.planet.protection={active:true,ticksLeft:7};
    assert.match(operationStep(ready,1).hint,/#91/);
    const options=reachable({ranking:[{coords:"1:1:2",inRange:true},{coords:"2:1:1",inRange:true},
      {coords:"3:1:1",inRange:false},{coords:"2:1:2",inRange:true,ally:true},{coords:"3:2:1"}]},"1:1:1");
    assert.deepEqual(options.map(o=>o.coords),["2:1:1"]);
    const f=await db.fleet.create({data:{ownerPlanetId:c.id,originGalaxy:1,originSystem:1,originSlot:2,
      targetGalaxy:2,targetSystem:1,targetSlot:1,units:JSON.stringify({[ship.name]:5}),
      departTick:85,arriveTick:87,launchTick:85,status:"scheduled"}});
    assert.equal((await get("me",c)).rur.launchTick,85);
    await db.fleet.update({where:{id:f.id},data:{status:"outbound",fake:true}});
    assert.equal((await get("me",c)).rur.arrivalTick,null);
    await db.fleet.update({where:{id:f.id},data:{fake:false,mission:"transport"}});
    assert.equal((await get("me",c)).rur.arrivalTick,null);
    await db.fleet.update({where:{id:f.id},data:{mission:"attack"}});
    assert.equal((await get("me",c)).rur.arrivalTick,87);
    assert.equal((await get("me",a)).rur.arrivalTick,null);
    if(ui) await play(a,ship);
  }else assert(!("rur" in view));
  await attack(a,b,"ally-defense",85,80);
  await attack(a,c,"defense",86,40);
  await attack(c,a,"engaged",87,12);
  if(quick) assert.equal((await get("me",a)).rur.firstAttackTick,null);
  await tick(91);
  await attack(a,b,"engaged",89,2);
  await attack(a,b,"engaged",90,1);
  if(quick) assert.equal((await get("me",a)).rur.firstAttackTick,89);
  await tick(1200);
  assert(!("rur" in await get("me",a)));
  const ended=await get("round-results",a);
  if(quick){
    assert.deepEqual(ended.rur,{initialScore:planetScore(startingPlanet(),{}),initialRoids:6,targets:1,captured:9,firstAttackTick:89});
    assert.equal((await get("round-results",b)).rur.captured,0);
    assert.equal((await get("round-results",b)).rur.firstAttackTick,null);
    assert(!JSON.stringify(ended.rur).includes(b.id));
    if(ui) await play(a,null);
  }else assert(!("rur" in ended));
  console.log(quick?"RUR OK · operação, alcance, proteção, fintas, agendamentos, capturas e privacidade":"Round normal OK · sem campos do RUR");
} finally {
  listener.close();await db.$disconnect();rmSync(dir,{recursive:true,force:true});
}

async function play(user,ship){
  const {chromium}=await import("playwright");
  const browser=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:"chrome",args:["--disable-gpu"]});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:"reduce",serviceWorkers:"block"});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(8500);
    page.on("dialog",d=>d.accept());
    if(!ship) await page.addInitScript(token=>localStorage.setItem("gw_token",token),user.token);
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.host!=="rur.test") return route.abort();
      // Simula só o cadastro, usando a conta já criada no banco descartável.
      if(url.pathname==="/api/auth/register") return route.fulfill({json:{token:user.token,username:"Vega"}});
      const response=await route.fetch({url:base+url.pathname+url.search,maxRedirects:0});
      await route.fulfill({response});
    });
    const shot=async name=>{
      if(process.env.RUR_PREVIEWS)await page.screenshot({path:join(process.env.RUR_PREVIEWS,name+".jpg"),quality:88});
    };
    const narrow=async sel=>{
      await page.setViewportSize({width:390,height:844});
      assert(await page.locator(sel).evaluate(el=>el.scrollWidth<=el.clientWidth+2));
      await shot(ship?"celular":"resultado-celular");
      await page.setViewportSize({width:1440,height:950});
    };
    try{
      await page.goto("http://rur.test/jogar"+(ship?"?tab=cadastro":""));
      if(!ship){
        await page.waitForSelector(".rur-summary");
        assert.equal(await page.locator(".rur-summary dd").last().textContent(),"9");
        assert.match(await page.locator(".rur-group").getAttribute("href"),/^https:\/\/chat\.whatsapp\.com\//);
        assert.match(await page.locator(".finale-next > a").getAttribute("href"),/^https:\/\/galacticwar\.com\.br\//);
        await shot("resultado");await narrow(".round-finale");
      }else{
        await page.fill("input[autocomplete=name]","Comandante Vega");
        await page.fill("input[type=email]","vega@example.invalid");
        await page.fill("input[type=tel]","11000000000");
        await page.fill("input[type=password]","Teste-RUR-123!");
        await page.click("form .access-submit");
        await page.fill('input[placeholder="Ex. Orion"]',"Vega");
        await page.fill('input[placeholder="Ex. Vega"]',"Órbita Vega");
        await page.click("form .access-submit");
        await page.waitForSelector("dialog.gw-welcome[open] .rur-coach");
        assert.equal(await page.locator("dialog.gw-welcome .rur-coach").count(),1);
        await shot("boas-vindas");
        await page.click('button[aria-label="Fechar boas-vindas"]');
        const next=page.locator(".rur-next");
        await page.waitForSelector(".rur-progress summary");
        await page.click(".rur-progress summary");
        await shot("lyra");await narrow(".rur-coach");
        await page.click(".rur-fold");await page.reload();await page.click(".rur-open");
        await next.click();
        await page.locator('[data-guide-ship=true] input').fill("5");
        await page.locator('[data-guide-ship=true] [data-guide-focus]').click();
        await page.getByText("Naves em produção",{exact:true}).waitFor();
        await next.click();
        await page.click('#fg-criar button');
        await page.getByText("Ver fila",{exact:false}).first().waitFor();
        await db.buildOrder.deleteMany({where:{planetId:user.id,kind:"ship"}});
        await db.planet.update({where:{id:user.id},data:{units:JSON.stringify({[ship.name]:5})}});
        await page.waitForSelector(".rur-advice strong:text('Transfira')");
        // Acessa por Planeta para garantir que a rolagem aguarde as frotas.
        await page.reload();
        await next.click();
        await page.waitForFunction(()=>document.querySelector("#fg-transferir")?.getBoundingClientRect().top<innerHeight);
        await page.locator("#fg-transferir select").nth(1).selectOption({index:2});
        await page.locator("#fg-transferir input").first().fill("5");
        await page.locator("#fg-transferir button").filter({hasText:/transferir/i}).last().click();
        await page.waitForSelector(".rur-advice strong:text('Escolha')");
        await next.click();
        await page.locator(".rur-targets select").selectOption("2:1:1");
        assert.equal(await page.locator('#fg-enviar input[title=Setor]').inputValue(),"2");
        assert.equal((await db.fleet.findFirst({where:{ownerPlanetId:user.id}})).status,"idle");
        await page.locator('#fg-enviar select').filter({hasText:'escolha a frota'}).selectOption({index:1});
        await shot("destinos");
        await page.locator('#fg-enviar button').filter({hasText:/enviar/i}).first().click();
        await page.getByText("Frota em viagem",{exact:true}).waitFor();
        assert.equal((await db.fleet.findFirst({where:{ownerPlanetId:user.id}})).status,"outbound");
      }
      assert.deepEqual(errors,[]);
    }catch(e){
      console.error(errors,(await page.locator('body').innerText()).slice(0,500));
      await shot("falha");throw e;
    }
  }finally{await browser.close();}
}
