import {Router} from "express";
import {z} from "zod";
import {requireAdmin,requireAuth} from "../auth.js";
import {withWrite} from "../db.js";
import {currentRound,eventSchema,forgetVisit,marketingEnabled,measure,report,saveSpend,spendSchema} from "../game/marketing.js";

export const marketingRouter=Router();
marketingRouter.use((_req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if(!marketingEnabled) return res.sendStatus(404);
  next();
});

// Os eventos públicos não podem criar conversões nem registrar gastos.
let minute=0, count=0;
marketingRouter.use(["/event","/forget"],(req,res,next)=>{
  const site=req.get("Sec-Fetch-Site");
  if(site && site!=="same-origin") return res.sendStatus(403);
  const now=Math.floor(Date.now()/60000);
  if(now!==minute){minute=now;count=0;}
  if(++count>1200) return res.sendStatus(429);
  next();
});
marketingRouter.post("/forget",async(req,res)=>{
  const data=z.object({id:z.string().uuid()}).strict().safeParse(req.body);
  if(!data.success) return res.sendStatus(400);
  try {await withWrite(()=>forgetVisit(data.data.id));res.status(204).end();}
  catch {res.sendStatus(503);}
});
marketingRouter.post("/event",async(req,res)=>{
  const data=eventSchema.safeParse(req.body);
  if(!data.success) return res.sendStatus(400);
  try {
    await withWrite(async()=>measure(await currentRound(),data.data));
    res.status(204).end();
  } catch { res.sendStatus(503); }
});
marketingRouter.use(requireAuth,requireAdmin);
marketingRouter.get("/report",async(_req,res,next)=>{
  try {res.json(await report());} catch(e){next(e);}
});
marketingRouter.post("/spend",async(req,res,next)=>{
  const input=spendSchema.safeParse(req.body);
  if(!input.success) return res.status(400).json({error:"Confira o anúncio e o valor em reais."});
  try {
    if(!await withWrite(()=>saveSpend(input.data))) return res.status(409).json({error:"Os dados mudaram. Atualize o painel antes de salvar."});
    res.json({ok:true});
  } catch(e){ next(e); }
});
