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
  const systems = Array.from({length:42},(_,i)=>{
    const players=[7,4,1][i]??0;
    const autonomous=i>=30 && i%6<2;
    return {coord:(Math.floor(i/6)+1)+":"+(i%6+1),private:i===2,autonomous,players,occupied:players,
      reservedFor:i>=30 && !autonomous?"private":undefined};
  });
  const info={title:"Round Beta 2", now, startsAt, tick:0,ended:false, enrolled:12,online:1,active:5,available:192,slots:7,races,systems,
    beta:{phase:"open",canRegister:true,title:"Inscrições abertas",startsAt}};
  const contacts=Array.from({length:13},(_,i)=>{
    const race=races[[0,0,0,0,0,1,1,1,2,2,3,4,0][i]];
    return {fullName:i===11?"José D’Ávila & Sá":"Pessoa "+i,username:"Lider"+i,planet:i===11?"=2+2":"Terra"+i,
      email:"fake"+i+"@example.invalid",whatsapp:"+5511900000000",lastSeen:new Date(now-(i<7?36:Math.max(0,11-i))*3600000).toISOString(),
      createdAt:new Date(now-86400000).toISOString(),registeredAt:null,activity:i===11?"online":i>=7&&i<11?"today":"away",
      race:race.key,raceName:race.name,registered:i!==12,coords:i<7?"1:1:"+(i+1):i<11?"1:2:"+(i-6):i===11?"1:3:1":null};
  });
  window.reads=0;
  api.adminRound=async()=>info;
  window.monitorPeriods=[];
  api.adminAutomation=async days=>{
    window.monitorPeriods.push(days);
    const row={id:"p1",commander:"Épsilon",planet:"Aurora",coords:"1:2:3",score:45,status:"review",
      days:4,orders:24,alerts:7,matches:6,medianMs:1250,last:now-15000,
      reasons:[{title:"Ordens rápidas após alertas",points:45,detail:"6 de 7 avisos seguidos por uma ordem em até 5 s, em 4 dias.",times:[now-16250]}],
      timeline:[{at:now-16250,tick:119,alert:"Ataque no radar",recent:false,push:false,order:"Recuo de frota",delay:1250},
        {at:now-3600000,tick:117,alert:"Alerta de sabotagem",recent:true,push:true,order:"Transferência de naves",delay:3100}]};
    return {now,days,firstAt:now-86400000*4,truncated:false,rows:[row,
      {...row,id:"p2",commander:"Artemis",planet:"Marte",coords:"1:2:4",score:0,orders:17,days:3,
       alerts:0,matches:0,medianMs:null,status:"normal",reasons:[],timeline:[]}]};
  };
  api.adminCampaign=async days=>({days,now,steps:[],total:10,existing:1,returned:1,eligible:3,inactive:1,
    mainClick:7,normal:5,rurClick:4,rur:3,viaRur:days===7?2:0});
  api.adminContacts=async()=>{window.reads++;return {...info,contacts}};
  let exception=null;
  const history=[];
  const pair=[{id:"a",commander:"Aurora",lastSeen:now,coords:"1:1:1"},{id:"b",commander:"Boreal",lastSeen:now,coords:"1:1:2"}];
  const access={firstSeen:now-3600000,lastSeen:now,hits:3};
  api.adminPairs=async()=>({rows:[{pair,signals:["IP","Celular"],networkCount:1,networks:[{a:access,b:access}],
    status:exception?"allowed":"blocked",exception,history}],counts:{all:1,blocked:exception?0:1,review:0,allowed:exception?1:0},page:1,pages:1});
  api.reviewPair=async body=>{
    if(body.aId!=="a" || body.bId!=="b" || body.exception!==exception) throw Error("Par incorreto");
    exception=body.allow?"one":null;
    history.unshift({allowed:body.allow,reason:body.reason,at:now,reviewer:"Equipe"});
    return {ok:true};
  };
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
    assert.equal(await page.locator(".ra-map button").count(),42);
    assert.equal(await page.locator(".ra-map button:disabled").filter({hasText:"Priv."}).count(),8);
    assert.equal(await page.locator(".ra-map button:disabled").filter({hasText:"IA"}).count(),4);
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
    await button("Multicontas").click();
    const pair=page.locator(".ra-pair > summary");
    await pair.click();
    assert.match(await pair.innerText(),/Interações restritas/);
    await page.locator(".ra-networks summary").click();
    await page.getByText(/Aurora · 3 registro/).waitFor();
    assert.equal(await overflow(),0);
    assert(await button("Liberar interações").isDisabled());
    await page.getByLabel("Justificativa").fill("Duas pessoas da mesma residência");
    await button("Liberar interações").click();
    await page.getByText("Exceção registrada para o par.").waitFor();
    await pair.filter({hasText:"Exceções"}).click();
    await page.locator(".ra-decisions").getByText(/Liberou.*Duas pessoas/).waitFor();
    assert.equal(await overflow(),0);
    if(process.env.GW_ADMIN_PREVIEW) await page.screenshot({path:".gw-pairs-"+width+".png",fullPage:true});
    await page.getByLabel("Justificativa").fill("Revogação por revisão");
    await button("Revogar exceção").click();
    await page.getByText("Exceção revogada.").waitFor();
    assert.deepEqual(await page.evaluate(()=>window.monitorPeriods),[]);
    await button("Automação").click();
    const players=page.locator(".am-player");
    await players.first().waitFor();
    assert.equal(await players.count(),2);
    await players.first().locator("summary").click();
    assert.match(await players.first().innerText(),/Recuo de frota/);
    assert.match(await players.first().innerText(),/1,25 s/);
    assert.match(await players.first().innerText(),/Push possível/);
    assert.equal(await overflow(),0);
    assert.equal(await page.locator(".am-detail button").count(),0);
    if(process.env.GW_AUTOMATION_PREVIEW) {
      await page.setViewportSize({width,height:await page.evaluate(()=>document.documentElement.scrollHeight)});
      await page.mouse.move(0,0);
      await page.screenshot({path:"generated/automacao-"+width+".png",fullPage:true});
      await page.setViewportSize({width,height:860});
    }
    await page.getByLabel("Buscar jogador").fill("epsilon");
    assert.equal(await players.count(),1);
    await page.getByLabel("Buscar jogador").fill("1:2:4");
    await page.getByLabel("Prioridade",{exact:true}).selectOption("review");
    await page.getByText(/Nenhum planeta encontrado/).waitFor();
    await page.getByLabel("Buscar jogador").fill("");
    await page.getByLabel("Período de análise").selectOption("14");
    await players.first().waitFor();
    assert.deepEqual(await page.evaluate(()=>window.monitorPeriods),[7,14]);
    assert.equal(await players.count(),1);
    await button("Campanha Solo").click();
    const direct=page.locator(".sa-metrics > div").filter({hasText:"Solo → Clássico direto"});
    await direct.getByText("3",{exact:true}).waitFor();
    assert.match(await direct.innerText(),/30%/);
    assert.equal(await overflow(),0);
    await button("30 dias").click();
    await direct.getByText("5",{exact:true}).waitFor();
    assert.match(await direct.innerText(),/50%/);
    await button("Anúncios").click();
    await page.getByRole("heading",{name:"Novo anúncio"}).waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log("OK · painel desktop e celular, automação, filtros, contagem regressiva, Excel, CSV e anúncios.");
} finally {
  await fixture.close();
}
