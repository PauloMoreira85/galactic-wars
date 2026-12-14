import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launchFixture} from './browser-fixture.mjs';

// Exercise React reconciliation when the intro disappears before changing pages.
const dashboard=readFileSync(new URL('../client/src/pages/Dashboard.tsx',import.meta.url),'utf8');
const keyFor=tag=>dashboard.split('{section === "planeta" && (').at(-1)
  .split('<'+tag+' key=')[1].split(' ')[0];
const fixture=await launchFixture(`
import React from "react";
import { createRoot } from "react-dom/client";
import { CommandBrief } from "./src/pages/CommandBrief";
import "./src/pages/alert-center.css";
function Test(){
  const [step,next]=React.useReducer(x=>x+1,0);
  const planet={id:"p1"};
  return <main><button id="next" onClick={next}>Trocar</button>
    {step%3!==2 && <>
      {step%3===0 && <header>Round</header>}
      <CommandBrief key=${keyFor('CommandBrief')} priority={[]} effects={[]} messages={1} ready={0}/>
      <section>Planeta</section>
      {step%3===0 && <aside key=${keyFor('NextMission')}>Missão</aside>}
    </>}
    {step%3===2 && <section>Frotas</section>}
  </main>
}
createRoot(document.querySelector('#root')).render(<Test/>);
`);
try {
  const {page,errors}=await fixture.open(360,780);
  await page.goto('http://localhost/');
  await page.waitForSelector('#next');
  for(let i=0;i<24;i++){
    assert.equal(await page.locator('.command-brief').count(),i%3===2?0:1,'step '+i);
    await page.click('#next');
  }
  assert.deepEqual(errors,[]);
  console.log('OK: Planet / Fleets mobile navigation');
} finally {await fixture.close();}
