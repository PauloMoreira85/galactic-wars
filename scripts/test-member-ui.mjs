// node scripts/test-member-ui.mjs
import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {api} from "./src/api";
import {Associados} from "./src/pages/Associados";
import {Galaxy} from "./src/pages/Galaxy";
import {Ranking} from "./src/pages/Ranking";
import {Forum} from "./src/pages/Forum";
import {Preferencias} from "./src/pages/Preferencias";
import {DisplayContext,useDisplaySettings} from "./src/pages/DisplaySettings";
import "./src/styles.css";
import "./src/light-theme.css";
import "./src/theme-tokens.css";
import "./src/theme-orbital.css";
import "./src/theme-orbital-dashboard.css";
import "./src/theme-orbital-galaxy.css";
import "./src/pages/game-pages.css";
import "./src/pages/classic.css";
const params=new URLSearchParams(location.search);
const page=params.get("page")||"system";
const memberRounds=Number(params.get("rounds")??3);
const profile={commander:"JaH",commanderTitle:"JaH de Rastafari",memberRounds,onlineMs:1000,
  game:{tickNumber:90},planet:{coords:"4:2:1",name:"Rastafari",protection:{active:false},resources:{plutonium:2000}},
  tech:[],queue:[],units:[],race:{key:"humanos"}};
