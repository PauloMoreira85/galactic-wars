// node --import tsx scripts/test-score-ui.mjs
import assert from 'node:assert/strict';
import {launchFixture} from './browser-fixture.mjs';
import {scoreBreakdown} from '../server/src/game/score.ts';

const score=scoreBreakdown({
  metalium:157000,carbonum:5000,plutonium:1000,fleetSlots:5,
  roidMetalium:8,roidCarbonum:10,roidPlutonium:2,agents:'{"AE":12,"CE":3}',tech:'{"a":1,"b":1}',
},{Artemis:1000});
const fixture=await launchFixture(`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Ranking} from './src/pages/Ranking';
import {ScoreValue, ScoreDialog} from './src/components/ScoreDialog';
import {api} from './src/api';
import './src/pages/classic.css';
import './src/pages/game-pages.css';
import './src/styles.css';
import './src/light-theme.css';
import './src/theme-tokens.css';
import './src/theme-orbital.css';
import './src/theme-orbital-dashboard.css';
window.raceRequests=0;
api.raceDistribution=async()=>{
  window.raceRequests++;
  return {total:1,dist:[{key:'humanos',name:'Humanos',count:1,pct:100}]};
};
document.body.className='gw-orbital-ui';
const data=${JSON.stringify(score)};
const row={planet:'Vega',username:'Luna',coords:'3:1:2',score:data.total,roids:20,you:true};
function Test(){
  const dialogRef=React.useRef(null);
  const [tick,setTick]=React.useState(0);
  window.updateTick=setTick;
  return <div className="layout gw-dash-orbital command-ui planet-overview" style={{display:'block'}}>
    <ScoreDialog dialogRef={dialogRef} breakdown={data}/>
    <main className="content sec-ranking" style={{margin:0,width:'100%'}}>
      <section className="command-world"><dl><div><dt>Pontuação</dt><dd>
        <ScoreValue score={data.total} dialogRef={dialogRef}/>
      </dd></div></dl></section>
      <Ranking historyKey="test" failed={false} data={{tick,ranking:[row,
        {...row,coords:'4:2:1',planet:'Nova',you:false,inRange:false,attackBlock:'Mesma aliança'},
        {...row,coords:'4:2:2',planet:'Marte',you:false,inRange:true,attackBlock:null}],
        attackLimit:{minimum:Math.ceil(data.total/2),percent:50},myScoreBreakdown:data}}/>
    </main>
  </div>;
}
createRoot(document.querySelector('#root')).render(<Test/>);
`);
try {
  for (const [width,height,mode,theme] of [[1366,768,'modern','dark'],[360,660,'classic','light'],[740,360,'modern','dark']]) {
    const {page,context,errors}=await fixture.open(width,height);
    await page.goto('http://localhost/');
    await page.locator('.command-ui').evaluate((el,[mode,theme])=>{
      el.dataset.mode=mode;
      document.documentElement.dataset.theme=theme;
    },[mode,theme]);
    const dialog=page.getByRole('dialog',{name:'Cálculo dos pontos'});
    assert.match(await page.locator('.rank-board .attack-limit').innerText(),/459\.590 pts/);
    assert.equal(await page.locator('.race-dist').count(),0);
    assert.equal(await page.evaluate(()=>window.raceRequests),0);
    await page.evaluate(()=>window.updateTick(1));
    await page.locator('.race-dist').waitFor();
    assert.match(await page.locator('.race-dist-legend').innerText(),/Humanos\s+100%/);
    await page.evaluate(()=>window.updateTick(0));
    await page.locator('.race-dist').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>window.raceRequests),1);
    assert.deepEqual(await page.locator('.rank-scroll .attack-label').allTextContents(),['Mesma aliança','No alcance']);
    for(const name of [/Ver cálculo da pontuação/,'Cálculo dos pontos']) {
      const trigger=page.getByRole('button',{name});
      await trigger.click();
      await dialog.waitFor();
      assert.equal(await dialog.locator('strong').innerText(),score.total.toLocaleString('pt-BR')+' pontos');
      const values=await dialog.locator('.score-points').allTextContents();
      assert.equal(values.length,6);
      assert.ok(values.includes('781.000'));
      assert.equal(values.reduce((sum,s)=>sum+Number(s.replaceAll('.','')),0),score.total);
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth && el.clientHeight<=innerHeight));
      assert.ok(await dialog.locator('p').evaluate(el=>parseFloat(getComputedStyle(el).paddingLeft)>=12));
      await dialog.locator('p').scrollIntoViewIfNeeded();
      if(typeof name==='string') await dialog.getByRole('button',{name:'Fechar'}).click();
      else await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      assert.ok(await trigger.evaluate(el=>document.activeElement===el));
    }
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('OK: pontuação no planeta e no ranking, telas grandes e pequenas, modos clássico e moderno');
} finally {await fixture.close();}
