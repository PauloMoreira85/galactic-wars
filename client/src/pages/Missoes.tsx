import { useEffect, useRef, useState } from "react";
import { api, type PlanetView, type QueueItem } from "../api";
import "./next-mission.css";
import { tutorialTargets } from "./MissionGuide";

type Mission = Awaited<ReturnType<typeof api.missions>>["missions"][number];
const destinations = {
  tecnologia: "Tecnologia", recursos: "Recursos", ferramentas: "Ferramentas ↗",
  naves: "Naves", frotas: "Frotas", galaxia: "Galáxia", intel: "Inteligência",
  sabotagem: "Sabotagem", mensagens: "Mensagens", noticias: "Notícias",
  votacao: "Votação", aliancas: "Alianças",
};
type Destination = keyof typeof destinations;
export type OpenMission = (key: Destination, target?: string) => void;

const chapters = [
  { name: "Primeiros passos", keys: ["m_fundicao", "m_news", "m_galaxia", "m_roids5", "m_calc"] },
  { name: "Economia do planeta", keys: ["m_carbonum_pesq", "m_carbonum_build", "m_plutonium", "m_roids15", "m_mina_profunda"] },
  { name: "Naves e frotas", keys: ["m_fabrica", "m_nave1", "m_frota", "m_desloc", "m_envio", "m_combate"] },
  { name: "Inteligência e sabotagem", keys: ["m_intel", "m_agente", "m_ce", "m_espionar", "m_sabotar"] },
  { name: "Comunidade e governo", keys: ["m_msg", "m_voto", "m_alianca"] },
];

const titles: Record<string,string> = {
  m_fundicao: "Construa a Fundição de Metalium", m_voto: "Vote no seu sistema",
  m_roids5: "Chegue a 11 roids", m_roids15: "Chegue a 15 roids",
  m_fabrica: "Construa as Indústrias de Naves", m_nave1: "Construa sua primeira nave",
  m_calc: "Conheça as Ferramentas", m_galaxia: "Explore a galáxia",
};

const guide: Record<string, [Destination, string] | undefined> = {
  m_fundicao: ["tecnologia", "Abra a trilha Mineração e escolha Construir. A fundição inicia a produção de Metalium do seu planeta."],
  m_roids5: ["recursos", "Minere asteroides até ter 11 roids. Cada um produz recursos a cada tick."],
  m_carbonum_pesq: ["tecnologia", "Na trilha Mineração, pesquise Desenvolvimento de Carbonum."],
  m_carbonum_build: ["tecnologia", "Construa a Extração de Carbonum para começar a produzir esse recurso."],
  m_plutonium: ["tecnologia", "Construa o Reator de geração rápida para produzir combustível para as frotas."],
  m_roids15: ["recursos", "Continue minerando até alcançar 15 roids no total."],
  m_mina_profunda: ["tecnologia", "Pesquise Ruptura nuclear de baixo custo para liberar as minas profundas."],
  m_calc: ["ferramentas", "Abra Ferramentas em outra aba. Lá você pode simular o custo de uma pesquisa ou construção."],
  m_fabrica: ["tecnologia", "Na trilha Naves, construa as Indústrias de Naves."],
  m_nave1: ["naves", "Escolha um modelo no hangar e construa sua primeira nave."],
  m_frota: ["frotas", "Crie sua primeira frota. A transferência de naves pode ficar para depois."],
  m_desloc: ["tecnologia", "Em Deslocamento, pesquise Propulsores de alta velocidade."],
  m_galaxia: ["galaxia", "Abra o mapa da galáxia. Aproveite para conhecer os planetas do seu sistema."],
  m_envio: ["frotas", "Escolha uma frota, informe o destino e envie para defesa ou ataque."],
  m_combate: ["frotas", "Participe de um combate atacando ou defendendo um aliado. Veja o resultado em Combates."],
  m_intel: ["tecnologia", "Construa a Central de Inteligência para liberar o treinamento de agentes."],
  m_agente: ["intel", "Escolha um tipo de agente e inicie o treinamento."],
  m_ce: ["intel", "Treine um agente de contraespionagem para proteger o planeta."],
  m_espionar: ["intel", "Informe as coordenadas do alvo e envie um agente de reconhecimento."],
  m_sabotar: ["sabotagem", "Escolha o alvo e o tipo de operação e envie um agente."],
  m_msg: ["mensagens", "Inicie uma conversa pelas coordenadas de outro comandante e envie uma mensagem."],
  m_news: ["noticias", "Abra Notícias para acompanhar o que acontece no seu planeta."],
  m_voto: ["votacao", "Vote para escolher o Comandante Geral (CG) do seu sistema."],
  m_alianca: ["aliancas", "Crie uma aliança ou entre em uma existente para jogar com outros comandantes."],
};

