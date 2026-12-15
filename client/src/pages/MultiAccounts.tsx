import { useEffect, useState } from "react";
import { api, type AccountPair, type PairFilter } from "../api";

const labels = {all:"Todos", blocked:"Interações restritas", review:"Para conferir", allowed:"Exceções"};
const stamp = new Intl.DateTimeFormat("pt-BR", {dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});

function Review({row,done}:{row:AccountPair;done:(message:string)=>void}) {
  const [reason,setReason]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const allow=row.exception===null;
  const [a,b]=row.pair;
  const action=allow ? "Liberar interações" : "Revogar exceção";
  return <details className="ra-pair">
    <summary>
      <strong>{a.commander} · {b.commander}</strong>
      <span>{row.signals.join(" · ") || "Exceção manual"}</span>
      <b data-state={row.status}>{labels[row.status]}</b>
    </summary>
    <div className="ra-pair-people">
      {row.pair.map(u=><div key={u.id}><strong>{u.commander}</strong> · {u.coords ?? "Sem planeta"}
        <small>Último acesso em {stamp.format(new Date(u.lastSeen))}</small></div>)}
    </div>
    {row.networkCount>0 && <details className="ra-networks">
      <summary>Histórico de redes compartilhadas ({row.networkCount})</summary>
      <p>Até três redes recentes. Os registros incluem amostras durante o jogo. Horários de acesso podem ser diferentes.</p>
      {row.networks.map(({a:first,b:second},index)=><div key={index}>
        <strong>Rede {index+1}</strong>
        {[first,second].map((access,i)=><p key={i}>{row.pair[i].commander} · {access.hits} {access.hits===1?"registro":"registros"}
          <br/>{stamp.format(new Date(access.firstSeen))} até {stamp.format(new Date(access.lastSeen))}</p>)}
      </div>)}
    </details>}
    {row.history.length>0 && <div className="ra-decisions"><strong>Decisões recentes</strong>
      {row.history.map((item,i)=><p key={i}>{stamp.format(new Date(item.at))} · {item.reviewer} · {item.allowed?"Liberou":"Revogou"} — {item.reason}</p>)}
    </div>}
    {row.status==="review" ? <p>Há dados coincidentes. O par está sem restrição de IP. Confira os cadastros antes de tomar uma decisão.</p> :
      <form onSubmit={async e=>{
        e.preventDefault();
        if (busy || reason.trim().length<5) return;
        setBusy(true); setError("");
        try {
          await api.reviewPair({aId:a.id,bId:b.id,exception:row.exception,allow,reason:reason.trim()});
          done(allow?"Exceção registrada para o par.":"Exceção revogada.");
        } catch(e) {
          setBusy(false);
          setError(e instanceof Error ? e.message : "Não foi possível salvar a decisão.");
        }
      }}>
        <p>{allow ? "Libere apenas se confirmar que são pessoas diferentes. A exceção vale para este par nos dois sentidos."
          : "Ao revogar, as regras de IP compartilhado voltam a valer para este par."}</p>
        <div className="ra-actions">
          <input aria-label="Justificativa" placeholder="Justificativa, sem dados pessoais" required minLength={5}
            maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/>
          <button className="ra-primary" disabled={busy || reason.trim().length<5}>{busy?"Salvando…":action}</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>}
  </details>;
}

export function MultiAccounts() {
  const [filter,setFilter]=useState<PairFilter>("all");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(1);
  const [refresh,setRefresh]=useState(0);
  const [data,setData]=useState<Awaited<ReturnType<typeof api.adminPairs>>>();
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    setData(undefined); setError("");
    const timer=setTimeout(()=>{
      api.adminPairs(filter,search,page).then(result=>{if(active)setData(result);})
        .catch(()=>{if(active)setError("Não foi possível carregar as contas. Tente atualizar.");});
    },search?250:0);
    return ()=>{active=false;clearTimeout(timer);};
  },[filter,search,page,refresh]);
  function reload(message="") {
    setMessage(message);
    setRefresh(n=>n+1);
  }
  return <section className="ra-pairs">
    <div className="ra-line"><h2>Revisão de contas</h2>
      <button onClick={()=>reload()}>Atualizar</button></div>
    <p>Compartilhar uma rede pode restringir interações. Confirme o caso antes de concluir que uma pessoa controla as duas contas. Horários de Brasília.</p>
    <div className="ra-actions">
      <input type="search" value={search} maxLength={60} aria-label="Buscar par" placeholder="Comandante ou coordenada"
        onChange={e=>{setSearch(e.target.value);setPage(1);setMessage("");}}/>
      <select aria-label="Situação do par" value={filter} onChange={e=>{setFilter(e.target.value as PairFilter);setPage(1);setMessage("");}}>
        {(Object.keys(labels) as PairFilter[]).map(key=><option key={key} value={key}>{labels[key]}{data?" ("+data.counts[key]+")":""}</option>)}
      </select>
    </div>
    {message && <p role="status">{message}</p>}
    {error ? <p role="alert">{error}</p> : !data ? <p role="status">Consultando…</p> :
      !data.rows.length ? <p>Nenhum par encontrado.</p> : <>
        {data.rows.map(row=><Review key={row.pair.map(a=>a.id).join(":")} row={row} done={reload}/>)}
        {data.pages>1 && <div className="ra-actions">
          <button disabled={data.page<=1} onClick={()=>setPage(data.page-1)}>Anterior</button>
          <span>{data.page} de {data.pages}</span>
          <button disabled={data.page>=data.pages} onClick={()=>setPage(data.page+1)}>Próxima</button>
        </div>}
      </>}
  </section>;
}
