// node scripts/test-admin-ui.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {strFromU8,unzipSync} from "fflate";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
  import React from "react";
  import {createRoot} from "react-dom/client";
  import {api} from "./src/api";
  import {Admin} from "./src/pages/Admin";
  import "./src/styles.css";
  import "./src/light-theme.css";
  import "./src/theme-tokens.css";
  import "./src/theme-orbital.css";
  import "./src/theme-orbital-dashboard.css";
  const now = Date.parse("2026-12-16T08:29:00-03:00");
  const startsAt = Date.parse("2026-12-22T22:00:00-03:00");
  const races = ["Humanos","Daharan","Rakshasa","c-Mech","Insecta"].map((name,i)=>({key:"r"+i,name,players:[5,3,2,1,1][i]}));
  const systems = Array.from({length:30},(_,i)=>{
    const players=[7,4,1][i]??0;
    return {coord:(Math.floor(i/6)+1)+":"+(i%6+1),private:i===2,players,occupied:players};
  });
  const info={title:"Round Beta 2", now, startsAt, tick:0,ended:false, enrolled:12,online:1,active:5,available:192,slots:7,races,systems,
    beta:{phase:"open",title:"Inscrições até 22/12 às 14h",startsAt}};
  const contacts=Array.from({length:13},(_,i)=>{
    const race=races[[0,0,0,0,0,1,1,1,2,2,3,4,0][i]];
    return {fullName:i===11?"José D’Ávila & Sá":"Pessoa "+i,username:"Lider"+i,planet:i===11?"=2+2":"Terra"+i,
      email:"fake"+i+"@example.invalid",whatsapp:"+5511900000000",lastSeen:new Date(now-(i<7?36:Math.max(0,11-i))*3600000).toISOString(),
      createdAt:new Date(now-86400000).toISOString(),registeredAt:null,activity:i===11?"online":i>=7&&i<11?"today":"away",
      race:race.key,raceName:race.name,registered:i!==12,coords:i<7?"1:1:"+(i+1):i<11?"1:2:"+(i-6):i===11?"1:3:1":null};
  });
  window.reads=0;
  api.adminRound=async()=>info;
  api.adminContacts=async()=>{window.reads++;return {...info,contacts}};
  api.adminAds=async()=>({ads:[]});
  createRoot(document.getElementById("root")).render(<Admin/>);
`);
try {
  for(const width of [1280,375]){
    const {page,context,errors}=await fixture.open(width,860);
    const button=name=>page.getByRole("button",{name,exact:true});
    const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    await page.goto("http://localhost/");
    if(width===375) await page.evaluate(()=>document.documentElement.dataset.theme="light");
    const timer=page.getByRole("timer");
    await timer.waitFor();
    assert.match(await timer.innerText(),/6 dias 13:3[01]:/);
    assert.equal(await page.evaluate(()=>window.reads),0);
    assert.equal(await page.locator(".ra-map button").count(),30);
    assert.equal(await overflow(),0);
    if(process.env.GW_ADMIN_PREVIEW) await page.screenshot({path:".gw-admin-"+width+".png",fullPage:true});
    await page.getByRole("button",{name:/Sistema 1:3 privado/}).click();
    const rows=page.locator(".ra-list tbody tr");
    await rows.first().waitFor();
    assert.equal(await rows.count(),1);
    assert.equal(await overflow(),0);
    if(width===375) assert(await page.locator(".ra-list").evaluate(el=>el.scrollWidth<=el.clientWidth));
    assert.match(await rows.first().innerText(),/José/);
    assert.match(await rows.first().locator("a").getAttribute("href"),/^https:\/\/wa\.me\/5511900000000/);
    if(process.env.GW_ADMIN_PREVIEW) await page.screenshot({path:".gw-admin-list-"+width+".png",fullPage:true});
    if(width===1280){
      async function download(name) {
        const file=page.waitForEvent("download");
        await button(name).click();
        return readFileSync(await (await file).path());
      }
      const excel=await download("Exportar Excel");
      const entries=unzipSync(excel);
      const xml=Object.fromEntries(Object.entries(entries).map(([name,bytes])=>[name,strFromU8(bytes)]));
      assert.equal(Object.keys(xml).length,6);
      const parsed=await page.evaluate(xml=>{
        const parser=new DOMParser();
        const docs=Object.fromEntries(Object.entries(xml).map(([key,text])=>[key,parser.parseFromString(text,"application/xml")]));
        const sheet=docs["xl/worksheets/sheet1.xml"];
        return {valid:Object.values(docs).every(d=>!d.querySelector("parsererror")),rows:sheet.querySelectorAll("row").length,
          formulas:sheet.querySelectorAll("f").length,values:[...sheet.querySelectorAll("t")].map(t=>t.textContent)};
      },xml);
      assert(parsed.valid);
      assert.equal(parsed.rows,2);
      assert.equal(parsed.formulas,0);
      for(const v of ["José D’Ávila & Sá","+5511900000000","=2+2"]) assert(parsed.values.includes(v));
      assert(!parsed.values.includes("Pessoa 0"));
      const csv=(await download("CSV")).toString();
      assert(csv.includes("'=2+2") && csv.includes("'+5511900000000"));
      assert.equal(csv.split("\r\n").length,2);
    }
    await button("Limpar").click();
    assert.equal(await rows.count(),12);
    await page.getByLabel("Cadastros",{exact:true}).selectOption("all");
    assert.equal(await rows.count(),13);
    await page.getByLabel("Buscar cadastro").fill("jose");
    assert.equal(await rows.count(),1);
    await button("Atualizar").click();
    await page.waitForFunction(()=>window.reads>=2);
    assert.equal(await rows.count(),1);
    await button("Visão geral").click();
    await page.locator(".ra-race").first().click();
    await rows.first().waitFor();
    assert.equal(await rows.count(),5);
    await button("Visão geral").click();
    await page.getByRole("button",{name:/Ativos · 24 h/}).click();
    await rows.first().waitFor();
    assert.equal(await rows.count(),5);
    await button("Anúncios").click();
    await page.getByRole("heading",{name:"Novo anúncio"}).waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log("OK · painel desktop e celular, filtros, contagem regressiva, Excel, CSV e anúncios.");
} finally {
  await fixture.close();
}
