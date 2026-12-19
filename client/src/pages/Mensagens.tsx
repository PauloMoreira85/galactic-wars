import { useEffect, useRef, useState } from "react";
import { OfficeTag, useSystemOffices } from "./Communication";
import { api, REFRESH_MS } from "../api";
import { CoordLink } from "../components/CoordLink";
import { useEnterToSend } from "../hooks/useEnterToSend";
import { Guide, type GuideActions } from "./MissionGuide";

function hhmm(s: string) { return new Date(s).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); }
function when(s: string) { return new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }); }

type Convs = Awaited<ReturnType<typeof api.pmConversations>>["conversations"];
type Msgs = Awaited<ReturnType<typeof api.pmConversation>>["messages"];

// Mensagens privadas em modo CHAT (conversas por jogador, estilo WhatsApp).
export function Mensagens({ initialTo, botDefense=false, guide }: { initialTo?: string; botDefense?:boolean; guide?: GuideActions }) {
  const [sent,setSent] = useState(false);
  const [convs, setConvs] = useState<Convs>([]);
  const offices=useSystemOffices();
  const [openId,setOpenId]=useState<string|null>(null);
  const [newMode,setNewMode]=useState(!!initialTo);
  const [newTo,setNewTo]=useState(initialTo || "");
  const [search,setSearch]=useState("");
  const [unread,setUnread]=useState(false);
  const [failed,setFailed]=useState(false);
  const [refresh,reload]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [enterToSend,setEnterToSend]=useEnterToSend();
  const selected=convs.find(c=>c.otherId===openId);
  const support=botDefense && initialTo && (newMode ? newTo.trim() : selected?.coords)===initialTo;
  const draftKey=openId ?? "new";
  const text=drafts[draftKey] ?? "";
  const setText=(value:string)=>setDrafts(prev=>({...prev,[draftKey]:value}));
  const count=convs.filter(c=>c.unread>0).length;
  const visible=convs.filter(c=>(!unread || c.unread>0) &&
    (c.name+" "+(c.coords??"")).toLowerCase().includes(search.trim().toLowerCase()));
  useEffect(()=>{
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    async function load(){
      try {
        const result=await api.pmConversations();
        if(active){setConvs(result.conversations);setFailed(false);}
      } catch { if(active) setFailed(true); }
      if(active) timer=setTimeout(load,REFRESH_MS);
    }
    load();
    return ()=>{active=false;clearTimeout(timer);};
  },[refresh,openId]);
  useEffect(()=>{
    if(initialTo){setNewTo(initialTo);setNewMode(true);setOpenId(null);setDrafts(prev=>({...prev,new:""}));}
  },[initialTo]);

  function choose(id:string|null,compose=false){
    setOpenId(id);setNewMode(compose);setError("");
  }
  async function send(){
    const to=newMode ? newTo.trim() : openId && "uid:"+openId;
    if(busy || !text.trim() || !to) return;
    setBusy(true);setError("");
    try {
      await api.pmSend(to,"",text.trim(),false);
      setText("");setSent(true);
      if(newMode){
        try {
          const {conversations}=await api.pmConversations();
          setConvs(conversations);
          const c=conversations.find(c=>c.coords===to || c.name.toLowerCase()===to.toLowerCase());
          choose(c?.otherId??null);
        } catch { choose(null); }
        setNewTo("");
      }
      reload(n=>n+1);
    } catch(e:any){setError(e.message || "Falha ao enviar.");}
    finally {setBusy(false);}
  }
  return <div className="panel pm-hub" data-open={!!openId || newMode}>
      {guide && <Guide {...guide} title="Mande uma mensagem" hint={sent ?
        "Mensagem enviada. Volte às missões para conferir seu progresso." :
        newMode && !newTo.trim() ? "Informe o nome do comandante ou as coordenadas do planeta de destino." :
        (openId || newMode) && text.trim() ? "Confira o destinatário e o texto. Clique em Enviar quando quiser." :
        openId || newMode ? "Escreva a mensagem. Se Enviar com Enter estiver ativo, use Shift + Enter para pular uma linha." :
        "Escolha Nova conversa ou abra uma conversa existente. A missão exige enviar uma mensagem privada."}/>}

    <div className="pm-grid">
      <aside className="pm-list">
        <button className="pm-primary" data-guide-focus="Localizar nova conversa" data-guide-action={!!guide && !sent && !openId && !newMode}
          disabled={busy} onClick={()=>choose(null,true)}>+ Nova conversa</button>
        <input type="search" aria-label="Filtrar conversas" placeholder="Nome ou coordenada" value={search} onChange={e=>setSearch(e.target.value)}/>
        <button aria-pressed={unread} onClick={()=>setUnread(!unread)}>Não lidas · {count}</button>
        {failed && <button onClick={()=>reload(n=>n+1)}>Falha ao atualizar. Tentar novamente</button>}
        <div className="conversations">
          {!visible.length && !failed && <span>Nenhuma conversa {search || unread ? "encontrada." : "ainda."}</span>}
          {visible.map(c=><button key={c.otherId} disabled={busy} aria-pressed={openId===c.otherId} onClick={()=>choose(c.otherId)}>
            <strong>{c.coords && <OfficeTag office={offices.get(c.name)}/>}{c.name}</strong>
            <time title={when(c.lastAt)}>{hhmm(c.lastAt)}</time>
            <span>{c.lastMine && "Você · "}{c.last}</span>
            {!!c.unread && <b aria-label={c.unread+" não lidas"}>{c.unread}</b>}
          </button>)}
        </div>
      </aside>
      <section className="pm-thread">
        <button className="pm-back" disabled={busy} onClick={()=>choose(null)}>← Conversas</button>
        {newMode ? <label>Destinatário
          <input aria-label="Destinatário" placeholder="Comandante ou coordenada (2:1:3)" disabled={busy}
            data-guide-focus="Localizar destinatário" data-guide-action={!!guide && !sent && !newTo.trim()} value={newTo} onChange={e=>setNewTo(e.target.value)}/>
        </label> : openId ? <>
          <header>{selected?.coords && <OfficeTag office={offices.get(selected.name)}/>}
            <strong>{selected?.name ?? "Conversa"}</strong> {selected?.coords && <CoordLink c={selected.coords}/>}
          </header>
          <History key={openId} id={openId} refresh={refresh}/>
        </> : <p role="status">{sent ? "Mensagem enviada." : "Abra uma conversa ou escreva para outro comandante."}</p>}
        {(newMode || openId) && <>
          {support && <label className="pm-defense">Reforço para o seu planeta
            <select disabled={busy} value="" onChange={e=>setText(e.target.value)}>
              <option value="" disabled>Escolha o tipo de defesa</option>
              <option value="Preciso de reforço.">Defesa geral</option>
              {["caça","corveta","fragata","destroyer","cruzador","nave-mãe"].map(type=>
                <option key={type} value={"Preciso de defesa anti-"+type+"."}>Contra {type}</option>)}
            </select>
            <small>O bot verifica o radar, as naves disponíveis e o tempo de chegada. Confira o pedido e toque em Enviar.</small>
          </label>}
          <div className="pm-compose">
            <textarea aria-label="Mensagem privada" value={text} rows={2} maxLength={1000} placeholder="Mensagem…"
              data-guide-focus="Localizar mensagem" data-guide-action={!!guide && !sent && !text.trim() && (!newMode || !!newTo.trim())}
              disabled={busy || (newMode && !newTo.trim())} onChange={e=>setText(e.target.value)}
              onKeyDown={e=>{if(e.key==="Enter" && enterToSend && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();send();}}}/>
            <button className="pm-primary" data-guide-focus="Localizar envio" data-guide-action={!!guide && !sent && !!text.trim() && (!newMode || !!newTo.trim())}
              disabled={busy || !text.trim() || (newMode && !newTo.trim())} onClick={send}>{busy?"Enviando…":"Enviar"}</button>
          </div>
          <label><input type="checkbox" checked={enterToSend} onChange={e=>setEnterToSend(e.target.checked)}/> Enviar com Enter</label>
        </>}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  </div>;
}

