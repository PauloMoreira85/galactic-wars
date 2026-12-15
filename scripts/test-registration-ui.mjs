import assert from 'node:assert/strict';
import {launchFixture} from './browser-fixture.mjs';
const fixture=await launchFixture(`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Auth} from './src/pages/Auth';
import './src/styles.css';
import './src/theme-tokens.css';
import './src/theme-orbital-auth.css';
createRoot(document.getElementById('root')).render(<Auth onAuthed={()=>document.body.dataset.ready="true"}/>);
`);
try{
 for (const width of [390,1366]){
 const {page,context,errors}=await fixture.open(width,860);let body;
 await page.route('**/api/**',async route=>{
 const path=new URL(route.request().url()).pathname;
 if(path==='/api/auth/login')return route.fulfill({json:{username:"Guardiao",enrollmentEmail:"antigo@example.invalid",token:"legado"}});
 if(path==='/api/auth/register'){body=route.request().postDataJSON();return route.fulfill({json:{token:'fixture'}});}
 if(path==='/api/auth/races')return route.fulfill({json:{races:[{key:'humanos',name:'Humanos',tagline:'Teste',lore:'Teste'}]}});
 return route.fulfill({json:{ads:[]}});
 });
 await page.goto('http://localhost/?tab=cadastro');
 await page.getByLabel('Nome completo').fill('Ana');
 await page.locator('input[type=email]').fill('teste@example.invalid');
 await page.locator('input[type=tel]').fill('12345678');
 await page.locator('input[type=password]').fill('somente-teste');
 const go=page.getByRole('button',{name:'Continuar'});
 await go.click();assert.match(await page.getByRole('alert').innerText(),/sobrenome/);
 await page.getByLabel('Nome completo').fill('Ana da Silva');
 await go.click();assert.match(await page.getByRole('alert').innerText(),/celular/);
 await page.locator('input[type=tel]').fill('(11) 91234-5678');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await go.click();
 await page.getByLabel('Nome do líder').fill('Luar');
 await page.getByPlaceholder('Ex. Vega').fill('Vega');
 await page.getByRole('button',{name:'Fundar planeta'}).click();
 await page.locator('body[data-ready=true]').waitFor();
 assert.deepEqual([body.fullName,body.whatsapp,body.email],['Ana da Silva','(11) 91234-5678','teste@example.invalid']);
 await page.goto("http://localhost/?tab=entrar");
 await page.locator("input[autocomplete=username]").fill("Guardiao");
 await page.locator("input[type=password]").fill("senha-anterior");
 await page.locator("button.access-submit").click();
 await page.getByLabel("Nome completo").fill("João da Silva");
 assert.equal(await page.locator("input[type=email]").inputValue(),"antigo@example.invalid");
 assert.equal(await page.locator("input[type=email]").isEditable(),false);
 await page.locator("input[type=tel]").fill("11987654321");
 await go.click();
 assert.equal(await page.getByLabel("Nome do líder").isEditable(),false);
 await page.getByPlaceholder("Ex. Vega").fill("Terra");
 await page.locator("button.access-submit").click();
 await page.locator("body[data-ready=true]").waitFor();
 assert.deepEqual([body.username,body.password,body.email],["Guardiao","senha-anterior","antigo@example.invalid"]);
 assert.deepEqual(errors,[]);console.log(width,'Cadastro e recadastro em 2 etapas OK');await context.close();
 }
} finally {await fixture.close()}
