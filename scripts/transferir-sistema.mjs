// Enviado ao Node por stdin, a partir de /app/scripts, sem reconstruir a imagem.
import {createHash} from "node:crypto";
import {prisma, TX_OPTS} from "../server/dist/db.js";
import {config} from "../server/dist/config.js";
import {galaxyId} from "../server/dist/game/geo.js";
import {isClassic,reservedFor} from "../server/dist/game/mapLayout.js";
import {fixFleetsAfterMove} from "../server/dist/game/relocation.js";
import {backupBeforeEnrollment,checkEnrollmentSchema} from "../server/dist/game/enrollmentBackup.js";

// Cada comando só aceita a rota prevista. A saída de 6:3 não admite alternativas.
const routes=new Map([
  ["54",{origin:{galaxy:5,system:4},destinations:[3,4,5].map(system=>({galaxy:6,system}))}],
  ["63",{origin:{galaxy:6,system:3},destinations:[{galaxy:7,system:3}]}],
]);
const idOf=p=>galaxyId(p.galaxy,p.system);
const coord=p=>p.galaxy+":"+p.system;
const target=p=>({targetGalaxy:p.galaxy,targetSystem:p.system});
const treatyWhere=id=>({OR:[{galaxyA:id},{galaxyB:id}]});
const bySystem=["galaxyInvite","galaxyVote","galaxyBanVote","donationLog"];

// O mesmo endereço não pode herdar mensagens, pactos ou missões de outro grupo.
async function occupation(tx,p) {
  const galaxy=idOf(p),room="gal-"+galaxy;
  if (await tx.planet.count({where:p})) return "ocupado";
  if (await tx.galaxyState.findUnique({where:{galaxy}})) return "sistema já reservado";
  for (const table of bySystem) {
    if (await tx[table].count({where:{galaxy}})) return "vínculos de sistema";
  }
  if (await tx.galaxyTreaty.count({where:treatyWhere(galaxy)})) return "pactos";
  if (await tx.chatMessage.count({where:{room}}) || await tx.forumTopic.count({where:{forum:room}})) return "chat ou fórum";
  if (await tx.fleet.count({where:{...target(p),status:{not:"idle"}}}) ||
      await tx.sabotageOrder.count({where:target(p)}) ||
      await tx.attackTarget.count({where:p})) return "operações vinculadas";
  return null;
}

export async function preview(tx,route) {
  if (!routes.has(route)) throw new Error("Rota de transferência desconhecida.");
  const {origin,destinations}=routes.get(route);
  const sourceId=idOf(origin);
  if (!isClassic || destinations.some(p=>reservedFor(idOf(p))!=="private"))
    throw new Error("Disponível somente no Clássico com reservas privadas nos setores 6 e 7.");
  const state=await tx.gameState.findUniqueOrThrow({where:{id:1}});
  if (!state.roundStartAt || state.tickNumber<1 || state.tickNumber>=config.roundTicks)
    throw new Error("O round precisa estar em andamento.");
  const group=await tx.galaxyState.findUnique({where:{galaxy:sourceId}});
  if (!group?.isPrivate || !group.ownerPlanetId) throw new Error(coord(origin)+" não é um sistema privado com proprietário.");
  const planets=await tx.planet.findMany({where:origin,orderBy:{slot:"asc"},
    select:{id:true,name:true,slot:true,isBot:true,pendingDeleteTick:true}});
  if (!planets.length || planets.some(p=>p.slot<1 || p.slot>5 || p.pendingDeleteTick))
    throw new Error(coord(origin)+" está vazio, tem slot incompatível ou há uma exclusão pendente.");
  const vacant={notIn:planets.map(p=>p.slot)};
  if (await tx.fleet.count({where:{...target(origin),targetSlot:vacant,status:{not:"idle"}}}) ||
      await tx.sabotageOrder.count({where:{...target(origin),targetSlot:vacant}}) ||
      await tx.attackTarget.count({where:{...origin,slot:vacant}}))
    throw new Error("Há uma operação em um slot vazio de "+coord(origin)+". Confira o alvo antes de mover.");
  const options=[];
  for (const p of destinations) options.push({p,reason:await occupation(tx,p)});
  const to=options.find(o=>!o.reason)?.p;
  if (!to) throw new Error("Sem destino livre. "+options.map(o=>coord(o.p)+" ("+o.reason+")").join(", ")+".");
  // Uma virada de tick por si só não invalida a escolha. Cada conferência relê
  // a ocupação e a transação utiliza os saldos e as operações daquele instante.
  const token=createHash("sha256").update(JSON.stringify([
    state.roundStartAt,origin,to,group.ownerPlanetId,group.name,planets,
  ])).digest("hex").slice(0,16);
  return {origin,to,planets,token,options,tick:state.tickNumber,name:group.name};
}

