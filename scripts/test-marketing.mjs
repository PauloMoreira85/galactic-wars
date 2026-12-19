// node --import tsx scripts/test-marketing.mjs [--ui após build do client]
// Banco descartável e servidor HTTP restrito ao loopback.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {cpSync,copyFileSync,existsSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import express from "express";
const root=path=>fileURLToPath(new URL("../"+path,import.meta.url));
const dir=mkdtempSync(join(tmpdir(),"gw-marketing-"));
const file=join(dir,"test.db"),schema=join(dir,"schema.prisma");
Object.assign(process.env,{
  NODE_ENV:"test",DATABASE_URL:"file:"+file.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"empty.env"),
  ADMIN_USERS:"Gestor",JWT_SECRET:"local-fixture-only",ROUND_TICKS:"1500",TICK_INTERVAL_SECONDS:"3600",
  RUR_BOTS_PER_GALAXY:"0",RUR_PREFILL:"false",DAILY_SCHEDULE:"false",SMTP_HOST:"",VAPID_PUBLIC:"",VAPID_PRIVATE:"",
});
copyFileSync(root("server/prisma/schema.prisma"),schema);
cpSync(root("server/prisma/migrations"),join(dir,"migrations"),{recursive:true});
writeFileSync(file,"");
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),"migrate","deploy","--schema",schema],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {authRouter}=await import("../server/src/routes/auth.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {adsRouter}=await import("../server/src/routes/ads.ts");
const {marketingRouter}=await import("../server/src/routes/marketing.ts");
const {recordVisit}=await import("../server/src/game/roundCommunity.ts");
const {report}=await import("../server/src/game/marketing.ts");
const {BETA2_START}=await import("../server/src/game/beta2.ts");
const {signToken}=await import("../server/src/auth.ts");
const start=new Date(BETA2_START);
const app=express().use(express.json()).use("/api/auth",authRouter).use("/api/game",gameRouter)
  .use("/api/ads",adsRouter).use("/api/marketing",marketingRouter);
if(process.argv.includes("--ui")){
  app.use(express.static(process.env.GW_PUBLIC || root("client/public")));
  app.use(express.static(root("client/dist")));
  app.get(["/admin","/jogar"],(_req,res)=>res.sendFile(root("client/dist/index.html")));
}
const server=app.listen(0,"127.0.0.1");
await once(server,"listening");
const base="http://127.0.0.1:"+server.address().port;
async function call(path,status,body,token){
  const r=await fetch(base+"/api/"+path,{method:body?"POST":"GET",
    headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
    body:body?JSON.stringify(body):undefined});
  assert.equal(r.status,status,path);
  if(path==="marketing/report")assert.match(r.headers.get("cache-control"),/no-store/);
  if(r.ok&&status!==204)return r.json();
}
const channel="comando:facebook:paid_social:beta2:desafio";
const sample={id:randomUUID(),channel,stage:"view",clicked:false};
const input={email:"teste@example.invalid",username:"Luar",password:"teste-solo",fullName:"Teste Espacial",whatsapp:"11911112222",planetName:"Vega",race:"humanos"};
const hour=3600000;
try {
  await db.gameState.create({data:{id:1,roundStartAt:start,tickNumber:0,lastTickAt:start}});
  await db.user.create({data:{id:"admin",username:"Gestor",email:"gestor@example.invalid",password:"unused"}});
  const admin=signToken("admin");
  const stats=()=>call("marketing/report",200,null,admin);
  const event=body=>call("marketing/event",204,{...sample,...body});
  await call("marketing/report",401);
  await call("marketing/event",400,{...sample,planetId:"fake"});
  await call("marketing/event",400,{...sample,stage:"converted"});
  await call("marketing/event",400,{...sample,channel:input.email});
  await Promise.all([event({}),event({stage:"click",clicked:true}),event({stage:"start"})]);
  await event({channel:"comando:instagram:paid_social:beta2:nostalgia",stage:"profile"});
  const row=(await stats()).rows[0];
  assert.deepEqual([row.channel,row.visits,row.clicks,row.starts,row.profiles,row.planets],[channel,1,1,1,1,0]);
  assert.equal((await stats()).rows.length,1);
  await call("auth/register",400,{...input,email:"errado",marketing:sample});
  assert.equal((await stats()).rows[0].planets,0);
  const member=await call("auth/register",200,{...input,marketing:sample});
  await call("marketing/report",403,null,member.token);
  await call("marketing/spend",403,{},member.token);
  await call("game/me?visit=1",200,null,member.token);
  await event({stage:"view"});
  const adminView=await stats();
  assert.equal(adminView.rows[0].planets,1);
  assert.equal(adminView.rows[0].players,0);
  assert.doesNotMatch(JSON.stringify(adminView),/Luar|Teste Espacial|example.invalid|11911112222|Vega/);
  assert(!JSON.stringify(adminView).includes(sample.id));
  // Sem consentimento e com entrada inválida a inscrição continua funcionando.
  await call("auth/register",200,{...input,email:"sol@example.invalid",username:"Claridade",fullName:"Sol Azul",whatsapp:"11911112223",marketing:{id:"invalido"}});
  assert.equal((await stats()).rows[0].planets,1);
  const spend={round:adminView.round,channel,cents:2500,previous:null};
  await call("marketing/spend",200,spend,admin);
  await call("marketing/spend",409,spend,admin);
  await call("marketing/spend",400,{...spend,cents:-1},admin);
  await call("marketing/spend",409,{...spend,round:"outro"},admin);
  assert.equal((await stats()).rows[0].cents,2500);
  const link=await db.marketingVisit.findFirstOrThrow();
  assert.notEqual(link.id,sample.id);
  const revoke=randomUUID();
  await event({id:revoke});
  await call("marketing/forget",204,{id:revoke});
  assert.equal(await db.marketingVisit.count(),1);
  const first=Date.now()-9*24*hour;
  const metrics=async h=>(await report(new Date(first+h*hour))).rows[0].returns;
  const visit=h=>recordVisit(db,link.planetId,new Date(first+h*hour));
  await visit(0);await visit(23);await visit(24);await visit(47);await visit(48);
  assert.equal((await metrics(47))[0].eligible,0);
  assert.deepEqual((await metrics(48))[0],{day:1,eligible:1,returned:1});
  await visit(72);await visit(168);
  assert.deepEqual((await metrics(192)).map(d=>d.returned),[1,1,1]);
  await db.roundVisit.update({where:{planetId:link.planetId},data:{day1:false}});
  await visit(48);
  assert.equal((await metrics(192))[0].returned,0);
  await visit(24);
  if(process.argv.includes("--ui")) await screens(admin);
  await db.gameState.update({where:{id:1},data:{roundStartAt:new Date(+start+90*24*hour)}});
  assert.equal((await stats()).rows.length,0);
  console.log("OK · migração, acesso privado, primeira origem, cadastro, custo, D1/D3/D7 e isolamento por round");
} finally {
  server.close();await db.$disconnect();rmSync(dir,{recursive:true,force:true,maxRetries:3});
}

async function screens(admin){
  const {chromium}=await import("playwright");
  const browser=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:"chrome",args:["--disable-gpu"]});
  try {
    for(const width of [1366,390]){
      const errors=[];
      const page=await browser.newPage({viewport:{width,height:width===390?844:820},serviceWorkers:"block"});
      page.setDefaultTimeout(7000);
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
      const check=async name=>{
        if(process.env.GW_CAPTURE) await page.screenshot({path:join(process.env.GW_CAPTURE,name+"-"+width+".jpg"),fullPage:true});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" largura");
      };
      const url=base+"/comando/?utm_source=instagram&utm_medium=paid_social&utm_campaign=beta2&utm_content=nostalgia";
      let requests=0;
      page.on("request",r=>{if(r.url().endsWith("/marketing/event")) requests++;});
      await page.goto(url);
      await page.locator("#watch").waitFor();
      await check("comando");
      await page.locator("#watch").click();
      await page.waitForFunction(()=>document.querySelector("video").currentTime>0);
      await page.keyboard.press("Escape");
      if(width===1366){
        await page.getByRole("button",{name:"Agora não"}).click();
        await page.reload();
        assert.equal(requests,0);
        await page.getByRole("button",{name:"Permitir"}).click();
      }
      await page.getByRole("link",{name:/Criar meu planeta/}).click();
      if(width===390){
        assert.equal(requests,0);
        await page.getByRole("button",{name:"Permitir"}).click();
      }
      await page.fill('input[autocomplete=name]',"Pessoa Teste "+(width===390?"Um":"Dois"));
      await page.fill('input[type=email]',"teste"+width+"@example.invalid");
      await page.fill('input[type=tel]',width===390?"11999998887":"11999998886");
      await page.fill('input[type=password]',"teste-solo");
      await page.click("form .access-submit");
      await page.fill('input[placeholder="Ex. Orion"]',"Nave"+width);
      await page.fill('input[placeholder="Ex. Vega"]',"Lua"+width);
      const response=page.waitForResponse(r=>r.url().endsWith("/auth/register"));
      await page.click("form .access-submit");
      assert.equal((await response).status(),200);
      const visits=await db.marketingVisit.findMany({where:{channel:"comando:instagram:paid_social:beta2:nostalgia",convertedAt:{not:null}}});
      assert.equal(visits.length,width===390?2:1);
      assert(visits.every(visit=>visit.clicked&&visit.started&&visit.profile));
      await page.evaluate(token=>localStorage.setItem("gw_token",token),admin);
      await page.goto(base+"/admin");
      await page.getByRole("button",{name:"Marketing",exact:true}).click();
      await page.locator(".mk-table").waitFor();
      await check("painel");
      assert.match(await page.locator(".mk-money").innerText(),width===390?/30,50/:/25,00/);
      await page.getByLabel("Canal",{exact:true}).selectOption("instagram");
      await page.getByLabel("Anúncio",{exact:true}).selectOption("nostalgia");
      assert((await page.getByLabel("Link de campanha").inputValue()).endsWith(new URL(url).search));
      const fb=page.locator(".mk-table article").filter({hasText:"Facebook"});
      await fb.getByRole("button").first().click();
      await fb.getByRole("textbox").fill(width===390?"25,00":"30,50");
      await fb.getByText("Salvar",{exact:true}).click();
      await fb.getByRole("button",{name:width===390?/25,00/:/30,50/}).waitFor();
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,"OK · trailer, consentimento, funil, painel e lançamento de gasto fictício");
    }
  }finally{await browser.close();}
}
