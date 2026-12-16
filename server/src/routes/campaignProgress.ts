import { Router, type Response, type RequestHandler } from "express";
import { z } from "zod";
import type { AuthedRequest } from "../auth.js";
import { requireAdmin, requireAuth } from "../auth.js";
import { prisma, withWrite } from "../db.js";
import { RUR_BOTS_PER_GALAXY, RUR_PREFILL } from "../game/constants.js";
import { syncWeek, weeklyBoard } from "../game/campaignWeek.js";
import { activity, campaignStats, confirmEntry, receipt, validReceipt } from "../game/campaignVisits.js";

const router=Router();
export const campaignProgress=router;
const quick=RUR_PREFILL || RUR_BOTS_PER_GALAXY>0;
const visit=z.string().uuid();
const event=z.object({visit,peak:z.number().int().min(0).max(20),resumed:z.boolean(),click:z.enum(["rur","normal"]).optional()}).strict();
const proof=z.object({visit,time:z.number().int().safe(),mac:z.string().length(64)}).strict();
const signup=z.object({slot:z.number().int().min(1).max(3),createdAt:z.number().int().positive().safe(),
  alias:z.string().trim().min(2).max(24).regex(/^[\p{L}\p{M}\p{N} ._-]+$/u)}).strict();

const buckets=new Map<string,number>();
let resetAt=0;
const limit:RequestHandler=(req,res,next)=>{
  if (Date.now()>=resetAt){resetAt=Date.now()+60_000;buckets.clear();}
  const key=req.ip??"";
  if ((buckets.get(key)??0)>=90 || buckets.size>10000) return res.status(429).json({error:"Aguarde um minuto."});
  buckets.set(key,1+(buckets.get(key)??0));
  next();
};
const route=(fn:(req:AuthedRequest,res:Response)=>Promise<unknown>):RequestHandler=>(req,res,next)=>{
  res.set("Cache-Control","no-store");
  void fn(req,res).catch(next);
};
const invalid=(res:Response)=>res.status(400).json({error:"Dados inválidos."});

router.post("/entry",limit,requireAuth,route(async(req,res)=>{
  const parsed=z.object({visit}).strict().safeParse(req.body);
  if(!parsed.success) return invalid(res);
  const planet=await prisma.planet.findUnique({where:{userId:req.userId!},select:{slot:true,isBot:true}});
  if(!planet || planet.slot<1 || planet.isBot) return res.status(403).json({error:"Planeta fora do mapa."});
  const id=parsed.data.visit;
  if(quick) {
    const time=Date.now();
    return res.json({time,mac:receipt(id,time)});
  }
  return res.json({ok:await confirmEntry(id,"normal")});
}));

if (!quick) {
  router.post("/activity",limit,route(async(req,res)=>{
    const parsed=event.safeParse(req.body);
    if(!parsed.success) return invalid(res);
    await activity(parsed.data);
    return res.json({ok:true});
  }));
  router.post("/rur-entry",limit,route(async(req,res)=>{
    const p=proof.safeParse(req.body);
    if(!p.success || !validReceipt(p.data.visit,p.data.time,p.data.mac)) return invalid(res);
    return res.json({ok:await confirmEntry(p.data.visit,"rur")});
  }));
  router.get("/admin/overview",requireAuth,requireAdmin,route(async(req,res)=>{
    const days=req.query.days==="7"?7:30;
    return res.json(await campaignStats(days));
  }));
  router.get("/weekly",route(async(_req,res)=>res.json(await weeklyBoard(prisma))));
  router.get("/weekly/me",requireAuth,route(async(req,res)=>res.json(await weeklyBoard(prisma,req.userId))));
  router.post("/weekly",limit,requireAuth,route(async(req,res)=>{
    const parsed=signup.safeParse(req.body);
    if(!parsed.success) return invalid(res);
    const userId=req.userId!;
    const ok=await withWrite(()=>prisma.$transaction(async tx=>{
      const save=await tx.campaignSave.findUnique({where:{userId}});
      if(!save) return false;
      return syncWeek(tx,userId,save.data,new Date(),parsed.data);
    }));
    if(!ok) return res.status(409).json({error:"Sincronize a carreira selecionada. Só uma carreira por conta pode pontuar na mesma semana."});
    return res.json(await weeklyBoard(prisma,userId));
  }));
  router.post("/weekly/leave",requireAuth,route(async(req,res)=>{
    await withWrite(()=>prisma.campaignResult.updateMany({where:{userId:req.userId!,active:true},data:{active:false}}));
    return res.json({ok:true});
  }));
}
