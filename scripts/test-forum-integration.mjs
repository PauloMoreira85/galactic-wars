// Use a instalação local descartável descrita em forum/README.md.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import express from "express";
import { chromium } from "playwright";

const env = process.env;
const game = "http://127.0.0.1:18938";
const board = "http://127.0.0.1:18937/";
assert.equal(env.GW_FORUM_FIXTURE, "1");
assert.equal(env.DATABASE_URL, "file:./lab280.db");
assert.equal(env.GW_FORUM_INTERNAL, board + "gw.php");
assert.ok(env.GW_FORUM_KEY?.length >= 32 && env.GW_FORUM_TEST_PASSWORD);
const { prisma } = await import("../server/dist/db.js");
const { signToken } = await import("../server/dist/auth.js");
const { universeRouter } = await import("../server/dist/routes/universe.js");
const test = express();
test.use(express.json());
let pings = 0;
test.post("/api/universe/internal",(req,res,next)=>{
  // Simula o instante em que o contêiner já abriu a porta e a migração ainda não acabou.
  if(req.body.action==="ping" && ++pings===1) return res.sendStatus(503);
  next();
});
test.use("/api/universe", universeRouter);
test.get("/", (_req, res) => res.send("<!doctype html><title>GW local</title>"));
const server = test.listen(18938,"127.0.0.1");
await once(server,"listening");
const browser = await chromium.launch({channel:env.GW_CHROME || undefined});
const id = randomUUID();
const name = "Vega" + id.slice(0,5);
let page;
const api = async (path="", data, status=200, method=data?"POST":"GET", auth=signToken(id)) => {
  const response = await fetch(game+"/api/universe/"+path, {
    method, headers: {"Content-Type":"application/json", Authorization:"Bearer "+auth},
    body: data ? JSON.stringify(data) : undefined
  });
  assert.equal(response.status,status,path || "feed");
  if (response.ok) return response.json();
};
async function openPage() {
  const p = await browser.newPage({viewport:{width:390,height:844}});
  p.setDefaultTimeout(6000);
  await p.route("**/*", route => {
    const url = new URL(route.request().url());
    if ([game, new URL(board).origin].includes(url.origin)) return route.continue();
    return route.abort();
  });
  return p;
}
async function enter(intent, post=0) {
  const {ticket} = await api("ticket",{intent,post});
  await page.goto(game);
  await Promise.all([
    page.waitForURL(url=>url.origin === new URL(board).origin),
    page.evaluate(({board,ticket})=>{
      const form=document.createElement("form"), field=document.createElement("input");
      form.action=board+"gw.php";
      form.method="post";
      field.name="ticket";
      field.value=ticket;
      form.append(field);
      document.body.append(form);
      form.submit();
    },{board,ticket})
  ]);
  await page.waitForLoadState("load");
  return ticket;
}
async function login(p, user) {
  await p.fill("#username",user);
  await p.fill("#password",env.GW_FORUM_TEST_PASSWORD);
  await p.waitForTimeout(1200);
  await p.click("input[name=login]");
}

