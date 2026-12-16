import { useEffect, useMemo, useRef, useState } from "react";
import { api, type PlanetView } from "../api";
import "./next-mission.css";
import { destinations, missionPlan, type Mission, type OpenMission, type Task } from "./missionPlan";
export type { OpenMission } from "./missionPlan";

function rewardLabel(r: Mission["reward"]) {
  const labels = { m:"Metalium", c:"Carbonum", p:"Plutonium", roidM:"de Metalium", roidC:"de Carbonum", roidP:"de Plutonium" };
  return (Object.keys(labels) as (keyof typeof labels)[]).filter(key => r[key])
    .map(key => {
      const n=r[key]!;
      const unit=key.startsWith("roid") ? (n===1?" asteroide ":" asteroides ") : " ";
      return n.toLocaleString("pt-BR")+unit+labels[key];
    }).join(" · ");
}

type MissionState = {scope:string; missions?:Mission[]; earned:Mission[]; failed:boolean};

// O servidor concede a recompensa ao atualizar o planeta e gera uma notícia.
// Compartilhamos uma única leitura entre o guia, a lista e o aviso de conclusão.
export function useMissions(view:PlanetView|null, listOpen:boolean, notify:boolean) {
  const scope=view && !view.mustChooseRace ? "gw-missions-"+view.planet.id+"-"+(view.progressResetAt ?? view.game.roundStartAt) : "";
  const [state,setState]=useState<MissionState>({scope:"",earned:[],failed:false});
  const [attempt,retry]=useState(0);
  const memory=useRef<{scope:string; keys:string[]}>();
  const tick=view?.game.tickNumber;
  const news=view?.newsUnread;
  // No tick 0 a conclusão não muda o tick nem gera notícia de pagamento.
  const preparing=!!view?.game.preparing;
  const listRefresh=listOpen || preparing ? view : null;
  useEffect(()=>{
    if(!scope) return;
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    api.missions().then(({missions})=>{
      if(!active) return;
      let prior=memory.current?.scope===scope ? memory.current.keys : undefined;
      try {
        const stored=JSON.parse(localStorage.getItem(scope) || "null");
        if(Array.isArray(stored)) prior=[...new Set([...(prior ?? []),...stored])];
      } catch { /* Mantém a referência da sessão. */ }
      const done=missions.filter(m=>m.done);
      const keys=done.map(m=>m.key);
      const added=prior ? done.filter(m=>!prior.includes(m.key)) : [];
      memory.current={scope,keys};
      try { if(!prior || added.length) localStorage.setItem(scope,JSON.stringify(keys)); } catch { /* Navegação privada. */ }
      setState(old=>({scope,missions,failed:false,
        earned:notify ? [...(old.scope===scope?old.earned:[]),...added] : []}));
    }).catch(()=>{
      if(!active) return;
      setState(old=>old.scope===scope ? {...old,failed:true} : {scope,failed:true,earned:[]});
      timer=setTimeout(()=>retry(n=>n+1),15000);
    });
    return ()=>{ active=false; clearTimeout(timer); };
  },[scope,tick,news,listRefresh,notify,attempt]);
  const current=state.scope===scope ? state : undefined;
  const preview=!!view?.game.roundEnded;
  const plan=useMemo(()=>view && current?.missions ? missionPlan(current.missions,view,preview) : null,
    [view,current?.missions,preview]);
  return {plan,preview,preparing,failed:!!current?.failed,
    earned:preview || preparing ? [] : current?.earned ?? [],
    retry:()=>retry(n=>n+1),dismiss:()=>setState(old=>({...old,earned:[]}))};
}
type Feed=ReturnType<typeof useMissions>;

export function MissionReward({feed,onOpen,onList}:{
  feed:Feed; onOpen:OpenMission; onList:()=>void;
}) {
  const [hover,setHover]=useState(false);
  const [focused,setFocused]=useState(false);
  const [hidden,setHidden]=useState(document.hidden);
  const paused=hover || focused || hidden;
  useEffect(()=>{
    const sync=()=>setHidden(document.hidden);
    document.addEventListener("visibilitychange",sync);
    return ()=>document.removeEventListener("visibilitychange",sync);
  },[]);
  const dismiss=useRef(feed.dismiss);
  dismiss.current=feed.dismiss;
  const {earned,plan}=feed;
  useEffect(()=>{
    if(paused || !earned.length) return;
    const timer=setTimeout(()=>dismiss.current(),16000);
    return ()=>clearTimeout(timer);
  },[paused,earned.length]);
  if(!earned.length || !plan) return null;
  const {next,done,remaining}=plan;
  const action=next?.action;
  return <aside className="mission-reward" aria-label="Recompensas de missões"
    onPointerEnter={e=>{if(e.pointerType==="mouse") setHover(true);}} onPointerLeave={()=>setHover(false)}
    onFocus={()=>setFocused(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) setFocused(false);}}>
    <button className="reward-close" onClick={feed.dismiss} aria-label="Fechar recompensa">×</button>
    <div role="status" aria-atomic="true">
      <header><span aria-hidden="true">✓</span>{earned.length===1?"Missão concluída":earned.length+" missões concluídas"}</header>
      {earned.map(m=><div className="reward-item" key={m.key}>
        <strong>{plan.byKey.get(m.key)?.title ?? m.title}</strong>
        <div>Recebido · {rewardLabel(m.reward)}</div>
      </div>)}
    </div>
    <div className="reward-total"><progress value={done} max={done+remaining.length} aria-label="Missões concluídas"/>{done} / {done+remaining.length}</div>
    {next && action && <button className="reward-next" onClick={()=>{
      feed.dismiss(); onOpen(action.destination,action.target);
    }}><small>Próxima missão {action.destination==="ferramentas"?"↗":"→"}</small>{next.prerequisite ?? next.title}</button>}
    <button onClick={()=>{feed.dismiss();onList();}}>{remaining.length?"Ver missões":"Todas concluídas · Ver recompensas"}</button>
  </aside>;
}

