import {useEffect, useState} from "react";
import {api,type MarketingReport,type MarketingRow} from "../api";
import "./marketing.css";

const names:Record<string,string>={comando:"Página de campanha",inicio:"Início",cadastro:"Cadastro",
  meta:"Meta",facebook:"Facebook",instagram:"Instagram",whatsapp:"WhatsApp",x:"X",outro:"Outro",direto:"Direto",
  paid_social:"pago",organic_social:"orgânico",referral:"indicação",geral:"Geral",beta2:"Beta 2",
  desafio:"Desafio",nostalgia:"Nostalgia",convite:"Convite"};
function label(channel:string){
  const [entry,source,medium,campaign,ad]=channel.split(":");
  return [names[source],medium!=="direto" && names[medium],campaign!=="geral" && names[campaign],
    ad!=="geral" && names[ad],names[entry]].filter(Boolean).join(" · ");
}
const money=(cents:number)=> (cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const cost=(cents:number|null,n:number)=>cents===null || n===0 ? "—" : money(cents/n);
const rate=(n:number,total:number)=> total ? (n/total).toLocaleString("pt-BR",{style:"percent",maximumFractionDigits:1}) : "—";

function LinkBuilder({data,refresh}:{data:MarketingReport;refresh:()=>void}){
  const [source,setSource]=useState("facebook");
  const [ad,setAd]=useState("desafio");
  const [feedback,show]=useState("");
  const medium=source==="whatsapp"?"referral":"paid_social";
  const query=new URLSearchParams({utm_source:source,utm_medium:medium,utm_campaign:"beta2",utm_content:ad});
  const url="https://galacticwar.com.br/comando/?"+query;
  const channel=["comando",source,medium,"beta2",ad].join(":");
  return <section className="mk-builder">
    <h2>Link de divulgação</h2>
    <div className="ra-actions">
      <select aria-label="Canal" value={source} onChange={e=>{
        const next=e.target.value;
        setSource(next);setAd(next==="whatsapp"?"convite":ad==="convite"?"desafio":ad);show("");
      }}>
        <option value="facebook">Facebook</option><option value="instagram">Instagram</option>
        <option value="meta">Meta · conjunto</option><option value="whatsapp">WhatsApp</option>
      </select>
      <select aria-label="Anúncio" value={ad} onChange={e=>{setAd(e.target.value);show("");}}>
        {source==="whatsapp"?<option value="convite">Convite</option>:<>
          <option value="desafio">Desafio</option><option value="nostalgia">Nostalgia</option>
        </>}
      </select>
      <input aria-label="Link de campanha" value={url} readOnly onFocus={e=>e.target.select()}/>
      <button className="ra-primary" onClick={async()=>{
        try{await navigator.clipboard.writeText(url);show("Link copiado.");}
        catch{show("Selecione o link e copie manualmente.");}
      }}>Copiar link</button>
    </div>
    <p>Use um link por anúncio no Beta 2. Escolha Meta se o mesmo anúncio rodar nas duas redes. <span role="status">{feedback}</span></p>
    {medium==="paid_social" && !data.rows.some(r=>r.channel===channel) &&
      <div className="ra-actions"><small>Já teve gasto com este link, mesmo sem visitas medidas?</small>
        <Spend key={channel} row={{channel,cents:null}} round={data.round} refresh={refresh}/>
      </div>}
  </section>;
}

function Spend({row,round,refresh}:{row:Pick<MarketingRow,"channel"|"cents">;round:string;refresh:()=>void}){
  const [editing,edit]=useState(false);
  const [value,change]=useState("");
  const [error,fail]=useState("");
  const [busy,save]=useState(false);
  if(!row.channel.includes(":paid_social:"))return <span>—</span>;
  if(!editing)return <button onClick={()=>{
    edit(true);fail("");change(row.cents===null?"":(row.cents/100).toFixed(2).replace(".",","));
  }}>{row.cents===null?"Informar gasto":money(row.cents)}</button>;
  return <form onSubmit={async e=>{
    e.preventDefault();
    if(busy)return;
    const raw=value.trim();
    if(raw && !/^\d{1,6}([,.]\d{1,2})?$/.test(raw))return fail("Use um valor como 25,50.");
    save(true);fail("");
    try{
      await api.marketingSpend({round,channel:row.channel,previous:row.cents,
        cents:raw?Math.round(Number(raw.replace(",","."))*100):null});
      refresh();
    }catch(e){fail(e instanceof Error?e.message:"Falha ao salvar.");}
    finally{save(false);}
  }}>
    <label>Gasto total em R$ <input autoFocus inputMode="decimal" placeholder="0,00" value={value}
      onChange={e=>change(e.target.value)}/></label>
    <button className="ra-primary" disabled={busy}>{!value.trim() && row.cents!==null?"Remover valor":"Salvar"}</button>
    <button disabled={busy} type="button" onClick={()=>edit(false)}>Cancelar</button>
    {error&&<small role="alert">{error}</small>}
  </form>;
}

function Results({data,refresh}:{data:MarketingReport;refresh:()=>void}){
  const [filter,choose]=useState("");
  const rows=data.rows.filter(r=>!filter || filter===r.channel);
  const sum=(pick:(r:MarketingRow)=>number,source=rows)=>source.reduce((n,r)=>n+pick(r),0);
  const visits=sum(r=>r.visits),starts=sum(r=>r.starts),planets=sum(r=>r.planets);
  const steps:[string,number][]=[["Visitas",visits],["Cliques em jogar",sum(r=>r.clicks)],
    ["Iniciaram cadastro",starts],["Chegaram à etapa 2",sum(r=>r.profiles)],["Fundaram planeta",planets],
    ["Jogaram após a abertura",sum(r=>r.players)]];
  const paid=rows.filter(r=>r.cents!==null);
  const spent=sum(r=>r.cents??0,paid);
  return <>
    <div className="ra-line">
      <h2>Inscrições do round</h2>
      <select aria-label="Filtrar origem" value={filter} onChange={e=>choose(e.target.value)}>
        <option value="">Todas as origens</option>
        {data.rows.map(r=><option key={r.channel} value={r.channel}>{label(r.channel)}</option>)}
      </select>
    </div>
    {data.rows.length===0 && <p role="status">Nenhuma visita medida neste round. Os primeiros dados aparecem quando alguém permite as estatísticas.</p>}
    <div className="mk-summary">
      <section>
        <h2>Da visita ao jogo</h2>
        {steps.map(([name,n])=><div className="mk-step" key={name}>
          <span>{name}</span><progress value={n} max={visits||1}/><b>{n}</b>
        </div>)}
        <p>Cadastros sem conclusão · {starts-planets}. Conversão de visita em planeta · {rate(planets,visits)}</p>
      </section>
      <section>
        <h2>Quem voltou a jogar</h2>
        {[1,3,7].map((day,i)=>{
          const n=sum(r=>r.returns[i].returned), total=sum(r=>r.returns[i].eligible);
          return <div className="mk-day" key={day}>
            <b>Dia {day}</b><span>{total?n+" de "+total:"Aguardando"}</span><b>{rate(n,total)}</b>
          </div>;
        })}
        <p>O relógio começa no primeiro acesso ao jogo a partir do tick 1. Cada taxa usa janelas completas de 24 a 48, 72 a 96 ou 168 a 192 horas.</p>
      </section>
    </div>
    <section>
      <h2>Resultado dos anúncios pagos</h2>
      <div className="mk-money">
        <div>Gasto informado<b>{paid.length?money(spent):"—"}</b></div>
        <div>Por planeta<b>{cost(spent,sum(r=>r.planets,paid))}</b></div>
        <div>Por jogador ativo no dia 1<b>{cost(spent,sum(r=>r.returns[0].returned,paid))}</b></div>
      </div>
      <p>Somente anúncios com gasto informado. O custo por ativo usa quem voltou entre 24 e 48 horas. Os custos são estimativas e podem mudar enquanto houver jogadores sem a janela completa.</p>
    </section>
    {rows.length>0 && <section className="mk-table">
      <h2>Origem dos jogadores</h2>
      <p>Informe o gasto acumulado em cada anúncio. Salvar substitui o valor anterior. Nenhuma cobrança é feita.</p>
      {rows.map(r=><article key={r.channel}>
        <div className="ra-line"><b>{label(r.channel)}</b><Spend row={r} round={data.round} refresh={refresh}/></div>
        <div className="mk-numbers">
          <span>Visitas <b>{r.visits}</b></span><span>Cliques <b>{r.clicks}</b></span>
          <span>Inícios <b>{r.starts}</b></span><span>Planetas <b>{r.planets}</b></span>
          <span>Ativos D1 <b>{r.returns[0].returned}</b></span>
          <span>R$ por planeta <b>{cost(r.cents,r.planets)}</b></span>
          <span>R$ por ativo <b>{cost(r.cents,r.returns[0].returned)}</b></span>
        </div>
      </article>)}
    </section>}
    <p>Primeira origem medida em cada navegador por 30 dias, com permissão. Acesso direto ao cadastro pode pular o clique. O servidor confirma o planeta. Quem troca de dispositivo ou recusa a medição pode ficar fora da amostra. Atualizado em {new Date(data.now).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} (Brasília).</p>
  </>;
}
export function MarketingAdmin(){
  const [version,reload]=useState(0);
  const [data,setData]=useState<MarketingReport>();
  const [error,fail]=useState("");
  const refresh=()=>reload(v=>v+1);
  useEffect(()=>{
    let active=true;
    setData(undefined);fail("");
    api.marketing().then(r=>{if(active)setData(r);}).catch(e=>{if(active)fail(e.message);});
    return ()=>{active=false;};
  },[version]);
  return <div className="mk-admin">
    <div className="ra-line"><h2>Marketing · Clássico</h2><button onClick={refresh}>Atualizar</button></div>
    {error?<p role="alert">{error}</p>:!data?<p role="status">Consultando…</p>:<>
      <LinkBuilder data={data} refresh={refresh}/><Results data={data} refresh={refresh}/>
    </>}
  </div>;
}
