// Dashboard real com dados fictícios e todas as requisições interceptadas.
import assert from 'node:assert/strict';
import {launchFixture} from './browser-fixture.mjs';

const fixture=await launchFixture(`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Dashboard} from './src/pages/Dashboard';
import {ThemeToggle} from './src/components/ThemeToggle';
import {api} from './src/api';
import './src/styles.css';
import './src/light-theme.css';
import './src/theme-tokens.css';
import './src/theme-orbital.css';
import './src/theme-orbital-dashboard.css';
import './src/theme-orbital-galaxy.css';

const minerals=(metalium,carbonum,plutonium)=>({metalium,carbonum,plutonium});
const tech=(name,kind)=>({name,key:kind,category:"naves",kind,level:0,max:1,requires:[],cost:minerals(7500,7500,0),
  reqsMet:true,affordable:true,canStart:true,ticks:12});
const view={
  commander:"Polaris",commanderTitle:"Polaris (CG)",onlineCount:18,memberRounds:3,newsUnread:0,
  game:{tickNumber:465,tickIntervalSeconds:1800,roundTicks:1500,lastTickAt:new Date().toISOString()},
  planet:{id:"alpha",name:"Aurora",coords:"3:5:1",skin:"terra",score:6204201,rank:4,roids:{...minerals(381,315,247),total:943},
    resources:minerals(22934843,17877290,1205766),productionPerTick:minerals(13126,12980,8310),
    productionTax:minerals(0,0,0),nextRoidCost:minerals(530,540,550),miningBonus:minerals(0,0,0),
    morale:95,moralePct:98,readiness:92,stealth:100,fleetSlots:4,fleetsActive:0,protection:{active:false,ticksLeft:0}},
  agents:{counts:{},protection:{}},galaxyFund:{iAmCG:true,...minerals(0,0,0)},queue:[],effects:{espionage:0},
  units:[{name:"Osíris",race:"Daharan",classe:"Ca",classeLabel:"Caça",count:160,total:640,unlocked:true,
    alvos:["Corveta","Caça"],travelTec:2,ticks:4,cost:minerals(400,1000,0),stats:{tec:2,comb:16}}],
  tech:[tech("Múltiplos propulsores","research"),tech("Indústrias de Naves","building")],
  race:{name:"Daharan",key:"daharan",table:"Daharan",traits:{}},sabotageEffects:[]
};
const flag='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="458" height="138"><defs><radialGradient id="a"><stop stop-color="#4983a6"/><stop offset="1" stop-color="#10273e"/></radialGradient></defs><rect width="458" height="138" fill="url(#a)"/><path d="M0 6h458M0 132h458" stroke="#cea850" stroke-width="3"/><path d="M72 19L83 58 122 69 83 80 72 119 61 80 22 69 61 58Z" fill="#efcc72"/><text x="139" y="82" font-size="40" fill="#fff" letter-spacing="7" font-family="serif">ANTARES</text></svg>');
const slots=["Aurora","Órion","Ícaro","Hélios","Miranda"].map((name,i)=>({
  slot:i+1,name,occupied:true,isBot:i>2,commander:["Polaris","Luna","Sirius","Vórtice","Bastião"][i],
  memberRounds:i===0?3:0,role:["cg","me","mg"][i],raceTag:["Dah","Hum","Ins",null,null][i],
  online:i===0||i===2,idleMs:i<3?[10000,2100000,50000][i]:undefined,roids:943-76*i,score:6204201-413597*i,rank:4+i*3
}));
Object.assign(api,{
  ads:async()=>({ads:[]}),
  me:async()=>view,ranking:async()=>({ranking:slots.map(sl=>({...sl,coords:'3:5:'+sl.slot,planet:sl.name,
    username:sl.commander,you:sl.slot===1,attackBlock:"Mesmo sistema"})),attackLimit:{minimum:3102101,percent:50}}),
  traffic:async()=>({fleets:slots.map((sl,i)=>({mission:i<3?"attack":"transport",owner:sl.commander,originName:sl.name,
    origin:"4:1:"+sl.slot,target:"3:5:2",targetName:"Órion",status:"outbound",ships:i===0?0:611*i,
    fleetName:"Frota "+sl.slot,ticks:sl.slot})),movements:[],incomingAttacks:3}),
  pmUnread:async()=>({unread:0}),chatUnread:async()=>({unread:0}),
  missions:async()=>({missions:[]}),news:async()=>({news:[]}),privateView:async()=>({invites:[]}),
  spyReports:async()=>({reports:[]}),markSeen:async()=>({}),
  travel:async()=>({penalty:0}),
  fleets:async()=>({fleets:[1,2,3,4].map(n=>({name:"Frota "+n,id:"f"+n,status:"idle",idle:true,totalShips:120,
    captured:minerals(0,0,0),units:{"Osíris":120},travel:{galaxia:2,setor:4,universo:6,fuel:0,costs:{0:960,2:1440,4:1920}}}))}),
  galaxy:async(galaxy,system)=>({galaxy,system,slots,flag,sectors:7,agents:{P:true,M:true,T:false,D:false},
    name:"Antares",rank:2,score:26885035,morale:93}),
  account:async()=>({}),notifPrefs:async()=>({on:{}}),races:async()=>({races:[]})
});
createRoot(document.querySelector('#root')).render(<><ThemeToggle/><Dashboard onLogout={()=>{}} welcome={false} onDismissWelcome={()=>{}}/></>);
`);

