import {useState} from "react";
import {api,type AllianceView} from "../api";

export function Recruitment({alliance:a,update}:{alliance:AllianceView;update:(view:AllianceView)=>void}){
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
  if(!a.inAlliance){
    if(!a.openings?.length) return warning || null;
    return <section className="round-social openings" aria-label="Alianças com vagas">
      <h2>Alianças com vagas</h2>
      <p>Peça para entrar e aguarde a decisão do líder ou do Alto Comando.</p>
      {warning}
      {a.openings.map(o=>{
        const pending=a.myRequests?.some(r=>r.allianceId===o.id);
        return <div className="social-row" key={o.id}>
          <div><strong>[{o.tag}] {o.name}</strong>{o.message && <p>{o.message}</p>}</div>
          <small>{o.vacancies} {o.vacancies===1?"vaga":"vagas"}</small>
          <button disabled={busy||pending} onClick={()=>save(()=>api.allianceRequest(o.tag,o.id))}>
            {pending?"Pedido enviado":"Pedir entrada"}</button>
        </div>;
      })}
    </section>;
  }
  if(!a.canInvite || !a.id) return null;
  const published=a.recruitment!=null;
  const text=draft??a.recruitment??"";
  const vacancies=(a.maxMembers??0)-(a.members?.length??0);
  return <section className="round-social recruit-form">
    <h3>Recrutamento · {published?(vacancies>0?"Anúncio publicado":"Anúncio pausado por lotação"):"Sem anúncio"}</h3>
    <p>O anúncio aparece para quem está sem aliança enquanto houver vagas. Os pedidos por tag continuam disponíveis.</p>
    <label>Convite público <small>· {text.length}/140</small>
      <textarea maxLength={140} placeholder="Conte como a aliança joga e quem vocês procuram." value={text} onChange={e=>edit(e.target.value)}/>
    </label>
    {warning}
    <button disabled={busy||(published && text.trim()===a.recruitment)} className="path-primary"
      onClick={()=>save(()=>api.recruit(a.id!,text.trim()))}>{published?"Salvar anúncio":"Anunciar vagas"}</button>
    {published && <button disabled={busy} onClick={()=>save(()=>api.recruit(a.id!,null))}>Retirar anúncio</button>}
  </section>;
}
