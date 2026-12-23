// node --import tsx scripts/test-round-community.mjs [--ui]
// O teste visual usa client/dist. Nenhum servidor ou banco do jogo é usado.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {copyFileSync,existsSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import express from "express";

const quick=process.argv.includes("--quick");
const ui=!quick && process.argv.includes("--ui");
if(!quick) execFileSync(process.execPath,["--import","tsx",fileURLToPath(import.meta.url),"--quick"],{stdio:"inherit"});
const dir=mkdtempSync(join(tmpdir(),"gw-community-"));
const schema=join(dir,"schema.prisma"),dbFile=join(dir,"test.db");
Object.assign(process.env,{
  DATABASE_URL:"file:"+dbFile.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"unused.env"),NODE_ENV:"test",
  JWT_SECRET:"round-qa-only",ADMIN_USERS:"Vega",ROUND_TICKS:"2400",TICK_INTERVAL_SECONDS:"3600",
  DAILY_SCHEDULE:String(quick),RUR_PREFILL:String(quick),ALLOW_MULTI_ACCOUNT:"false",RUR_BOTS_PER_GALAXY:"0",
});
copyFileSync(fileURLToPath(new URL("../server/prisma/schema.prisma",import.meta.url)),schema);
writeFileSync(dbFile,"");
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),"db","push","--schema",schema,"--skip-generate"],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {signToken}=await import("../server/src/auth.ts");
const {gameRouter}=await import("../server/src/routes/game.ts");
const {startingPlanet,softResetRound}=await import("../server/src/game/round.ts");
const {retention,recordVisit}=await import("../server/src/game/roundCommunity.ts");
const {MAX_MEMBERS}=await import("../server/src/game/alliance.ts");
const app=express();
app.set("trust proxy","loopback");
app.use(express.json());
app.use("/api/game",gameRouter);
if(ui){
  const dist=fileURLToPath(new URL("../client/dist/",import.meta.url));
  const {adsRouter}=await import("../server/src/routes/ads.ts");
  app.use("/api/ads",adsRouter);
  const {publicRaces}=await import("../server/src/game/races.ts");
  app.get("/api/auth/races",(_,res)=>res.json({races:publicRaces()}));
  app.get("/api/auth/registration",(_,res)=>res.json({registration:null}));
  app.get(["/jogar","/admin"],(_,res)=>res.sendFile(join(dist,"index.html")));
  app.use(express.static(dist));
}
app.use((req,res)=>res.status(404).json({}));
const server=app.listen(0,"127.0.0.1");
await once(server,"listening");
const base="http://127.0.0.1:"+server.address().port;
const day=86400000, start=new Date(Date.now()-day*9);
let n=0;
async function player(username){
  const number=n++;
  const account=await db.user.create({data:{username,email:username+"@example.invalid",password:"unused",raceRound:start,
    planet:{create:{...startingPlanet(),name:"Órbita "+username,galaxy:1+Math.floor(number/5),system:1,slot:1+(number%5)}}},include:{planet:true}});
  return {id:account.planet.id,userId:account.id,ip:"192.0.2."+(1+number),token:signToken(account.id)};
}
async function call(user,path,body,status=200){
  const res=await fetch(base+"/api/game/"+path,{method:body?"POST":"GET",headers:{
    ...(user?{Authorization:"Bearer "+user.token,"X-Forwarded-For":user.ip}:{}),"Content-Type":"application/json"
  },body:body?JSON.stringify(body):undefined});
  const r=await res.json();
  if(status!==0)assert.equal(res.status,status,path+" "+(r.error??""));
  return status===0?res.status:r;
}
const mentors=(u,cmd,status)=>call(u,"community/mentoring",cmd,status);
const visit=(u)=>call(u,"me?visit=1");
const tick=tickNumber=>db.gameState.update({where:{id:1},data:{tickNumber}});
async function main(){
  await db.gameState.create({data:{tickNumber:0,roundStartAt:start}});
  const a=await player("Vega"),b=await player("Altair"),c=await player("Orion"),d=await player("Mira"),e=await player("Deneb");
  const zero=await visit(a);
  assert.equal(await db.roundVisit.count(),0);
  assert.equal(MAX_MEMBERS,quick?18:10);
  assert.equal((await call(a,"alliance")).maxMembers,quick?18:10);
  if(quick){
    assert(!zero.orientation);
    await mentors(a,null,404);await call(a,"community/retention",null,404);
    assert.equal((await call(a,"alliance")).openings,undefined);
    console.log("RUR OK · sem guia normal, mural ou medição do round");return;
  }
  assert.deepEqual(zero.orientation,{elapsed:0,until:72,requests:0});
  await checkAllianceRequests(a,b,d);
  await call(null,"community/retention",null,401);
  await call(b,"community/retention",null,403);
  await mentors(a,{action:"offer",focus:"incorreto"},400);
  await mentors(a,{action:"offer",focus:"economia"});
  await mentors(a,{action:"ask",mentorId:a.id},409);
  const ask={action:"ask",mentorId:a.id};
  const publicList=await mentors(b);
  assert.equal(publicList.mentors.length,1);
  assert(!JSON.stringify(publicList).includes("example.invalid"));
  const request=(await mentors(b,ask)).links[0];
  assert(!request.accepted && !request.coords);
  await mentors(b,ask,409);await mentors(b,{action:"offer",focus:"geral"},409);
  assert.equal((await call(a,"me")).orientation.requests,1);
  const accept={action:"accept",id:request.id};
  await mentors(b,accept,409);await mentors(c,accept,409);
  assert((await mentors(a,accept)).links[0].accepted);
  assert.equal((await mentors(b)).links[0].coords,"1:1:1");
  const other={...e,ip:a.ip};
  await call(other,"me");
  assert.equal((await mentors(other)).mentors.length,0);
  await mentors(other,ask,409);
  const pending=(await mentors(c,ask)).links[0];
  const f=await player("Sirius");
  const codes=await Promise.all([d,f].map(u=>mentors(u,ask,0)));
  assert.deepEqual(codes.sort(),[200,409]);
  assert.equal((await mentors(a)).links.length,3);
  await mentors(a,{action:"end",id:pending.id});
  await mentors(a,{action:"pause"});
  await mentors(c,ask,409);
  assert((await mentors(b)).links[0].accepted);
  await mentors(b,{action:"end",id:request.id});
  await mentors(a,{action:"offer",focus:"frotas"});
  assert.equal((await mentors(b)).links.length,0);

  await tick(1);
  await call(a,"me");assert.equal(await db.roundVisit.count(),0);
  await visit(a);await visit(a);
  assert.equal(await db.roundVisit.count(),1);
  await db.roundVisit.update({where:{planetId:a.id},data:{firstAt:start}});
  await recordVisit(db,a.id,new Date(+start+day-1));
  assert.equal((await retention(db,new Date(+start+2*day))).windows[0].returned,0);
  for(const days of [1,1,4,7])await recordVisit(db,a.id,new Date(+start+days*day));
  await recordVisit(db,b.id,new Date(+start+day*7));
  const counts=await retention(db,new Date(+start+9*day));
  assert.deepEqual(counts.windows.map(w=>[w.day,w.eligible,w.returned]),[[1,2,1],[3,1,0],[7,1,1]]);
  const admin=await call(a,"community/retention");
  assert(!JSON.stringify(admin).includes(a.id));
  assert.equal(admin.total,2);

  const team=await call(a,"alliance/create",{tag:"VE",name:"Via Estelar"});
  assert.equal(team.maxMembers,10);
  const list=message=>({allianceId:team.id,message});
  const post="Aceitamos iniciantes. Organizamos a defesa em equipe.";
  await call(b,"community/recruitment",list(post),403);
  await call(a,"community/recruitment",list(post));
  const ad=(await call(b,"alliance")).openings[0];
  assert.equal(ad.vacancies,MAX_MEMBERS-1);
  assert.equal(ad.message,post);
  const join={tag:"VE",listingId:team.id};
  await call(a,"community/recruitment",list(null));
  assert.deepEqual((await call(b,"alliance")).openings,[{...ad,message:""}]);
  await call(b,"alliance/request",{...join,tag:"ZZ"},400);
  await call(b,"alliance/request",{...join,message:"x".repeat(301)},400);
  assert.equal((await call(a,"alliance")).pending.length,0);
  await call(b,"alliance/request",{...join,message:"x".repeat(300)});
  assert.equal((await call(a,"alliance")).pending[0].message.length,300);
  await call(a,"alliance/request/accept",{planetId:b.id});
  await call(b,"community/recruitment",list(post),403);
  await db.allianceMember.update({where:{planetId:b.id},data:{role:"alto_comando"}});
  await call(b,"community/recruitment",list(post));
  const message="Posso defender o sistema.\nJogo à noite.";
  const sent=await call(c,"alliance/request",{...join,message:"  "+message+"  "});
  assert.equal(sent.myRequests[0].message,message);
  await call(c,"alliance/request",join);
  const review=(await call(a,"alliance")).pending;
  assert.equal(review.length,1);
  assert.equal(review[0].message,message);
  assert.equal(review[0].requestId,sent.myRequests[0].requestId);
  assert.deepEqual((await call(b,"alliance")).pending,review);
  assert(!JSON.stringify(await call(f,"alliance")).includes(message));
  assert.equal(await db.news.count({where:{message:{contains:"Posso defender o sistema"}}}),0);
  await call(d,"alliance/request",join);
  await tick(25);assert.equal((await call(c,"me")).orientation.elapsed,25);
  if(ui) await screens(c,a);
  for(let i=2;i<MAX_MEMBERS-1;i++){
    const p=await player("Cadete"+i);
    await call(p,"alliance/request",join);
    await call(a,"alliance/request/accept",{planetId:p.id});
    assert.deepEqual((await call(p,"alliance")).pending,[]);
    if(i===4) assert.equal((await call(f,"alliance")).openings[0].vacancies,5);
  }
  assert.equal((await call(f,"alliance")).openings[0].vacancies,1);
  const replies=await Promise.all([c,d].map(p=>call(a,"alliance/request/accept",{planetId:p.id},0)));
  assert.deepEqual([...replies].sort(),[200,400]);
  const waiting=[c,d][replies.indexOf(400)], admitted=[c,d][replies.indexOf(200)];
  const acceptWaiting=async status=>call(b,"alliance/request/accept",{planetId:waiting.id},status);
  assert.equal((await call(a,"alliance")).members.length,10);
  assert.equal((await call(f,"alliance")).openings.length,0);
  for(const req of [join,{tag:"VE"},{tag:"Via Estelar"}]){
    assert.match((await call(f,"alliance/request",req,400)).error,/10 planetas/);
  }
  assert.match((await acceptWaiting(400)).error,/10 planetas/);
  // Aliança legada acima do limite.
  await db.allianceMember.create({data:{planetId:e.id,allianceId:team.id}});
  const legacy=await call(a,"alliance");
  assert.equal(legacy.members.length,11);
  assert.equal(legacy.pending[0].planetId,waiting.id);
  const audit=execFileSync(process.execPath,[fileURLToPath(new URL("../server/scripts/alliance-sizes.mjs",import.meta.url))],{encoding:"utf8"});
  assert.match(audit,/limite de 10 planetas/);
  assert.match(audit,/\[VE\].*11 membro.*ACIMA DO LIMITE/);
  assert.equal((await call(f,"alliance")).openings.length,0);
  assert.match((await acceptWaiting(400)).error,/10 planetas/);
  await call(e,"alliance/leave",{});
  await acceptWaiting(400);
  await call(admitted,"alliance/leave",{});
  assert.equal((await call(f,"alliance")).openings[0].vacancies,1);
  const filled=await acceptWaiting(200);
  assert.equal(filled.members.length,10);
  assert.equal(filled.pending.length,0);
  assert.equal((await call(f,"alliance")).openings.length,0);
  console.log("Alianças OK · apresentação privada, disputa pela décima vaga, limite por tag, nome e anúncio, preservação dos membros e reabertura.");
  await tick(72);
  assert.equal((await call(c,"me")).planet.protection.active,false);
  await tick(2400);
  await mentors(a,{action:"pause"},403);await call(a,"community/recruitment",list(null),403);
  // Mudança de partida somente no SQLite criado pelo próprio teste.
  await softResetRound(new Date(Date.now()+3600000));
  for(const table of [db.mentorOffer,db.apprenticeship,db.roundVisit,db.alliance])assert.equal(await table.count(),0);
  console.log("Round normal OK · tick 0/1/25/72, apadrinhamento, vagas, privacidade, retenção e virada de round");
}
try{await main();}finally{server.close();await db.$disconnect();rmSync(dir,{recursive:true,force:true});}

