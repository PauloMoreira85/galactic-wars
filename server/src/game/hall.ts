import type { Prisma } from "@prisma/client";
import { prisma, TX_OPTS } from "../db.js";
import { totalRoids } from "./roids.js";
import { planetScore } from "./score.js";
import { parseUnits, addUnits, type UnitMap } from "./unitmap.js";
import { galaxyId, NUM_SETORES } from "./geo.js";

type Group = { name:string; code:string; members:number; score:number };
function classify<T extends {score:number}>(rows:T[]) {
  return rows.sort((a,b)=>b.score-a.score).map((r,i)=>({...r,position:i+1}));
}

// Compartilhado pelo encerramento e pelo arquivo do Museu. IDs de usuários não saem daqui.
export async function roundResults(tx: Prisma.TransactionClient, userId?:string) {
  // Mantém o critério de participação do Museu e exclui planetas no limbo.
  const planets=await tx.planet.findMany({
    where:{isBot:false,galaxy:{gte:1,lte:NUM_SETORES}},
    include:{user:{select:{username:true,race:true}}},
  });
  const fleets=await tx.fleet.findMany({select:{ownerPlanetId:true,units:true}});
  const units=new Map<string,UnitMap>();
  for(const f of fleets) units.set(f.ownerPlanetId,addUnits(units.get(f.ownerPlanetId)??{},parseUnits(f.units)));

  const states=await tx.galaxyState.findMany({select:{galaxy:true,name:true}});
  const names=new Map(states.map(g=>[g.galaxy,g.name]));
  const galaxies=new Map<number,Group>();
  const scores=new Map<string,number>();
  const ranked=classify(planets.map(p=>{
    const score=planetScore(p,addUnits(parseUnits(p.units),units.get(p.id)??{}));
    scores.set(p.id,score);
    const id=galaxyId(p.galaxy,p.system);
    const code=p.galaxy+":"+p.system;
    const group=galaxies.get(id)??{name:names.get(id)||"Galáxia "+code,code,members:0,score:0};
    group.members++;
    group.score+=score;
    galaxies.set(id,group);
    return {mine:p.userId===userId,commander:p.user.username,planet:p.name,coords:code+":"+p.slot,
      race:p.user.race,roids:totalRoids(p),score};
  }));
  const alliances=await tx.alliance.findMany({select:{name:true,tag:true,members:{select:{planetId:true}}}});
  const teams=alliances.map(a=>{
    const members=a.members.filter(m=>scores.has(m.planetId));
    return {name:a.name,code:a.tag,members:members.length,
      score:members.reduce((sum,m)=>sum+scores.get(m.planetId)!,0)};
  }).filter(a=>a.members>0);
  const mine=ranked.find(p=>p.mine);
  return {
    total:ranked.length,
    personal:mine ? {position:mine.position,planet:mine.planet,score:mine.score,roids:mine.roids} : null,
    top:ranked.slice(0,3).map(({mine,...p})=>p),
    alliances:classify(teams).slice(0,3),
    galaxies:classify([...galaxies.values()]).slice(0,3),
  };
}

export async function snapshotHallOfFame() {
  await prisma.$transaction(async tx=>{
    const state=await tx.gameState.findUnique({where:{id:1}});
    if (!state?.tickNumber) return;
    const snapshotKey=state.lastTickAt.toISOString()+"/"+state.tickNumber;
    if (await tx.hallPodium.findUnique({where:{snapshotKey}})) return;

    const {top,alliances,galaxies}=await roundResults(tx);
    if (!top.length) return;
    const last=await tx.hallOfFame.aggregate({_max:{round:true}});
    const round=(last._max.round??0)+1;
    await tx.hallPodium.create({data:{round,snapshotKey,alliances,galaxies}});
    await tx.hallOfFame.createMany({data:top.map(r=>({round,...r}))});
  },TX_OPTS);
}
