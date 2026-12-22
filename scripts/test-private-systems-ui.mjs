// node scripts/test-private-systems-ui.mjs
import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {api} from "./src/api";
import {Associados} from "./src/pages/Associados";
import "./src/styles.css";
import "./src/theme-tokens.css";
import "./src/theme-orbital.css";
import "./src/theme-orbital-dashboard.css";
import "./src/pages/game-pages.css";
let started=false;
const view=()=>({invites:[],capacity:5,creationLocked:!started,owned:null});
Object.assign(api,{
  associado:async()=>({associado:false,memberRounds:0,planetName:"Teste",username:"Piloto",skins:[],maxNameChanges:3}),
  privateView:async()=>view(),
  privateCreate:async name=>({...view(),owned:{galaxy:8,name,members:[{name:"Teste",commander:"Piloto",coords:"2:2:1"}]}}),
});
const root=createRoot(document.getElementById("root"));
function render(){
 root.render(<main className="command-ui" style={{width:"100%"}}>
  <button onClick={()=>{started=true;render()}}>Virar tick</button>
  <Associados started={started} onChanged={()=>{}}/>
 </main>);
}
render();
`);
try {
  for (const width of [360,1280]) {
    const {page,context,errors}=await fixture.open(width,850);
    await page.goto("http://localhost/");
    await page.locator("summary").filter({hasText:"Sistema privado"}).click();
    const button=page.getByRole("button",{name:"Criar sistema privado"});
    await page.getByText(/a partir do tick 1/).waitFor();
    assert.ok(await button.isDisabled());
    await page.getByRole("button",{name:"Virar tick"}).click();
    await page.getByText(/a partir do tick 1/).waitFor({state:"hidden"});
    await page.getByLabel("Nome do sistema").fill("Vega");
    assert.ok(await button.isEnabled());
    await button.click();
    await page.getByText("Membros · 1 de 5").waitFor();
    assert.deepEqual(errors,[]);
    console.log("OK · privada no tick 1 e ocupação do sistema em "+width+"px.");
    await context.close();
  }
} finally {
  await fixture.close();
}
