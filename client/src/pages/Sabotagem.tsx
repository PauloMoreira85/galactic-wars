import { useLayoutMode } from "../pages/DisplaySettings";
import { SabotageHelp } from "../components/PlanetRules";
import { useState } from "react";
import { api, type PlanetView } from "../api";
import { BUILDING_ART } from "../buildingArt";
import { CoordLink } from "../components/CoordLink";
import { PlanetTag } from "../components/PlanetTag";
import { OperationsBar, Target, useOperations, valid, type Coords } from "./Operations";

import { Guide, type GuideActions } from "./MissionGuide";

export function Sabotagem({view,onChanged,guide}:{view:PlanetView;onChanged:()=>void;guide?:GuideActions}) {
  const modern=useLayoutMode()==="modern";
  const {data,refresh,warning}=useOperations(api.sabotage);
  const [coords,setCoords]=useState<Coords>(["","",""]);
  const [tab,setTab]=useState(0);
  const [availableOnly,setAvailableOnly]=useState(false);
  const [chosen,setChosen]=useState("");
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  const [error,setError]=useState("");

  async function act(fn:()=>Promise<string>){
    if(busy)return;
    setError("");setMsg("");setBusy(true);
    try {
      setMsg(await fn());
      onChanged();
      await refresh();
    } catch(e){setError(e instanceof Error?e.message:"Falha na operação.");await refresh();}
    finally{setBusy(false);}
  }

  if(!data)return <div className="op-room">{warning}</div>;
  const occupied=(key:string)=>data.busyKeys?.includes(key) || data.pending.some(p=>p.key===key);
  const ready=(key:string)=>data.available.includes(key) && !occupied(key);
  const options=data.all.filter(s=>!availableOnly || ready(s.key));
  const selected=data.all.find(s=>s.key===chosen && ready(s.key));
  const stock=view.planet.resources.plutonium;
  const history=data.history.filter(h=>[h.target,h.commander,h.name,h.coords,"#"+h.tick].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const clear=()=>{setError("");setMsg("");};

  return <div className="op-room op-sabotage">
    {guide && <Guide {...guide} title="Faça uma sabotagem"
      hint={msg ? msg : data.pending.length ? "Há operações em andamento. Consulte Em curso e confira o progresso em Missões." :
        !data.available.length ? "Confira no catálogo qual tecnologia libera cada operação." :
        !selected ? "Escolha uma operação disponível no catálogo. A seleção permite revisar o custo antes do envio." :
        stock < selected.plut ? "Aguarde até ter Plutonium suficiente." :
        "Confira as coordenadas e o custo. Executar envia a operação para o planeta selecionado."}
      restore={tab !== 0 && !busy ? () => setTab(0) : undefined} action="Ver operações"/>}
    <OperationsBar stats={[["Liberadas",data.available.length],["Em curso",data.pending.length],["Plutonium",stock]]}
      tabs={["Operações","Em curso","Histórico"]} active={tab} disabled={busy} select={i=>{clear();setTab(i);}}/>
    <div className="op-row"><b>Furtividade {data.stealth}/100</b><span>Moral {data.morale} · Prontidão {data.readiness}</span></div>
    <SabotageHelp/>
    {warning}
    {error && <div role="alert" className="op-message">{error}</div>}
    {msg && <div role="status" className="op-message">{msg}</div>}
    {tab===0 && <>
      <section className="op-block" data-guide-action={!!guide && !!selected}>
        <header><h2>Nova operação</h2><span>Tick #{data.tick}</span></header>
        <Target coords={coords} disabled={busy} change={next=>{setCoords(next);clear();}}/>
        <p>Escolha outro sistema. Você pode preparar até duas operações de tipos diferentes ao mesmo tempo.</p>
        {selected ? <div className="op-submit">
          <div><b>{selected.name}</b><small>{selected.plut.toLocaleString("pt-BR")} P · {selected.stealthCost} de furtividade · {selected.ticks} ticks · conclusão no tick #{data.tick + selected.ticks}
            {data.stealth<selected.stealthCost && " · Furtividade insuficiente"}{stock<selected.plut && " · Plutonium insuficiente"}</small></div>
          <button className="op-primary" data-guide-focus="Localizar operação" disabled={busy || !valid(coords) || stock<selected.plut || data.stealth<selected.stealthCost || data.pending.length>=2}
            onClick={()=>act(async()=>{
              const [g,s,slot]=coords.map(Number);
              const r=await api.sabotageRun(g,s,slot,selected.key);
              setChosen("");
              return r.message ?? (r.success===false ? "Sabotagem falhou." : "Operação enviada.");
            })}>{busy?"Aguarde…":"Executar"+(valid(coords)?" em "+coords.join(":"):"")}</button>
        </div> : <small>Selecione uma operação abaixo para revisar o envio.</small>}
      </section>
      <div className="op-filter" data-guide-action={!!guide && !selected && !msg && !data.pending.length}>
        <b>Catálogo · {options.length}</b>
        <label><input type="checkbox" checked={availableOnly} onChange={e=>setAvailableOnly(e.target.checked)}/> Só liberadas e livres</label>
      </div>
      {!options.length && <p>Nenhuma operação livre. Consulte a fila ou avance em Tecnologia.</p>}
      <div className="op-grid">
        {options.map(s=><article className="op-block" key={s.key} data-selected={chosen===s.key && ready(s.key)}>
          <header>
            {modern && BUILDING_ART.has(s.building) && <img className="op-illustration" src={"/art/buildings/"+s.building+".webp"} alt="" loading="lazy"/>}
            <div><small>{s.ticks} ticks · {s.plut.toLocaleString("pt-BR")} P</small><h3>{s.name}</h3></div>
          </header>
          <p>{s.desc}</p><small>Base {s.base}% · Custa {s.stealthCost} de furtividade</small>
          {ready(s.key) ? <button disabled={busy} aria-pressed={chosen===s.key} onClick={e=>{
            setChosen(s.key);clear();
            e.currentTarget.closest(".op-room")?.scrollIntoView({block:"start"});
          }}>{chosen===s.key?"Selecionada":"Selecionar"}</button> :
            <small>{occupied(s.key)?"Em andamento":"Requer "+(view.tech.find(t=>t.key===s.building)?.name??"tecnologia")}</small>}
        </article>)}
      </div>
    </>}
    {tab===1 && <section className="op-block">
      <h2>Operações em andamento</h2>
      {!data.pending.length && <p>Nenhuma operação em curso.</p>}
      {data.pending.map(p=><div className="op-row" key={p.id}>
        <b>{p.name}</b><span>{p.commander} <CoordLink c={p.coords}/></span>
        <span>{p.tec ? `${p.tec} ${p.tec===1?"tick":"ticks"} · #${data.tick+p.tec}` : "Concluindo…"}</span>
        <button className="op-stop" disabled={busy || p.tec===0} onClick={()=>{
          if(window.confirm(`Abortar ${p.name} em ${p.coords}?\n\nReembolso no tick #${data.tick} de ${p.refund.toLocaleString("pt-BR")} Plutonium.`))
            void act(async()=> (await api.sabotageCancel(p.id,data.tick)).message ?? "Sabotagem abortada.");
        }}>Abortar</button>
      </div>)}
    </section>}
    {tab===2 && <section className="op-block">
      <header><h2>Histórico de operações</h2><input type="search" aria-label="Filtrar histórico" placeholder="Operação, alvo ou tick" value={query} onChange={e=>setQuery(e.target.value)}/></header>
      {!history.length && <p>Nenhuma operação encontrada.</p>}
      {history.map(h=><div className="op-row" key={h.id}>
        <b>{h.name}</b><span><PlanetTag planet={h.target} commander={h.commander} bold/> <CoordLink c={h.coords}/></span>
        <span>Tick #{h.tick}</span><strong className={h.success?"":"op-failure"}>{h.success?"Sucesso":"Falha"}</strong>
        <small>{h.detail}</small>
      </div>)}
    </section>}
  </div>;
}
