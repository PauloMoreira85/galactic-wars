import { useEffect, useState } from "react";
import { api } from "../api";
import { MemberCrest } from "../components/MemberCrest";
import "./comunidade.css";

type Board = { key: string; name: string };
type Topic = Awaited<ReturnType<typeof api.forumTopic>>;
type Topics = Awaited<ReturnType<typeof api.forumTopics>>["topics"];
type Index = Awaited<ReturnType<typeof api.forum>>["forums"];

function when(s: string) {
  return new Date(s).toLocaleString("pt-BR", {dateStyle:"short", timeStyle:"short"});
}

function fold(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function Forum({board}: {board?: Board}) {
  return <ForumBrowser key={board?.key ?? "index"} board={board}/>;
}

function ForumBrowser({board}: {board?: Board}) {
  const [room, setRoom] = useState(board);
  const [id, setId] = useState("");
  const [index, setIndex] = useState<Index>([]);
  const [topics, setTopics] = useState<Topics>([]);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [query, setQuery] = useState("");
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setFailed(false); setError("");
      try {
        if (id) {
          const r = await api.forumTopic(id);
          if (active) setTopic(r);
        } else if (room) {
          const r = await api.forumTopics(room.key);
          if (active) setTopics(r.topics);
        } else {
          const r = await api.forum();
          if (active) setIndex(r.forums);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {active = false;};
  }, [room, id, attempt]);

  function openTopic(next: string) {
    setLoading(true); setTopic(null); setReply(""); setId(next);
  }
  function openRoom(next?: Board) {
    setLoading(true); setQuery(""); setWriting(false); setTitle(""); setBody("");
    setRoom(next);
  }
  async function send(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await fn(); }
    catch (e: any) { setError(e.message || "Não foi possível concluir a ação."); }
    finally { setBusy(false); }
  }

  const term = fold(query.trim());
  const filtered = topics.filter(t => fold(t.title + " " + t.author).includes(term));
  const rooms = index.filter(f => fold(f.name + " " + f.desc + " " + f.cat).includes(term));

  return <div className="gw-community">
    <header>
      {id ? <button disabled={busy} onClick={() => openTopic("")}>‹ {room?.name}</button> :
        room && !board && <button disabled={busy} onClick={() => openRoom()}>‹ Índice</button>}
      {!id && <>
        <strong>{room?.name ?? "Fóruns"}</strong>
        <input type="search" aria-label={room ? "Buscar tópicos" : "Buscar fóruns"} placeholder={room ? "Título ou autor" : "Buscar fóruns"} value={query} onChange={e => setQuery(e.target.value)}/>
        {room && <button className="community-primary" disabled={busy || loading || failed} aria-expanded={writing}
          onClick={() => {setWriting(!writing); setError("");}}>{writing ? "Fechar editor" : "Novo tópico"}</button>}
      </>}
    </header>
    {loading ? <p role="status">Carregando…</p> : failed ? <p role="alert">Não foi possível carregar o fórum. <button onClick={() => retry(attempt+1)}>Tentar novamente</button></p> :
      !room ? <>
        {!rooms.length && <p>Nenhum fórum encontrado.</p>}
        {[...new Set(rooms.map(f => f.cat))].map(cat => <section key={cat}>
          <header><strong>{cat}</strong></header>
          {rooms.filter(f => f.cat === cat).map(f =>
            <button className="forum-row" key={f.key} onClick={() => openRoom(f)}>
              <span><b>{f.name}</b><small>{f.desc}</small></span>
              <span>{f.topics} tópicos · {f.messages} mensagens</span>
              <small>{f.last ? <>{f.last.authorName}<MemberCrest rounds={f.last.memberRounds}/> · {when(f.last.at)}</> : "Sem mensagens"}</small>
            </button>)}
        </section>)}
      </> : !id ? <>
        {writing && <form onSubmit={e => {
          e.preventDefault();
          send(async () => {
            const created = await api.forumCreateTopic(room.key, title.trim(), body.trim());
            setWriting(false); setTitle(""); setBody(""); setQuery(""); openTopic(created.id);
          });
        }}>
          <label>Título<input value={title} disabled={busy} onChange={e => setTitle(e.target.value)}/></label>
          <label>Mensagem<textarea rows={4} value={body} disabled={busy} onChange={e => setBody(e.target.value)}/></label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy || title.trim().length < 2 || !body.trim()}>Publicar tópico</button>
        </form>}
        <section>
          {!filtered.length && <p>{term ? "Nenhum tópico encontrado." : "Ainda não há tópicos neste fórum."}</p>}
          {filtered.map(t => <button disabled={busy} className="forum-row" key={t.id} onClick={() => openTopic(t.id)}>
            <span><b>{t.title}</b><small>{t.author}<MemberCrest rounds={t.memberRounds}/></small></span>
            <span>{t.replies} {t.replies === 1 ? "resposta" : "respostas"}</span>
            <small>Atividade · {when(t.bumpedAt)}</small>
          </button>)}
        </section>
      </> : topic && <>
        <section>
          <header><strong>{topic.title}</strong>
            {topic.canDelete && <button className="community-danger" disabled={busy} onClick={() => {
              if (window.confirm("Apagar este tópico e todas as mensagens? Essa ação é permanente.")) {
                send(async () => {await api.forumDeleteTopic(id); openTopic("");});
              }
            }}>Apagar tópico</button>}
          </header>
          {topic.posts.map((p,i) => <article key={i}>
            <div><b>{p.author}<MemberCrest rounds={p.memberRounds}/></b><small>{when(p.at)}</small></div>
            <p>{p.body}</p>
          </article>)}
        </section>
        <form onSubmit={e => {
          e.preventDefault();
          send(async () => {
            await api.forumReply(id, reply.trim());
            setReply("");
            try { setTopic(await api.forumTopic(id)); }
            catch { setFailed(true); }
          });
        }}>
          <label>Sua resposta<textarea rows={3} value={reply} disabled={busy} onChange={e => setReply(e.target.value)}/></label>
          {error && <p role="alert">{error}</p>}
          <button className="community-primary" disabled={busy || !reply.trim()}>Responder</button>
        </form>
      </>}
  </div>;
}
