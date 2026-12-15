import { prisma, withWrite } from "../db.js";
import { fullNameKey, mobileOf } from "../contact.js";
import { pairKey } from "./ipguard.js";

type Filter = "all" | "blocked" | "allowed" | "review";
type Access = { firstSeen:Date; lastSeen:Date; hits:number };
type Network = { a:Access; b:Access };
type Evidence = { aId:string; bId:string; signals:Set<string>; networks:Network[]; lastOverlap:number };

// Compara os dados somente no servidor. O painel recebe os motivos, sem os valores.
export async function accountReview(filter: Filter, search: string, page: number) {
  const [users, accesses, exceptions, reviews] = await prisma.$transaction([
    prisma.user.findMany({select:{
      id:true, username:true, fullName:true, email:true, whatsapp:true, pixKey:true, lastSeen:true,
      planet:{select:{galaxy:true,system:true,slot:true,isBot:true}},
    }}),
    prisma.accountIp.findMany({select:{userId:true,ip:true,firstSeen:true,lastSeen:true,hits:true}}),
    prisma.allowedPair.findMany({select:{aId:true,bId:true,id:true}}),
    prisma.pairReview.findMany({orderBy:[{createdAt:"desc"},{id:"desc"}]}),
  ]);
  const accounts = new Map(users.filter(u=>!u.planet?.isBot).map(u=>[u.id,{
    id:u.id, commander:u.username, lastSeen:u.lastSeen,
    coords:u.planet ? [u.planet.galaxy,u.planet.system,u.planet.slot].join(":") : null,
  }]));
  const cases = new Map<string,Evidence>();
  const key = (a:string,b:string) => JSON.stringify([a,b]);
  function evidence(a:string,b:string) {
    const pair=pairKey(a,b);
    const id=key(pair.aId,pair.bId);
    let item=cases.get(id);
    if (!item) {
      item={...pair,signals:new Set(),networks:[],lastOverlap:0};
      cases.set(id,item);
    }
    return item;
  }
  const groups = new Map<string,{id:string; access?:Access}[]>();
  function add(kind:string, value:string|null, id:string, access?:Access) {
    if (!value || !accounts.has(id)) return;
    const group=key(kind,value);
    const others=groups.get(group) ?? [];
    for(const other of others) {
      const item=evidence(id,other.id);
      item.signals.add(kind);
      if (access && other.access) {
        item.networks.push(id===item.aId ? {a:access,b:other.access} : {a:other.access,b:access});
        item.lastOverlap=Math.max(item.lastOverlap,Math.min(access.lastSeen.getTime(),other.access.lastSeen.getTime()));
      }
    }
    others.push({id,access});
    groups.set(group,others);
  }
  for(const u of users) {
    add("Nome completo",fullNameKey(u.fullName),u.id);
    add("Celular",u.whatsapp && mobileOf(u.whatsapp),u.id);
    add("E-mail",u.email.trim().toLowerCase(),u.id);
    add("Chave Pix",u.pixKey?.trim().toLowerCase() || null,u.id);
  }
  for(const {ip,userId,firstSeen,lastSeen,hits} of accesses) add("IP",ip,userId,{firstSeen,lastSeen,hits});
  const allowed=new Map(exceptions.map(p=>[key(p.aId,p.bId),p.id]));
  for(const row of exceptions) {
    if(accounts.has(row.aId) && accounts.has(row.bId)) evidence(row.aId,row.bId);
  }
  const history=new Map<string,typeof reviews>();
  for(const row of reviews) {
    const id=key(row.aId,row.bId);
    const items=history.get(id) ?? [];
    if(items.length<5) items.push(row);
    history.set(id,items);
  }
  const query=search.trim().toLowerCase();
  const counts={all:0,allowed:0,review:0,blocked:0};
  const matches=[];
  for(const [id,item] of cases) {
    const pair=[accounts.get(item.aId)!,accounts.get(item.bId)!];
    if(query && !pair.some(u=>u.commander.toLowerCase().includes(query) || u.coords?.includes(query))) continue;
    const exception=allowed.get(id) ?? null;
    const status=exception ? "allowed" : item.networks.length ? "blocked" : "review";
    counts.all++;
    counts[status]++;
    if(filter==="all" || filter===status) matches.push({id,item,pair,exception,status});
  }
  matches.sort((a,b)=>b.item.signals.size-a.item.signals.size ||
    b.item.lastOverlap-a.item.lastOverlap || a.id.localeCompare(b.id));
  const size=30;
  const pages=Math.max(1,Math.ceil(matches.length/size));
  const current=Math.min(page,pages);
  const rows=matches.slice((current-1)*size,current*size).map(({id,item,pair,exception,status})=>({
    pair,exception,status,signals:[...item.signals],networkCount:item.networks.length,
    networks:item.networks.sort((x,y)=>Math.max(+y.a.lastSeen,+y.b.lastSeen)-Math.max(+x.a.lastSeen,+x.b.lastSeen)).slice(0,3),
    history:(history.get(id)??[]).map(r=>({at:r.createdAt,allowed:r.allowed,reason:r.reason,
      reviewer:accounts.get(r.reviewerId)?.commander ?? "Administração"})),
  }));
  return {rows,counts,page:current,pages};
}

export type ReviewDecision = {aId:string;bId:string;exception:string|null;allow:boolean;reason:string};

export function decidePair(reviewerId:string, input:ReviewDecision) {
  return withWrite(()=>prisma.$transaction(async db=>{
    const pair=pairKey(input.aId,input.bId);
    const current=await db.allowedPair.findUnique({where:{aId_bId:pair}});
    if ((current?.id ?? null)!==input.exception || !!current===input.allow) return false;
    const users=await db.user.count({where:{id:{in:[pair.aId,pair.bId]}}});
    if(users!==2) return false;
    if (input.allow) {
      const ips=await db.accountIp.findMany({where:{userId:pair.aId},select:{ip:true}});
      if(!ips.length || !await db.accountIp.findFirst({
        where:{userId:pair.bId,ip:{in:ips.map(r=>r.ip)}},select:{id:true},
      })) return false;
      await db.allowedPair.create({data:{...pair,note:input.reason}});
    } else {
      await db.allowedPair.delete({where:{aId_bId:pair}});
    }
    await db.pairReview.create({data:{...pair,reviewerId,allowed:input.allow,reason:input.reason}});
    return true;
  }));
}
