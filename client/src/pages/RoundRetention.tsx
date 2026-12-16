import {useEffect,useState} from "react";
import {api,type RetentionView} from "../api";
import "./round-community.css";

export function RoundRetention(){
  const [data,setData]=useState<RetentionView>();
  const [error,fail]=useState(false);
  const [sequence,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setData(undefined);fail(false);
    api.retention().then(r=>{if(active)setData(r);}).catch(()=>{if(active)fail(true);});
    return ()=>{active=false;};
  },[sequence]);
  return <section className="round-retention">
    <div className="ra-line">
      <h2>Retenção no round normal</h2><button onClick={()=>refresh(x=>x+1)}>Atualizar</button>
    </div>
    {error?<p role="alert">Falha ao consultar a retenção.</p>:!data?<p role="status">Consultando…</p>:<>
      <p><b>{data.total.toLocaleString("pt-BR")}</b> planetas de jogadores acompanhados neste round
        {data.since && " desde "+new Date(data.since).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+" (Brasília)"}.</p>
      <div className="retention-grid">{data.windows.map(row=>{
        const rate=row.eligible?row.returned/row.eligible:null;
        return <section key={row.day}>
          <h3>Dia {row.day}</h3>
          <small>De {24*row.day} até antes de {24*(row.day+1)} horas</small>
          <strong>{rate===null?"—":rate.toLocaleString("pt-BR",{style:"percent",maximumFractionDigits:1})}</strong>
          <progress aria-label={"Retenção no dia "+row.day} value={row.returned} max={row.eligible||1}/>
          <p>{rate===null?"Aguardando a primeira janela completa.":"Retornos · "+row.returned+" de "+row.eligible}</p>
        </section>;
      })}</div>
      <h3>Como interpretar</h3>
      <p>O acompanhamento começa na primeira abertura ou interação desde a ativação do painel, a partir do tick 1. Só entram na taxa jogadores que já passaram pela janela inteira. Cada planeta conta uma vez por janela.</p>
      <p>Uma aba em segundo plano ou uma atualização automática não contam como retorno. O painel exclui bots e planetas removidos do mapa. Os dados são renovados a cada round.</p>
    </>}
  </section>;
}
