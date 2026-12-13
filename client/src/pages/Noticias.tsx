import { useEffect, useState } from "react";
import { api, REFRESH_MS } from "../api";
import { linkifyCoords } from "../components/CoordLink";

export function Noticias() {
  const [news, setNews] = useState<{ tick: number; message: string }[]>([]);
  const [query,setQuery]=useState("");
  const filtered=news.filter(n=>("#"+n.tick+" "+n.message).toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR")));
  async function load() { try { setNews((await api.news()).news); } catch {} }
  useEffect(() => { load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, []);

  return (
    <div className="panel">
      <div className="page-filters"><input type="search" placeholder="Buscar evento, tick ou coordenada" aria-label="Buscar notícias" value={query} onChange={e=>setQuery(e.target.value)}/><span aria-live="polite">{filtered.length} de {news.length} eventos</span></div>
      {news.length === 0 ? (
        <div className="roid-count">Nenhuma notícia ainda.</div>
      ) : (
        <table className="event-log">
          <thead><tr><th>Tick</th><th>Evento</th></tr></thead>
          <tbody>
            {filtered.map((n, i) => (
              <tr key={i}><td className="rank-num">#{n.tick}</td><td>{linkifyCoords(n.message)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
