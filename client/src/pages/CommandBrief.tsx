import { useState } from "react";
import type { useAlertCenter } from "./AlertCenter";
import type { PlanetView } from "../api";

const actions = {
  trafego:"Ver tráfego", frotas:"Ver frotas", recursos:"Ver recursos", tecnologia:"Ver tecnologia",
  missoes:"Ver missões", intel:"Ver inteligência", mensagens:"Ler mensagens", noticias:"Ler notícias"
};
type Notice = {title:string; detail:string; urgent?:boolean; action:string; open:()=>void};

export function CommandBrief({priority, effects, messages, news, ready, openReady, go}:{
  priority:ReturnType<typeof useAlertCenter>["priority"];
  effects:PlanetView["sabotageEffects"];
  messages:number; news:number; ready:number; openReady:()=>void;
  go:(key:"mensagens"|"noticias")=>void;
}) {
  const [expanded,setExpanded]=useState(false);
  const notices:Notice[]=[];
  const seen=new Set<string>();
  const attacks=priority.filter(item=>item.urgent).sort((a,b)=>(a.arrival??0)-(b.arrival??0));
  if(attacks.length>1) {
    seen.add("trafego");
    const first=attacks[0];
    notices.push({...first,title:attacks.length+" frotas atacando seu planeta",
      detail:(first.arrival===-1?"":"Próxima chegada · ")+first.detail,action:actions.trafego});
  }
  for(const item of priority) {
    // Um atalho por destino. O radar e o sino mantêm a lista completa.
    if(seen.has(item.dest)) continue;
    seen.add(item.dest);
    notices.push({...item,action:actions[item.dest]});
  }
  if(messages>0) notices.push({title:messages===1?"1 mensagem privada":messages+" mensagens privadas",
    detail:messages===1?"Ainda não lida":"Ainda não lidas",action:actions.mensagens,open:()=>go("mensagens")});
  if(news>priority.filter(item=>item.read===false).length) notices.push({
    title:news===1?"1 notícia nova":news+" notícias novas",detail:"Boletim do planeta",
    action:actions.noticias,open:()=>go("noticias")});
  if(ready && !seen.has("tecnologia")) notices.push({title:"Tecnologia disponível",
    detail:ready===1?"1 opção para iniciar agora":ready+" opções para iniciar agora",
    action:"Ver opções",open:openReady});
  if(!notices.length && !effects?.length) return null;

  return <section className="command-brief" aria-label="Central de comando">
    {effects?.map((effect,i)=><div className="brief-effect" key={i}>
      <strong>Sabotagem ativa</strong> {effect.label} · {effect.ticksRemaining} {effect.ticksRemaining===1?"tick":"ticks"}
    </div>)}
    {notices.slice(0,expanded?notices.length:1).map((item,i)=>
      <div className="brief-row" key={item.action} data-urgent={item.urgent}>
        <div><strong>{item.title}</strong> <span>{item.detail}</span></div>
        <button onClick={item.open}>{item.action} ↗</button>
        {i===0 && notices.length>1 && <button aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
          {expanded?"Recolher":"Mais ("+(notices.length-1)+")"}
        </button>}
      </div>)}
  </section>;
}
