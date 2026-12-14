import "./museu.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type HallRound } from "../api";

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

type Standings = Awaited<ReturnType<typeof api.ranking>>;
type Category = "top" | "alliances" | "galaxies";
const categories = { top:"Planetas", alliances:"Alianças", galaxies:"Galáxias" };
const races = new Map(Object.entries({humanos:"Humanos",daharan:"Daharan",mech:"c-Mech",rakshasa:"Rakshasa",insecta:"Insecta"}));
const number = (n:number)=>n.toLocaleString("pt-BR");

function entries(round:HallRound, category:Category) {
  if (category==="top") return round.top.map(p=>({
    position:p.position, title:p.planet, score:p.score, race:p.race,
    info:[p.commander,p.coords,p.race && races.get(p.race),number(p.roids)+" asteroides"].filter(Boolean).join(" · ")
  }));
  return (round[category]??[]).map(g=>({
    position:g.position,title:g.name,score:g.score,race:null,
    info:[category==="alliances"?"["+g.code+"]":g.code,g.members+(g.members===1?" planeta":" planetas")].join(" · ")
  }));
}

export function Museu({standings}:{standings?:Standings}) {
  const [archive,setArchive]=useState(false);
  return <>
    <nav className="museum-nav" aria-label="Museu GW">
      <button aria-pressed={!archive} onClick={()=>setArchive(false)}>Hall da Fama</button>
      <button aria-pressed={archive} onClick={()=>setArchive(true)}>Acervo da comunidade</button>
    </nav>
    {archive ? <Archive/> : <Hall standings={standings}/>}
  </>;
}

function Hall({standings}:{standings?:Standings}) {
  const [rounds,setRounds]=useState<HallRound[]>();
  const [attempt,retry]=useState(0);
  const [failed,setFailed]=useState(false);
  const [selected,select]=useState<number>();
  const [category,choose]=useState<Category>("top");
  useEffect(()=>{
    let active=true;
    api.hall().then(data=>{if(active)setRounds(data.rounds);}).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[attempt]);
  if(failed) return <p role="alert">Não foi possível consultar os pódios. <button onClick={()=>{setFailed(false);retry(n=>n+1);}}>Tentar novamente</button></p>;
  if(!rounds) return <p role="status">Carregando pódios…</p>;
  const current=rounds.find(r=>r.round===selected)??rounds[0];
  const podium=current ? entries(current,category) : [];
  const records=(Object.keys(categories) as Category[]).map(key=>{
    const results=rounds.flatMap(r=>entries(r,key).map(row=>({...row,round:r.round})));
    const max=Math.max(...results.map(r=>r.score));
    return {key,winners:results.filter(r=>r.score===max)};
  });
  return <div className="gw-museum hall">
    <section className="hall-stage">
      {!current ? <>
        <strong>O primeiro pódio ainda não foi registrado.</strong>
        <p>Ao encerrar o round, o jogo registra os três primeiros por pontuação em cada categoria.</p>
        {!!standings?.ranking.length && <>
          <h3>Planetas · Parcial do tick #{standings.tick}</h3>
          {standings.ranking.slice(0,3).map((p,i)=><div className="hall-row" key={p.coords}>
            <b>{i+1}º</b><div><strong>{p.planet}</strong><small>{p.username} · {p.coords}</small></div>
            <strong>{number(p.score)} pts</strong>
          </div>)}
        </>}
      </> : <>
        <header>
          <select aria-label="Round" value={current.round} onChange={e=>select(Number(e.target.value))}>
            {rounds.map(r=><option key={r.round} value={r.round}>Round #{r.round} · {new Date(r.endedAt).toLocaleDateString("pt-BR")}</option>)}
          </select>
          <div role="group" aria-label="Pódio por categoria">
            {(Object.keys(categories) as Category[]).map(key=><button key={key} aria-pressed={category===key}
              onClick={()=>choose(key)}>{categories[key]}</button>)}
          </div>
        </header>
        <div aria-live="polite">
          {podium.map(p=><div className="hall-row" key={p.position} data-place={p.position}>
            <b>{p.position}º</b>
            <div>{p.race && races.has(p.race) && <img alt="" src={"/art/races/"+p.race+".png"}/>}
              <strong>{p.title}</strong><small>{p.info}</small>
            </div>
            <strong>{number(p.score)} pts</strong>
          </div>)}
          {!podium.length && <p>Sem registro de {categories[category].toLowerCase()} neste round.</p>}
        </div>
      </>}
    </section>
    {current && <>
      <h3>Recordes de pontuação</h3>
      <p>{rounds.length===1 ? "Entre os pódios do único round registrado." : "Entre os pódios disponíveis dos últimos "+rounds.length+" rounds registrados."}</p>
      <div className="hall-records">
        {records.map(({key,winners})=><div key={key}>
          <small>{categories[key]}</small>
          {!winners.length && <p>Sem registro</p>}
          {winners.map(w=><button key={w.round+"-"+w.position} onClick={()=>{choose(key);select(w.round);}}>
            <strong>{number(w.score)} pts</strong>
            <span>{w.title} · #{w.round} ↗</span>
          </button>)}
        </div>)}
      </div>
    </>}
  </div>;
}

function Archive() {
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
