import {useState} from "react";
import type {PlanetView, RurReport} from "../api";
import type {Standings} from "../components/AttackRange";
import type {missionPlan} from "./missionPlan";
import {operationStep,reachable,type RurPage,type RurStep} from "./rurPlan";
import "./rur-operation.css";

const portrait="/art/ui/orbital/race-portraits/daharan.webp";
const goals=[
  {key:"m_roids5",title:"Alcançar 11 roids",page:"recursos"},
  {key:"m_galaxia",title:"Explorar um sistema",page:"galaxia"},
  {key:"m_agente",title:"Treinar um agente",page:"intel"},
] as const;
type Props={
  view:PlanetView; standings?:Standings; missions:ReturnType<typeof missionPlan>|null;
  welcome?:boolean; section:string; navigate:(page:RurPage,focus?:RurStep["focus"])=>void;
};

export function RurCoach({view,standings,missions,welcome,section,navigate}:Props) {
  const {planet,rur}=view;
  const key="gw-rur-lyra-"+planet.id;
  const [folded,fold]=useState(()=>{
    try{
      const saved=localStorage.getItem(key);
      return saved ? saved==="compact" : rur?.firstAttackTick!=null;
    }catch{return false;}
  });
  if(!rur) return null;
  const done=rur.firstAttackTick!==null;
  const step=operationStep(view,reachable(standings,planet.coords)?.length);
  const toggle=()=>{
    fold(!folded);
    try { localStorage.setItem(key,folded?"open":"compact"); } catch { /* só nesta aba */ }
  };
  if(!welcome && folded) return <button type="button" className="rur-open" aria-expanded="false" onClick={toggle}>
    Lyra · {done?"Operação concluída":"Primeira operação"} <span>Mostrar guia</span>
  </button>;

  const badges=[
    ["Naves",done || view.units.some(u=>u.total>0) || !!missions?.byKey.get("m_nave1")?.done],
    ["Frota",done || planet.fleetSlots>0],
    ["Ataque",done],
  ] as const;
  const extra=goals.filter(g=>missions?.byKey.has(g.key));
  const reached=extra.filter(g=>missions?.byKey.get(g.key)?.done).length;
  return <aside className="rur-coach" aria-label="Primeira operação no RUR" data-welcome={!!welcome}>
    <div className="rur-message">
      <img src={portrait} alt="" width="62" height="78"/>
      <div className="rur-advice">
        <div className="rur-byline">Comandante Lyra <span>· {welcome?"RUR":planet.name}</span></div>
        <strong>{step.title}</strong>
        <p>{welcome && <>No RUR, cada tick dura {view.game.tickIntervalSeconds} segundos. Você já começa com tecnologias avançadas. </>}{step.hint}</p>
      </div>
      <button className="rur-next" onClick={()=>navigate(step.page,step.focus)}>
        {step.page===section && step.focus==="fg-criar" ? "Ver custo da vaga" : step.action} →
      </button>
      {!welcome && <button className="rur-fold" title="Recolher guia" aria-label="Recolher guia da Lyra" aria-expanded="true" onClick={toggle}>−</button>}
    </div>
    <div className="rur-progress">
      <ol aria-label="Progresso da primeira operação">{badges.map(([label,ok],i)=>
        <li key={label} data-ok={ok} aria-label={label+(ok?" ✓":" pendente")}><span>{ok?"✓":i+1}</span>{label}</li>)}</ol>
      {!welcome && extra.length>0 && <details>
        <summary>Objetivos rápidos · {reached}/{extra.length}</summary>
        <div>{extra.map(g=>missions?.byKey.get(g.key)?.done
          ? <span key={g.key}>✓ {g.title}</span>
          : <button key={g.key} onClick={()=>navigate(g.page)}>{g.title} →</button>)}</div>
      </details>}
    </div>
  </aside>;
}

export function RurTargets({standings,home,selection,pick}:{standings?:Standings;home:string;selection:string;pick:(coords:string[])=>void}) {
  const options=reachable(standings,home);
  if(!options?.length) return <p className="rur-empty">{options?"Nenhum destino no alcance agora.":"Aguardando dados de alcance."}</p>;
  return <label className="rur-targets">Destinos no alcance
    <select value={options.some(o=>o.coords===selection)?selection:""} onChange={e=>{if(e.target.value)pick(e.target.value.split(":"));}}>
      <option value="">Preencher coordenadas…</option>
      {options.map(o=><option value={o.coords} key={o.coords}>{o.coords} · {o.planet} · {o.score.toLocaleString("pt-BR")} pts</option>)}
    </select>
    <small>Confira a frota e a rota antes de enviar ou agendar.</small>
  </label>;
}

const signed=(n:number)=>n.toLocaleString("pt-BR",{signDisplay:"exceptZero"});

export function RurSummary({report,personal}:{report:RurReport;personal:{score:number;roids:number}}) {
  const {targets,captured,firstAttackTick}=report;
  return <section className="rur-summary" aria-label="Evolução no RUR">
    <h3>Sua evolução na partida</h3>
    <dl>
      <div><dt>Variação de pontos</dt><dd>{signed(personal.score-report.initialScore)}</dd></div>
      <div><dt>Saldo de roids</dt><dd>{signed(personal.roids-report.initialRoids)}</dd></div>
      <div><dt>Planetas atacados</dt><dd>{targets.toLocaleString("pt-BR")}</dd></div>
      <div><dt>Roids capturados</dt><dd>{captured.toLocaleString("pt-BR")}</dd></div>
    </dl>
    <p>Comparação com os {report.initialScore.toLocaleString("pt-BR")} pontos e {report.initialRoids} roids iniciais. Cada planeta atacado conta uma vez.</p>
    <div className="rur-debrief"><img src={portrait} width="42" height="52" alt=""/>
      <div><strong>Lyra · {firstAttackTick===null?"Próximo objetivo":"Primeiro ataque no tick #"+firstAttackTick}</strong>
        <p>{firstAttackTick===null?"Prepare uma frota e escolha um planeta no alcance quando a proteção terminar.":
          captured===0?"Você chegou ao combate. Na próxima partida, inclua roiders e confira no relatório se sobreviveram.":
          "Você já capturou roids. No round normal, combine o tick de chegada com a sua aliança."}</p>
      </div>
    </div>
  </section>;
}