function History({id,refresh}:{id:string;refresh:number}){
  const [msgs,setMsgs]=useState<Msgs>();
  const [failed,setFailed]=useState(false);
  const box=useRef<HTMLDivElement>(null);
  const bottom=useRef(true);
  useEffect(()=>{
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    bottom.current=true;
    async function load(){
      try{
        const result=await api.pmConversation(id);
        if(active){setMsgs(result.messages);setFailed(false);}
      }catch{if(active)setFailed(true);}
      if(active) timer=setTimeout(load,REFRESH_MS);
    }
    load();
    return ()=>{active=false;clearTimeout(timer);};
  },[id,refresh]);
  useEffect(()=>{if(box.current && bottom.current) box.current.scrollTop=box.current.scrollHeight;},[msgs]);
  return <div className="pm-history" ref={box} onScroll={e=>{
    const el=e.currentTarget;bottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<40;
  }}>
    {failed && <p role="alert">Falha ao atualizar a conversa.</p>}
    {!failed && !msgs?.length && <p>{msgs?"Nenhuma mensagem ainda.":"Carregando…"}</p>}
    {msgs?.map(m=><div key={m.id} data-mine={m.mine}>
      {m.subject && m.subject!=="(sem assunto)" && <strong>{m.subject}</strong>}
      {m.body}<time title={when(m.at)}>{hhmm(m.at)}</time>
    </div>)}
  </div>;
}
