import {Router,type RequestHandler,type Response} from "express";
import {z} from "zod";
import {requireAdmin,type AuthedRequest} from "../auth.js";
import {prisma,TX_OPTS,withWrite} from "../db.js";
import {canInvite,allianceView} from "../game/alliance.js";
import {member,mentoringCommand,mentoringView,changeMentoring,retention,CommunityError} from "../game/roundCommunity.js";

// Montado após autenticação e as travas de encerramento do universo principal.
export const roundCommunity=Router();
const handle=(fn:(req:AuthedRequest,res:Response)=>Promise<unknown>):RequestHandler=>(req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  void fn(req,res).catch(e=>{
    if(e instanceof CommunityError) res.status(409).json({error:e.message});
    else next(e);
  });
};

roundCommunity.get("/retention",requireAdmin,handle(async(_req,res)=>res.json(await retention(prisma))));
roundCommunity.get("/mentoring",handle(async(req,res)=>{
  res.json(await mentoringView(prisma,req.userId!));
}));
roundCommunity.post("/mentoring",handle(async(req,res)=>{
  const cmd=mentoringCommand.safeParse(req.body);
  if(!cmd.success) return res.status(400).json({error:"Pedido inválido."});
  const user=req.userId!;
  await withWrite(()=>prisma.$transaction(tx=>changeMentoring(tx,user,cmd.data),TX_OPTS));
  res.json(await mentoringView(prisma,user));
}));

const listing=z.object({allianceId:z.string().min(1).max(100),message:z.string().trim().max(140).nullable()}).strict();
roundCommunity.post("/recruitment",handle(async(req,res)=>{
  const p=listing.safeParse(req.body);
  if(!p.success) return res.status(400).json({error:"Use até 140 caracteres no anúncio."});
  const planetId=await withWrite(()=>prisma.$transaction(async tx=>{
    const me=await member(tx,req.userId!,true);
    const membership=await tx.allianceMember.findUnique({where:{planetId:me.id}});
    if(!membership || membership.allianceId!==p.data.allianceId || !canInvite(membership.role)) return null;
    await tx.alliance.update({where:{id:membership.allianceId},data:{recruitment:p.data.message}});
    return me.id;
  },TX_OPTS));
  if(!planetId) return res.status(403).json({error:"Apenas o líder e o Alto Comando podem anunciar vagas."});
  return res.json(await allianceView(planetId));
}));