function verify(plan,token) {
  if (plan.token!==token) throw new Error("O grupo ou o destino mudou. Gere uma nova prévia.");
}

export async function transfer(tx,route,token) {
  const plan=await preview(tx,route);
  verify(plan,token);
  const {origin,to,planets}=plan;
  const sourceId=idOf(origin);
  const next=idOf(to);
  // Mudar o sistema inteiro não é um auto-exílio. Não chamar leaveGalaxy.
  await tx.galaxyState.update({where:{galaxy:sourceId},data:{galaxy:next}});
  for (const table of bySystem) {
    await tx[table].updateMany({where:{galaxy:sourceId},data:{galaxy:next}});
  }
  for (const pact of await tx.galaxyTreaty.findMany({where:treatyWhere(sourceId)})) {
    const other=pact.galaxyA===sourceId ? pact.galaxyB : pact.galaxyA;
    await tx.galaxyTreaty.update({where:{id:pact.id},data:{
      galaxyA:Math.min(other,next),galaxyB:Math.max(other,next),
      proposedBy:pact.proposedBy===sourceId ? next : pact.proposedBy,
    }});
  }
  await tx.chatMessage.updateMany({where:{room:"gal-"+sourceId},data:{room:"gal-"+next}});
  await tx.forumTopic.updateMany({where:{forum:"gal-"+sourceId},data:{forum:"gal-"+next}});
  // Notícias, relatórios e registros históricos mantêm as coordenadas da época.
  for (const {id,slot} of planets) {
    await tx.planet.update({where:{id},data:to});
    await fixFleetsAfterMove(id,{...origin,slot},{...to,slot},tx);
    await tx.fleet.updateMany({where:{ownerPlanetId:id,status:"idle"},data:{...target(to),targetSlot:slot}});
    await tx.attackTarget.updateMany({where:{...origin,slot},data:to});
  }
  const moved=await tx.planet.findMany({where:to,orderBy:{slot:"asc"},select:{id:true,slot:true}});
  if (moved.length!==planets.length || moved.some((p,i)=>p.id!==planets[i].id || p.slot!==planets[i].slot)
      || await occupation(tx,origin)) throw new Error("Falha na conferência final. Transferência revertida.");
  return plan;
}

async function main([route,...args]) {
  if (process.env.DATABASE_URL!=="file:/data/prod.db") throw new Error("Use o serviço app do Clássico.");
  if (!routes.has(route)) throw new Error("Rota de transferência desconhecida.");
  if (args.length && (args.length!==2 || !["--conferir","--aplicar"].includes(args[0]) ||
      !/^[0-9a-f]{16}$/.test(args[1]))) throw new Error("Gere a prévia sem argumentos.");
  await checkEnrollmentSchema(prisma);
  const plan=await prisma.$transaction(tx=>preview(tx,route),TX_OPTS);
  if (!args.length) {
    console.table(plan.options.map(({p,reason})=>({destino:coord(p),situação:reason || (plan.to===p?"livre · escolhido":"livre")})));
    console.table(plan.planets.map(p=>({planeta:p.name,de:coord(plan.origin)+":"+p.slot,para:coord(plan.to)+":"+p.slot})));
    console.log("Somente prévia. Sistema privado",plan.name,"no tick",plan.tick,"· nenhum planeta alterado.");
    console.log("Após conferir, o comando abaixo faz backup e reinicia somente o serviço do Clássico.");
    console.log("bash scripts/transferir-"+route+".sh --aplicar "+plan.token);
    return;
  }
  verify(plan,args[1]);
  if (args[0]==="--conferir") return;
  console.log("Backup verificado em",await backupBeforeEnrollment(prisma,"/data"));
  const done=await prisma.$transaction(tx=>transfer(tx,route,args[1]),TX_OPTS);
  console.log("Transferência concluída.",coord(done.origin),"→",coord(done.to),"·",done.planets.length,"planetas · tick",done.tick);
}
if (process.argv[1]==="-") {
  main(process.argv.slice(2)).catch(e=>{
    console.error(e.code ? "Falha no banco "+e.code : e.message);
    process.exitCode=1;
  }).finally(()=>prisma.$disconnect());
}