async function checkAllianceRequests(a,b,d){
  // Dois pedidos simultâneos no tick 0. O IP compartilhado impede mensagens,
  // mas os pedidos podem ser vistos e aceitos pela liderança.
  const applicant=await player("Solar"), peer={...applicant,ip:a.ip};
  const first=await call(a,"alliance/create",{tag:"GA",name:"Grupo Alfa"});
  await call(b,"alliance/create",{tag:"GB",name:"Grupo Beta"});
  assert.deepEqual((await call(peer,"alliance")).openings.map(o=>o.tag),["GA","GB"]);
  await call(peer,"alliance/request",{tag:"GA",listingId:first.id,message:"Quero jogar no Alfa"});
  const both=await call(peer,"alliance/request",{tag:"GB"});
  assert.equal(both.myRequests.length,2);
  assert.equal((await call(a,"alliance")).pending[0].message,"Quero jogar no Alfa");
  assert.equal((await call(b,"alliance")).pending[0].message,null);
  assert.equal(await db.news.count({where:{planetId:a.id,message:{contains:"pediu para entrar em [GA]"}}}),1);
  assert.match((await call(peer,"pm",{to:"Vega",body:"Teste"},400)).error,/Interação bloqueada/);
  const pending=async leader=>(await call(leader,"alliance")).pending.map(p=>p.planetId);
  assert.deepEqual(await pending(a),[peer.id]);
  assert.deepEqual(await pending(b),[peer.id]);
  const cancel="alliance/request/cancel";
  await call(peer,cancel,{},400);
  const {requestId}=both.myRequests.find(r=>r.tag==="GB");
  assert(requestId);
  await call(d,cancel,{requestId});
  assert.deepEqual(await pending(b),[peer.id]);
  const remaining=await call(peer,cancel,{requestId});
  assert.deepEqual(remaining.myRequests.map(r=>r.allianceId),[first.id]);
  assert.deepEqual(await pending(b),[]);
  assert.deepEqual(await pending(a),[peer.id]);
  assert.equal(await db.news.count({where:{planetId:b.id,message:{contains:"pediu para entrar em [GB]"}}}),1);
  const again=await call(peer,"alliance/request",{tag:"GB",message:"Outro pedido"});
  await call(peer,cancel,{requestId}); // um clique antigo não desfaz o novo pedido
  for(const action of ["accept","reject"]) await call(b,"alliance/request/"+action,{planetId:peer.id,requestId},400);
  assert.deepEqual(await pending(b),[peer.id]);
  await call(b,"alliance/request/reject",{planetId:peer.id,requestId:again.myRequests.find(r=>r.tag==="GB").requestId});
  assert.deepEqual(await pending(b),[]);
  await call(peer,"alliance/request",{tag:"GB"});
  await call(a,"alliance/request/accept",{planetId:peer.id,requestId:remaining.myRequests[0].requestId});
  assert.deepEqual(await pending(b),[]);
  assert.equal((await call(peer,"alliance")).id,first.id);
  const leave={allianceId:first.id,dissolve:false};
  await call(a,"alliance/leave",leave,400);
  await call(peer,"alliance/leave",{...leave,allianceId:"outra"},400);
  await call(peer,"alliance/leave",{...leave,dissolve:true},400);
  assert.equal((await call(a,"alliance")).members.length,2);
  await call(peer,"alliance/leave",leave);
  await call(a,"alliance/leave",leave,400);
  await call(peer,"alliance/request",{tag:"GA",message:"Uma nova tentativa"});
  await call(peer,"alliance/create",{tag:"GC",name:"Grupo Gama"});
  assert.deepEqual(await pending(a),[]);
  await call(peer,"alliance/leave",{});
  await call(a,"alliance/leave",{...leave,dissolve:true});
  await call(b,"alliance/leave",{});
  console.log("Pedidos OK · mesmo IP, cancelamento individual, novo pedido e aceitação");
}

