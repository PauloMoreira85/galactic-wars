import type { Prisma, CampaignResult } from "@prisma/client";
import { z } from "zod";

const DAY = 86_400_000;
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone:"America/Sao_Paulo" });
const badges = new Set([
  "Mestre da Árvore","Pioneiro","Fundador","Estrategista","Irmandade","Matador de Chefes",
  "Muralha","Explorador de Raças","Veterano","RUR","Pronto pro Clássico","Primeiro sangue",
  "Veterano de guerra","Lenda do campo de batalha","Exterminador","Intocável","Muralha viva",
  "Planeta blindado","Magnata","Industrial","Cientista-chefe","Árvore completa","Primeira Nave-mãe",
  "Esquadra de Naves-mãe","Comandante","Almirante","Patente máxima","Conquistador","Caçador do Vazio",
  "Incansável","Fiel","Assíduo","Colecionador","Completista","Da Campanha pro RUR","Membro da Tropa",
  "Diplomata","Irmão de armas","Guardião","Voz do universo","Recrutador galáctico","Insígnia da Aurora",
]);

export function campaignWeek(now=new Date()) {
  const date=Date.parse(calendar.format(now)+"T00:00:00Z");
  const monday=date-((new Date(date).getUTCDay()+6)%7)*DAY;
  return {
    week:new Date(monday).toISOString().slice(0,10),
    end:new Date(monday+6*DAY).toISOString().slice(0,10),
  };
}

const counter=z.number().int().min(0).max(1_000_000);
const career=z.object({
  createdAt:z.number().int().positive().safe(), camp:counter.max(20),tick:counter,
  badges:z.array(z.string()).max(120).default([]),
  stats:z.object({ contractWins:counter.default(0),raidsHeld:counter.default(0),allyDefended:counter.default(0) }),
  reports:z.array(z.object({
    id:counter,win:z.boolean(),summary:z.object({kind:z.string().optional(),target:z.string().optional()}).nullish()
  })).default([]),
  periods:z.object({daily:z.object({
    key:z.string(),picks:z.array(z.string()).nullable(),claimed:z.record(z.boolean())
  }).optional()}).optional(),
});

function readSlot(raw:string,slot:number){
  try {
    const save=JSON.parse(raw)?.slots?.[slot];
    return career.parse(typeof save==="string"?JSON.parse(save):save);
  } catch {return null;}
}

type Progress={
  slot:number;createdAt:number;camp:number;badges:string[];lastReport:number;
  contracts:number;held:number;helped:number;daily:string;claims:string[];
};
type Counts={worlds:number;bosses:number;badges:number;operations:number;daily:number};
type Snapshot={high:Progress;earned:Counts};
const zero=():Counts=>({worlds:0,bosses:0,badges:0,operations:0,daily:0});
type DB=Prisma.TransactionClient;
const snapshot=(row:CampaignResult)=>JSON.parse(row.snapshot) as Snapshot;

function progress(s:z.infer<typeof career>,slot:number,now:Date):Progress{
  const today=s.periods?.daily;
  // As diárias viram à meia-noite local do jogador. O ranking vira em
  // Brasília. Nas regiões perto da virada as duas datas podem diferir.
  const day=[-DAY,0,DAY].map(d=>calendar.format(+now+d)).find(k=>k===today?.key)??"";
  const claims=today && day ? (today.picks||[]).filter(id=>/^t(0[1-9]|1[0-2])$/.test(id) && today.claimed[id]) : [];
  return { slot,createdAt:s.createdAt,camp:s.camp,badges:[...new Set(s.badges.filter(b=>badges.has(b)))],
    lastReport:Math.max(0,...s.reports.map(r=>r.id)),daily:day,claims:[...new Set(claims)].slice(0,3),
    contracts:s.stats.contractWins,held:s.stats.raidsHeld,helped:s.stats.allyDefended };
}
const latest=(db:DB,userId:string)=>db.campaignResult.findFirst({where:{userId},orderBy:{week:"desc"}});

