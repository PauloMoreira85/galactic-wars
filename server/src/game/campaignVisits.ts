import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { prisma, withWrite } from "../db.js";
import { config } from "../config.js";

const hour=3600_000;
const hash=(id:string)=>createHash("sha256").update(id).digest("hex");

// Os dois servidores já partilham JWT_SECRET. O comprovante só confirma a
// entrada no RUR deste navegador e não contém credenciais ou dados da conta.
export function receipt(id:string,time:number) {
  return createHmac("sha256",config.jwtSecret).update("campaign:rur:v1|"+id+"|"+time).digest("hex");
}
export function validReceipt(id:string,time:number,mac:string){
  const now=Date.now();
  if (time<now-5*60_000 || time>now+30_000 || !/^[a-f0-9]{64}$/.test(mac)) return false;
  return timingSafeEqual(Buffer.from(receipt(id,time),"hex"),Buffer.from(mac,"hex"));
}

let cleanup=0;
export function activity(event:{visit:string;peak:number;resumed:boolean;click?:"rur"|"normal"}) {
  return withWrite(async()=>{
    const now=new Date(),id=hash(event.visit);
    if (now.getTime()>=cleanup) {
      await prisma.campaignVisit.deleteMany({where:{started:{lt:new Date(+now-90*24*hour)}}});
      cleanup=+now+24*hour;
    }
    const prev=await prisma.campaignVisit.findUnique({where:{id}});
    const values={
      lastActive:now,peak:Math.max(prev?.peak??0,event.peak),
      returned:prev?.returned??(prev && +now-Number(prev.started)>=24*hour?now:null),
      rurClick:prev?.rurClick??(event.click==="rur"?now:null),
      mainClick:prev?.mainClick??(event.click==="normal"?now:null),
    };
    await prisma.campaignVisit.upsert({
      where:{id},create:{...values,id,started:now,resumed:event.resumed},update:values,
    });
  });
}

export function confirmEntry(visit:string,mode:"rur"|"normal"){
  return withWrite(async()=>{
    const id=hash(visit),now=new Date();
    const seen=await prisma.campaignVisit.findUnique({where:{id},select:{rurEntered:true,mainEntered:true}});
    if (!seen) return false;
    if (mode==="rur" ? !seen.rurEntered : !seen.mainEntered) {
      await prisma.campaignVisit.update({where:{id},data:mode==="rur"?{rurEntered:now}:{mainEntered:now}});
    }
    return true;
  });
}

export async function campaignStats(days:number,now=new Date()){
  const visits=await prisma.campaignVisit.findMany({
    where:{started:{gte:new Date(+now-days*24*hour)}},
    select:{resumed:true,started:true,lastActive:true,peak:true,returned:true,rurClick:true,mainClick:true,rurEntered:true,mainEntered:true},
  });
  const count=(predicate:(v:typeof visits[number])=>boolean)=>visits.filter(predicate).length;
  const idle=(v:typeof visits[number])=>!v.rurEntered && !v.mainEntered && v.peak<20 && +now-Number(v.lastActive)>=72*hour;
  const steps=[0,1,5,10,15,20].map((min,i,all)=>({
    min, reached:count(v=>v.peak>=min),
    inactive:count(v=>idle(v) && v.peak>=min && v.peak<(all[i+1]??21)),
  }));
  return {days,now:now.toISOString(),total:visits.length,existing:count(v=>v.resumed),
    eligible:count(v=>+now-Number(v.started)>=24*hour),returned:count(v=>!!v.returned),
    inactive:count(idle),steps,rurClick:count(v=>!!v.rurClick),mainClick:count(v=>!!v.mainClick),
    rur:count(v=>!!v.rurEntered),normal:count(v=>!!v.mainEntered),
    viaRur:count(v=>!!v.rurEntered && !!v.mainEntered && v.rurEntered<=v.mainEntered)};
}