async function screens(student,admin){
  const {chromium}=await import("playwright");
  const browser=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:"chrome",args:["--disable-gpu"]});
  const errors=[];
  const visitPage=async(user,path)=>{
    const page=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:"reduce",serviceWorkers:"block"});
    page.setDefaultTimeout(7000);
    page.on("pageerror",e=>errors.push(e.message));
    if(!path.includes("cadastro")) await page.addInitScript(token=>localStorage.setItem("gw_token",token),user.token);
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.host!=="normal.test")return route.abort();
      // O cadastro é simulado para vincular esta tela ao usuário de teste.
      if(url.pathname==="/api/auth/register")return route.fulfill({json:{token:user.token,username:"Orion"}});
      const response=await route.fetch({url:base+url.pathname+url.search,maxRedirects:0,
        headers:{...route.request().headers(),"X-Forwarded-For":user.ip}});
      await route.fulfill({response});
    });
    await page.goto("http://normal.test/"+path);
    return page;
  };
  const shot=async(page,name)=>{
    if(process.env.COMMUNITY_PREVIEWS)await page.screenshot({path:join(process.env.COMMUNITY_PREVIEWS,name+".jpg"),quality:87});
  };
  const page=await visitPage(student,"jogar");
  try{
    const welcome=await visitPage(student,"jogar?tab=cadastro");
    await welcome.fill("input[autocomplete=name]","Comandante Orion");
    await welcome.fill("input[type=email]","orion@example.invalid");
    await welcome.fill("input[type=tel]","11988887777");
    await welcome.fill("input[type=password]","Teste-Solo-123!");
    await welcome.click("form .access-submit");
    await welcome.fill('input[placeholder="Ex. Orion"]',"Orion");
    await welcome.fill('input[placeholder="Ex. Vega"]',"Órbita Orion");
    await welcome.click("form .access-submit");
    await welcome.waitForSelector("dialog.gw-welcome[open] .round-path .path-primary");
    await shot(welcome,"recepcao");
    await welcome.close();
    await page.waitForSelector(".path-phases button");
    assert.equal(await page.locator(".path-phases button").count(),3);
    await page.locator(".path-phases button").nth(1).click();
    assert.equal(await page.locator(".path-phases button").nth(1).getAttribute("aria-pressed"),"true");
    await shot(page,"plano");
    await page.setViewportSize({width:390,height:844});
    assert(await page.locator(".round-path").evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await shot(page,"plano-celular");
    await page.locator(".path-actions button").filter({hasText:"Apadrinhamento"}).click();
    await page.waitForSelector(".mentor-list button");
    await shot(page,"padrinhos-celular");
    await page.setViewportSize({width:1440,height:930});
    await page.locator(".mentor-list button").first().click();
    await page.getByText("Aguardando aceite",{exact:true}).waitFor();
    const pair=(await mentors(student)).links[0];
    await mentors(admin,{action:"accept",id:pair.id});
    await page.reload();
    await page.locator(".path-actions button").filter({hasText:"Apadrinhamento"}).click();
    await page.getByText("Escrever mensagem",{exact:true}).waitFor();
    await shot(page,"padrinho");
    await page.locator(".mentoring .path-primary").click();
    assert.equal(await page.locator('input[aria-label="Destinatário"]').inputValue(),"1:1:1");
    await page.reload();
    await page.locator(".path-actions button").filter({hasText:"Alianças"}).click();
    await page.waitForSelector(".openings");
    assert(await page.locator(".openings button").first().isDisabled());
    await shot(page,"vagas");
    const leader=await visitPage(admin,"jogar");
    await leader.evaluate(()=>localStorage.setItem("gw-theme","light"));
    await leader.reload();
    await leader.waitForSelector(".path-phases button");
    await shot(leader,"plano-claro");
    await leader.locator(".path-actions button").filter({hasText:"Alianças"}).click();
    await leader.locator(".alliance-nav button").filter({hasText:"Recrutamento"}).click();
    await leader.waitForSelector(".recruit-form textarea");
    assert.equal(await leader.locator("html").getAttribute("data-theme"),"light");
    await leader.waitForFunction(()=>document.getAnimations().every(a=>!a.transitionProperty||a.playState==="finished"));
    await shot(leader,"anuncio-claro");
    const mgmt=await visitPage(admin,"admin");
    await mgmt.getByRole("button",{name:"Retenção"}).click();
    await mgmt.waitForSelector(".retention-grid");
    assert.equal(await mgmt.locator(".retention-grid section").count(),3);
    await shot(mgmt,"retencao");
    await mgmt.setViewportSize({width:390,height:844});
    assert(await mgmt.locator(".round-retention").evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    assert.deepEqual(errors,[]);
    console.log("Interface OK · Lyra, plano, acesso ao padrinho, pedido, vagas, painel e celular");
  }catch(e){
    console.error(errors,(await page.locator("body").innerText()).slice(0,600));
    await shot(page,"falha");throw e;
  }finally{await browser.close();}
}
