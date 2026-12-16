import type { Prisma } from "@prisma/client";
import {z} from "zod";
import {config} from "../config.js";
import {linkedUserIds} from "./ipguard.js";
import {onMap} from "./standings.js";

type DB=Prisma.TransactionClient;
const capacity=3;
const eligible={...onMap,isBot:false,pendingDeleteTick:0,slot:{gt:0}};
const person={id:true,userId:true,name:true,galaxy:true,system:true,slot:true,user:{select:{username:true}}} as const;
const id=z.string().min(1).max(100);
export const mentoringCommand=z.discriminatedUnion("action",[
  z.object({action:z.literal("offer"),focus:z.enum(["geral","economia","frotas","aliancas"])}).strict(),
  z.object({action:z.literal("pause")}).strict(),
  z.object({action:z.literal("ask"),mentorId:id}).strict(),
  z.object({action:z.literal("accept"),id}).strict(),
  z.object({action:z.literal("end"),id}).strict(),
]);

export class CommunityError extends Error {}

export async function member(db:DB,userId:string,write=false){
  const game=await db.gameState.findUnique({where:{id:1}});
  const player=await db.planet.findFirst({
    where:{userId,...eligible},select:{id:true,onVacation:true,user:{select:{raceRound:true}}},
  });
  if(!game || !player || (game.roundStartAt && game.roundStartAt.getTime()!==player.user.raceRound?.getTime()))
    throw new CommunityError("Escolha sua raça e entre no round primeiro.");
  if(write && game.tickNumber>=config.roundTicks) throw new CommunityError("O round terminou.");
  return player;
}

export async function mentoringView(db:DB,userId:string){
  const me=await member(db,userId);
  const blocked=await linkedUserIds(userId,db);
  const offer=await db.mentorOffer.findUnique({where:{planetId:me.id}});
  const pairs=await db.apprenticeship.findMany({
    where:{OR:[{mentorId:me.id},{studentId:me.id}]},
    select:{id:true,accepted:true,mentorId:true,student:{select:person},mentor:{select:{planet:{select:person}}}},
    orderBy:[{accepted:"asc"},{id:"asc"}],
  });
  const links=pairs.map(pair=>{
    const teaching=pair.mentorId===me.id;
    const p=teaching?pair.student:pair.mentor.planet;
    const restricted=blocked.includes(p.userId);
    return {id:pair.id,teaching,accepted:pair.accepted,restricted,
      commander:p.user.username,planet:p.name,
      coords:!restricted && pair.accepted ? [p.galaxy,p.system,p.slot].join(":") : null};
  });
  const available=offer || pairs.length || me.onVacation ? [] : await db.mentorOffer.findMany({
    where:{open:true,planetId:{not:me.id},planet:{...eligible,onVacation:false,userId:{notIn:blocked}}},
    select:{focus:true,planet:{select:{id:true,user:{select:{username:true}}}},_count:{select:{students:true}}},
    orderBy:{planetId:"asc"},
  });
  return {capacity,offer:offer?{open:offer.open,focus:offer.focus}:null,links,onVacation:me.onVacation,
    mentors:available.filter(o=>o._count.students<capacity).map(o=>({
      id:o.planet.id,commander:o.planet.user.username,focus:o.focus,
    }))};
}

export async function changeMentoring(db:DB,userId:string,cmd:z.infer<typeof mentoringCommand>){
  const me=await member(db,userId,true);
  const where={planetId:me.id};
  if(cmd.action==="end" || cmd.action==="accept"){
    const link=await db.apprenticeship.findUnique({where:{id:cmd.id},include:{student:{select:{userId:true}}}});
    if(!link || (cmd.action==="accept" ? link.mentorId!==me.id || link.accepted :
      link.mentorId!==me.id && link.studentId!==me.id)) throw new CommunityError("Pedido indisponível.");
    if(cmd.action==="end"){
      await db.apprenticeship.delete({where:{id:link.id}});
      // A última saída libera o voluntário que já fechou a oferta.
      await db.mentorOffer.deleteMany({where:{planetId:link.mentorId,open:false,students:{none:{}}}});
      return;
    }
    const student=await member(db,link.student.userId,true);
    if(student.onVacation || me.onVacation || (await linkedUserIds(userId,db)).includes(link.student.userId))
      throw new CommunityError("Este pedido não está disponível para aceite.");
    await db.apprenticeship.update({where:{id:link.id},data:{accepted:true}});
    return;
  }
  if(cmd.action==="pause"){
    await db.mentorOffer.updateMany({where,data:{open:false}});
    await db.mentorOffer.deleteMany({where:{...where,students:{none:{}}}});
    return;
  }
  if(me.onVacation) throw new CommunityError("Saia das férias antes de iniciar um novo vínculo.");
  if(await db.apprenticeship.findUnique({where:{studentId:me.id}}))
    throw new CommunityError("Você já tem um pedido ou um padrinho. Encerre o vínculo primeiro.");
  if(cmd.action==="offer"){
    await db.mentorOffer.upsert({where,create:{...where,focus:cmd.focus},update:{focus:cmd.focus,open:true}});
    return;
  }
  if(cmd.mentorId===me.id || await db.mentorOffer.findUnique({where}))
    throw new CommunityError("Não é possível pedir orientação enquanto você é voluntário.");
  const mentor=await db.mentorOffer.findFirst({
    where:{planetId:cmd.mentorId,open:true,planet:{...eligible,onVacation:false}},
    select:{planet:{select:{userId:true}},_count:{select:{students:true}}},
  });
  if(!mentor || mentor._count.students>=capacity || (await linkedUserIds(userId,db)).includes(mentor.planet.userId))
    throw new CommunityError("Esse padrinho não está disponível agora.");
  await db.apprenticeship.create({data:{studentId:me.id,mentorId:cmd.mentorId}});
}

const day=86_400_000;
const windows=[1,3,7] as const;

// Cada janela registra apenas um retorno. Não há uma linha por clique.
export async function recordVisit(db:DB,planetId:string,now=new Date()){
  const visit=await db.roundVisit.findUnique({where:{planetId}});
  if(!visit){
    await db.roundVisit.create({data:{planetId,firstAt:now}});
    return;
  }
  const age=Math.floor((+now-Number(visit.firstAt))/day);
  for(const d of windows){
    const key=`day${d}` as const;
    if(d===age && !visit[key]) await db.roundVisit.update({where:{planetId},data:{[key]:true}});
  }
}

export async function retention(db:DB,now=new Date()){
  const rows=await db.roundVisit.findMany({
    where:{planet:eligible},select:{firstAt:true,day1:true,day3:true,day7:true},orderBy:{firstAt:"asc"},
  });
  return {total:rows.length,since:rows[0]?.firstAt??null,windows:windows.map(d=>{
    // A mesma coorte entra no numerador e denominador, com a janela já encerrada.
    const eligible=rows.filter(r=>+now-Number(r.firstAt)>=(d+1)*day);
    return {day:d,eligible:eligible.length,returned:eligible.filter(r=>r[`day${d}`]).length};
  })};
}