// Contabilize cada marco só uma vez na carreira escolhida. Uma versão antiga
// restaurada não reduz os máximos já observados em sincronizações anteriores.
export async function syncWeek(db:DB,userId:string,raw:string,now=new Date(),join?:{slot:number;alias:string;createdAt:number}){
  const prev=await latest(db,userId);
  if (!prev?.active && !join) return false;
  const {week}=campaignWeek(now);
  const existing=prev ? snapshot(prev) : null;
  const slot=join?.slot ?? existing!.high.slot;
  const s=readSlot(raw,slot);
  if (!s || (join && join.createdAt!==s.createdAt)) return false;
  const high=progress(s,slot,now);
  const same=existing?.high.createdAt===high.createdAt && existing.high.slot===slot;
  if (!same && (!join || prev?.week===week)) return false;
  const earned=existing && prev?.week===week ? existing.earned : zero();
  if (same && existing) {
    // Ao voltar, atualize os máximos sem dar pontos pelo período fora
    // do ranking nem permitir repontuar com uma cópia antiga.
    const credit=prev?.active ? earned : zero();
    const old=existing.high;
    const delta=(key:"contracts"|"held"|"helped"|"camp")=>{
      high[key]=Math.max(old[key],high[key]);
      return high[key]-old[key];
    };
    credit.worlds+=delta("camp");
    credit.bosses+=Math.floor(high.camp/5)-Math.floor(old.camp/5);
    credit.badges+=high.badges.filter(b=>!old.badges.includes(b)).length;
    high.badges=[...new Set(old.badges.concat(high.badges))];
    if (high.daily<old.daily) {
      high.daily=old.daily;
      high.claims=old.claims;
    }
    const previousClaims=old.daily===high.daily ? old.claims : [];
    high.claims=[...new Set(previousClaims.concat(high.claims))].slice(0,3);
    credit.daily+=high.claims.length-previousClaims.length;
    const wins=s.reports.filter(r=>r.win && r.id>old.lastReport);
    const count=(test:(r:typeof wins[number])=>boolean)=>new Set(wins.filter(test).map(r=>r.id)).size;
    credit.operations+=Math.min(delta("contracts"),count(r=>r.summary?.kind==="ataque" && /^k\d+$/.test(r.summary.target||"")))
      +Math.min(delta("held"),count(r=>r.summary?.kind==="defesa"))
      +Math.min(delta("helped"),count(r=>r.summary?.kind==="aliado"));
    high.lastReport=Math.max(old.lastReport,high.lastReport);
  }
  const score=100*earned.worlds+150*earned.bosses+50*earned.badges+25*earned.operations+10*earned.daily;
  const alias=join?.alias ?? prev!.alias;
  const achievedAt=prev?.week===week && prev.score===score ? prev.achievedAt : now;
  const values={alias,score,achievedAt,active:true,snapshot:JSON.stringify({high,earned})};
  if(prev?.week===week && prev.active && prev.snapshot===values.snapshot && prev.alias===alias) return true;
  await db.campaignResult.upsert({where:{week_userId:{week,userId}},create:{week,userId,...values},update:values});
  return true;
}

export async function weeklyBoard(db:DB,userId?:string,now=new Date()){
  const date=campaignWeek(now);
  const rows=await db.campaignResult.findMany({
    where:{week:date.week,active:true,score:{gt:0}},take:20,
    orderBy:[{score:"desc"},{achievedAt:"asc"},{alias:"asc"},{userId:"asc"}],
    select:{alias:true,score:true,userId:true},
  });
  const prev=userId?await latest(db,userId):null;
  const mine=prev && prev.active ? {
    alias:prev.alias,slot:snapshot(prev).high.slot,createdAt:snapshot(prev).high.createdAt,
    score:prev.week===date.week?prev.score:0,earned:prev.week===date.week?snapshot(prev).earned:zero(),
  }:null;
  return {...date,rows:rows.map(r=>({alias:r.alias,score:r.score,me:r.userId===userId})),mine};
}
