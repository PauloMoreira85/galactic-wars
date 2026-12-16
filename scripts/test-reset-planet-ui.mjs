// node scripts/test-reset-planet-ui.mjs
import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {Preferencias} from "./src/pages/Preferencias";
import {DisplayContext,useDisplaySettings} from "./src/pages/DisplaySettings";
import "./src/styles.css";
import "./src/light-theme.css";
import "./src/theme-tokens.css";
import "./src/theme-orbital.css";
import "./src/theme-orbital-dashboard.css";
import "./src/pages/game-pages.css";
import "./src/pages/classic.css";
const classic=location.search.includes("classic");
if(classic) document.documentElement.dataset.theme="light";
document.body.className="gw-orbital-ui";
function Fixture(){
  const display=useDisplaySettings();
  const [tick,setTick]=React.useState(0);
  window.openRound=()=>setTick(1);
  const view={
    game:{tickNumber:tick,preparing:tick===0,roundStartAt:"2026-12-23T01:00:00.000Z"},
    planet:{id:"self",name:"Orbe",coords:"3:1:1",autoExiles:3,protection:{active:true,ticksLeft:72-tick}},
    race:{key:"humanos",name:"Humanos"},queue:[],commander:"Piloto"
  };
  return <DisplayContext.Provider value={display}>
    <div className="command-ui layout planet-overview gw-dash-orbital" data-mode={classic?"classic":"modern"} style={{display:"block"}}>
      <main className="content sec-preferencias" style={{margin:0,width:"100%"}}>
        <Preferencias view={view} onChanged={next=>{window.changed=next?.planet.id}}/>
      </main>
    </div>
  </DisplayContext.Provider>;
}
createRoot(document.querySelector("#root")).render(<Fixture/>);
`);

try {
  for (const width of [390,1366]) {
    const {page,context,errors}=await fixture.open(width,800);
    const posts=[];
    await page.route("**/api/**",route=>{
      const req=route.request(), path=new URL(req.url()).pathname;
      if(req.method()==="POST") posts.push([path,req.postDataJSON()]);
      if(path==="/api/game/account/reset-planet") return route.fulfill({json:{planet:{id:"self"}}});
      return route.fulfill({json:{on:{},races:[{key:"humanos",name:"Humanos"}],email:"p@example.invalid"}});
    });
    await page.goto("http://localhost/"+(width===390?"?classic":""));
    await page.getByRole("button",{name:"Planeta",exact:true}).click();
    const reset=page.getByRole("button",{name:"Resetar planeta",exact:true});
    const dialog=page.getByRole("dialog",{name:/Resetar Orbe/});
    const confirm=dialog.getByRole("button",{name:"Confirmar reset"});
    await reset.click();
    assert(await confirm.isDisabled());
    const warning=await dialog.innerText();
    assert.match(warning,/notícias, missões e recompensas pendentes/i);
    assert.match(warning,/Pesquisas, construções/);
    assert.match(warning,/votos no sistema/);
    assert.match(warning,/conversas, aliança e cargo/);
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth));
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button",{name:"Cancelar"}).click();
    assert.deepEqual(posts,[]);
    await reset.click();
    assert(await confirm.isDisabled());
    await dialog.getByRole("checkbox").check();
    await confirm.click();
    await page.getByText(/Planeta resetado/).waitFor();
    assert.deepEqual(posts,[["/api/game/account/reset-planet",{planetId:"self",roundStartAt:"2026-12-23T01:00:00.000Z",confirm:true}]]);
    assert.equal(await page.evaluate(()=>window.changed),"self");
    await reset.click();
    await dialog.getByRole("checkbox").check();
    await page.evaluate(()=>window.openRound());
    await dialog.waitFor({state:"detached"});
    assert.equal(await reset.count(),0);
    assert.equal(posts.length,1);
    assert.deepEqual(errors,[]);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log(width,"OK · confirmação, cancelamento, envio único e fechamento no tick 1");
    await context.close();
  }
} finally { await fixture.close(); }