try {
  if (env.GW_FORUM_TEST_ROOT) {
    assert.equal(env.GW_GAME_INTERNAL,game+"/api/universe/internal");
    const verify=key=>promisify(execFile)(env.GW_FORUM_TEST_PHP || "php",
      [env.GW_FORUM_TEST_CONFIG || "../configurar-forum.php","--integrar"],
      {cwd:env.GW_FORUM_TEST_ROOT,env:{...env,GW_FORUM_KEY:key}});
    const {stdout}=await verify(env.GW_FORUM_KEY);
    assert.equal(pings,2);
    assert.match(stdout,/Integração com o Clássico confirmada/);
    await assert.rejects(verify(randomUUID()),e=>e.stderr.includes('chave foi recusada'));
    assert.equal(pings,3);
    console.log("Configuração e comunicação do phpBB com o Clássico OK");
  }
  await prisma.user.create({data:{id,username:name,loginName:"login-"+id,email:id+"@example.invalid",
    password:"unused",memberRounds:{create:{roundStartAt:new Date()}}}});
  await api("internal",{action:"profiles",ids:[2]},403);
  await api("",undefined,401,"GET","invalido");
  await api("ticket",{intent:"open"},409);
  const initial=await api();
  assert.equal(initial.linked,false);
  assert.ok(initial.topics.some(t=>t.title==="Boas-vindas ao Clássico"));
  assert.deepEqual(initial.notices,[]);
  console.log("Feed público, autenticação e acesso interno OK");

  page=await openPage();
  await enter("register");
  await page.waitForTimeout(1250);
  await page.click("#agreed");
  assert.equal(await page.inputValue("#register #username"),name);
  const chosen="Nova"+id.slice(0,7);
  await page.fill("#register #username",chosen);
  await page.fill("#register #email",chosen+"@example.invalid");
  await page.fill("#register #new_password",env.GW_FORUM_TEST_PASSWORD);
  await page.fill("#register #password_confirm",env.GW_FORUM_TEST_PASSWORD);
  await page.waitForTimeout(1500);
  await page.click("#register #submit");
  await page.waitForSelector("#register",{state:"detached"});
  assert.equal((await api()).linked,false);
  await page.goto(board+"index.php");
  await page.click("#gw-pending a");
  // Algumas instalações já abrem a sessão logo após o cadastro.
  await page.waitForSelector("#gw-confirm, #username");
  if (await page.locator("#username").isVisible()) await login(page,chosen);
  await page.waitForSelector("#gw-confirm");
  assert.ok((await page.innerText("#gw-confirm")).includes(chosen));
  await page.waitForTimeout(1200);
  await page.click("#gw-confirm [value=yes]");
  assert.equal((await api()).profile,chosen);
  await api("link",undefined,200,"DELETE");
  await page.close();
  console.log("Aceite das regras, escolha do nome, cadastro e confirmação do perfil novo OK");

  page=await openPage();
  const ticket=await enter("link");
  await login(page,"Piloto");
  await page.waitForSelector("#gw-confirm");
  assert.ok((await page.innerText("#gw-confirm")).includes(name));
  assert.equal((await api()).linked,false);
  await page.waitForTimeout(1200);
  await page.click("#gw-confirm [value=yes]");
  const linked=await api();
  assert.equal(linked.profile,"Piloto");
  assert.deepEqual(linked.notices,[]);
  const link=await prisma.forumLink.findUniqueOrThrow({where:{userId:id}});
  const profiles=await (await fetch(board+"gw.php?profiles="+link.forumId)).json();
  assert.deepEqual(profiles,{profiles:[{forumId:link.forumId,commander:name,crest:"bronze"}]});
  const replay=await fetch(game+"/api/universe/internal",{method:"POST",headers:{
    "X-GW-Forum":env.GW_FORUM_KEY,"Content-Type":"application/json"
  },body:JSON.stringify({ticket,action:"exchange"})});
  assert.equal(replay.status,410);
  await page.close();
  console.log("Confirmação, perfil mínimo e consumo único da autorização OK");

  page=await openPage();
  await enter("open",1);
  await page.waitForSelector("#username_logged_in");
  assert.ok((await page.innerText("#username_logged_in")).includes("Piloto"));
  await page.waitForSelector(".postprofile .gw-commander:not([hidden])");
  assert.equal(await page.locator(".postprofile .gw-commander").first().textContent(),name);
  assert.match(await page.locator(".gw-commander img").first().getAttribute("src"),/bronze\.svg$/);
  await page.goto(board+"memberlist.php?mode=viewprofile&u="+link.forumId);
  await page.waitForSelector(".profile-details .gw-commander:not([hidden])");
  assert.equal(await page.locator(".profile-details .gw-commander").textContent(),name);
  console.log("Nova sessão sem senha, tópico, comandante e brasão no perfil OK");

  const admin=await openPage();
  await admin.goto(board+"ucp.php?mode=login");
  await login(admin,"Comando");
  await admin.goto(board+"posting.php?mode=reply&t=1");
  await admin.fill("#message","Olá @Piloto, mensagem da instalação descartável "+name);
  await admin.waitForTimeout(1500);
  await admin.click("input[name=post]");
  await admin.close();
  const notices=(await api()).notices;
  assert.equal(notices[0]?.reason,"mention");
  await api("read",{post:notices[0].post});
  assert.deepEqual((await api()).notices,[]);
  console.log("Menção e leitura de avisos OK");
  await api("link",undefined,200,"DELETE");
  assert.equal((await api()).linked,false);
  await api("ticket",{intent:"open"},409);
  assert.deepEqual(await (await fetch(board+"gw.php?profiles="+link.forumId)).json(),{profiles:[]});
  console.log("Desvinculação e remoção do identificador público OK");
  await page.close();

  page=await openPage();
  await enter("link");
  await login(page,"Comando");
  await page.waitForSelector("#gw-confirm");
  await page.waitForTimeout(1200);
  await page.click("#gw-confirm [value=yes]");
  assert.equal((await api()).profile,"Comando");
  await page.close();
  page=await openPage();
  await enter("open");
  await page.waitForSelector("#username");
  assert.equal(await page.locator("#username_logged_in").count(),0);
  console.log("Perfil com administração precisa entrar no phpBB OK");
} catch(e) {
  if(page && !page.isClosed()) console.error(await page.title(),(await page.innerText("body")).slice(0,300));
  throw e;
} finally {
  await browser.close();
  server.close();
  await prisma.user.deleteMany({where:{id}});
  await prisma.$disconnect();
}