function rewardLabel(r: Mission["reward"]) {
  const labels = { m:"Metalium", c:"Carbonum", p:"Plutonium", roidM:"de Metalium", roidC:"de Carbonum", roidP:"de Plutonium" };
  return (Object.keys(labels) as (keyof typeof labels)[]).filter(key => r[key])
    .map(key => {
      const n=r[key]!;
      const unit=key.startsWith("roid") ? (n===1?" asteroide ":" asteroides ") : " ";
      return n.toLocaleString("pt-BR")+unit+labels[key];
    }).join(" · ");
}

function missionPlan(missions: Mission[], queue: QueueItem[]) {
  const byKey = new Map(missions.map(m => [m.key, m]));
  const groups = chapters.map(({name, keys}) => ({
    name, tasks: keys.map(key => byKey.get(key)).filter((m): m is Mission => !!m),
  }));
  const extra = missions.filter(m => !chapters.some(c => c.keys.includes(m.key)));
  if (extra.length) groups.push({name:"Outras missões", tasks:extra});
  const remaining = groups.flatMap(group => group.tasks).filter(m => !m.done);
  const done = missions.length - remaining.length;
  const queued = (m: Mission) => queue.some(q=>q.kind==="tech" && q.key===tutorialTargets[m.key]);
  const first = remaining[0];
  // Uma construção na fila ainda não liberou as próximas etapas da árvore.
  const independent = ["m_news","m_galaxia","m_calc","m_msg","m_voto","m_alianca"];
  const next = first && queued(first)
    ? remaining.find(m=>independent.includes(m.key)) ?? first
    : first;
  return { groups, done, remaining, next, queued };
}

type MissionState = {scope:string; missions?:Mission[]; earned:Mission[]; failed:boolean};

// O servidor concede a recompensa ao atualizar o planeta e gera uma notícia.
// Compartilhamos uma única leitura entre o guia, a lista e o aviso de conclusão.
export function useMissions(view:PlanetView|null, listOpen:boolean, notify:boolean) {
  const scope=view && !view.mustChooseRace ? "gw-missions-"+view.planet.id+"-"+view.game.roundStartAt : "";
  const [state,setState]=useState<MissionState>({scope:"",earned:[],failed:false});
  const [attempt,retry]=useState(0);
  const memory=useRef<{scope:string; keys:string[]}>();
  const tick=view?.game.tickNumber;
  const news=view?.newsUnread;
  const listRefresh=listOpen ? view : null;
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
  return {missions:current?.missions,failed:!!current?.failed,earned:current?.earned ?? [],
    retry:()=>retry(n=>n+1),dismiss:()=>setState(old=>({...old,earned:[]}))};
}
type Feed=ReturnType<typeof useMissions>;

export function MissionReward({feed,queue,onOpen,onList}:{
  feed:Feed; queue:QueueItem[]; onOpen:OpenMission; onList:()=>void;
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
  const {earned,missions=[]}=feed;
  useEffect(()=>{
    if(paused || !earned.length) return;
    const timer=setTimeout(()=>dismiss.current(),16000);
    return ()=>clearTimeout(timer);
  },[paused,earned.length]);
  if(!earned.length) return null;
  const {next,queued,done}=missionPlan(missions,queue);
  const step=next && !queued(next) && guide[next.key];
  return <aside className="mission-reward" aria-label="Recompensas de missões"
    onPointerEnter={e=>{if(e.pointerType==="mouse") setHover(true);}} onPointerLeave={()=>setHover(false)}
    onFocus={()=>setFocused(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) setFocused(false);}}>
    <button className="reward-close" onClick={feed.dismiss} aria-label="Fechar recompensa">×</button>
    <div role="status" aria-atomic="true">
      <header><span aria-hidden="true">✓</span>{earned.length===1?"Missão concluída":earned.length+" missões concluídas"}</header>
      {earned.map(m=><div className="reward-item" key={m.key}>
        <strong>{titles[m.key] ?? m.title}</strong>
        <div>Recebido · {rewardLabel(m.reward)}</div>
      </div>)}
    </div>
    <div className="reward-total"><progress value={done} max={missions.length} aria-label="Missões concluídas"/>{done} / {missions.length}</div>
    {step && <button className="reward-next" onClick={()=>{
      feed.dismiss(); onOpen(step[0],tutorialTargets[next.key]);
    }}><small>Próxima missão {step[0]==="ferramentas"?"↗":"→"}</small>{titles[next.key] ?? next.title}</button>}
    <button onClick={()=>{feed.dismiss();onList();}}>{next?"Ver missões":"Todas concluídas · Ver recompensas"}</button>
  </aside>;
}

