import { type ReactNode, useEffect, useRef, useState } from "react";
import { api, IS_RUR, MAIN_URL, type PlanetView } from "../api";
import { useRegistration } from "../useRegistration";
import { RurSummary } from "./RurOperation";
import "./round-finale.css";

type Results = Awaited<ReturnType<typeof api.roundResults>>;
const format = (n:number)=>n.toLocaleString("pt-BR");
type Place = {position:number; title:string; caption:string; score:number};

function Podium({title,rows}:{title:string;rows:Place[]}) {
  return <section>
    <h3>{title}</h3>
    {!rows.length && <p>Sem participantes</p>}
    {rows.map(row=><div key={row.position} className="finale-place" data-place={row.position}>
      <b>{row.position}º</b>
      <div><strong>{row.title}</strong><small>{row.caption}</small>
        <span>{format(row.score)} pts</span></div>
    </div>)}
  </section>;
}

function FinalScores({results,children}:{results:Results;children:ReactNode}) {
  const {personal,top,alliances,galaxies}=results;
  return <>
    {personal ? <div className="finale-personal">
      <div><small>Seu planeta</small><strong>{personal.planet}</strong></div>
      <div><small>Classificação final</small><strong>{personal.position}º de {format(results.total)}</strong></div>
      <div><small>Pontuação</small><strong>{format(personal.score)}</strong></div>
      <div><small>Asteroides</small><strong>{format(personal.roids)}</strong></div>
    </div> : <p>Seu planeta ficou fora da classificação deste round.</p>}
    {IS_RUR && results.rur && personal && <RurSummary report={results.rur} personal={personal}/>}
    {children}
    <div className="finale-podiums">
      <Podium title="Planetas" rows={top.map(p=>({...p,title:p.planet,caption:p.commander+" · "+p.coords}))}/>
      <Podium title="Alianças" rows={alliances.map(g=>({...g,title:g.name,caption:"["+g.code+"] · "+g.members+(g.members===1?" membro":" membros")}))}/>
      <Podium title="Galáxias" rows={galaxies.map(g=>({...g,title:g.name,caption:g.code+" · "+g.members+(g.members===1?" planeta":" planetas")}))}/>
    </div>
  </>;
}

export function RoundFinale({game,planetId,next,onMuseum,groupUrl}:{
  groupUrl?:string;
  game:PlanetView["game"]; planetId:string; next?:{at:string;time:string}; onMuseum:()=>void;
}) {
  const key="gw-finale-"+planetId;
  const {info,failed:registrationFailed}=useRegistration();
  const upcoming = !next && info && !registrationFailed ? `Beta 2 · ${info.title}. ${info.detail}` : null;
  const round=game.roundStartAt ?? "manual";
  const dialog=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(()=>{
    try { return sessionStorage.getItem(key)!==round; } catch { return true; }
  });
  const [results,setResults]=useState<Results>();
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!open) return;
    const el=dialog.current!;
    if(typeof el.showModal==="function") el.showModal();
    else el.open=true;
    return ()=>{if(el.close) el.close();else el.open=false;};
  },[open]);
  useEffect(()=>{
    if(!open || results) return;
    let active=true;
    api.roundResults().then(data=>{if(active)setResults(data);}).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[open,attempt,results]);
  function close(){
    setOpen(false);
    try { sessionStorage.setItem(key,round); } catch { /* sessão privada */ }
  }
  const invitation=IS_RUR && <section className="finale-next" aria-label="Round normal">
    <div><strong>Leve sua estratégia para o round normal</strong>
      <p>Comece com um novo planeta no Clássico e planeje as operações com sua aliança. No Beta 2, cada tick dura 30 minutos.</p>
      {groupUrl && <a className="rur-group" href={groupUrl} target="_blank" rel="noopener noreferrer">Encontrar aliados no WhatsApp do GW ↗</a>}</div>
    <a href={MAIN_URL + "/?utm_source=rur&utm_medium=jogo&utm_campaign=fim_de_partida"} target="_blank" rel="noopener noreferrer">Conhecer o round normal ↗</a>
  </section>;
  return <>
    <div className="finale-bar">
      <strong>Round encerrado</strong>
      <span>{next ? "Próximo round em "+next.time : upcoming ?? "Aguardando novo horário"}</span>
      <button onClick={()=>setOpen(true)}>Ver resultados</button>
    </div>
    <dialog className="round-finale" aria-labelledby="finale-title" ref={dialog} onCancel={close}>
      <header>
        <button aria-label="Fechar resultados" onClick={close}>×</button>
        <small>Galactic War · Tick #{game.tickNumber}</small>
        <h2 id="finale-title">Round encerrado</h2>
        {next ? <p>Próximo round às {next.at} de Brasília · <b>{next.time}</b></p>
          : <p>{upcoming ?? "O horário do próximo round ainda não está disponível."}</p>}
      </header>
      <div className="finale-body">
        {results ? <FinalScores results={results}>{invitation}</FinalScores> : failed ?
          <p role="alert">Não foi possível carregar os resultados. <button onClick={()=>{setFailed(false);retry(n=>n+1);}}>Tentar novamente</button></p>
          : <p role="status">Carregando resultados…</p>}
        {!results && invitation}
        <footer>
          <span>Classificação por pontos, sem bots. A partida está em modo de consulta.</span>
          <button onClick={()=>{close();onMuseum();}}>Ver Museu</button>
          <button onClick={close}>Voltar ao jogo</button>
        </footer>
      </div>
    </dialog>
  </>;
}
