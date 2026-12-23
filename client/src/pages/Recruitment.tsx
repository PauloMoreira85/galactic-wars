import {useState} from "react";
import {api,type AllianceView} from "../api";

type Props={alliance:AllianceView;update:(view:AllianceView)=>void};
const normalize=(s:string)=>s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"");

export function AllianceOpenings({alliance:a,update}:Props){
  const [query,setQuery]=useState("");
  const [selected,select]=useState("");
  const [message,write]=useState("");
  const [sending,setSending]=useState(false);
  const [error,fail]=useState("");
  const openings=a.openings??[];
  const search=normalize(query.trim());
  const matches=openings.filter(o=>normalize("["+o.tag+"] "+o.name).includes(search));
  function choose(id:string){
    select(id);write("");fail("");
  }
  async function send(tag:string,id:string){
    if(sending) return;
    fail("");setSending(true);
    try{
      update(await api.allianceRequest(tag,id,message.trim()));
      choose("");
    }catch(e){fail(e instanceof Error?e.message:"Falha ao enviar o pedido.");}
    finally{setSending(false);}
  }
  return <section className="round-social openings" aria-label="Alianças com vagas">
    <header>
      <h2>Alianças com vagas</h2>
      {openings.length>0 && <input type="search" aria-label="Buscar aliança" placeholder="Nome ou tag"
        value={query} disabled={sending} onChange={e=>setQuery(e.target.value)}/>}
    </header>
    {!openings.length ? <p>Nenhuma aliança com vagas no momento. Você pode criar a sua abaixo.</p> :
      !matches.length ? <p>Nenhuma aliança encontrada. Confira o nome ou a tag.</p> :
      <p>Escolha uma aliança para se apresentar ao líder e ao Alto Comando.</p>}
    {selected && !openings.some(o=>o.id===selected) && <p role="alert">A aliança escolhida saiu da lista de vagas.</p>}
    {matches.map(o=>{
      const pending=a.myRequests?.some(r=>r.allianceId===o.id);
      const active=!pending && selected===o.id;
      return <div className="social-row" key={o.id}>
        <div><strong>[{o.tag}] {o.name}</strong>{o.message && <p>{o.message}</p>}</div>
        <small>{o.vacancies} {o.vacancies===1?"vaga":"vagas"}</small>
        <button disabled={sending||pending} aria-expanded={active} onClick={()=>choose(active?"":o.id)}>
          {pending?"Pedido enviado":active?"Fechar":"Pedir entrada"}</button>
        {active && <form className="application" onSubmit={e=>{e.preventDefault();void send(o.tag,o.id);}}>
          <label>Apresentação para [{o.tag}] <small>· opcional</small>
            <textarea autoFocus maxLength={300} rows={3} value={message} disabled={sending}
              placeholder="Conte como você joga e por que quer entrar na aliança." onChange={e=>write(e.target.value)}/>
          </label>
          {error && <p role="alert">{error}</p>}
          <footer><small>{message.length}/300</small>
            <button className="path-primary" disabled={sending}>{sending?"Enviando…":"Enviar pedido"}</button>
          </footer>
        </form>}
      </div>;
    })}
  </section>;
}

export function Recruitment({alliance:a,update}:Props){
  const [draft,edit]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState("");
  async function save(fn:()=>Promise<AllianceView>){
    if(busy) return;
    fail("");setBusy(true);
    try{update(await fn());edit(null);}
    catch(e){fail(e instanceof Error?e.message:"Falha ao atualizar o recrutamento.");}
    finally{setBusy(false);}
  }
  const warning=error && <p role="alert">{error}</p>;
  if(!a.canInvite || !a.id) return null;
  const published=a.recruitment!=null;
  const text=draft??a.recruitment??"";
  const vacancies=(a.maxMembers??0)-(a.members?.length??0);
  return <section className="round-social recruit-form">
    <h3>Recrutamento · {published?(vacancies>0?"Anúncio publicado":"Anúncio pausado por lotação"):"Sem anúncio"}</h3>
    <p>A aliança aparece na lista enquanto houver vagas. O anúncio é opcional e ajuda os candidatos a conhecer o grupo.</p>
    <label>Convite público <small>· {text.length}/140</small>
      <textarea maxLength={140} placeholder="Conte como a aliança joga e quem vocês procuram." value={text} onChange={e=>edit(e.target.value)}/>
    </label>
    {warning}
    <button disabled={busy||(published && text.trim()===a.recruitment)} className="path-primary"
      onClick={()=>save(()=>api.recruit(a.id!,text.trim()))}>{published?"Salvar anúncio":"Anunciar vagas"}</button>
    {published && <button disabled={busy} onClick={()=>save(()=>api.recruit(a.id!,null))}>Retirar anúncio</button>}
  </section>;
}
