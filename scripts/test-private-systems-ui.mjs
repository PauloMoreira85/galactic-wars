// node scripts/test-private-systems-ui.mjs
import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {api} from "./src/api";
import {Associados} from "./src/pages/Associados";
import {PrivateInviteNotice} from "./src/components/PrivateInviteNotice";
import "./src/styles.css";
import "./src/theme-tokens.css";
import "./src/theme-orbital.css";
import "./src/theme-orbital-dashboard.css";
import "./src/pages/game-pages.css";
let started=false;
let invites=[{galaxy:3,coords:"1:3",name:"Nebulosa"},{galaxy:4,coords:"1:4",name:"Órion"}];
let full=true;
const view=()=>({invites:[],capacity:5,creationLocked:!started,owned:null});
Object.assign(api,{
  associado:async()=>({associado:false,memberRounds:0,planetName:"Teste",username:"Piloto",skins:[],maxNameChanges:3}),
  privateView:async()=>view(),
  privateInvite:async username=>api.privateCreate("Vega"),
  privateDecline:async id=>({invites:invites.filter(i=>i.galaxy!==id)}),
  privateJoin:async id=>{
    if(full){ full=false; throw new Error("Sistema cheio."); }
    return {invites:invites.filter(i=>i.galaxy!==id)};
  },
  privateCreate:async name=>({...view(),owned:{galaxy:8,name,members:[{name:"Teste",commander:"Piloto",coords:"2:2:1"}]}}),
});
const root=createRoot(document.getElementById("root"));
function render(){
 root.render(<main className="command-ui" style={{width:"100%"}}>
  <div className="content">{!!invites.length && <PrivateInviteNotice invites={invites} onChanged={next=>{invites=next;render();}}/>}</div>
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
    const notices=page.locator(".private-invite");
    await notices.first().waitFor();
    assert.equal(await notices.count(),2);
    assert.ok(await notices.first().evaluate(el=>el.scrollWidth<=el.clientWidth));
    await notices.first().getByText("Recusar").click();
    await page.getByText(/Nebulosa/).waitFor({state:"hidden"});
    assert.match(await notices.innerText(),/Órion · 1:4/);
    const accept=notices.getByText("Aceitar");
    page.once("dialog",d=>d.dismiss());
    await accept.click();
    assert.equal(await notices.count(),1);
    page.once("dialog",d=>d.accept());
    await accept.click();
    await page.getByText("Sistema cheio.").waitFor();
    page.once("dialog",d=>d.accept());
    await accept.click();
    await notices.waitFor({state:"detached"});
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
    await page.getByLabel("Nome do comandante",{exact:true}).fill("óRION");
    await page.getByRole("button",{name:"Convidar",exact:true}).click();
    await page.getByText("Convite enviado a óRION.").waitFor();
    assert.deepEqual(errors,[]);
    console.log("OK · privada no tick 1 e ocupação do sistema em "+width+"px.");
    await context.close();
  }
} finally {
  await fixture.close();
}
