import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useEnterToSend } from "../hooks/useEnterToSend";
import "./chat.css";
import { OfficeTag, useSystemOffices } from "./Communication";

type Msg = { id: string; author: string; body: string; at: string };
function hhmm(s: string) { return new Date(s).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); }
function nickColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 70%, 65%)`;
}

export const chatRooms = [
  { key: "universo", section:"chat", label: "Universo" },
  { key: "galaxia", section:"chatGalaxia", label: "Sistema" },
  { key: "alianca", section:"chatAlianca", label: "Aliança" },
  { key: "ataque", section:"chatAtaque", label: "Ataque" },
] as const;
type ChatRoom = typeof chatRooms[number];

// Renderiza o corpo da mensagem destacando menções (@Nome). Se um @ bate com
// o MEU nome, fica em laranja forte (fui citado).
function renderBody(body: string, myName: string, onMention: (name: string) => void) {
  // Divide mantendo os tokens @palavra (nome pode ter letras, números, _ e -).
  const parts = body.split(/(@[\wÀ-ÿ._-]+)/g);
  return parts.map((p, i) => {
    if (p.startsWith("@")) {
      const name = p.slice(1);
      const isMe = myName && name.toLowerCase() === myName.toLowerCase();
      return (
        <span key={i} onClick={() => onMention(name)} title={`responder ${name}`}
          style={{ color: isMe ? "#ffb020" : "#5fd0ff", fontWeight: 700, cursor: "pointer", background: isMe ? "rgba(255,176,32,0.15)" : "transparent", borderRadius: 4, padding: isMe ? "0 3px" : 0 }}>
          {p}
        </span>
      );
    }
    return <span key={i}>{p}</span>;
  });
}

export function Chat({ myName, active, rooms, onOpen }: {
  myName:string; active:ChatRoom; rooms:ChatRoom[]; onOpen:(section: ChatRoom["section"])=>void;
}) {
  const offices = useSystemOffices();
  const [drafts,setDrafts] = useState<Record<string,string>>({});
  const room = active.key;
  function setText(value: string | ((text:string)=>string)) {
    setDrafts(old=>({...old,[room]:typeof value==="string" ? value : value(old[room]??"")}));
  }
  return <Room key={room} room={room} myName={myName} offices={offices}
    text={drafts[room]??""} setText={setText} rooms={rooms} onOpen={onOpen}/>;
}

function Room({room,myName,offices,text,setText,rooms,onOpen}:{
  room:string; myName:string; offices:ReturnType<typeof useSystemOffices>;
  text:string; setText:(value:string | ((text:string)=>string))=>void;
  rooms:ChatRoom[]; onOpen:(section:ChatRoom["section"])=>void;
}) {
  const [sending,setSending] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const atBottom = useRef(true);
  const [enterToSend, setEnterToSend] = useEnterToSend();
  const [loadingOld, setLoadingOld] = useState(false);
  const noMoreOld = useRef(false);
  const revision = useRef(0);

  async function load() {
    const current=++revision.current;
    try {
      const r = await api.chat(room);
      if(current!==revision.current) return;
      // Só substitui se chegou msg nova (evita apagar o histórico que o usuário já rolou).
      setMsgs((prev) => {
        const last = r.messages[r.messages.length - 1]?.id;
        const prevLast = prev[prev.length - 1]?.id;
        if (prevLast && last === prevLast) return prev;
        const overlap=prev.findIndex(m=>m.id===r.messages[0]?.id);
        if (overlap>0) return [...prev.slice(0,overlap),...r.messages];
        return r.messages;
      });
      setLabel(room === "galaxia" ? r.label.replace(/^Galáxia/, "Sistema") : r.label); setError("");
    }
    catch (e: any) { if(current===revision.current){setMsgs([]); setError(e.message ?? "Falha");} }
  }
  useEffect(() => {
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    async function poll(){
      await load();
      if(active) timer=setTimeout(poll,3000);
    }
    poll();
    return ()=>{active=false;revision.current++;clearTimeout(timer);};
  }, [room]);
  useEffect(() => { const el = boxRef.current; if (el && atBottom.current) el.scrollTop = el.scrollHeight; }, [msgs]);

  // Rolar pra trás: carrega mensagens antigas quando chega perto do topo.
  async function loadOlder() {
    if (loadingOld || noMoreOld.current || msgs.length === 0) return;
    setLoadingOld(true);
    const el = boxRef.current;
    const prevHeight = el?.scrollHeight ?? 0;
    try {
      const r = await api.chatOlder(room, msgs[0].id);
      if (r.messages.length === 0) { noMoreOld.current = true; }
      else {
        setMsgs((prev) => [...r.messages, ...prev]);
        // Mantém a posição de leitura (não "pula" ao inserir no topo).
        requestAnimationFrame(() => { const e2 = boxRef.current; if (e2) e2.scrollTop = e2.scrollHeight - prevHeight; });
      }
    } catch { /* ignora */ }
    finally { setLoadingOld(false); }
  }
  // Ao abrir o chat, marca como lido (zera o alerta laranja do menu).
  useEffect(() => { api.chatSeen?.().catch(() => {}); }, [msgs]);

  async function send() {
    if (sending || !text.trim()) return;
    setSending(true);
    setError("");
    try {
      const r = await api.chatSend(room, text);
      revision.current++;
      const ids=new Set(r.messages.map(m=>m.id));
      setMsgs(prev=>[...prev.filter(m=>!ids.has(m.id)),...r.messages]);
      setText(current=>current===text ? "" : current); atBottom.current = true;
    }
    catch (e: any) { setError(e.message ?? "Falha"); }
    finally { setSending(false); }
  }

  // Inserir "@Nome " no input e focar (usado por "responder" e por clicar numa menção).
  function mention(name: string) {
    setText((t) => {
      const sep = t && !t.endsWith(" ") ? " " : "";
      return `${t}${sep}@${name} `;
    });
    inputRef.current?.focus();
  }
  // Quote: cita a frase e já menciona o autor.
  function quote(m: Msg) {
    const trecho = m.body.length > 60 ? m.body.slice(0, 60) + "…" : m.body;
    setText(`@${m.author} "${trecho}" `);
    inputRef.current?.focus();
    atBottom.current = true;
  }

  return (
    <div className="panel room-chat">
      <div className="room-heading">
        <div className="auth-tabs" role="group" aria-label="Salas de chat">
          {rooms.map((r) => (
            <button key={r.key} aria-pressed={room===r.key} className={room === r.key ? "active" : ""} onClick={() => onOpen(r.section)}>{r.label}</button>
          ))}
        </div>
        {room!=="universo" && label && <small>{label}</small>}
      </div>
      <details className="chat-guide"><summary>{room==="ataque"?"Comandos":"Ajuda"}</summary>
      {room === "ataque" ? (
        <div className="cost" style={{ marginBottom: 8, fontSize: 12 }}>
          ⚡ Sala de ataque. Comandos: <b>!pego 4:2:3</b> (pega o alvo) · <b>!largo</b> · <b>!alvos</b> (lista) · <b>!alvo 4:2:3 nota</b> · <b>!libera</b> / <b>!trava</b> (comando) · <b>!abre 4:2:3</b> · <b>!ajuda</b>.
        </div>
      ) : (
        <div className="cost" style={{ marginBottom: 8, fontSize: 12 }}>
          Clique em <b>↩</b> pra responder alguém, ou digite <b>@</b> pra mencionar um planeta (fica laranja pra quem for citado).
        </div>
      )}
      </details>
      <div className="chat-log" aria-label={label || "Mensagens"}
        ref={boxRef}
        onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; if (el.scrollTop < 60) loadOlder(); }}
      >
        {!error && msgs.length > 0 && (
          <div className="roid-count" style={{ textAlign: "center", padding: "2px 0 6px", opacity: 0.6 }}>
            {loadingOld ? "carregando mensagens antigas…" : noMoreOld.current ? "— início do histórico —" : "↑ role pra cima pra ver mensagens antigas"}
          </div>
        )}
        {error ? <div className="roid-count">{error}</div>
          : msgs.length === 0 ? <div className="roid-count">Sem mensagens nesta sala ainda. 👋</div>
          : msgs.map((m) => {
            const mine = !!myName && m.author.toLowerCase() === myName.toLowerCase();
            const citedMe = !mine && !!myName && m.body.split(/[^@\wÀ-ÿ._-]+/).some(p=>p.toLowerCase()==="@"+myName.toLowerCase());
            return (
              <div key={m.id} className="chat-line" data-mine={mine} data-cited={citedMe}>
                <div className="chat-body">
                  {!mine && (
                    <span onClick={() => mention(m.author)} title={`mencionar ${m.author}`}
                      className="chat-author" data-office={offices.get(m.author)} style={{ color: offices.has(m.author) ? undefined : nickColor(m.author) }}>
                      <OfficeTag office={offices.get(m.author)}/>
                      {m.author}
                    </span>
                  )}
                  <span style={{ color: "var(--deck-ink)", whiteSpace:"pre-wrap" }}>{renderBody(m.body, myName, mention)}</span>
                </div>
                <div className="chat-meta">
                  <span className="roid-count" style={{ fontSize: 10 }}>{hhmm(m.at)}</span>
                  {!mine && <button title={`responder ${m.author}`} onClick={() => quote(m)}
                    style={{ background: "none", border: "none", color: "var(--muted)", cursor: "pointer", padding: 0, margin: 0, fontSize: 12 }}>↩ responder</button>}
                </div>
              </div>
            );
          })}
      </div>
      <div className="chat-compose">
        <textarea ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} rows={1}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && enterToSend) { e.preventDefault(); send(); } }}
          aria-label="Mensagem" placeholder={error ? "Sala indisponível" : "Mensagem…"}
          maxLength={400} disabled={sending || !!error}
          />
        <button onClick={send} disabled={sending || !!error || !text.trim()}>Enviar</button>
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: 12, color: "var(--muted)", cursor: "pointer", userSelect: "none" }}>
        <input type="checkbox" checked={enterToSend} onChange={(e) => setEnterToSend(e.target.checked)} style={{ margin: 0, width: "auto" }} />
        Enviar com Enter
        <span> · Shift + Enter quebra a linha</span>
      </label>
    </div>
  );
}