export function NextMission({feed,onOpen,onList,welcome=false}:{
  feed:Feed; onOpen:OpenMission; onList:()=>void; welcome?:boolean;
}) {
  const {plan,failed,preview}=feed;
  if(preview) return null;
  if(failed) return <section className={welcome?"welcome-task":"next-mission"}>
    <span role="status">Não foi possível atualizar a próxima missão.</span>
    <button onClick={onList}>Ver missões</button>
  </section>;
  if(!plan) return welcome ? <section role="status">Buscando sua missão…</section> : null;
  const {focus,done,remaining}=plan;
  const total=done+remaining.length;
  if(!focus) return welcome ? <section className="welcome-task">
    <h3>{total?"Você concluiu todas as missões!":"Explore seu planeta"}</h3>
    <p>Em Tecnologia, confira as pesquisas e construções disponíveis.</p>
    <button onClick={()=>onOpen("tecnologia")}>Abrir Tecnologia →</button>
  </section> : null;
  const {action,prerequisite}=focus;
  const heading=prerequisite ?? focus.title;
  const reward=rewardLabel(focus.reward);
  const status=action ? (done?"Próxima missão":"Missão sugerida")
    : focus.status==="running"?"Em andamento":"Aguardando liberação";
  const open=()=>action && onOpen(action.destination,action.target);
  if(welcome) return <section className="welcome-task">
    <small>{status} · {done} de {total} concluídas</small>
    <h3>{heading}</h3>
    <p>{prerequisite ? "Pré-requisito para "+focus.title+"." : focus.hint}</p>
    {focus.detail && <p>{focus.detail}</p>}
    {reward && !prerequisite && <p className="welcome-reward">Recompensa · {reward}</p>}
    {action && <button onClick={open}>Abrir {destinations[action.destination]}</button>}
    <button className={action?"welcome-list":undefined} onClick={onList}>Ver todas as missões</button>
  </section>;
  return <section className="next-mission" aria-label="Próxima missão">
    <button className="mission-progress" onClick={onList} aria-label="Ver todas as missões">
      Missões · {done}/{total}
      <progress value={done} max={total} aria-label="Missões concluídas"/>
    </button>
    <div><strong>{heading}</strong>
      <span>{!action ? focus.hint : focus.detail ?? "Recompensa · "+reward}</span>
    </div>
    {action && <button onClick={open}>Abrir {destinations[action.destination]}</button>}
  </section>;
}

export function Missoes({feed,groupUrl,onOpen}: {feed:Feed; groupUrl:string; onOpen:OpenMission}) {
  const {failed,retry,plan,preview,preparing}=feed;
  const [pending,setPending]=useState(false);
  const {groups,remaining,done,next,focus}=plan ?? {groups:[],remaining:[],done:0};
  const total=done+remaining.length;

  function task(m: Task) {
    const {action}=m;
    return <article key={m.key} data-next={m===next} data-done={m.done} data-status={m.status}>
      <div>
        {m.status==="running" ? <small>Em andamento</small> : m===next ? <small>Próxima missão</small>
          : m.status==="waiting" && <small>Aguardando</small>}
        <strong>{m.title}</strong>
        {!m.done && <p>{m.hint}</p>}
        {m.detail && <p className="mission-cost">{m.detail}</p>}
        <span>{m.rewardPending ? "Pagamento no tick 1" : m.done ? "Recebido" : "Recompensa"} · {rewardLabel(m.reward)}</span>
      </div>
      {m.done ? <small>✓ Concluída</small> : action &&
        <button onClick={()=>onOpen(action.destination,action.target)}>
          {m.prerequisite ? "Pré-requisito · " : ""}{destinations[action.destination]}
        </button>}
    </article>;
  }

  return <section className="command-feed">
    <div className="gw-invite">
      <div><strong>Grupo do GW no WhatsApp</strong>
        <p>Tire dúvidas sobre as missões e encontre aliados para jogar.</p></div>
      <a href={groupUrl} target="_blank" rel="noopener noreferrer">Entrar no grupo ↗</a>
    </div>
    {failed && <p role="alert">Falha ao atualizar as missões. <button onClick={retry}>Tentar novamente</button></p>}
    {!plan ? !failed && <p role="status">Carregando missões…</p> : !total ? <p>Nenhuma missão disponível.</p> : <>
      <div className="feed-tools">
        <strong>{done} de {total} concluídas</strong>
        <progress aria-label="Missões concluídas" max={total} value={done}/>
        <button aria-pressed={pending} onClick={() => setPending(!pending)}>Só pendentes · {remaining.length}</button>
      </div>
      {preview ? <p role="status">Round encerrado. Confira o progresso final.</p>
        : preparing ? <p role="status">Você já pode cumprir missões. As recompensas entram a partir do tick 1.</p>
        : remaining.length ? <p>Você pode fazer uma pesquisa e uma construção ao mesmo tempo. As recompensas entram automaticamente.</p>
        : <p role="status">Você concluiu todas as missões!</p>}
      {groups.map(({name,tasks}) => {
        const visible = tasks.filter(m => !pending || !m.done);
        if (!visible.length) return null;
        const featured=focus && tasks.includes(focus) ? focus : null;
        return <details className="mission-chapter" key={name} open={!!featured}>
          <summary>{name}<span>{tasks.filter(m => m.done).length} / {tasks.length}</span></summary>
          {featured && task(featured)}
          {visible.filter(m => m !== featured).map(task)}
        </details>;
      })}
    </>}
  </section>;
}
