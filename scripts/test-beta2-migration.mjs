// node --import tsx scripts/test-beta2-migration.mjs
// Reprodução do P2021 somente num SQLite de teste com contas fictícias.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFileSync,cpSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const dir=mkdtempSync(join(root,".gw-beta2-migration-"));
const schema=join(dir,"schema.prisma");
const migrations=join(root,"server/prisma/migrations");
const fix="20261215180000_almirante_tables";
const database=join(dir,"teste.db");
Object.assign(process.env,{
  DATABASE_URL:"file:"+database.replaceAll("\\","/"),DOTENV_CONFIG_PATH:join(dir,"unused.env"),
  NODE_ENV:"test",JWT_SECRET:"fixture-only",ADMIN_USERS:"Equipe",DAILY_SCHEDULE:"false",
  ROUND_TICKS:"1525",TICK_INTERVAL_SECONDS:"3600",SLOTS_PER_SYSTEM:"7",UNIT_TABLE:"2010",
  RUR_PREFILL:"false",RUR_BOTS_PER_GALAXY:"0",VAPID_PUBLIC:"",VAPID_PRIVATE:"",
});
const deploy=()=>execFileSync(process.execPath,[fileURLToPath(import.meta.resolve("prisma/build/index.js")),
  "migrate","deploy","--schema",schema],{cwd:dir});
const {prisma:db,TX_OPTS}=await import("../server/src/db.ts");
const {backupBeforeEnrollment,checkEnrollmentSchema}=await import("../server/src/game/enrollmentBackup.ts");
const {clearForRegistration}=await import("../server/src/game/round.ts");
const {BETA1_FINAL_TICK,BETA2_OPEN,BETA2_START}=await import("../server/src/game/beta2.ts");
const {PrismaClient}=await import("@prisma/client");
const originalNow=Date.now;
Date.now=()=>BETA2_OPEN+3600000;
const reset=()=>db.$transaction(tx=>clearForRegistration(tx,BETA1_FINAL_TICK,new Date(BETA2_START)),TX_OPTS);
const totals=async client=>[
  await client.user.count(),await client.planet.count(),await client.campaignSave.count(),
  await client.hallPodium.count(),(await client.gameState.findUniqueOrThrow({where:{id:1}})).tickNumber,
];
try {
  writeFileSync(database,"");
  copyFileSync(join(root,"server/prisma/schema.prisma"),schema);
  cpSync(migrations,join(dir,"migrations"),{recursive:true,filter:path=>!path.endsWith(fix)});
  deploy();
  const ids=Array.from({length:79},(_,i)=>"piloto"+i);
  await db.gameState.create({data:{id:1,tickNumber:BETA1_FINAL_TICK}});
  await db.user.createMany({data:ids.map((id,i)=>({id,username:i?id:"Equipe",email:id+"@example.invalid",password:"unused"}))});
  await db.planet.createMany({data:ids.map((userId,i)=>({userId,name:userId,
    galaxy:Math.floor(i/42)+1,system:Math.floor(i/7)%6+1,slot:i%7+1}))});
  await db.campaignSave.create({data:{userId:ids[1],data:'{"nivel":8}'}});
  const before=[79,79,1,0,1525];
  await assert.rejects(checkEnrollmentSchema(db),e=>e.message.includes("AlmirantePlayer")&&e.message.includes("AlmiranteLog"));
  await assert.rejects(reset(),e=>e.code==="P2021"&&e.meta?.table?.endsWith("AlmirantePlayer"));
  assert.deepEqual(await totals(db),before);
  console.log("OK · P2021 reproduzido, prévia detectou as duas tabelas e a transação falha preservou os dados.");

  // Uma instalação que já possui uma das tabelas deve conservar seu conteúdo no deploy.
  await db.$executeRawUnsafe('CREATE TABLE "AlmirantePlayer" ("playerKey" TEXT PRIMARY KEY NOT NULL, "welcomed" BOOLEAN NOT NULL DEFAULT false, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "lastSeen" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  await db.almirantePlayer.create({data:{playerKey:"piloto",welcomed:true}});
  await db.$disconnect();
  cpSync(join(migrations,fix),join(dir,"migrations",fix),{recursive:true});
  deploy();
  await checkEnrollmentSchema(db);
  assert.deepEqual(await totals(db),before);
  assert.equal(await db.almirantePlayer.count(),1);
  await db.almiranteLog.create({data:{room:"geral",kind:"activity",authorName:"Teste",body:"Teste"}});
  const file=await backupBeforeEnrollment(db,dir);
  const copy=new PrismaClient({datasourceUrl:"file:"+file.replaceAll("\\","/")});
  try {
    assert.deepEqual(await reset(),{removed:77,retained:2,saves:1});
    assert.deepEqual(await totals(db),[2,0,1,1,0]);
    assert.equal((await db.gameState.findUniqueOrThrow({where:{id:1}})).roundStartAt.getTime(),BETA2_START);
    assert.equal(await db.almirantePlayer.count(),0);
    assert.equal(await db.almiranteLog.count(),0);
    assert.equal((await db.user.findUniqueOrThrow({where:{username:"piloto1"},include:{campaignSave:true}})).campaignSave.data,'{"nivel":8}');
    assert(await db.user.findUnique({where:{username:"Equipe"}}));
    assert.deepEqual(await totals(copy),before);
    assert.equal(await copy.almirantePlayer.count(),1);
    assert.equal(await copy.almiranteLog.count(),1);
    await assert.rejects(reset(),/round mudou/);
    console.log("OK · migração sem perda, backup íntegro, pódio, administrador, campanha e abertura no tick 0.");
  } finally {await copy.$disconnect()}
} finally {
  Date.now=originalNow;
  await db.$disconnect();
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
