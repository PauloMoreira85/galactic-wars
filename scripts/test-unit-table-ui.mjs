// node --import tsx scripts/test-unit-table-ui.mjs
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {launchFixture} from "./browser-fixture.mjs";
import {table2010} from "../server/src/game/unitTable2010.ts";
import {CLASS_LABEL} from "../server/src/game/catalog.ts";

const units=table2010.map(u=>({...u,name:u.nome,classe:CLASS_LABEL[u.classe],alvos:u.alvos.map(a=>CLASS_LABEL[a])}));
const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {Ferramentas} from "./src/pages/Ferramentas";
import "./src/styles.css";
import "./src/light-theme.css";
import "./src/theme-tokens.css";
import "./src/theme-orbital-dashboard.css";
createRoot(document.getElementById("root")).render(<Ferramentas onClose={()=>{}}/>);
`);
try {
  for(const width of [1366,390]){
    const {page,context,errors}=await fixture.open(width,850);
    await page.route("**/api/game/seen/tools",route=>route.fulfill({json:{ok:true}}));
    await page.route("**/api/game/tools/units",route=>route.fulfill({json:{year:2010,units}}));
    await page.goto("http://localhost/ferramentas?tool=glossario");
    if(width<900) await page.getByLabel("Ferramenta",{exact:true}).selectOption({label:"Tabela de unidades"});
    else await page.getByRole("button",{name:"Tabela de unidades"}).click();
    await page.getByRole("heading",{name:/Tabela de unidades · 2010/}).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("tool"),"unidades");
    const archive=await page.getByRole("link",{name:/Ver original/}).getAttribute("href");
    assert.equal(archive,"/tabelas/tabela-2010.jpg");
    assert(existsSync(new URL("../client/public"+archive,import.meta.url)));
    const rows=page.locator(".tool-table tbody tr");
    assert.equal(await rows.count(),60);
    assert.equal(await rows.first().locator("td").count(),18);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    const frame=page.getByRole("region",{name:"Atributos das naves"});
    if(width>=1366) assert(await frame.evaluate(el=>el.scrollWidth<=el.clientWidth));
    await frame.evaluate(el=>{el.scrollLeft=el.scrollWidth;el.scrollTop=el.scrollHeight;});
    assert(await frame.evaluate(el=>{
      const name=el.querySelector("tbody tr:last-child td").getBoundingClientRect();
      const header=el.querySelector("thead th:last-child").getBoundingClientRect();
      const frame=el.getBoundingClientRect();
      return Math.abs(name.left-frame.left)<3 && Math.abs(header.top-frame.top)<3;
    }));
    await page.getByRole("button",{name:"Humanos",exact:true}).click();
    const classe=page.getByLabel("Classe da nave");
    await classe.selectOption("Destroyer");
    assert.deepEqual(await rows.locator("td:first-child").allTextContents(),["Tanatos","Vulcano","Netuno"]);
    assert.equal(await rows.nth(1).locator("td").nth(4).innerText(),"Cruzador");
    const ticksColumn=(await frame.locator("thead th").allTextContents()).indexOf("Ticks");
    assert.ok(ticksColumn>=0);
    assert.equal(await rows.nth(1).locator("td").nth(ticksColumn).innerText(),"16");
    await classe.selectOption("Fragata");
    assert.deepEqual(await rows.locator("td:first-child").allTextContents(),["Deméter","Hera"]);
    await classe.selectOption("");
    await page.getByRole("button",{name:"Insecta"}).click();
    assert.equal(await rows.count(),12);
    await page.getByLabel("Classe da nave").selectOption("Nave-mãe");
    assert.equal(await rows.count(),1);
    assert.equal(await rows.first().locator("td").first().innerText(),"Rainha");
    assert.equal(await rows.first().locator("td").last().innerText(),"2");
    await page.getByRole("button",{name:"Todas",exact:true}).click();
    await page.getByLabel("Filtrar naves").fill("amon-ra");
    assert.equal(await rows.count(),1);
    assert.equal(await rows.first().locator("td").nth(8).innerText(),"190");
    await page.getByText("Como ler a tabela").click();
    await page.getByText(/mesmo setor ou paralelo/).waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
    console.log("OK · Ferramentas, tabela de 2010 e filtros em "+width+" px");
  }
} finally { await fixture.close(); }
