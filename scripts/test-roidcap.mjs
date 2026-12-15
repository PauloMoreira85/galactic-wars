// node --import tsx scripts/test-roidcap.mjs
// Cenário de 2010 em SQLite descartável, sem iniciar o servidor ou usar uma conta real.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync, copyFileSync, rmSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {launchFixture} from "./browser-fixture.mjs";

const root=path=>fileURLToPath(new URL("../"+path,import.meta.url));
const dir=mkdtempSync(root(".gw-test-raid-"));
let db,fixture;
try {
  process.env.DATABASE_URL="file:"+join(dir,"test.db").replaceAll("\\","/");
  process.env.UNIT_TABLE="2010";
  process.env.ROUND_TICKS="2400";
  const schema=join(dir,"schema.prisma");
  writeFileSync(join(dir,"test.db"),"");
  copyFileSync(root("server/prisma/schema.prisma"),schema);
  execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),"db","push","--schema",schema,"--skip-generate"],{cwd:dir});
  db=(await import("../server/src/db.ts")).prisma;
  const {gameRouter}=await import("../server/src/routes/game.ts");
  const {resolveSiege}=await import("../server/src/game/combat.ts");
  async function call(path,body,expected=200){
    const fn=gameRouter.stack.find(r=>r.route?.path==="/tools/"+path).route.stack[0].handle;
    const res={code:200,json(data){this.data=data},status(code){this.code=code;return this}};
    await fn({body},res);
    assert.equal(res.code,expected,path);
    return res.data;
  }
  const attacker={Artemis:10000,Hera:2000}, defender={Artemis:5000};
  const simulate=(options={})=>call("combat-sim",{attacker,defender,targetRoids:1000,...options});
  const preview=await simulate({targetScore:900000});
  assert.deepEqual(preview.ticks, (await simulate()).ticks);
  const first=preview.ticks[0];
  assert.equal(first.attackScore,1300000);
  assert.equal(first.defenseScore,900000);
  assert.equal(first.captured,124);
  assert.equal(first.before,1000);
  assert.equal(preview.ticks[1].before,876);
  assert.ok(first.ratePct>12.48 && first.ratePct<12.49);
  assert.equal((await simulate({targetScore:1200000})).ticks[0].captured,144);
  assert.equal((await simulate({targetScore:950000,supportScore:350000})).ticks[0].captured,150);
  assert.equal((await simulate({attacker:{Hera:7},defender:{}})).ticks[0].captured,7);
  assert.equal((await simulate({attacker:{Hela:1},defender:{'Osíris':10}})).ticks[0].captured,0);
  assert.equal((await simulate({targetRoids:0})).ticks[0].captured,0);
  await call("combat-sim",{attacker,defender,targetRoids:-1},400);
  await call("combat-sim",{attacker,defender,targetScore:0.5},400);
  const quick=await call("roidcap",{atkScore:1300000,defScore:900000,roids:1000});
  assert.deepEqual(quick,await call("roidcap",{atkScore:1300000,mountedScore:650000,roids:1000}));
  assert.equal(quick.ratePct,first.ratePct);
  assert.equal(quick.saque,first.captured);
  assert.equal((await call("roidcap",{atkScore:0,defScore:900000,roids:1000})).saque,150);
  assert.equal((await call("roidcap",{atkScore:1300000,defScore:900000,roids:0})).saque,0);

  await db.gameState.create({data:{id:1,tickNumber:500}});
  for(const [id,galaxy] of [["A",1],["D",2]]){
    await db.user.create({data:{id,username:id,email:id+"@example.invalid",password:"unused",race:"humanos"}});
    await db.planet.create({data:{id,userId:id,name:id,galaxy,system:1,slot:1,createdTick:1,
      metalium:0,carbonum:0,plutonium:0,roidMetalium:500,roidCarbonum:300,roidPlutonium:200,
      units:JSON.stringify(id==="D"?defender:{}),agents:"{}",tech:"{}",fleetSlots:0}});
  }
  await db.fleet.create({data:{ownerPlanetId:"A",status:"engaged",mission:"attack",
    originGalaxy:1,originSystem:1,originSlot:1,targetGalaxy:2,targetSystem:1,targetSlot:1,
    departTick:495,arriveTick:500,battleStartTick:500,engageTicks:3,travelTicks:5,units:JSON.stringify(attacker)}});
  const roids=async()=>{
    const p=await db.planet.findUniqueOrThrow({where:{id:"D"}});
    return p.roidMetalium+p.roidCarbonum+p.roidPlutonium;
  };
  assert.equal(preview.ticks.length,3);
  for(const t of preview.ticks){
    assert.equal(await roids(),t.before);
    await resolveSiege({galaxy:2,system:1,slot:1},499+t.tick);
    const actual=t.before-await roids();
    assert.equal(actual,t.captured);
    console.log("Tick",t.tick,"simulado e real",actual);
  }

  const catalog=await call("units");
  fixture=await launchFixture(`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {api} from './src/api';
    import {Ferramentas} from './src/pages/Ferramentas';
    import './src/styles.css';
    import './src/light-theme.css';
    import './src/theme-tokens.css';
    import './src/theme-orbital.css';
    Object.assign(api,{
      markSeen:async()=>{},toolUnits:async()=>(${JSON.stringify(catalog)}),
      ranking:async()=>({tick:500,ranking:[{coords:'2:1:1',planet:'Vega',score:900000,roids:1000}]}),
      spyLookup:async()=>({targetCoords:'2:1:1',targetName:'Vega',tick:500,intel:{base:{Artemis:5000}}}),
      combatSim:(attacker,defender,ticks,target)=>window.requestTool('combat-sim',{attacker,defender,ticks,...target}),
      roidcapCalc:(atkScore,defScore,roids,mountedScore)=>window.requestTool('roidcap',{atkScore,defScore,roids,mountedScore})
    });
    document.body.className='gw-orbital-ui';
    createRoot(document.querySelector('#root')).render(<Ferramentas onClose={()=>{}}/>);
  `);
  for (const [width,height] of [[1366,768],[390,844]]){
    const {page,context,errors}=await fixture.open(width,height);
    await page.exposeFunction("requestTool",call);
    await page.goto("http://localhost/ferramentas?tool=calculadora#alvo=2:1:1");
    const click=name=>page.getByRole("button",{name,exact:true}).click();
    await page.getByLabel("Ataque Artemis").fill("10000");
    await page.getByLabel("Ataque Hera").fill("2000");
    await page.getByLabel("Defesa Artemis").fill("5000");
    assert.equal(await page.getByLabel("Roids do alvo").inputValue(),"1000");
    assert.equal(await page.getByLabel("Pontos do planeta").inputValue(),"900000");
    await click("Simular combate (3 ticks)");
    await page.locator(".sim-tick summary").first().click();
    assert.match(await page.locator(".sim-tick p").first().innerText(),/12,48%.*124 de 1.000/);
    assert.ok(await page.locator(".sim-target").evaluate(el=>el.scrollWidth<=el.clientWidth));
    await page.locator(".sim-quick > summary").click();
    await click("Usar frotas montadas");
    await page.locator(".sim-quick [role=status]").waitFor();
    assert.match(await page.locator(".sim-quick [role=status]").innerText(),/12,48%.*124 roids/);
    await page.getByLabel("Reforços em pontos").fill("400000");
    assert.equal(await page.locator(".sim-report").count(),0);
    await page.locator(".sim-scenarios > summary").click();
    await page.getByLabel("Nome do cenário").fill("Com reforços");
    await click("Salvar cenário");
    await page.getByLabel("Reforços em pontos").fill("");
    await click("Simular os dois · 3 ticks");
    await page.getByText("Saque estimado",{exact:true}).waitFor();
    await click("Carregar A");
    assert.equal(await page.getByLabel("Reforços em pontos").inputValue(),"400000");
    await click("Inverter lados");
    assert.equal(await page.getByLabel("Pontos do planeta").inputValue(),"");
    await page.goto("http://localhost/ferramentas?tool=calculadora#scan=TEST");
    await page.getByText(/Defesa carregada/).waitFor();
    assert.equal(await page.getByLabel("Defesa Artemis").inputValue(),"5000");
    assert.equal(await page.getByLabel("Pontos do planeta").inputValue(),"900000");
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(width,"OK");
  }
} finally {
  await fixture?.close();
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
