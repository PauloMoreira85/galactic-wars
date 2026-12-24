import { useEffect, useState } from "react";
import { api, type AutomationReport, type AutomationRow } from "../api";
import "./automation-admin.css";

const statuses = {review: "Revisar", watch: "Observar", normal: "Sem sinais", sample: "Amostra curta"};
const date = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const duration = (ms: number | null) => ms === null ? "—" :
  (ms/1000).toLocaleString("pt-BR", {maximumFractionDigits: 3}) + " s";
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");

function PlayerHistory({row}: {row: AutomationRow}) {
  return <details className="am-player">
    <summary>
      <span className="am-person"><strong>{row.commander}</strong><small>{row.coords} · {row.planet}</small></span>
      <span className="am-score" data-status={row.status}>{statuses[row.status]} · {row.score}/100</span>
      <span>{row.orders} ordens<small>{row.days} {row.days === 1 ? "dia ativo" : "dias ativos"}</small></span>
      <span>{row.matches} de {row.alerts}<small>avisos com ordem</small></span>
      <span>{duration(row.medianMs)}<small>mediana</small></span>
    </summary>
    <div className="am-detail">
      <h3>Motivos da pontuação</h3>
      {row.reasons.length === 0 && <p>{row.days < 3 ?
        "É preciso observar o padrão em pelo menos três dias." : "Nenhum padrão atingiu os critérios de revisão."}</p>}
      {row.reasons.map(reason => <div className="am-reason" key={reason.title}>
        <b>{reason.title} · +{reason.points} pontos</b>
        <div>{reason.detail}</div>
        <small>Ocorrências recentes · {reason.times.map(t=>date.format(t)).join(" · ")}</small>
      </div>)}
      <h3>Avisos e ordens seguintes</h3>
      {row.last !== null && <small>Última ordem registrada em {date.format(row.last)} · Brasília</small>}
      {row.timeline.length === 0 ? <p>Sem avisos registrados no período.</p> : <>
        <p>Até 20 avisos recentes. Cada linha mostra a primeira ordem compatível nos cinco minutos seguintes.
          A proximidade dos horários não comprova que uma ação foi resposta ao aviso.</p>
        <ol className="am-events">
          {row.timeline.map((p,i) => <li key={p.at+"-"+i}>
            <span><strong>{p.alert}</strong><small>{date.format(p.at)} · tick #{p.tick}</small></span>
            <span>{p.order ?? "Sem ordem compatível"}
              {p.delay !== null && <small>{date.format(p.at+p.delay)} · após {duration(p.delay)}</small>}
            </span>
            <small>{[p.recent && "Atividade recente", p.push && "Push possível"].filter(Boolean).join(" · ") || "Sem contexto adicional"}</small>
          </li>)}
        </ol>
      </>}
    </div>
  </details>;
}

export function AutomationAdmin() {
  const [data,setData] = useState<AutomationReport>();
  const [days,setDays] = useState<7 | 14>(7);
  const [filter,setFilter] = useState("all");
  const [search,setSearch] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    let active = true, loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      setBusy(true);
      try {
        const report = await api.adminAutomation(days);
        if (active) { setData(report); setError(""); }
      } catch(e) {
        if (active) { setData(undefined); setError(e instanceof Error ? e.message : "Consulta indisponível."); }
      } finally {
        loading = false;
        if (active) setBusy(false);
      }
    }
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  },[days,revision]);

  const all = data?.rows ?? [];
  const query = normalize(search.trim());
  const rows = all.filter(r => (filter === "all" || r.status === filter) &&
    normalize([r.commander,r.planet,r.coords].join(" ")).includes(query));
  return <div className="am">
    <div className="ra-line">
      <div><h2>Monitoramento de automação</h2><p>Clássico · Apenas para revisão humana. Nenhum bloqueio automático.</p></div>
      <div className="ra-actions">
        <select aria-label="Período de análise" value={days} onChange={e=>{
          setData(undefined); setDays(e.target.value === "7" ? 7 : 14);
        }}>
          <option value="7">Últimos 7 dias</option><option value="14">Últimos 14 dias</option>
        </select>
        <button disabled={busy} onClick={()=>setRevision(v=>v+1)}>Atualizar</button>
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    {!data && busy && <p role="status">Consultando atividade…</p>}
    {data && <>
      <div className="ra-counts">
        {[["all","Planetas humanos"],["review","Revisar"],["watch","Observar"],["sample","Amostra curta"]].map(([key,title]) =>
          <button key={key} aria-pressed={filter===key} onClick={()=>setFilter(filter===key ? "all" : key)}>
            {title}<strong>{key==="all" ? all.length : all.filter(r=>r.status===key).length}</strong>
          </button>)}
      </div>
      <section>
        <div className="ra-line">
          <input type="search" aria-label="Buscar jogador" placeholder="Comandante, planeta ou coordenada" value={search} onChange={e=>setSearch(e.target.value)}/>
          <select aria-label="Prioridade" value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="all">Todas as prioridades</option>
            {Object.entries(statuses).map(([key,value]) => <option key={key} value={key}>{value}</option>)}
          </select>
          <small aria-live="polite">{rows.length} de {all.length} planetas</small>
        </div>
        <details className="am-help">
          <summary>Como interpretar o índice</summary>
          <p>O índice vai de 0 a 100 pontos e indica prioridade de revisão. A partir de 40 pontos, confira o histórico.
            A pontuação não representa uma probabilidade de fraude. Um episódio isolado ou jogar de madrugada não soma pontos.</p>
          <p>O cálculo procura reações rápidas recorrentes, intervalos regulares e sequências repetidas em pelo menos três dias.
            A mediana considera só ordens compatíveis. Atividade nos dois minutos anteriores e push possível podem reduzir o peso.
            A entrega do push e a leitura do aviso não são confirmadas.</p>
          <p>Ordens agendadas, bots oficiais e tentativas rejeitadas ficam fora da análise.
            Avisos próximos da mesma categoria são agrupados. A coleta começa após a atualização e o histórico cobre até 14 dias.</p>
        </details>
        {data.truncated && <p role="status">Amostra parcial. Só os 50 mil eventos mais recentes entraram no cálculo.</p>}
        {data.firstAt === null && <p>Aguardando os primeiros eventos do round.</p>}
        {!rows.length && <p>Nenhum planeta encontrado com esses filtros.</p>}
        {rows.map(row=><PlayerHistory key={row.id} row={row}/>)}
      </section>
      <p>Atualizado em {date.format(data.now)} · Brasília{data.firstAt !== null && " · Primeiro evento da amostra em "+date.format(data.firstAt)}</p>
    </>}
  </div>;
}
