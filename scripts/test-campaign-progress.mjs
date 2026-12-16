// node --import tsx scripts/test-campaign-progress.mjs
// Dois servidores em loopback, SQLite descartável, sem acesso ao jogo publicado.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {copyFileSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import express from "express";

const quick=process.argv.includes("--rur");
const dir=mkdtempSync(join(tmpdir(),"gw-solo-week-"));
const schema=join(dir,"schema.prisma"),file=join(dir,"test.db");
Object.assign(process.env,{
  DATABASE_URL:"file:"+file.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"unused.env"),
  NODE_ENV:"test",JWT_SECRET:"local-campaign-test",ADMIN_USERS:"AdminTeste",
  DAILY_SCHEDULE:String(quick),RUR_PREFILL:String(quick),RUR_BOTS_PER_GALAXY:"0",
});
copyFileSync(fileURLToPath(new URL("../server/prisma/schema.prisma",import.meta.url)),schema);
writeFileSync(file,"");
execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "db","push","--schema",schema,"--skip-generate"],{cwd:dir});
const {prisma:db}=await import("../server/src/db.ts");
const {signToken}=await import("../server/src/auth.ts");
const {campaignRouter}=await import("../server/src/routes/campaign.ts");
const {campaignWeek,syncWeek,weeklyBoard}=await import("../server/src/game/campaignWeek.ts");
const {campaignStats}=await import("../server/src/game/campaignVisits.ts");
const app=express();
app.use("/api/campaign",campaignRouter);
const listener=app.listen(0,"127.0.0.1");
await once(listener,"listening");
const base="http://127.0.0.1:"+listener.address().port+"/api/campaign";
async function call(url,body,token,expected=200){
  const res=await fetch(base+url,{
    method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
    body:body?JSON.stringify(body):undefined,
  });
  const text=await res.text();
  assert.equal(res.status,expected,url+" "+text.slice(0,160));
  return expected===200?JSON.parse(text):null;
}
async function user(username,slot){
  const u=await db.user.create({data:{username,email:username+"@example.invalid",password:"unused",
    ...(slot?{planet:{create:{name:"Orbe"+slot,slot}}}:{})}});
  return {id:u.id,token:signToken(u.id)};
}
try {
  const a=await user("AdminTeste",1), b=await user("TesteB",2), c=await user("SemPlaneta",null);
  const visit=process.argv[3]||randomUUID();
  await call("/entry",{visit},c.token,403);
  if(quick){
    const proof=await call("/entry",{visit},b.token);
    assert(proof.time && proof.mac && !proof.userId);
    await call("/admin/overview",null,a.token,404);
    console.log(JSON.stringify(proof));
  }else{
    assert.equal(campaignWeek(new Date("2027-01-04T02:59:00Z")).week,"2026-12-28");
    assert.equal(campaignWeek(new Date("2027-01-04T03:00:00Z")).week,"2027-01-04");
    const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(new Date());
    const career={createdAt:1700,slot:1,camp:4,tick:40,stats:{contractWins:8},badges:["Pioneiro"],
      reports:[],periods:{daily:{key:date,picks:["t01","t03","t04"],claimed:{}}}};
    const payload=()=>({data:JSON.stringify({v:1,slots:{1:JSON.stringify(career)}})});
    const join={slot:1,createdAt:career.createdAt,alias:"Aurora"};
    await call("/weekly",join,null,401);
    await call("/weekly",join,b.token,409);
    await call("/save",payload(),b.token);
    await call("/weekly",{...join,score:9000},b.token,400);
    const start=await call("/weekly",join,b.token);
    assert.equal(start.mine.score,0);
    const original=payload();
    career.camp=5;career.tick=50;career.badges.push("Veterano","Veterano","inventado");
    career.periods.daily.claimed={t01:true,t09:true};
    career.stats.contractWins++;
    career.reports=[{id:40,win:true,summary:{kind:"ataque",target:"k1"}}];
    for(const body of [payload(),original,payload()]) await call("/save",body,b.token);
    const me=await call("/weekly/me",null,b.token);
    assert.equal(me.mine.score,335);
    assert.deepEqual(me.mine.earned,{worlds:1,bosses:1,badges:1,operations:1,daily:1});
    const leaderboard=await call("/weekly");
    assert.deepEqual(leaderboard.rows,[{alias:"Aurora",score:335,me:false}]);
    assert(!JSON.stringify(leaderboard).includes(b.id));
    await call("/weekly/leave",{},b.token);
    assert.equal((await call("/weekly")).rows.length,0);
    await call("/save",original,b.token);
    await call("/weekly",join,b.token);
    await call("/save",payload(),b.token);
    assert.equal((await call("/weekly/me",null,b.token)).mine.score,335);
    career.createdAt++;
    await call("/save",payload(),b.token);
    await call("/weekly",{...join,createdAt:career.createdAt},b.token,409);
    career.createdAt--;career.camp++;
    const next=new Date(Date.now()+7*86400000);
    await syncWeek(db,b.id,payload().data,next);
    assert.equal((await weeklyBoard(db,b.id,next)).mine.score,100);

    // Fora do fuso de Brasília, a data local de uma coleta pode estar
    // um dia à frente. Restaurar ontem e reenviar hoje não pode duplicá-la.
    const tomorrow=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(+next+86400000);
    const earlier=payload();
    career.periods.daily.key=tomorrow;
    for (const body of [payload(),earlier,payload()]) await syncWeek(db,b.id,body.data,next);
    assert.equal((await weeklyBoard(db,b.id,next)).mine.score,110);

    await call("/admin/overview",null,null,401);
    await call("/admin/overview",null,b.token,403);
    const stats=()=>call("/admin/overview?days=7",null,a.token);
    const ev={visit,peak:2,resumed:false,click:"rur"};
    await call("/activity",{...ev,rurEntered:true},null,400);
    await call("/activity",ev);await call("/activity",ev);
    assert.equal((await stats()).rurClick,1);
    assert.equal((await stats()).rur,0);
    const out=execFileSync(process.execPath,["--import","tsx",fileURLToPath(import.meta.url),"--rur",visit],{encoding:"utf8"});
    const proof=JSON.parse(out.trim().split("\n").at(-1));
    await call("/rur-entry",{visit:randomUUID(),...proof},null,400);
    await call("/rur-entry",{visit,...proof});
    await call("/rur-entry",{visit,...proof});
    await call("/entry",{visit},b.token);
    await call("/activity",{visit:randomUUID(),peak:8,resumed:true});
    const report=await stats();
    assert.equal(report.total,2);
    assert.equal(report.rur,1);assert.equal(report.normal,1);assert.equal(report.viaRur,1);
    assert.equal(report.inactive,0);
    assert(!JSON.stringify(report).includes(visit));
    const later=await campaignStats(7,new Date(Date.now()+73*3600000));
    assert.equal(later.inactive,1);
    assert.equal(later.steps.find(row=>row.min===5).inactive,1);
    console.log("OK · ranking, reenvio, virada semanal, painel privado, RUR, round normal e inatividade.");
  }
}finally{
  listener.close();await db.$disconnect();rmSync(dir,{recursive:true,force:true});
}
