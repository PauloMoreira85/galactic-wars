import assert from "node:assert/strict";
import {launchFixture} from "./browser-fixture.mjs";

const fixture=await launchFixture(`
import React from "react";
import {createRoot} from "react-dom/client";
import {PageBoundary,pendingSection} from "./src/components/PageBoundary";
import "./src/styles.css";
function Test(){
  const [section,set]=React.useState(pendingSection() || "planeta");
  return <>
    <button onClick={()=>set("planeta")}>Planeta</button>
    <button onClick={()=>set("frotas")}>Frotas</button>
    <PageBoundary key={section} title={section} section={section} renderPage={()=>{
      if(section==="frotas" && window.fault)throw new Error(window.fault);
      return <article>{section}</article>;
    }}/>
  </>;
}
createRoot(document.querySelector("#root")).render(<Test/>);
`);
try{
  const {page}=await fixture.open(1280,780);
  await page.goto("http://localhost/");
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  await page.evaluate(()=>window.fault="render");
  await click("Frotas");
  await page.getByRole("alert").waitFor();
  await click("Planeta");
  assert.equal(await page.locator("article").innerText(),"planeta");
  await click("Frotas");
  await page.evaluate(()=>window.fault=null);
  await click("Tentar novamente");
  assert.equal(await page.locator("article").innerText(),"frotas");
  await click("Planeta");
  await page.route("http://localhost/",route=>route.request().resourceType()==="fetch"
    ?route.fulfill({contentType:"text/html",body:'<script type="module" src="/assets/index-new.js"></script>'})
    :route.fallback());
  await page.evaluate(()=>{
    document.querySelector('script[type=module]').setAttribute("src","/assets/index-old.js");
    window.fault="Failed to fetch dynamically imported module";
  });
  await Promise.all([page.waitForEvent("load"),click("Frotas")]);
  assert.equal(await page.locator("article").innerText(),"frotas");
  await click("Planeta");
  await page.evaluate(()=>window.fault="Failed to fetch dynamically imported module");
  await click("Frotas");
  await page.getByText(/Diagnóstico.*MODULO/).waitFor();
  await click("Planeta");
  assert.equal(await page.locator("article").innerText(),"planeta");
  console.log("OK: menu, nova tentativa e recuperação após atualização");
}finally{await fixture.close();}