export function NextMission({ feed, queue, onOpen, onList, welcome=false }: {
  feed:Feed; queue:QueueItem[]; onOpen:OpenMission; onList:()=>void; welcome?:boolean;
}) {
  const {missions,failed}=feed;
  if (failed) return <section className={welcome?"welcome-task":"next-mission"}>
    <span role="status">Não foi possível atualizar a próxima missão.</span>
    <button onClick={onList}>Ver missões</button>
  </section>;
  if (!missions) return welcome ? <section role="status">Buscando sua missão…</section> : null;
  const { next,done,queued } = missionPlan(missions,queue);
  if (!next) return welcome ? <section className="welcome-task">
    <h3>{missions.length?"Você concluiu todas as missões!":"Explore seu planeta"}</h3>
    <p>Em Tecnologia, confira as pesquisas e construções disponíveis.</p>
    <button onClick={()=>onOpen("tecnologia")}>Abrir Tecnologia →</button>
  </section> : null;
  const step = guide[next.key];
  if(welcome) {
    const reward=rewardLabel(next.reward);
    const waiting=queued(next);
    return <section className="welcome-task">
      <small>{waiting?"Em andamento":done?"Próxima missão":"Missão sugerida"} · {done} de {missions.length} concluídas</small>
      <h3>{titles[next.key] ?? next.title}</h3>
      <p>{waiting?"A tarefa já está na fila. Acompanhe a conclusão em Tecnologia.":step?.[1] ?? next.desc}</p>
      {reward && <p className="welcome-reward">Recompensa · {reward}</p>}
      {step && !waiting && <button onClick={()=>onOpen(step[0],tutorialTargets[next.key])}>
        {step[0]==="ferramentas"?"Abrir Ferramentas ↗":"Abrir guia em "+destinations[step[0]]+" →"}
      </button>}
      <button className={step && !waiting?"welcome-list":undefined} onClick={onList}>Ver todas as missões</button>
    </section>;
  }
  return <section className="next-mission" aria-label="Próxima missão">
    <button className="mission-progress" onClick={onList} aria-label="Ver todas as missões">
      Missões · {done}/{missions.length}
      <progress value={done} max={missions.length} aria-label="Missões concluídas"/>
    </button>
    <div><strong>{titles[next.key] ?? next.title}</strong>
      <span>{queued(next) ? "Em andamento · " : "Recompensa · "}{rewardLabel(next.reward)}</span>
    </div>
    {step && !queued(next) && <button onClick={()=>onOpen(step[0],tutorialTargets[next.key])}>
      {step[0]==="ferramentas" ? "Abrir ferramentas ↗" : "Abrir guia →"}
    </button>}
  </section>;
}

export function Missoes({ feed, groupUrl, onOpen, queue=[] }: { feed:Feed; groupUrl: string; onOpen: OpenMission; queue?:QueueItem[] }) {
  const { failed, retry } = feed;
  const [pending, setPending] = useState(false);
  const missions = feed.missions ?? [];
  const { groups, remaining, done, next, queued } = missionPlan(missions,queue);

  function task(m: Mission) {
    const step = guide[m.key];
    const target = tutorialTargets[m.key];
    return <article key={m.key} data-next={m === next} data-done={m.done}>
      <div>
        {!m.done && queued(m) ? <small>Em andamento</small> : m === next && <small>Próxima missão</small>}
        <strong>{titles[m.key] ?? m.title}</strong>
        {!m.done && <p>{step?.[1] ?? m.desc}</p>}
        <span>{m.done ? "Recebido" : "Recompensa"} · {rewardLabel(m.reward)}</span>
      </div>
      {m.done ? <small>✓ Concluída</small> : step && <button onClick={() => onOpen(step[0], target)}>
        {target ? "Guia · " : ""}{destinations[step[0]]}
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
    {!feed.missions ? !failed && <p role="status">Carregando missões…</p> : !missions.length ? <p>Nenhuma missão disponível.</p> : <>
      <div className="feed-tools">
        <strong>{done} de {missions.length} concluídas</strong>
        <progress aria-label="Missões concluídas" max={missions.length} value={done}/>
        <button aria-pressed={pending} onClick={() => setPending(!pending)}>Só pendentes · {remaining.length}</button>
      </div>
      {next ? <p>Você pode fazer outras missões enquanto espera uma construção. As recompensas entram automaticamente.</p>
        : <p role="status">Você concluiu todas as missões!</p>}
      {groups.map(({name,tasks}) => {
        const visible = tasks.filter(m => !pending || !m.done);
        if (!visible.length) return null;
        return <details className="mission-chapter" key={name} open={tasks.includes(next)}>
          <summary>{name}<span>{tasks.filter(m => m.done).length} / {tasks.length}</span></summary>
          {tasks.includes(next) && task(next)}
          {visible.filter(m => m !== next).map(task)}
        </details>;
      })}
    </>}
  </section>;
}
