import assert from 'node:assert/strict';
import {launchFixture} from './browser-fixture.mjs';
const fixture=await launchFixture(`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {DisplayPanel,useDisplaySettings,usePalette} from './src/pages/DisplaySettings';
import {ThemeToggle} from './src/components/ThemeToggle';
import './src/pages/preferencias.css';
import './src/pages/classic.css';
import './src/pages/game-pages.css';
import './src/pages/galaxy.css';
import './src/styles.css';
import './src/light-theme.css';
import './src/theme-tokens.css';
import './src/theme-orbital.css';
import './src/theme-orbital-dashboard.css';
import './src/theme-orbital-galaxy.css';
function Sample(){
 const display=useDisplaySettings();
 const style=usePalette(display.settings.colors);
 return <><ThemeToggle/><div className="layout command-ui gw-dash-orbital planet-overview" data-mode={display.settings.mode} style={style} data-custom-nav={!!display.settings.colors.navigation} data-custom-accent={!!display.settings.colors.accent}>
   <aside className="sidebar stellar-nav">
    <div className="nav-brand">Galactic War</div>
    <input className="page-search" placeholder="Buscar"/>
    <button className="menu-link">Planeta</button>
    <button className="menu-link" aria-expanded="true">Conta e extras</button>
    <div className="nav-children"><button className="menu-link active">Preferências</button></div>
   </aside>
   <div className="mobile-bar"><span className="mobile-bar-title">Preferências</span></div>
   <main className="content sec-preferencias">
     <div className="resource-bar"><span className="resbar-value">#1508</span></div>
     <div className="pref-center"><DisplayPanel {...display}/></div>
     <div className="gw-galaxy-orbital"><div className="panel stellar-page">
       <div className="stellar-summary"><div className="stellar-name"><strong>Sistema 3:1</strong></div></div>
       <div className="stellar-roster"><div className="stellar-line stellar-labels">Planeta</div></div>
     </div></div>
   </main>
   <nav className="bottom-nav"><button className="bn-item active">Planeta</button></nav>
 </div></>;
}
createRoot(document.querySelector('#root')).render(<Sample/>);
`);
try {
 for(const [w,h] of [[1366,768],[390,844]]){
  const {page,context,errors}=await fixture.open(w,h);
  await page.goto('http://localhost/');
  const press=name=>page.getByRole('button',{name,exact:true}).click();
  const style=(sel,prop='backgroundColor')=>page.locator(sel).first().evaluate((el,p)=>getComputedStyle(el)[p],prop);
  await press('Claro');
  await page.locator('.sidebar').evaluate(el=>el.classList.add('open'));
  await page.waitForTimeout(350);
  for(const sel of ['.sidebar','.mobile-bar','.bottom-nav','.resource-bar','.stellar-summary','.stellar-roster','.stellar-labels','.pref-display']){
    assert.ok((await style(sel)).match(/\d+/g).slice(0,3).every(v=>+v>200),sel+' '+await style(sel));
  }
  assert.equal(await style('.sidebar','backgroundImage'),'none');
  await page.locator('.sidebar').evaluate(el=>el.classList.remove('open'));
  await page.getByRole('group',{name:'Cor de destaque'}).getByRole('button',{name:'Violeta'}).click();
  await press('Azulada');
  await press('Neutro');
  await page.reload();
  await page.locator('.sidebar').waitFor({state:'attached'});
  assert.equal(await style('.layout'),'rgb(242, 243, 244)');
  assert.equal(await style('.sidebar'),'rgb(220, 233, 247)');
  assert.equal(await style('.menu-link.active','color'),'rgb(100, 65, 152)');
  const rows=await page.locator('.palette-options').first().locator('button').evaluateAll(btns=>new Set(btns.map(b=>b.offsetTop)).size);
  assert.equal(rows,1);
  if(process.env.GW_CAPTURE)await page.screenshot({path:'theme-'+w+'.jpg'});
  await press('Alternar tema claro/escuro');
  await page.waitForTimeout(350);
  assert.equal(await style('.sidebar'),'rgb(19, 40, 66)');
  await press('Restaurar cores');
  const modernPadding=await style('.pref-display','paddingTop');
  await press('Clássico');
  assert.notEqual(await style('.pref-display','paddingTop'),modernPadding);
  assert.equal(await style('.pref-display','borderRadius'),'0px');
  await page.reload();
  await page.locator('[data-mode=classic]').waitFor();
  await page.getByText(/Clássico ativo/).waitFor();
  if(process.env.GW_CAPTURE)await page.screenshot({path:'classic-'+w+'.jpg'});
  await press('Moderno');
  assert.equal(await style('.pref-display','paddingTop'),modernPadding);
  await press('Claro');
  await page.waitForTimeout(350);
  assert.equal(await style('.sidebar'),'rgb(255, 254, 250)');
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(w,'OK');
 }
}finally{await fixture.close();}
