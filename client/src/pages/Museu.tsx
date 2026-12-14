import "./museu.css";
import { useEffect, useMemo, useRef, useState } from "react";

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

function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function dateLabel(date: string) {
  return date.slice(0,10).split("-").reverse().join("/");
}

function Picture({item}: {item: Item}) {
  const [failed, setFailed] = useState(false);
  return failed ? <span>Imagem indisponível</span> :
    <img src={"/" + item.src} loading="lazy" decoding="async" alt={item.caption || label(item.round)} onError={() => setFailed(true)}/>;
}

export function Museu() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [round, setRound] = useState("");
  const [search, setSearch] = useState("");
  const [index, setIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/museu/index.json", {signal: controller.signal})
      .then(r => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(data => {
        if (!Array.isArray(data)) throw new Error();
        setItems(data);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  const collections = useMemo(() => {
    const groups = new Map<string, Item[]>();
    for (const item of items ?? []) {
      if (!groups.has(item.round)) groups.set(item.round, []);
      groups.get(item.round)!.push(item);
    }
    return Array.from(groups, ([id, entries]) => ({id, entries}));
  }, [items]);

  const query = fold(search.trim());
  const overview = !round && !query;
  const results = useMemo(() => collections.flatMap(({id,entries}) => {
    if (round && round !== id) return [];
    return entries.map((item, i) => ({item, number: i + 1})).filter(({item}) =>
      !query || fold([label(id), item.caption, item.author, dateLabel(item.date)].join(" ")).includes(query));
  }), [collections, round, query]);

  const current = index === null ? undefined : results[index];
  function choose(id: string) {
    setRound(id);
    setSearch("");
    top.current?.scrollIntoView({block:"nearest"});
  }
  function move(delta: number) {
    setZoom(false);
    setIndex(i => i === null ? null : (i + delta + results.length) % results.length);
  }

  if (failed) return <p role="alert">Não foi possível carregar o acervo. <button onClick={() => {setFailed(false); retry(n => n + 1);}}>Tentar novamente</button></p>;
  if (!items) return <p role="status">Carregando acervo…</p>;
  if (!items.length) return <p>O acervo ainda não tem imagens.</p>;

  return <div className="gw-museum">
    <div className="museum-tools" ref={top}>
      <div><strong>Acervo da comunidade</strong>
        <span>{items.length} imagens · {collections.length} coleções</span>
      </div>
      <select aria-label="Coleção" value={round} onChange={e => choose(e.target.value)}>
        <option value="">Todas as coleções</option>
        {collections.map(c => <option key={c.id} value={c.id}>{label(c.id)} ({c.entries.length})</option>)}
      </select>
      <input type="search" aria-label="Buscar no acervo" placeholder="Round, autor ou legenda" value={search} onChange={e => setSearch(e.target.value)}/>
    </div>
    <div className="museum-line">
      {overview ? <span>Imagens do Galactic War original reunidas pela comunidade no Facebook.</span> : <>
        <button onClick={() => choose("")}>‹ Coleções</button>
        <strong>{round ? label(round) : "Busca no acervo"}</strong>
        <span role="status">{results.length} {results.length === 1 ? "imagem" : "imagens"}</span>
        {query && <button onClick={() => setSearch("")}>Limpar busca</button>}
      </>}
    </div>
    {!results.length && <p>Nenhuma imagem encontrada. Só parte do acervo tem autor e legenda.</p>}
    <div className="museum-grid">
      {overview ? collections.map(({id, entries}) => <button key={id} onClick={() => choose(id)}>
        <div className="museum-thumb"><Picture item={entries[0]}/></div>
        <div className="museum-label"><b>{label(id)}</b><span>{entries.length} {entries.length === 1 ? "imagem" : "imagens"}</span></div>
      </button>) : results.map(({item, number},i) => <button key={item.src} onClick={() => {
        setZoom(false); setIndex(i); viewer.current?.showModal();
      }}>
        <div className="museum-thumb"><Picture item={item}/></div>
        <div className="museum-label"><b>{label(item.round)}</b><span>#{number}</span></div>
        {item.caption && <div className="museum-caption">{item.caption}</div>}
        {(item.author || item.date) && <small>{[item.author,dateLabel(item.date)].filter(Boolean).join(" · ")}</small>}
      </button>)}
    </div>
    <dialog ref={viewer} aria-label="Imagem do acervo" onClose={() => setIndex(null)}
      onClick={e => { if (e.target === e.currentTarget) viewer.current?.close(); }}
      onKeyDown={e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          move(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      {current && index !== null && <section>
        <div className="museum-controls">
          <strong>{label(current.item.round)} · #{current.number}</strong>
          <button onClick={() => setZoom(!zoom)}>{zoom ? "Ajustar" : "Tamanho original"}</button>
          <button onClick={() => viewer.current?.close()}>Fechar</button>
        </div>
        <div className="museum-frame" key={current.item.src} data-zoom={zoom}>
          <Picture item={current.item}/>
        </div>
        <div className="museum-credit">
          {current.item.caption && <p>{current.item.caption}</p>}
          {[current.item.author, dateLabel(current.item.date), current.item.date.slice(11)].filter(Boolean).join(" · ")}
          {current.item.url && <a target="_blank" rel="noopener noreferrer" href={current.item.url}>Ver no Facebook ↗</a>}
        </div>
        <div className="museum-controls">
          <button disabled={results.length < 2} onClick={() => move(-1)}>‹ Anterior</button>
          <span aria-live="polite">{index + 1} / {results.length}</span>
          <button disabled={results.length < 2} onClick={() => move(1)}>Próxima ›</button>
        </div>
      </section>}
    </dialog>
  </div>;
}
