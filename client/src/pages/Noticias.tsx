import { useState } from "react";
import { api } from "../api";
import { linkifyCoords } from "../components/CoordLink";
import { useCommandFeed } from "./useCommandFeed";
import { Guide, type GuideActions } from "./MissionGuide";

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function Noticias({guide}: {guide?: GuideActions}) {
  const { data, failed, retry } = useCommandFeed(api.news);
  const [query, setQuery] = useState("");
  const term = normalize(query.trim());
  const news = data?.news ?? [];
  const filtered = news.filter(n => normalize("#" + n.tick + " " + n.message).includes(term));

  return <section className="command-feed">
    {guide && <Guide {...guide} title="Leia as notícias"
      hint={query ? "Limpe a busca para voltar a todos os eventos." :
        "Abrir esta tela é suficiente para a missão. Cada número indica o tick do evento. Experimente buscar por coordenada ou assunto."}/>}
    <div className="feed-tools">
      <input data-guide-action={!!guide} type="search" placeholder="Evento, tick ou coordenada" aria-label="Buscar notícias"
        value={query} onChange={e => setQuery(e.target.value)}/>
      {query && <button onClick={() => setQuery("")}>Limpar</button>}
      {data && <span role="status">{filtered.length} de {news.length} {news.length === 1 ? "evento" : "eventos"}</span>}
    </div>
    {failed && <p role="alert">Falha ao atualizar as notícias. <button onClick={retry}>Tentar novamente</button></p>}
    {!data ? !failed && <p role="status">Carregando notícias…</p> :
      !news.length ? <p>Nenhuma notícia ainda.</p> :
      !filtered.length ? <p>Nenhum evento encontrado. Tente outro termo ou limpe a busca.</p> :
      <ol aria-label="Eventos do planeta">
        {filtered.map((n,i) => <li key={i}>
          <strong>#{n.tick}</strong>
          <div>{linkifyCoords(n.message)}</div>
        </li>)}
      </ol>}
  </section>;
}
