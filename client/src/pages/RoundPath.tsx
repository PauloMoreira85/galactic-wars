import {useEffect,useRef,useState} from "react";
import {IS_RUR,type PlanetView} from "../api";
import {destinations,type missionPlan,type OpenMission,type Task} from "./missionPlan";
import "./round-community.css";

// Só dá um sinal ao abrir ou voltar a interagir com o jogo. Os pedidos
// automáticos de atualização do planeta não representam novas sessões.
export function useRoundPresence(){
  const state=useRef({active:true,next:0});
  useEffect(()=>{
    if(IS_RUR) return;
    const mark=()=>{if(!document.hidden) state.current.active=true;};
    document.addEventListener("pointerdown",mark);
    document.addEventListener("keydown",mark);
    document.addEventListener("visibilitychange",mark);
    window.addEventListener("focus",mark);
    return ()=>{
      document.removeEventListener("pointerdown",mark);
      document.removeEventListener("keydown",mark);
      document.removeEventListener("visibilitychange",mark);
      window.removeEventListener("focus",mark);
    };
  },[]);
  return ()=>{
    const s=state.current;
    if(IS_RUR || document.hidden || !s.active || Date.now()<s.next) return false;
    s.active=false;
    s.next=Date.now()+60_000;
    return true;
  };
}

const phases=[
  {label:"Economia",ticks:"1–24",keys:["m_fundicao","m_roids5","m_carbonum_pesq","m_carbonum_build","m_plutonium"]},
  {label:"Primeira frota",ticks:"25–48",keys:["m_fabrica","m_nave1","m_frota","m_desloc"]},
  {label:"Defesa e aliados",ticks:"49–72",keys:["m_galaxia","m_alianca","m_intel","m_agente","m_ce"]},
];
type Plan=ReturnType<typeof missionPlan>;
type Props={
  view:PlanetView;plan:Plan|null;failed:boolean;
  mode:"welcome"|"planet"|"missions";onOpen:OpenMission;onMentors:()=>void;onList:()=>void;
};

export function pathSections(plan:Plan){
  return phases.map(p=>{
    const tasks=p.keys.map(k=>plan.byKey.get(k)).filter((m):m is Task=>!!m);
    const pending=tasks.filter(m=>!m.done);
    return {...p,total:tasks.length,done:tasks.length-pending.length,pending};
  });
}

export function RoundPath({view,plan,failed,mode,onOpen,onMentors,onList}:Props){
  const [selected,select]=useState<number>();
  const storageKey="gw-lyra-plan-"+view.planet.id;
  const [compact,fold]=useState(()=>{
    try{return localStorage.getItem(storageKey)===(view.game.roundStartAt??"manual");}catch{return false;}
  });
  function hide(value:boolean){
    fold(value);
    try {
      if(value)localStorage.setItem(storageKey,view.game.roundStartAt??"manual");
      else localStorage.removeItem(storageKey);
    } catch { /* Mantém o estado da aba. */ }
  }
  const {orientation,game,planet,race}=view;
  if(IS_RUR || !orientation || view.mustChooseRace || game.roundEnded) return null;
  const mission=mode==="missions", welcome=mode==="welcome";
  const prep=game.tickNumber===0;
  const elapsed=orientation.elapsed;
  const finished=game.tickNumber>=orientation.until;
  const current=elapsed<=24?0:elapsed<=48?1:2;
  const groups=plan?pathSections(plan):[];
  const group=selected===undefined?null:groups[selected];
  // Prefira a próxima tarefa viável. Uma construção em curso não impede a pesquisa.
  const remaining=group?group.pending:groups.flatMap(g=>g.pending);
  const next=remaining.find(t=>t.action) ?? remaining.find(t=>t.status==="running") ?? remaining[0];
  const action=next?.action;
  const notice=orientation.requests;
  if(mode==="planet" && (finished || compact)) return <div className="path-mini">
    {!finished && <button onClick={()=>hide(false)}>Mostrar plano da Lyra</button>}
    {notice>0 && <button onClick={onMentors}>Pedidos de apadrinhamento ({notice})</button>}
  </div>;
  const status=prep?"Preparação · tick 0":finished?"Período inicial concluído":
    `${phases[current].label} · ${elapsed} de 72 ticks`;
  return <aside className="round-path" data-mode-path={mode} aria-label="Plano dos primeiros 72 ticks">
    <div className="path-intro">
      <img width="62" height="78" src="/art/ui/orbital/race-portraits/daharan.webp" alt=""/>
      <div><small>Comandante Lyra · {status}</small>
        <strong>{welcome?`${planet.name} · ${race.name}`:"Primeiros 72 ticks"}</strong>
        {welcome && <p>{race.tagline}</p>}
        <p>{prep?"Deixe uma pesquisa e uma construção na fila. O relógio e os pagamentos começam no tick 1.":
          finished?"Use o plano para retomar as etapas que faltaram.":planet.protection.active?
            `${view.commander}, use a proteção inicial até o tick #${orientation.until} para preparar seu planeta.`:
            "Seu planeta está sem proteção. Confira o radar antes de enviar frotas."}</p>
      </div>
      {mode==="planet" && <button className="path-hide" aria-label="Recolher plano da Lyra" onClick={()=>hide(true)}>−</button>}
    </div>
    {!welcome && groups.length>0 && <div className="path-phases" role="group" aria-label="Etapas sugeridas">
      {groups.map((g,i)=><button key={g.label} aria-pressed={selected===i} data-current={!finished && i===current}
        onClick={()=>select(i===selected?undefined:i)}>
        <small>Ticks {g.ticks}</small><b>{g.label}</b><span>{g.done}/{g.total}</span>
        <progress aria-label={g.label} value={g.done} max={g.total||1}/>
      </button>)}
    </div>}
    <div className="path-task" aria-live="polite">
      {failed?<span role="status">Não foi possível atualizar as missões.</span>:
        !plan?<span role="status">Conferindo suas missões…</span>:next?<>
          <div><b>{next.prerequisite ?? next.title}</b><p>{next.hint}</p>
            {next.detail && <small>{next.detail}</small>}</div>
          {action && <button className="path-primary" onClick={()=>onOpen(action.destination,action.target)}>Abrir {destinations[action.destination]} →</button>}
        </>:<div><b>{group?"Etapa concluída":"Plano concluído"}</b><p>As etapas são sugestões. Você pode avançar antes do prazo.</p></div>}
    </div>
    <div className="path-actions">
      {!mission && <button onClick={onList}>Ver missões</button>}
      <button onClick={onMentors}>Apadrinhamento{notice>0?` (${notice})`:""}</button>
      <button onClick={()=>onOpen("aliancas")}>Alianças</button>
    </div>
  </aside>;
}
