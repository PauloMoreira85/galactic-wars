import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { BOT_SLOTS, ensureClassicBots, HUMAN_SLOTS, isClassic, PRIVATE_SLOTS } from "./classicSystems.js";
import { galaxyId, galaxyWhere, NUM_PARALELOS, NUM_SETORES, type Coords } from "./geo.js";
import { leaveGalaxy } from "./relocation.js";
import { recomputeCG } from "./governance.js";
import { BETA2_START } from "./beta2.js";

// Semente sorteada para a distribuição por ordem de inscrição do Beta 2.
// É pública e permite conferir o resultado sem conhecer IDs nem dados das contas.
const beta2Seed = "60fa97f7a75a4b7cfa933816e73f3418";
const digest = (value:unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const systemOf = (p:Coords) => galaxyId(p.galaxy,p.system);
export const address = (p:Coords) => [p.galaxy,p.system,p.slot].join(":");
type Entry = Coords & {id:string; name:string};

// Prefere um retângulo compacto de sistemas, com vizinhos tanto no setor
// quanto no paralelo. Os grupos privados ficam fora do sorteio.
function publicGrid(count:number, reserved:Set<number>) {
  const rectangles:{ids:number[]; area:number; difference:number}[] = [];
  for (let rows=1;rows<=NUM_SETORES;rows++) for (let cols=1;cols<=NUM_PARALELOS;cols++) {
    const ids:number[] = [];
    for (let r=1;r<=rows;r++) for (let c=1;c<=cols;c++) {
      const id = galaxyId(r,c);
      if (!reserved.has(id)) ids.push(id);
    }
    if (ids.length>=count) rectangles.push({ids,area:rows*cols,difference:Math.abs(rows-cols)});
  }
  const best = rectangles.sort((a,b)=>a.area-b.area || a.difference-b.difference)[0];
  if (!best) throw new Error("Não há vagas públicas suficientes para todos os inscritos.");
  return best.ids.slice(0,count);
}

export function drawSystems(players:Entry[], reserved:Set<number>, start:Date) {
  const groups = new Map<number,Entry[]>();
  const people:(Entry & {order:number})[] = [];
  for (const p of players) {
    const id = systemOf(p);
    if (!reserved.has(id)) people.push({...p,order:people.length+1});
    else {
      const group = groups.get(id) ?? [];
      group.push(p);
      if (group.length>PRIVATE_SLOTS) throw new Error("Sistema privado "+p.galaxy+":"+p.system+" tem mais de "+PRIVATE_SLOTS+" jogadores. Nenhum membro foi removido.");
      groups.set(id,group);
    }
  }
  const grid = publicGrid(Math.ceil(people.length/HUMAN_SLOTS),reserved);
  // A consulta ordena por criação do planeta, não da conta. Desempate por ID.
  const seed = start.getTime()===BETA2_START ? beta2Seed : start.toISOString();
  const key = (p:typeof people[number]) => digest([seed,p.order]);
  people.sort((a,b)=>key(a).localeCompare(key(b),"en"));
  for (const id of grid) groups.set(id,[]);
  people.forEach((p,i)=>groups.get(grid[i%grid.length])!.push(p));
  return [...groups].sort(([a],[b])=>a-b).map(([id,group])=>{
    if (reserved.has(id)) group.sort((a,b)=>a.slot-b.slot);
    return {id,private:reserved.has(id),players:group.map((p,i)=>({
      id:p.id,name:p.name,order:"order" in p ? p.order as number : null,
      from:{galaxy:p.galaxy,system:p.system,slot:p.slot},
      to:{...galaxyWhere(id),slot:i+1},
    }))};
  });
}

type DB = Prisma.TransactionClient;
export async function previewClassicDraw(tx:DB) {
  const state = await tx.gameState.findUniqueOrThrow({where:{id:1}});
  if (!isClassic || state.classicBots || state.tickNumber!==0 || !state.roundStartAt || state.roundStartAt.getTime()<=Date.now()) {
    throw new Error("Sorteio disponível uma única vez no Clássico, no tick 0 antes da abertura.");
  }
  const players = await tx.planet.findMany({orderBy:[{createdAt:"asc"},{id:"asc"}],select:{
    id:true,name:true,galaxy:true,system:true,slot:true,isBot:true,pendingDeleteTick:true,
  }});
  if (!players.length || players.some(p=>p.isBot || p.pendingDeleteTick || p.galaxy<1 || p.galaxy>NUM_SETORES ||
    p.system<1 || p.system>NUM_PARALELOS || p.slot<1)) throw new Error("Verifique inscrições, exclusões e planetas fora do mapa antes do sorteio.");
  if (await tx.fleet.count({where:{status:{not:"idle"}}}) || await tx.sabotageOrder.count()) {
    throw new Error("Há frotas mobilizadas ou sabotagens pendentes. Sorteio bloqueado.");
  }
  const states = await tx.galaxyState.findMany({where:{isPrivate:true},orderBy:{galaxy:"asc"}});
  const reserved = new Set(states.map(s=>s.galaxy));
  const groups = drawSystems(players,reserved,state.roundStartAt);
  const moves = groups.flatMap(g=>g.players).filter(p=>address(p.from)!==address(p.to));
  const changed = moves.filter(p=>systemOf(p.from)!==systemOf(p.to));
  return {groups,moves,changed,humans:players.length,bots:groups.filter(g=>!g.private).length*BOT_SLOTS.length,
    token:digest([state.roundStartAt,groups,[...reserved]]).slice(0,16)};
}

// Executar em uma única transação, depois de conferir a prévia e o backup.
export async function applyClassicDraw(tx:DB,token:string) {
  const plan = await previewClassicDraw(tx);
  if (token!==plan.token) throw new Error("Inscrições ou posições mudaram. Gere uma nova prévia.");
  const oldSystems = new Set<number>();
  for (const p of plan.changed) {
    oldSystems.add(systemOf(p.from));
    await leaveGalaxy(tx,p.id,systemOf(p.from));
  }
  for (const id of oldSystems) {
    await recomputeCG(tx,id);
    await tx.galaxyState.updateMany({where:{galaxy:id,cgPlanetId:null},data:{mgPlanetId:null,mdPlanetId:null,mePlanetId:null}});
  }
  const targets = await tx.attackTarget.findMany({select:{id:true,galaxy:true,system:true,slot:true}});
  const destinations = new Map(plan.moves.map(p=>[address(p.from),p.to]));
  for (const t of targets) {
    const to = destinations.get(address(t));
    if (to) await tx.attackTarget.update({where:{id:t.id},data:to});
  }
  // Libera as coordenadas antes das trocas cíclicas. IDs, filas, recursos,
  // progresso, vínculos de aliança e tentativas de auto-exílio não mudam.
  await tx.planet.updateMany({where:{id:{in:plan.moves.map(p=>p.id)}},data:{galaxy:{increment:1000}}});
  for (const {id,to} of plan.moves) {
    await tx.planet.update({where:{id},data:to});
    await tx.fleet.updateMany({where:{ownerPlanetId:id},data:{
      originGalaxy:to.galaxy,originSystem:to.system,originSlot:to.slot,
      targetGalaxy:to.galaxy,targetSystem:to.system,targetSlot:to.slot,
    }});
  }
  for (const group of plan.groups) await ensureClassicBots(tx,group.id,0);
  const result = await tx.gameState.updateMany({
    where:{id:1,tickNumber:0,classicBots:false,roundStartAt:{gt:new Date()}},data:{classicBots:true},
  });
  if (result.count!==1 || await tx.planet.count({where:{isBot:true}})!==plan.bots ||
    await tx.planet.count({where:{isBot:false}})!==plan.humans) throw new Error("Falha ao conferir o sorteio. Operação cancelada.");
  return plan;
}
