import { useEffect, useRef, useState } from "react";
import {api,type MentorCommand,type MentoringView,type MentorFocus} from "../api";

const focuses={geral:"Primeiros passos",economia:"Economia e tecnologias",frotas:"Frotas e defesa",aliancas:"Alianças e diplomacia"};

export function Mentoring({jump,requests,onMessage}:{jump:number;requests:number;onMessage:(coord:string)=>void}){
  const panel=useRef<HTMLDetailsElement>(null);
  const [open,setOpen]=useState(false);
  const [data,show]=useState<MentoringView>();
  const [error,fail]=useState("");
  const [busy,setBusy]=useState(false);
  const [reload,refresh]=useState(0);
  const [focus,choose]=useState<MentorFocus>("geral");
  const [filter,filterBy]=useState("");
  useEffect(()=>{
    if(!jump) return;
    setOpen(true);
    const id=requestAnimationFrame(()=>panel.current?.scrollIntoView({block:"start"}));
    return ()=>cancelAnimationFrame(id);
  },[jump]);
  useEffect(()=>{
    if(!open || busy) return;
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    const load=async()=>{
      try {
        const result=await api.mentoring();
        if(active) show(result);
      }catch{if(active) fail("Não foi possível atualizar os vínculos.");}
      if(active) timer=setTimeout(load,30000);
    };
    void load();
    return ()=>{active=false;clearTimeout(timer);};
  },[open,reload,busy,requests]);
  async function send(cmd:MentorCommand){
    if(busy) return;
    fail("");setBusy(true);
    try{show(await api.mentoring(cmd));}
    catch(e){ fail(e instanceof Error?e.message:"Falha ao atualizar o pedido."); }
    finally{setBusy(false);}
  }
  const list=data?.mentors.filter(m=>!filter||m.focus===filter)??[];
  const options=Object.entries(focuses).map(([key,name])=><option value={key} key={key}>{name}</option>);
  const pending=data?data.links.filter(l=>l.teaching&&!l.accepted).length:requests;
  return <details ref={panel} className="round-social mentoring" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Apadrinhamento {pending>0 && <b>· Pedidos ({pending})</b>}</summary>
    {open && <div>
      <p>Um comandante voluntário ajuda você pelo correio do jogo. O vínculo dura até o fim do round e qualquer um pode encerrá-lo. Cada jogador pode ter um padrinho.</p>
      {error && <div role="alert">{error} <button onClick={()=>{fail("");refresh(r=>r+1);}}>Atualizar</button></div>}
      {!error && !data && <p role="status">Consultando padrinhos…</p>}
      {data && <>
        {data.onVacation && <p>Saia das férias para iniciar um vínculo.</p>}
        {data.offer && <div className="social-row">
          <div><strong>Você é voluntário · {focuses[data.offer.focus]}</strong>
            <p>{data.offer.open?"Aceitando pedidos":"Novos pedidos pausados"} · {data.links.length}/{data.capacity} vagas ocupadas, incluindo pedidos pendentes.</p></div>
          <button disabled={busy||(!data.offer.open&&data.onVacation)}
            onClick={()=>send(data.offer?.open?{action:"pause"}:{action:"offer",focus:data.offer!.focus})}>
            {data.offer.open?(data.links.length?"Pausar novos pedidos":"Sair da lista"):"Reabrir vagas"}
          </button>
        </div>}
        {data.links.map(l=><div className="social-row" key={l.id}>
          <div><small>{l.accepted?(l.teaching?"Afilhado":"Seu padrinho"):(l.teaching?"Pedido recebido":"Aguardando aceite")}</small>
            <strong>{l.commander} · {l.planet}</strong>
            {l.restricted && <p>Interação indisponível entre essas contas.</p>}</div>
          {l.accepted && l.coords && <button disabled={busy} className="path-primary" onClick={()=>onMessage(l.coords!)}>Escrever mensagem</button>}
          {!l.restricted && l.teaching && !l.accepted && <button disabled={busy||data.onVacation} className="path-primary" onClick={()=>send({action:"accept",id:l.id})}>Aceitar</button>}
          <button disabled={busy} onClick={()=>{
            if(!l.accepted||window.confirm("Encerrar o apadrinhamento com "+l.commander+"?")) void send({action:"end",id:l.id});
          }}>{l.accepted?"Encerrar vínculo":l.teaching?"Recusar":"Cancelar pedido"}</button>
        </div>)}
        {!data.offer && !data.links.length && !data.onVacation && <>
          <div className="social-row"><strong>Encontre um padrinho</strong>
            <select aria-label="Filtrar por especialidade" value={filter} onChange={e=>filterBy(e.target.value)}>
              <option value="">Todos os assuntos</option>{options}
            </select></div>
          {list.length===0 && <p>Nenhum voluntário disponível para esta seleção.</p>}
          <div className="mentor-list">{list.map(m=><div key={m.id} className="social-row">
            <div><strong>{m.commander}</strong><small>{focuses[m.focus]}</small></div>
            <button disabled={busy} onClick={()=>send({action:"ask",mentorId:m.id})}>Pedir orientação</button>
          </div>)}</div>
          <details className="social-offer"><summary>Já conhece o jogo? Seja padrinho</summary>
            <p>Seu nome de comandante e o assunto escolhido ficam visíveis na lista. Você pode orientar até {data.capacity} jogadores por vez.</p>
            <label>Posso ajudar com <select value={focus} onChange={e=>choose(e.target.value as MentorFocus)}>{options}</select></label>
            <button disabled={busy} onClick={()=>send({action:"offer",focus})}>Entrar na lista</button>
          </details>
        </>}
      </>}
    </div>}
  </details>;
}
