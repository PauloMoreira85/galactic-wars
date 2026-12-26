import { useEffect, useRef, useState } from "react";
import { api, type PlanetView } from "../api";
import type { Radar } from "../components/OrbitSummary";
import "./alert-center.css";

const topics = [
  ["🎖️ Missão cumprida", "missoes"], ["🔬 Pesquisa concluída", "tecnologia"],
  ["🛠️ Construção concluída", "tecnologia"], ["🕵️ Treino concluído", "intel"],
] as const;
type Destination = typeof topics[number][1] | "trafego" | "frotas" | "recursos";
type Entry = { id:string; title:string; detail:string; dest:Destination; read?:boolean; urgent?:boolean; arrival?:number };

export function useAlertCenter(view:PlanetView|null, radar:Radar|null, unread:number, go:(key:Destination)=>void, enabled:Record<Destination,boolean>,
  forum?: {count:number; open:()=>void; read:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scope = view && "gw-alerts-" + view.planet.id + "-" + (view.progressResetAt ?? view.game.roundStartAt);
  const [seen,setSeen] = useState<string[]>([]);
  const [recent,setRecent] = useState<Entry[]>([]);
  const [failed,setFailed] = useState(false);
  const [retry,refresh] = useState(0);
  useEffect(()=>{
    setRecent([]);
    try {
      const ids = JSON.parse(scope && localStorage.getItem(scope) || "[]");
      setSeen(Array.isArray(ids) ? ids : []);
    } catch { setSeen([]); }
  },[scope]);
  useEffect(()=>{
    if (!scope) return;
    let active = true;
    api.news().then(({news})=>{
      if (!active) return;
      const entries:Entry[] = [];
      news.forEach(({tick,message},i)=>{
        const topic = topics.find(([prefix])=>message.startsWith(prefix + ":"));
        if (!topic) return;
        entries.push({id:tick+"-"+message,title:topic[0].split(" ").slice(1).join(" ")+" · #"+tick,
          detail:message.slice(topic[0].length+2),dest:topic[1],read:i>=unread});
      });
      setRecent(entries);
      setFailed(false);
    }).catch(()=>{ if(active) setFailed(true); });
    return ()=>{active=false;};
  },[scope,view?.game.tickNumber,unread,retry]);

  if (!view || !scope) return {bell:null,panel:null,priority:[]};
  const live:Entry[] = [];
  for (const f of radar?.fleets ?? []) {
    if (!f.toMe || f.own || f.mission!=="attack" || !f.ships) continue;
    live.push({id:["attack",f.origin,f.fleetName,f.status,view.game.tickNumber+f.ticks].join("-"),
      title:"Ataque ao seu planeta",arrival:f.status==="engaged"?-1:f.ticks,
      detail:f.origin+" · "+f.ships.toLocaleString("pt-BR")+(f.ships===1?" nave · ":" naves · ")+
        (f.status==="engaged" ? "em combate" : f.ticks+"t"),dest:"trafego",urgent:true});
  }
  const mine = radar?.movements?.find(m=>m.coords===view.planet.coords);
  for (const f of mine?.fleets ?? []) {
    if (!f.ships || f.ticks>1 || !["outbound","returning"].includes(f.status)) continue;
    const returning = f.status==="returning";
    live.push({id:[f.name,f.target,f.status,view.game.tickNumber+f.ticks].join("-"),
      title:f.name+" · "+(returning ? "Retorno" : "Chegada"),
      detail:(returning ? view.planet.coords : f.target)+" · "+(f.ticks ? "em 1 tick" : "chegando"),dest:"frotas"});
  }
  for (const key of ["metalium","carbonum","plutonium"] as const) {
    const value = view.planet.resources[key];
    if (value>=27000000) live.push({id:key+(value>=30000000?"-full":"-high"),title:key[0].toUpperCase()+key.slice(1),
      detail:value.toLocaleString("pt-BR")+" de 30.000.000 · "+Math.floor(value/300000)+"% da capacidade",dest:"recursos"});
  }
  const groups = [live,recent].map(items=>items.filter(e=>enabled[e.dest]));
  const all = groups.flat();
  const fresh = (e:Entry)=>!e.read && !seen.includes(e.id);
  const count = all.filter(fresh).length + (forum?.count ?? 0);
  function mark(items:Entry[]) {
    const ids = [...new Set([...items.map(e=>e.id),...seen])].slice(0,150);
    setSeen(ids);
    try { localStorage.setItem(scope!,JSON.stringify(ids)); } catch { /* Navegação privada */ }
  }
  return {
    priority:all.filter(e=>e.urgent || fresh(e)).map(entry=>({
      ...entry, open:()=>{mark([entry]);go(entry.dest);}
    })),
    bell:<button className="gw-bell" data-urgent={all.some(e=>e.urgent)} aria-label={"Avisos pessoais ("+count+")"} aria-haspopup="dialog"
      onClick={()=>{dialog.current?.showModal();if(failed) refresh(n=>n+1);}}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7ZM10 20q2 3 4 0"/></svg>
      {!!count && <b>{count}</b>}
    </button>,
    panel:<dialog className="alerts-dialog" ref={dialog} aria-label="Avisos pessoais">
      <header><strong>Avisos pessoais</strong><button aria-label="Fechar avisos" onClick={()=>dialog.current?.close()}>×</button></header>
      {!!count && <button className="alerts-read" onClick={()=>{mark(all);forum?.read();}}>Marcar todos como lidos</button>}
      {!!forum?.count && <button className="alerts-entry" data-new="true" onClick={()=>{dialog.current?.close();forum.open();}}>
        <strong>Fórum do Universo ({forum.count})</strong><span>Ver respostas, citações e menções</span>
      </button>}
      {!all.length && !forum?.count && !failed && <p>Nenhum aviso no momento.</p>}
      {groups.map((items,i)=>items.length>0 && <section key={i}>
        <h3>{i ? "Conclusões recentes" : "Agora"}</h3>
        {items.map((e,j)=><button className="alerts-entry" data-new={fresh(e)} data-urgent={e.urgent} key={e.id+j}
          onClick={()=>{mark([e]);dialog.current?.close();go(e.dest);}}>
          <strong>{e.title}</strong><span>{e.detail}</span>
        </button>)}
      </section>)}
      {failed && <button onClick={()=>refresh(n=>n+1)}>Falha ao atualizar. Tentar novamente</button>}
    </dialog>
  };
}
