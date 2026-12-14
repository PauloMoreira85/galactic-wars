// node --import tsx scripts/test-alliance-data.mjs
// Disposable SQLite only. Do not load the application's .env or start HTTP / tick workers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const fromRoot=path=>fileURLToPath(new URL('../'+path,import.meta.url));
const dir=mkdtempSync(fromRoot('.gw-alliance-'));
let db;
try {
  process.env.DATABASE_URL='file:'+join(dir,'test.db').replaceAll('\\','/');
  const schema=join(dir,'schema.prisma');
  writeFileSync(join(dir,'test.db'),'');
  copyFileSync(fromRoot('server/prisma/schema.prisma'),schema);
  execFileSync(process.execPath,[fromRoot('node_modules/prisma/build/index.js'),'db','push','--schema',schema,'--skip-generate'],
    {cwd:dir,stdio:'inherit'});
  db=(await import('../server/src/db.ts')).prisma;
  const {ROLES,allianceFleetsView,shareIntel,unshareIntel,allianceIntelView}=await import('../server/src/game/alliance.ts');
  const {readSpyIntel,recentNews,personalNews}=await import('../server/src/game/news.ts');
  for(const tag of ['GW','ZZ'])await db.alliance.create({data:{id:tag,name:'Grupo '+tag,tag}});
  const roles=[...ROLES,'outside','solo'];
  for(const [i,id] of roles.entries()){
    await db.user.create({data:{id,username:id,email:id+'@example.invalid',password:'unused'}});
    await db.planet.create({data:{id,name:'Planeta '+id,userId:id,galaxy:1,system:1,slot:i+1}});
    if(id!=='solo')await db.allianceMember.create({data:{planetId:id,allianceId:id==='outside'?'ZZ':'GW',role:id==='outside'?'lider':id}});
  }
  await db.fleet.create({data:{ownerPlanetId:'outside',originGalaxy:1,originSystem:1,originSlot:roles.indexOf('outside')+1,
    targetGalaxy:1,targetSystem:1,targetSlot:roles.indexOf('recruta')+1,mission:'attack',status:'outbound',
    departTick:10,arriveTick:14,units:JSON.stringify({Artemis:35})}});
  for(const role of ROLES){
    if(['ac','dc','alto_comando','lider'].includes(role)){
      const view=await allianceFleetsView(role);
      assert.equal(view.attacks.length,1);
      assert.equal(view.attacks[0].ships,35);
      assert.equal(view.traffic.length,1);
    }else await assert.rejects(allianceFleetsView(role),/restrita/);
  }
  assert.equal((await allianceFleetsView('outside')).attacks.length,0);
  await assert.rejects(allianceFleetsView('solo'),/alian/);
  console.log('OK: acesso por cargo e escopo da aliança');
  const old='🛡️ Aliado sob ataque! Alvo 1:1:2';
  const own='Seu planeta está sob ataque!';
  for(const message of [own,old])await db.news.create({data:{planetId:'dc',tick:12,message}});
  assert.equal(await db.news.count({where:{planetId:'dc',...personalNews}}),1);
  assert.deepEqual(await recentNews('dc',1),[{tick:12,message:own}]);
  const data=JSON.stringify({news:[old,'#12 '+old,'#12 '+own],tick:12});
  assert.deepEqual(readSpyIntel(data),{news:['#12 '+own],tick:12});
  console.log('OK: notícias pessoais, contador e transmissão arquivada');
  await db.spyReport.create({data:{hash:'TEST1234',spyPlanetId:'scanner',targetName:'Vega',targetCoords:'4:2:1',agent:'T',tick:12,data}});
  await assert.rejects(shareIntel('dc','TEST1234'),/seu/);
  await shareIntel('scanner','test1234');
  await shareIntel('scanner','TEST1234');
  const scans=await allianceIntelView('recruta');
  assert.deepEqual(scans.map(s=>s.spyHash),['TEST1234']);
  assert.deepEqual(await allianceIntelView('outside'),[]);
  await unshareIntel('outside',scans[0].id);
  assert.equal((await allianceIntelView('lider')).length,1);
  await unshareIntel('scanner',scans[0].id);
  assert.deepEqual(await allianceIntelView('lider'),[]);
  console.log('OK: autoria, compartilhamento, duplicação e remoção de scans');
} finally {
  await db?.$disconnect();
  rmSync(dir,{recursive:true,force:true});
}
