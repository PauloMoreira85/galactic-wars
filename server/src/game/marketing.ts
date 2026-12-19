import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { RUR_PREFILL, RUR_BOTS_PER_GALAXY } from "./constants.js";

export const marketingEnabled = !config.dailySchedule && !RUR_PREFILL && !RUR_BOTS_PER_GALAXY;
// Só códigos de canais conhecidos. Não guardar URLs, dados dos formulários, IPs ou identificadores das redes sociais.
const channel = z.string().max(90).regex(/^(comando|inicio|cadastro):(facebook|instagram|meta|whatsapp|x|direto|outro):(paid_social|organic_social|referral|direto):(beta2|geral):(desafio|nostalgia|convite|geral)$/);
export const eventSchema = z.object({
  id:z.string().uuid(), channel,
  stage:z.enum(["view","click","start","profile"]), clicked:z.boolean(),
}).strict();
export const spendSchema = z.object({
  round:z.string().max(40), channel, cents:z.number().int().min(0).max(100_000_000).nullable(),
  previous:z.number().int().min(0).nullable(),
}).strict();
type Event = z.infer<typeof eventSchema>;
const visitKey=(round:string,id:string)=>createHash("sha256").update(round+"|"+id).digest("hex");
export async function forgetVisit(id:string){
  const round=await currentRound();
  await prisma.marketingVisit.deleteMany({where:{round,id:visitKey(round,id)}});
}
export function roundKey(date: Date|null|undefined) { return date?.toISOString() ?? "inicial"; }
export async function currentRound() {
  return roundKey((await prisma.gameState.findUnique({where:{id:1},select:{roundStartAt:true}}))?.roundStartAt);
}

// Chamador já está na fila de escrita. Leituras atrasadas não apagam etapas nem alteram a primeira origem.
export async function measure(round:string, event:Event, planetId?:string) {
  const id=visitKey(round,event.id);
  const progress={
    ...(event.clicked || event.stage==="click" ? {clicked:true}:{}),
    ...(planetId || event.stage==="start" || event.stage==="profile" ? {started:true}:{}),
    ...(planetId || event.stage==="profile" ? {profile:true}:{}),
  };
  const where={round_id:{round,id}};
  const recorded=await prisma.marketingVisit.findUnique({where,select:{convertedAt:true}});
  if(recorded?.convertedAt) return;
  const data=planetId ? {...progress,convertedAt:new Date(),planetId} : progress;
  if(!recorded) await prisma.marketingVisit.create({data:{round,id,channel:event.channel,...data}});
  else if(Object.keys(data).length) await prisma.marketingVisit.update({where,data});
}

export async function confirmPlanet(raw:unknown, roundStart:Date|null|undefined, planetId:string){
  if(!marketingEnabled || !raw) return;
  const parsed=eventSchema.safeParse(raw);
  if(!parsed.success) return;
  // Uma indisponibilidade da medição nunca desfaz nem invalida uma inscrição já confirmada.
  try { await measure(roundKey(roundStart),parsed.data,planetId); }
  catch { console.warn("[marketing] não foi possível atribuir a inscrição"); }
}

function counters(channel:string) {
  return {channel,visits:0,clicks:0,starts:0,profiles:0,planets:0,players:0,cents:null as number|null,
    returns:[1,3,7].map(day=>({day,eligible:0,returned:0}))};
}
export async function report(now=new Date()) {
  const round=await currentRound();
  const [visits,costs]=await prisma.$transaction([
    prisma.marketingVisit.findMany({where:{round},select:{
      channel:true,clicked:true,started:true,profile:true,convertedAt:true,
      planet:{select:{roundVisit:{select:{firstAt:true,day1:true,day3:true,day7:true}}}},
    }}),
    prisma.marketingSpend.findMany({where:{round},select:{channel:true,cents:true}}),
  ]);
  const grouped=new Map<string,ReturnType<typeof counters>>();
  function line(key:string) {
    if(!grouped.has(key)) grouped.set(key,counters(key));
    return grouped.get(key)!;
  }
  for(const c of costs) line(c.channel).cents=c.cents;
  for(const v of visits){
    const row=line(v.channel);
    row.visits++;
    if(v.clicked) row.clicks++;
    if(v.started) row.starts++;
    if(v.profile) row.profiles++;
    if(v.convertedAt) row.planets++;
    const play=v.planet?.roundVisit;
    if(!play) continue;
    row.players++;
    for(const item of row.returns){
      // Mesmo denominador do painel Retenção. O tick 0 não produz RoundVisit.
      if(+now- +play.firstAt < (item.day+1)*86_400_000) continue;
      item.eligible++;
      if(play[item.day===1?"day1":item.day===3?"day3":"day7"]) item.returned++;
    }
  }
  return {round,now,rows:Array.from(grouped.values()).sort((a,b)=>b.visits-a.visits||a.channel.localeCompare(b.channel))};
}

export async function saveSpend(input:z.infer<typeof spendSchema>){
  const {round,channel,cents,previous}=input;
  if(round!==await currentRound() || !channel.includes(":paid_social:")) return false;
  const where={round_channel:{round,channel}};
  const current=await prisma.marketingSpend.findUnique({where});
  if((current?.cents??null)!==previous) return false;
  if(cents===null) await prisma.marketingSpend.deleteMany({where:{round,channel}});
  else await prisma.marketingSpend.upsert({where,create:{round,channel,cents},update:{cents}});
  return true;
}
