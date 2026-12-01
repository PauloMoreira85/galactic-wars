import { useEffect, useMemo, useState } from "react";

// Museu GW — acervo de prints dos rounds do Galactic War ORIGINAL, resgatados do
// Facebook da comunidade. Navega por round, com legenda/autor/data e lightbox.
// As imagens ficam em client/public/museu/ (servidas estáticas) + index.json.

type Item = { src: string; round: string; date: string; author: string; caption: string; url: string };

function label(r: string): string {
  if (r === "beta") return "Beta";
  let m = r.match(/^round-(\d+)$/); if (m) return "Round " + Number(m[1]);
  m = r.match(/^av-(\d+)(.*)$/); if (m) return "Avançado " + Number(m[1]) + (m[2] ? " " + m[2].replace(/-/g, " ").trim() : "");
  if (r === "round-rapido") return "Round Rápido";
  if (r === "sem-round-identificado") return "Sem round identificado";
  if (r.startsWith("banners")) return "Banners / Artes";
  if (r.startsWith("outros")) return "Outros jogos";
  return r.replace(/-/g, " ");
}

export function Museu() {
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState("");
  const [round, setRound] = useState<string>("");
  const [lb, setLb] = useState<number | null>(null); // índice no round atual

  useEffect(() => {
    fetch("/museu/index.json")
      .then((r) => { if (!r.ok) throw new Error("falha"); return r.json(); })
      .then((d: Item[]) => { setItems(d); })
      .catch(() => setErr("Não consegui carregar o acervo do museu."));
  }, []);

  // Agrupa por round preservando a ordem do index.json (já vem ordenado).
  const { rounds, byRound } = useMemo(() => {
    const rounds: string[] = []; const byRound: Record<string, Item[]> = {};
    for (const it of items) { if (!byRound[it.round]) { byRound[it.round] = []; rounds.push(it.round); } byRound[it.round].push(it); }
    return { rounds, byRound };
  }, [items]);

  useEffect(() => { if (!round && rounds.length) setRound(rounds[0]); }, [rounds, round]);

  const list = byRound[round] ?? [];
  const sub = useMemo(() => {
    if (!list.length) return "";
    const dates = list.map((x) => x.date).filter(Boolean).sort();
    const authors = Array.from(new Set(list.map((x) => x.author).filter(Boolean)));
    const parts: string[] = [`${list.length} imagem${list.length > 1 ? "s" : ""}`];
    if (dates.length) { const a = dates[0].slice(0, 10), b = dates[dates.length - 1].slice(0, 10); parts.push(a + (b !== a ? " – " + b : "")); }
    if (authors.length === 1) parts.push("por " + authors[0]);
    return parts.join(" · ");
  }, [list]);

  // Teclado no lightbox.
  useEffect(() => {
    if (lb === null) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLb(null);
      else if (e.key === "ArrowLeft") setLb((i) => (i === null ? i : (i - 1 + list.length) % list.length));
      else if (e.key === "ArrowRight") setLb((i) => (i === null ? i : (i + 1) % list.length));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [lb, list.length]);

  if (err) return <div className="panel"><div className="error">{err}</div></div>;

  return (
    <div className="panel">
      <h2>🏛️ Museu Galactic War</h2>
      <div className="cost" style={{ marginBottom: 12 }}>
        Prints dos rounds do <b>Galactic War original</b>, resgatados do Facebook da comunidade. Escolha um round pra ver o acervo. 📜
      </div>

      {/* Seletor de round — abas roláveis */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {rounds.map((r) => (
          <button key={r} onClick={() => { setRound(r); setLb(null); }}
            className={round === r ? "" : ""}
            style={{
              margin: 0, padding: "6px 12px", fontSize: 13, borderRadius: 999,
              border: round === r ? "1px solid var(--accent)" : "1px solid var(--border)",
              background: round === r ? "rgba(37,211,255,0.18)" : "rgba(0,0,0,0.2)",
              color: round === r ? "#eafcff" : "var(--text)", fontWeight: round === r ? 700 : 400, cursor: "pointer",
            }}>
            {label(r)} <span className="roid-count" style={{ fontSize: 11 }}>({(byRound[r] ?? []).length})</span>
          </button>
        ))}
      </div>

      {round && (
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{label(round)}</h3>
          <span className="roid-count">· {sub}</span>
        </div>
      )}

      {/* Grade de miniaturas */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 14 }}>
        {list.map((it, i) => (
          <div key={it.src} onClick={() => setLb(i)}
            style={{ border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden", cursor: "pointer", background: "rgba(0,0,0,0.25)", display: "flex", flexDirection: "column" }}>
            <div style={{ aspectRatio: "4 / 3", background: "#060a14", overflow: "hidden" }}>
              <img loading="lazy" src={"/" + it.src} alt={it.caption || ""} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            </div>
            <div style={{ padding: "8px 10px" }}>
              {it.caption && <div style={{ fontSize: 12.5, lineHeight: 1.35, marginBottom: 5 }}>{it.caption}</div>}
              <div className="roid-count" style={{ fontSize: 11, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {it.date && <span>📅 {it.date.slice(0, 10)}</span>}
                {it.author && <span>✍ {it.author}</span>}
              </div>
            </div>
          </div>
        ))}
        {list.length === 0 && <div className="roid-count">Carregando acervo…</div>}
      </div>

      {/* Lightbox */}
      {lb !== null && list[lb] && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setLb(null); }}
          style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(3,6,14,0.93)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <button onClick={() => setLb(null)} style={{ position: "fixed", top: 16, right: 16, width: 42, height: 42, borderRadius: "50%", background: "rgba(14,22,48,0.85)", border: "1px solid var(--border)", color: "var(--text)", fontSize: 18, cursor: "pointer" }}>✕</button>
          <button onClick={() => setLb((i) => (i === null ? i : (i - 1 + list.length) % list.length))} style={navBtn("left")}>‹</button>
          <button onClick={() => setLb((i) => (i === null ? i : (i + 1) % list.length))} style={navBtn("right")}>›</button>
          <div style={{ maxWidth: 1100, maxHeight: "94vh", display: "flex", flexDirection: "column", gap: 12 }}>
            <img src={"/" + list[lb].src} alt={list[lb].caption || ""} style={{ maxWidth: "100%", maxHeight: "78vh", objectFit: "contain", border: "1px solid var(--border)", borderRadius: 10, background: "#060a14" }} />
            {list[lb].caption && <div style={{ color: "var(--text)", fontSize: 15 }}>{list[lb].caption}</div>}
            <div className="roid-count" style={{ fontSize: 13, display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
              {list[lb].date && <span>📅 {list[lb].date}</span>}
              {list[lb].author && <span>✍ {list[lb].author}</span>}
              <span>{lb + 1} / {list.length}</span>
              {list[lb].url && <a href={list[lb].url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>ver no Facebook ↗</a>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function navBtn(side: "left" | "right"): React.CSSProperties {
  return {
    position: "fixed", top: "50%", transform: "translateY(-50%)", [side]: 14,
    width: 46, height: 46, borderRadius: "50%", background: "rgba(14,22,48,0.85)",
    border: "1px solid var(--border)", color: "var(--text)", fontSize: 24, cursor: "pointer",
  } as React.CSSProperties;
}
