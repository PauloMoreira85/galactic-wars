import { useEffect, useState } from "react";
import { api, IS_RUR, type PlanetView, type RaceInfo } from "../api";
import { AdBanner } from "./AdBanner";
import { TrailerButton } from "./TrailerButton";
import { raceChangePreview } from "../pages/raceChange";
import "./round-opening.css";

type Timing = {label:string;time:string} | null;

function RoundClock({game,status}:{game:PlanetView["game"];status:Timing}) {
  if(game.roundEnded) return <span>Round encerrado{status && " · Próximo em "+status.time}</span>;
  if(status?.label==="Começa em") return <span>Início em <b>{status.time}</b></span>;
  return <span>Tick #{game.tickNumber} de {game.roundTicks}</span>;
}

export function RaceChoiceScreen({view,status,onChosen,onLogout}:{
  view:PlanetView;
  status:Timing;
  onChosen:(next:PlanetView)=>void;
  onLogout:()=>void;
}) {
  const [races,setRaces]=useState<RaceInfo[]>([]);
  const [key,select]=useState(view.race.key);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  const current=races.find(r=>r.key===key) ?? races[0];
  const preview=raceChangePreview(view);

  useEffect(()=>{
    let active=true;
    api.races().then(({races})=>{
      if(!races?.length) throw new Error();
      if(active) setRaces(races);
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[attempt]);

  async function confirm(){
    if(!current || busy || view.game.roundEnded) return;
    if(preview?.warning && !window.confirm(preview.warning+"\n\nConfirmar "+current.name+"?")) return;
    setBusy(true);
    setError("");
    try { onChosen(await api.changeRace(current.key,preview?.preparation)); }
    catch(e){setError(e instanceof Error ? e.message : "Não foi possível confirmar. Tente novamente.");}
    finally {setBusy(false);}
  }

  return <main className="round-opening">
    <header>
      <strong>Galactic War</strong>
      <span>{IS_RUR?"Partida rápida":"Modo clássico"}</span>
      <RoundClock game={view.game} status={status}/>
      <button onClick={onLogout} disabled={busy}>Sair</button>
    </header>
    {view.game.roundEnded ? <p role="status">A escolha de raça será liberada na abertura do próximo round.</p> :
      failed ? <p role="alert">Não foi possível carregar as raças. <button onClick={()=>{setFailed(false);retry(n=>n+1);}}>Tentar novamente</button></p> :
      !current ? <p role="status">Carregando raças…</p> :
      <div className="race-deck">
        <div className="opening-portrait">
          <img key={current.key} src={"/art/ui/orbital/race-portraits/"+current.key+".webp"} alt=""
            onError={e=>{e.currentTarget.hidden=true;}}/>
          <div aria-live="polite">
            <strong>{current.name}</strong>
            <span>{current.tagline}</span>
          </div>
        </div>
        <section>
          <small>{view.commander} · {view.planet.name}</small>
          <h1>Escolha sua raça</h1>
          <div className="race-options" role="group" aria-label="Raças">
            {races.map(r=><button key={r.key} aria-pressed={current.key===r.key}
              disabled={busy} onClick={()=>{select(r.key);setError("");}}>
              <img src={"/art/races/"+r.key+".png"} alt=""/>{r.name}
            </button>)}
          </div>
          <div className="race-profile" key={current.key}>
            <div className="race-traits">
              {[current.strengths,current.weaknesses].map((traits,i)=>!!traits?.length && <div key={i}>
                <strong>{i?"Limitações":"Vantagens"}</strong>
                <ul>{traits.map((trait,j)=><li key={j}>{trait}</li>)}</ul>
              </div>)}
            </div>
            <TrailerButton raceKey={current.key} label="▶ Ver trailer"/>
            <details><summary>História de {current.name}</summary><p>{current.lore}</p></details>
          </div>
          {preview ? <p>Você pode rever essa escolha em Trocar raça na página do planeta até o início do round. {preview.warning}</p>
            : <p>{IS_RUR?"Você começa com recursos e tecnologias avançadas.":"Seu planeta começa com os recursos iniciais do round."} Confirmar reinicia o progresso do planeta.</p>}
          {error && <p role="alert">{error}</p>}
          <button className="race-confirm" onClick={confirm} disabled={busy}>
            {busy?"Confirmando…":"Comandar "+current.name+" →"}
          </button>
        </section>
      </div>}
    <AdBanner variant="strip" placement="round"/>
  </main>;
}

export function RoundBriefing({view,status,onOpen,onDismiss,groupUrl}:{
  view:PlanetView;status:Timing;onOpen:()=>void;onDismiss:()=>void;groupUrl:string;
}){
  return <section className="round-briefing" aria-label="Preparação do round">
    <div><strong>{view.planet.name} · {view.planet.coords}</strong>
      <RoundClock game={view.game} status={status}/>
      <p>{IS_RUR?"Confira as tecnologias disponíveis e prepare sua primeira frota.":"Siga as missões para desenvolver a produção do seu planeta."}</p>
    </div>
    <button onClick={onOpen}>{IS_RUR?"Ver tecnologias":"Ver missões"}</button>
    <a href={groupUrl} target="_blank" rel="noopener noreferrer">WhatsApp do GW ↗</a>
    <button onClick={onDismiss} aria-label="Fechar preparação">×</button>
  </section>;
}