try {
  for(const [width,height] of [[1366,920],[390,844],[320,640],[768,1024]]) {
    const {page,context,errors}=await fixture.open(width,height);
    const phone=width<761;
    await page.addInitScript(()=>{
      if(!localStorage.getItem('gw-display-v1')) localStorage.setItem('gw-display-v1',JSON.stringify({mode:'classic'}));
      localStorage.setItem('gw_intro_hidden','1');
    });
    const save=async name=>{
      if(process.env.GW_CAPTURE) await page.screenshot({path:'generated/'+name+'-'+width+'.png',fullPage:!phone,animations:'disabled'});
    };
    const go=async(key,index=0)=>{
      if(phone) await page.getByRole('button',{name:'Abrir menu',exact:true}).click();
      await page.locator('#main-menu [data-destination="'+key+'"]').nth(index).click();
    };
    const fits=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    const checkLayout=async()=>{
      const sizes=await page.evaluate(()=>{
        const box=sel=>document.querySelector(sel).getBoundingClientRect();
        return {viewport:document.documentElement.clientWidth, frame:box('.layout').width,
          main:box('.content').width, table:box('.gw16-system table').width,
          menu:box('.stellar-nav').width, font:parseFloat(getComputedStyle(document.querySelector('.gw16-head')).fontSize),
          icon:box('.gw16-actions i').width, bell:box('.gw16-actions .gw-bell').width,
          overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
      });
      assert.equal(sizes.overflow,0);
      assert.ok(sizes.frame>=sizes.viewport-105 && sizes.frame<=sizes.viewport,JSON.stringify(sizes));
      assert.ok(sizes.main>=sizes.frame-sizes.menu-24,JSON.stringify(sizes));
      assert.ok(sizes.table>=sizes.main-16,JSON.stringify(sizes));
      assert.ok(Math.abs(sizes.icon-sizes.bell)<1,JSON.stringify(sizes));
      return sizes;
    };
    page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('Failed to load resource'))console.error(msg.text());});
    await page.goto('http://localhost/');
    await page.locator('.gw16-head').waitFor();
    assert.equal(await page.locator('.gw16-emblem img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}),true);
    await save('inicio');
    await fits();
    await page.locator('.gw16-head .score-value').click();
    await page.getByRole('dialog',{name:'Cálculo dos pontos'}).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.classic-group').count(),5);
    await go('galaxia');
    await page.getByRole('table',{name:'Sistema 3:5'}).waitFor();
    await save('galaxia');
    await fits();
    if(!phone) await checkLayout();
    if(width===1366) {
      let previous;
      for(const w of [761,784,800,900,1024,1280,1440,1920,2560]) {
        await page.setViewportSize({width:w,height:1080});
        const current=await checkLayout();
        if(previous) assert.ok(current.main>previous.main && current.font>=previous.font);
        previous=current;
        if(process.env.GW_CAPTURE && [1024,1920,2560].includes(w)){
          await page.screenshot({path:'generated/galaxia-'+w+'.png',fullPage:true,animations:'disabled'});
        }
      }
      await page.setViewportSize({width,height});
      await fits();
    }
    assert.equal(await page.locator('.gw16-grid tbody tr').count(),5);
    assert.equal(await page.locator('.gw16-grid img.member-crest').count(),1);
    const colors=await page.locator('.gw16-grid tr[data-office]').evaluateAll(rows=>rows.map(row=>getComputedStyle(row.cells[3]).color));
    assert.equal(new Set(colors).size,3);
    assert.equal(await page.locator('.gw16-system figure img').evaluate(img=>img.naturalWidth),458);
    assert.ok(await page.getByRole('button',{name:'Agente T em 3:5:2'}).isDisabled());
    assert.ok(await page.getByRole('button',{name:'Pedir defesa a Vórtice'}).isEnabled());
    await page.getByRole('button',{name:'Enviar frota para Órion'}).click();
    await page.getByRole('heading',{name:/Enviar frota → 3:5:2/}).waitFor();
    assert.ok(await page.locator('.sec-galaxia .panel:focus').count());
    await page.getByLabel('Setor',{exact:true}).fill('7');
    await page.getByRole('button',{name:'Visualizar',exact:true}).click();
    await page.getByRole('table',{name:'Sistema 7:5'}).waitFor();
    assert.deepEqual(await page.getByRole('heading',{name:/Enviar frota/}).allTextContents(),[]);
    assert.ok(await page.getByLabel('Próximo setor').isDisabled());
    await page.getByLabel('Próximo paralelo').click();
    await page.getByRole('table',{name:'Sistema 7:6'}).waitFor();
    await page.locator('.gw16-actions button[data-light=red]').click();
    await page.getByRole('table',{name:'Frotas para 3:5:2'}).waitFor();
    await save('trafego');
    await fits();
    await page.getByRole('button',{name:/Defesas 2/}).click();
    assert.equal(await page.locator('.gw16-traffic tbody tr').count(),2);
    await go('frotas');
    await page.locator('.fleet-bridge article').nth(2).waitFor();
    await save('frotas');
    await fits();
    await go('ranking');
    await page.locator('.rank-scroll').first().waitFor();
    await save('ranking');
    await fits();
    await go('tecnologia');
    await page.getByText('Múltiplos propulsores',{exact:true}).first().waitFor();
    await save('pesquisa');
    assert.equal(await page.getByText('Indústrias de Naves',{exact:true}).count(),0);
    await go('tecnologia',1);
    await page.getByText('Indústrias de Naves',{exact:true}).first().waitFor();
    assert.equal(await page.getByText('Múltiplos propulsores',{exact:true}).count(),0);
    await fits();
    await go('preferencias');
    await page.getByRole('button',{name:'Moderno',exact:true}).waitFor();
    await save('preferencias');
    await fits();
    await page.getByRole('button',{name:'Claro',exact:true}).click();
    await go('galaxia');
    await page.getByRole('table',{name:'Sistema 3:5'}).waitFor();
    await save('claro');
    await fits();
    await go('preferencias');
    await page.getByRole('button',{name:'Escuro',exact:true}).click();
    if(!phone) {
      const size=page.getByRole('group',{name:'Tamanho da interface'});
      await size.getByRole('button',{name:'Ampliada'}).click();
      await go('galaxia');
      await page.getByRole('table',{name:'Sistema 3:5'}).waitFor();
      await fits();
      await save('ampliada');
      await checkLayout();
      await go('preferencias');
      await size.getByRole('button',{name:'Compacta'}).click();
      await go('galaxia');
      await page.getByRole('table',{name:'Sistema 3:5'}).waitFor();
      await checkLayout();
      await go('preferencias');
      await size.getByRole('button',{name:'Padrão'}).click();
    }
    const layouts=page.getByRole('group',{name:'Modo de exibição'});
    await page.getByRole('button',{name:'Escuro',exact:true}).click();
    await layouts.getByRole('button',{name:'Compacto'}).click();
    await page.locator('.layout[data-mode=compact]').waitFor();
    await fits();
    assert.equal(await layouts.getByRole('button',{pressed:true}).innerText(),'Compacto');
    assert.equal(await page.locator('.classic-group b,.gw16-head,#main-menu .nav-trigger').count(),0);
    assert.equal(await page.locator('#main-menu .classic-group').count(),6);
    assert.equal(await page.locator('#main-menu .nav-children[hidden]').count(),0);
    await save('compacto-preferencias');
    await page.reload();
    await page.locator('.layout[data-mode=compact] .command-world dl').waitFor();
    assert.equal(await page.locator('.command-globe,.command-world img,.sh-avatar,.gw16-head').count(),0);
    assert.equal(await page.locator('.command-world h1').innerText(),'Aurora');
    await fits();
    await save('compacto-planeta');
    await go('galaxia');
    await page.locator('.stellar-roster article').first().waitFor();
    assert.equal(await page.locator('.stellar-roster article').count(),5);
    assert.equal(await page.locator('.stellar-world>img,.g3d-wrap,.gw16-system').count(),0);
    assert.equal(await page.locator('.stellar-world .member-crest').count(),1);
    await page.locator('.stellar-page img[src^="data:image"]').waitFor();
    await fits();
    await save('compacto-galaxia');
    await go('trafego');
    await page.locator('.system-radar .radar-row[data-attack]').first().waitFor();
    assert.equal(await page.locator('.gw16-traffic').count(),0);
    await fits();
    await go('naves');
    await page.locator('table.dock-list').waitFor();
    assert.equal(await page.locator('.dock-list .ship-thumb,.dock-list .dock-model').count(),0);
    await fits();
    await go('tecnologia');
    await page.getByText('Múltiplos propulsores',{exact:true}).first().waitFor();
    await page.getByText('Indústrias de Naves',{exact:true}).first().waitFor();
    assert.equal(await page.locator('.gw16-tech').count(),0);
    await fits();
    await go('preferencias');
    await page.getByRole('button',{name:'Claro',exact:true}).click();
    await go('planeta');
    await page.locator('.command-world').waitFor();
    await fits();
    await save('compacto-claro');
    await go('preferencias');
    await layouts.getByRole('button',{name:'Moderno',exact:true}).click();
    await page.locator('.layout[data-mode=modern]').waitFor();
    assert.equal(await page.locator('.gw16-head').count(),0);
    assert.equal(await page.locator('.classic-group').count(),0);
    assert.equal(await page.locator('.command-top').count(),1);
    await page.getByRole('button',{name:'Clássico',exact:true}).click();
    await page.reload();
    await page.locator('.gw16-head').waitFor();
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('Layouts Clássico, Compacto e Moderno OK',width);
  }
} finally {await fixture.close();}