const author={author:"JaH",memberRounds};
const date="2026-12-23T08:00:00-03:00";
const rows=["JaH","Luna","Artur","Tobias","Akira","ComandanteMuitoLongo"].map((username,i)=>({
  username,memberRounds:[memberRounds,1,2,5,10,0][i],planet:["Rastafari","Júpiter","Brasa","Solaris","Vega","Eclipse"][i],
  coords:"3:1:"+(i+1),score:5000-i,roids:17,attackBlock:"Alvo protegido"
}));
const data={ranking:rows,attackLimit:{minimum:2500,percent:50},tick:90};
Object.assign(api,{
  associado:async()=>({associado:!!memberRounds,memberRounds,planetName:"Rastafari",username:"JaH",skins:[],maxNameChanges:3,nameChangesLeft:3,
    shield:{ticks:72,active:false,used:false,startsIn:0,ticksLeft:0}}),
  privateView:async()=>({invites:[]}),markSeen:async()=>{},spyReports:async()=>({reports:[]}),
  trafficAt:async()=>({fleets:[]}),fleets:async()=>({fleets:[]}),universe:async()=>({galaxies:[]}),
  galaxy:async(galaxy,system)=>({galaxy,system,name:"Aposentados",slots:rows.map((row,i)=>({
    ...row,name:row.planet,occupied:true,role:["cg","mg","me","md",null,null][i],
    commander:row.username,slot:i+1,rank:i+1,skin:"terra",raceTag:null,online:null,
  }))}),
  raceDistribution:async()=>({total:0}),notifPrefs:async()=>({on:{}}),
  account:async()=>({email:"teste@example.invalid"}),
  forum:async()=>({forums:[{key:"geral",name:"Geral",cat:"Universo",topics:1,messages:1,
    last:{authorName:"JaH",memberRounds,at:date}}]}),
  forumTopics:async()=>({topics:[{id:"1",title:"Boas-vindas",...author,bumpedAt:date,createdAt:date,replies:0}]}),
  forumTopic:async()=>({id:"1",title:"Boas-vindas",posts:[{...author,body:"Olá",at:date}]}),
});
document.body.className="gw-orbital-ui";
const classic=params.has("classic");
if(classic) document.documentElement.dataset.theme="light";
function Fixture(){
 const display=useDisplaySettings();
 const props={view:profile,onChanged:()=>{}};
 return <DisplayContext.Provider value={{...display,settings:{...display.settings,mode:classic?"classic":"modern"}}}>
   <div className="command-ui layout planet-overview gw-dash-orbital" data-mode={classic?"classic":"modern"} style={{display:"block"}}>
    <main className={"content sec-"+page} style={{margin:0,width:"100%"}}>
      {page==="system"?<Galaxy {...props} gotoCoords="3:1" standings={data}/>:
       page==="forum"?<Forum/>:page==="perfil"?<Preferencias {...props}/>:
       page==="ranking"?<Ranking data={data} failed={false} historyKey="fixture"/>:<Associados onChanged={()=>{}}/>}
    </main>
   </div>
 </DisplayContext.Provider>;
}
createRoot(document.getElementById("root")).render(<Fixture/>);
`);
try {
  for(const width of [1366,390,320]){
    const {page,context,errors}=await fixture.open(width,900);
    const visit=async route=>page.goto("http://localhost/?page="+route);
    async function checkImage(selector){
      const icon=page.locator(selector+" .member-crest").first();
      await icon.waitFor();
      await icon.evaluate(el=>el.decode());
      assert.match(await icon.getAttribute("alt"),/Ouro · 3 rounds/);
    }
    for(const mode of ["","&classic"]){
      await visit("system"+mode);
      await checkImage(".stellar-commander");
      assert.equal(await page.locator(".stellar-commander .member-crest").count(),5);
      const commander=page.locator(".stellar-commander").first();
      assert(await commander.evaluate(el=>{
        const icon=el.querySelector("img"),office=el.querySelector(".stellar-office");
        const range=document.createRange();
        range.selectNodeContents(el.firstChild);
        const name=range.getBoundingClientRect(),badge=icon.getBoundingClientRect(),role=office.getBoundingClientRect();
        return el.firstChild.textContent.trim()==="JaH" && office.textContent==="(CG)" &&
          name.right<=badge.left && badge.right<=role.left && badge.top<name.bottom && role.top<badge.bottom;
      }));
      assert.match(await page.locator(".stellar-world").first().innerText(),/\[\?\]/);
      if(process.env.GW_CREST_PREVIEW && !mode) await page.locator(".stellar-roster").screenshot({path:".gw-system-"+width+".png"});
    }
    await visit("associados");
    await checkImage(".member-hub header");
    const levels=page.locator(".crest-tiers button");
    await levels.first().waitFor();
    assert.equal(await levels.count(),5);
    await page.locator(".crest-tiers img").evaluateAll(els=>Promise.all(els.map(el=>el.decode())));
    assert(await page.locator(".crest-gallery").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.GW_CREST_PREVIEW) await page.locator(".member-hub").screenshot({path:".gw-levels-"+width+".png"});
    for(const [i,tier] of ["Bronze","Prata","Ouro","Platina","Ônix"].entries()){
      await levels.nth(i).click();
      assert.equal(await page.locator(".crest-feature h3").innerText(),"Escudo de "+tier);
      assert.equal(await levels.nth(2).getAttribute("aria-current"),"true");
      await checkImage(".member-hub header");
    }
    await page.getByRole("button",{name:"Voltar ao meu escudo"}).click();
    assert.equal(await levels.nth(2).getAttribute("aria-pressed"),"true");
    await visit("ranking");
    await checkImage(".rank-identity");
    await visit("perfil");
    await page.getByRole("button",{name:"Meu perfil"}).click();
    await checkImage(".pref-photo");
    await visit("forum");
    await checkImage(".forum-row");
    await page.getByText("Geral",{exact:true}).click();
    await checkImage(".forum-row");
    await page.getByText("Boas-vindas",{exact:true}).click();
    await checkImage("article");
    await page.goto("http://rur.localhost/?page=associados");
    await page.locator(".member-hub").waitFor();
    assert.equal(await page.locator(".member-crest,.crest-gallery").count(),0);
    assert.deepEqual(errors,[]);
    console.log("OK ·",width,"px · JaH / brasão / (CG), níveis, perfil, ranking, fórum e RUR.");
    await context.close();
  }
} finally {await fixture.close()}
