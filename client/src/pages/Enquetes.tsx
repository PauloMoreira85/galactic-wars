import { useEffect, useState } from "react";
import { api } from "../api";
import "./comunidade.css";

type Poll = Awaited<ReturnType<typeof api.polls>>["polls"][number] & { description?: string | null };

export function Enquetes() {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    setErr(""); setLoading(true);
    try { setPolls((await api.polls()).polls); }
    catch { setErr("Não foi possível carregar as enquetes."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); api.me().then(v => setIsAdmin(!!v.admin)).catch(() => {}); }, []);

  async function vote(id: string, option: number) {
    if (busy) return;
    setBusy(true);
    try {
      await api.votePoll(id, option);
      setPending(false);
      await load();
    } finally { setBusy(false); }
  }

  const unanswered = polls.filter(p => p.myVote === null);
  const visible = pending ? unanswered : polls;
  return <div className="gw-community">
    {isAdmin && <AdminPollTools onChange={load}/>}
    {loading ? <p role="status">Carregando enquetes…</p> : err ?
      <p role="alert">{err} <button onClick={load}>Tentar novamente</button></p> : <>
      <header>
        <strong>Enquetes ativas</strong>
        <button aria-pressed={!pending} onClick={() => setPending(false)}>Todas · {polls.length}</button>
        <button aria-pressed={pending} onClick={() => setPending(true)}>Pendentes · {unanswered.length}</button>
      </header>
      {!visible.length && <p>{pending ? "Você já respondeu a todas as enquetes ativas." : "Nenhuma enquete ativa no momento."}</p>}
      {visible.map(p => <PollCard key={p.id} poll={p} busy={busy} onVote={vote}/>)}
    </>}
  </div>;
}

function PollCard({poll, busy, onVote}: {poll: Poll; busy: boolean; onVote: (id: string, option: number) => Promise<void>}) {
  const [choice, setChoice] = useState<number | null>(null);
  const [error, setError] = useState("");
  const voted = poll.myVote !== null;
  return <section className="community-poll">
    <strong>{poll.question}</strong>
    {poll.description && <p>{poll.description}</p>}
    {poll.options.map((opt,i) => {
      if (!voted) return <label key={i}>
        <input type="radio" name={poll.id} disabled={busy} checked={choice === i} onChange={() => setChoice(i)}/>{opt}
      </label>;
      const count = poll.counts[i] ?? 0;
      const pct = poll.total ? 100 * count / poll.total : 0;
      return <div className="poll-result" data-mine={poll.myVote === i} key={i}>
        <span>{opt} {poll.myVote === i && <b>· Seu voto</b>}</span>
        <span>{count} · {Math.round(pct)}%</span>
        <progress max={100} value={pct} aria-label={opt}/>
      </div>;
    })}
    {voted ? <small>{poll.total} {poll.total === 1 ? "voto" : "votos"} no total</small> :
      <div className="poll-confirm">
        <small>Depois de confirmar, você não poderá trocar seu voto.</small>
        <button className="community-primary" disabled={choice === null || busy} onClick={async () => {
          if (choice === null) return;
          setError("");
          try { await onVote(poll.id, choice); }
          catch (e: any) { setError(e.message || "Não foi possível registrar o voto."); }
        }}>Confirmar voto</button>
      </div>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

function AdminPollTools({ onChange }: { onChange: () => void }) {
  const [question, setQuestion] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const [bcast, setBcast] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setMsg(""); setBusy(true);
    try {
      const clean = opts.map((o) => o.trim()).filter(Boolean);
      if (question.trim().length < 3) throw new Error("Escreva a pergunta");
      if (clean.length < 2) throw new Error("Pelo menos 2 opções");
      await api.adminCreatePoll({ question: question.trim(), options: clean, notify: true });
      setQuestion(""); setOpts(["", ""]); setMsg("✅ Enquete criada e notícia enviada a todos!");
      onChange();
    } catch (e: any) { setMsg(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }
  async function broadcast() {
    setMsg(""); setBusy(true);
    try {
      if (bcast.trim().length < 1) throw new Error("Escreva o aviso");
      const r = await api.adminBroadcast(bcast.trim());
      setBcast(""); setMsg(`✅ Aviso enviado a ${r.sent} jogadores!`);
    } catch (e: any) { setMsg(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }

  return <details>
    <summary>Administração · Enquetes e avisos</summary>
    <div className="community-admin">
      <label>Pergunta<input maxLength={200} value={question} onChange={e => setQuestion(e.target.value)}/></label>
      {opts.map((o,i) => <div key={i}>
        <input maxLength={60} aria-label={"Opção " + (i+1)} placeholder={"Opção " + (i+1)} value={o}
          onChange={e => setOpts(s => s.map((x,j) => j === i ? e.target.value : x))}/>
        {opts.length > 2 && <button aria-label={"Remover opção " + (i+1)} onClick={() => setOpts(s => s.filter((_,j) => j !== i))}>×</button>}
      </div>)}
      <div>
        {opts.length < 10 && <button onClick={() => setOpts([...opts,""])}>Adicionar opção</button>}
        <button disabled={busy} onClick={create}>Criar e avisar todos</button>
      </div>
      <label>Aviso global sem enquete · {bcast.length}/2000
        <textarea maxLength={2000} rows={4} value={bcast} onChange={e => setBcast(e.target.value)}/>
      </label>
      <button disabled={busy || !bcast.trim()} onClick={broadcast}>Enviar aviso a todos</button>
      {msg && <p role="status">{msg}</p>}
    </div>
  </details>;
}
