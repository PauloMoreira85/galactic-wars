// node --import tsx scripts/test-landing.mjs
// Páginas e imagens locais, com as respostas da API simuladas.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {launchFixture} from "./browser-fixture.mjs";
import {beta2Registration,withPublicSlots,BETA2_OPEN,BETA2_START,BETA1_FINAL_TICK} from "../server/src/game/beta2.ts";
import {CLASS_LABEL,slug,unitsOfRace} from "../server/src/game/catalog.ts";
import {RACE_KEYS} from "../server/src/game/races.ts";

const frozen={tickNumber:BETA1_FINAL_TICK,roundStartAt:null};
const ready={tickNumber:0,roundStartAt:new Date(BETA2_START)};
const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {RoundFinale} from "./src/pages/RoundFinale";
import "./src/styles.css";
createRoot(document.getElementById("root")).render(<div className="command-ui"><div className="content">
  <RoundFinale planetId="p" game={{tickNumber:1525}} onMuseum={()=>{}}/>
</div></div>);
`);
try {
  for(const width of [1366,390]) {
    const {page,context,errors}=await fixture.open(width,840);
    let registration=beta2Registration(frozen,BETA1_FINAL_TICK,BETA2_OPEN-1);
    await page.route("**/api/auth/registration",route=>route.fulfill({json:{registration}}));
    await page.route("**/api/game/round-results",route=>route.fulfill({json:{total:0,top:[],alliances:[],galaxies:[]}}));
    await page.route("**/api/ads?*",route=>route.fulfill({json:{ads:[]}}));
    await page.route("**/landing/**",route=>{
      const path=new URL(route.request().url()).pathname;
      if(!/^\/landing\/(assets\/)?[\w.-]+$/.test(path))return route.abort();
      return route.fulfill({path:fileURLToPath(new URL("../client/public"+path,import.meta.url))});
    });
    const home="http://localhost/landing/index.html";
    await page.goto(home);
    const note=page.locator("#round-note");
    await note.getByText(/Inscrições em 15\/12 às 14h/).waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    registration=beta2Registration(frozen,BETA1_FINAL_TICK,BETA2_OPEN+1);
    await page.locator(".action .primary").click();
    await page.locator("#classic").getByText(/Abertura em preparação/).waitFor();
    const choices=page.locator("#comecar .choice");
    assert.deepEqual(await choices.locator("b").allTextContents(),
      ["Campanha Solo","Clássico · Round normal","RUR · Avançado"]);
    assert.match(await choices.first().innerText(),/sem cadastro/);
    assert.match(await choices.last().innerText(),/5 segundos por tick/);
    assert.equal(new URL(await choices.last().getAttribute("href")).hostname,"rur.galacticwar.com.br");
    registration=beta2Registration(ready,2400,BETA2_OPEN+1);
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.locator("#classic").getByText("Inscrever-se →").waitFor();
    assert.match(await note.innerText(),/Inscrições abertas/);
    assert.match(await note.innerText(),/30 minutos/);
    assert.match(await page.locator("#classic").innerText(),/a cada 30 minutos/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await note.getAttribute("href"),"/jogar?tab=cadastro");
    assert.match(await page.locator("#classic").innerText(),/22\/12 às 22h/);
    registration=withPublicSlots(registration,false);
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.locator("#classic").getByText("Ver inscrições →").waitFor();
    assert.match(await note.innerText(),/Sem vagas no momento/);
    assert.equal(await page.locator("#classic").getAttribute("href"),"/jogar?tab=cadastro");
    await page.getByRole("button",{name:"Fechar",exact:true}).click();
    await page.getByRole("button",{name:"Frotas"}).click();
    const race=page.locator("#race"), item=page.locator("#item");
    assert.equal(await race.locator("option").count(),5);
    for(const [i,key] of RACE_KEYS.entries()) {
      await race.selectOption({index:i});
      const ships=unitsOfRace(key);
      assert.deepEqual(await item.locator("option").allTextContents(),ships.map(u=>u.nome));
      for(const ship of ships) {
        await item.selectOption({label:ship.nome});
        assert.equal(await page.locator("#name").innerText(),ship.nome);
        const type=CLASS_LABEL[ship.classe]+(ship.roider?" · Roider":"");
        assert((await page.locator("#description").innerText()).startsWith(type+" · "));
        const art=page.locator("#art");
        assert.equal(await art.getAttribute("src"),"assets/ship-"+slug(ship.nome)+".webp");
        await art.evaluate(img=>img.decode());
      }
    }
    registration=beta2Registration({...ready,tickNumber:72},2400,BETA2_START+71*3600000);
    await page.goto(home+"#comecar");
    await page.locator("#classic").getByText("Inscrever-se →").waitFor();
    assert.match(await page.locator("#classic").innerText(),/Round em andamento/);
    for (const link of [note,page.locator("#classic")])
      assert.equal(await link.getAttribute("href"),"/jogar?tab=cadastro");
    registration=withPublicSlots(registration,false);
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.locator("#classic").getByText("Ver inscrições →").waitFor();
    assert.match(await note.innerText(),/Sem vagas/);
    registration=beta2Registration({...ready,tickNumber:2400},2400,BETA2_START+2400*3600000);
    await page.goto(home);
    await page.reload();
    await note.getByText("Round encerrado").waitFor();
    assert.equal(await note.getAttribute("href"),"/jogar?tab=entrar");
    registration=beta2Registration(frozen,BETA1_FINAL_TICK,BETA2_OPEN-1);
    await page.goto("http://localhost/");
    await page.getByRole("dialog").getByText(/Beta 2 .*15\/12 às 14h.*22\/12 às 22h/).waitFor();
    await page.goto("http://rur.localhost/landing/index.html#comecar");
    assert.equal(await page.locator("#classic").getAttribute("href"),"https://galacticwar.com.br/jogar?tab=cadastro");
    assert(await note.isHidden());
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(width,"OK · calendário, 60 naves, encerramento e links do RUR");
  }
} finally { await fixture.close(); }
