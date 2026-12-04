// Tela de Enquetes: lista as enquetes ativas, mostra o resultado (barras) e deixa votar
// uma vez. O admin tem, no topo, um bloco pra CRIAR enquete e pra mandar aviso global.
import { useEffect, useState } from "react";
import { api } from "../api";

type Poll = { id: string; question: string; options: string[]; counts: number[]; total: number; myVote: number | null };

export function Enquetes() {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    try { setPolls((await api.polls()).polls); } catch (e: any) { setErr(e.message ?? "Falha"); }
    setLoading(false);
  }
  useEffect(() => { load(); api.me().then((v) => setIsAdmin(!!v.admin)).catch(() => {}); }, []);

  async function vote(pollId: string, option: number) {
    setErr("");
    try { await api.votePoll(pollId, option); await load(); }
    catch (e: any) { setErr(e.message ?? "Falha ao votar"); }
  }

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>🗳️ Enquetes</h2>
      {isAdmin && <AdminPollTools onChange={load} />}
      {err && <div className="cost" style={{ color: "var(--danger)" }}>{err}</div>}
      {loading ? <div className="roid-count">Carregando…</div>
        : polls.length === 0 ? <div className="panel"><div className="roid-count">Nenhuma enquete ativa no momento.</div></div>
        : polls.map((p) => <PollCard key={p.id} poll={p} onVote={vote} />)}
    </div>
  );
}

function PollCard({ poll, onVote }: { poll: Poll; onVote: (id: string, opt: number) => void }) {
  const voted = poll.myVote !== null;
  const max = Math.max(1, ...poll.counts);
  return (
    <div className="panel" style={{ marginBottom: 14 }}>
      <h3 style={{ marginTop: 0 }}>{poll.question}</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {poll.options.map((opt, i) => {
          const count = poll.counts[i] ?? 0;
          const pct = poll.total > 0 ? Math.round((count / poll.total) * 100) : 0;
          const mine = poll.myVote === i;
          return (
            <div key={i}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  onClick={() => !voted && onVote(poll.id, i)}
                  disabled={voted}
                  style={{ flex: 1, textAlign: "left", opacity: voted && !mine ? 0.7 : 1, borderColor: mine ? "var(--accent)" : undefined, cursor: voted ? "default" : "pointer", margin: 0, position: "relative", overflow: "hidden" }}
                >
                  {/* Barra de proporção (só aparece depois de votar). */}
                  {voted && <span style={{ position: "absolute", inset: 0, width: `${(count / max) * 100}%`, background: mine ? "rgba(37,211,255,0.22)" : "rgba(255,255,255,0.07)", zIndex: 0 }} />}
                  <span style={{ position: "relative", zIndex: 1 }}>{mine && "✅ "}{opt}</span>
                </button>
                {voted && <span className="roid-count" style={{ minWidth: 72, textAlign: "right" }}>{count} ({pct}%)</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="roid-count" style={{ fontSize: 12, marginTop: 8 }}>
        {voted ? `Total: ${poll.total} voto(s) · você já votou` : "Clique numa opção pra votar (1 voto)"}
      </div>
    </div>
  );
}

// Bloco de criação (só admin).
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

  return (
    <div className="panel" style={{ marginBottom: 14, borderColor: "var(--accent)" }}>
      <h3 style={{ marginTop: 0 }}>⚙️ Admin — criar enquete</h3>
      <input placeholder="Pergunta (ex: Concorda com a divisão em 2 lados?)" value={question} onChange={(e) => setQuestion(e.target.value)} />
      {opts.map((o, i) => (
        <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input placeholder={`Opção ${i + 1}`} value={o} onChange={(e) => setOpts((s) => s.map((x, j) => j === i ? e.target.value : x))} style={{ flex: 1, margin: "4px 0" }} />
          {opts.length > 2 && <button type="button" onClick={() => setOpts((s) => s.filter((_, j) => j !== i))} style={{ margin: 0 }}>✕</button>}
        </div>
      ))}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        {opts.length < 10 && <button type="button" onClick={() => setOpts((s) => [...s, ""])} style={{ fontSize: 13 }}>+ opção</button>}
        <button type="button" onClick={create} disabled={busy} style={{ fontSize: 13 }}>Criar + avisar todos</button>
      </div>
      <div style={{ borderTop: "1px solid var(--border)", marginTop: 12, paddingTop: 10 }}>
        <h3 style={{ margin: "0 0 6px" }}>📢 Aviso global (sem enquete)</h3>
        <textarea placeholder="Mensagem pra todos (vira notícia) — pode ser longa, com os times etc."
          value={bcast} onChange={(e) => setBcast(e.target.value)} rows={6}
          style={{ width: "100%", resize: "vertical", background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px", fontFamily: "inherit", fontSize: 14, boxSizing: "border-box" }} />
        <div className="roid-count" style={{ fontSize: 11, textAlign: "right" }}>{bcast.length}/2000</div>
        <button type="button" onClick={broadcast} disabled={busy} style={{ fontSize: 13, marginTop: 6 }}>Enviar aviso a todos</button>
      </div>
      {msg && <div className="cost" style={{ marginTop: 8 }}>{msg}</div>}
    </div>
  );
}
