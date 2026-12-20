import {useEffect,useState} from "react";
import {api,type CampaignOverview} from "../api";
import "./campaign-admin.css";

const number=(n:number)=>n.toLocaleString("pt-BR");
const rate=(n:number,base:number)=>base ? (n/base).toLocaleString("pt-BR",{style:"percent",maximumFractionDigits:1}) : "—";

export function CampaignAdmin(){
  const [days,setDays]=useState<7|30>(7);
  const [reload,refresh]=useState(0);
  const [data,show]=useState<CampaignOverview>();
  // viaRur é o subconjunto cuja primeira entrada no RUR precedeu ou coincidiu com a do Clássico.
  const classicFirst=data ? data.normal-data.viaRur : 0;
  const [error,fail]=useState("");
  useEffect(()=>{
    let live=true;
    show(undefined); fail("");
    api.adminCampaign(days).then(r=>{if(live) show(r);}).catch(e=>{
      if(live) fail(e instanceof Error?e.message:"Falha na consulta.");
    });
    return ()=>{live=false;};
  },[days,reload]);
  return <section className="solo-admin">
    <div className="ra-line"><h2>Da campanha ao multijogador</h2>
      <div className="ra-actions">{([7,30] as const).map(d=>
        <button key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{d} dias</button>)}
        <button onClick={()=>refresh(i=>i+1)}>Atualizar</button>
      </div>
    </div>
    {error?<p role="alert">{error}</p>:(!data || data.days!==days)?<p role="status">Consultando…</p>:<>
      <p>Amostra dos navegadores que aceitaram a medição e iniciaram o acompanhamento nos últimos {days} dias.
      Inclui {number(data.total-data.existing)} carreiras novas e {number(data.existing)} retomadas. Um navegador conta uma vez.</p>
      <div className="sa-metrics">
        <div>Navegadores<strong>{number(data.total)}</strong><small>na amostra</small></div>
        <div>Solo → Clássico direto<strong>{number(classicFirst)}</strong><small>{rate(classicFirst,data.total)} da amostra entrou no Clássico antes de jogar o RUR</small></div>
        <div>Volta após 24h<strong>{rate(data.returned,data.eligible)}</strong><small>{data.returned} de {data.eligible} com 24h de acompanhamento</small></div>
        <div>Inativos há 72h<strong>{number(data.inactive)}</strong><small>sem conclusão ou entrada online</small></div>
      </div>
      <div className="sa-columns">
        <section><h2>Até onde chegaram</h2>
          <div className="sa-row"><small>Etapa</small><small>Chegaram</small><small>Inativos nesta etapa</small></div>
          {data.steps.map(row=><div className="sa-row" key={row.min}>
            <span>{row.min===0?"Campanha":row.min===1?"1ª vitória":row.min===20?"Conclusão":row.min+" planetas"}
            <progress max={data.total||1} value={row.reached} aria-label={"Atingiram "+row.min+" conquistas"}/></span>
            <b>{number(row.reached)}</b><span>{row.min===20?"—":number(row.inactive)}</span>
          </div>)}
          <p>Inatividade é uma estimativa de abandono. Cada navegador inativo entra apenas na última etapa alcançada.</p>
        </section>
        <section><h2>Entrada no jogo</h2>
          <div className="sa-row"><small>Modo</small><small>Clicaram</small><small>Entraram</small></div>
          <div className="sa-row"><span>Clássico</span><b>{number(data.mainClick)}</b><b>{number(data.normal)} · {rate(data.normal,data.total)}</b></div>
          <div className="sa-row"><span>RUR</span><b>{number(data.rurClick)}</b><b>{number(data.rur)} · {rate(data.rur,data.total)}</b></div>
          <p>Das {number(data.normal)} entradas no Clássico, {number(classicFirst)} foram diretas e {number(data.viaRur)} passaram pelo RUR primeiro.</p>
          <p>Um clique registra interesse. Só o acesso autenticado a um planeta no mapa confirma a entrada, inclusive quando o jogador voltou por outro caminho.</p>
          <p>As taxas usam a amostra inteira. Quem acessa em outro dispositivo ou apaga os cookies pode ficar fora desta contagem.</p>
          <p>Consulta em {new Date(data.now).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} · Brasília</p>
        </section>
      </div>
    </>}
  </section>;
}
