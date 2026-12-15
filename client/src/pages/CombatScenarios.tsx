import { useEffect, useState } from "react";
import { api } from "../api";
import { shipLabel } from "../shipClass";

type Fleet = Record<string,number>;
export type RaidInputs = {targetRoids:string; targetScore?:string; supportScore?:string};
type Setup = {atk:Fleet; def:Fleet} & RaidInputs;
type Saved = Setup & {name:string};
type Result = Awaited<ReturnType<typeof api.combatSim>>;
const storageKey="gw-combat-scenarios-v1";
const count=(fleet:Fleet)=>Object.values(fleet).reduce((sum,n)=>sum+n,0);
const fmt=(n:number)=>n.toLocaleString("pt-BR");
const verdict={
  atacante:"Vitória do ataque", defesa:"Vitória da defesa",
  ambos_destruidos:"Ambos destruídos", indefinido:"Sem decisão",
};

export function raidParams({targetRoids,targetScore,supportScore}:RaidInputs) {
  return {
    targetRoids:targetRoids ? Number(targetRoids) : undefined,
    targetScore:targetScore ? Number(targetScore) : undefined,
    supportScore:targetScore && supportScore ? Number(supportScore) : undefined,
  };
}

export function raidEstimate(result:Result,roids:number) {
  const captured=result.ticks.reduce((sum,t)=>sum+t.captured,0);
  return {ticks:result.ticks,remaining:roids-captured};
}

function readSaved():Saved[] {
  const data=JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  const valid=(fleet:Fleet)=>fleet && typeof fleet==="object" && !Array.isArray(fleet)
    && Object.values(fleet).every(n=>Number.isSafeInteger(n) && n>=0);
  if(!Array.isArray(data) || !data.every(s=>s && typeof s.name==="string" && s.name.trim()
    && typeof s.targetRoids==="string" && (s.targetScore==null || typeof s.targetScore==="string")
    && (s.supportScore==null || typeof s.supportScore==="string") && valid(s.atk) && valid(s.def))) throw Error();
  return data;
}

function Compare({left,right}:{left:Setup;right:Setup}) {
  const [results,setResults]=useState<Result[]>();
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  async function simulate() {
    setBusy(true); setFailed(false); setResults(undefined);
    try {
      setResults(await Promise.all([left,right].map(s=>api.combatSim(s.atk,s.def,3,raidParams(s)))));
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  function line(label:string,a:string,b:string) {
    return <div className="scenario-line" data-change={a!==b}>
      <span>{label}</span><b>{a}</b><b>{b}</b>
    </div>;
  }
  const [a,b]=results ?? [];
  const captured=(r:Result,s:Setup)=>s.targetRoids ? fmt(Number(s.targetRoids)-raidEstimate(r,Number(s.targetRoids)).remaining) : "—";
  return <>
    {line("Naves no ataque",fmt(count(left.atk)),fmt(count(right.atk)))}
    {line("Naves na defesa",fmt(count(left.def)),fmt(count(right.def)))}
    {line("Roids do alvo",left.targetRoids?fmt(+left.targetRoids):"—",right.targetRoids?fmt(+right.targetRoids):"—")}
    {line("Pontos do planeta",left.targetScore?fmt(+left.targetScore):"Estimativa",right.targetScore?fmt(+right.targetScore):"Estimativa")}
    {(left.supportScore || right.supportScore) && line("Pontos de reforços",fmt(Number(left.supportScore)||0),fmt(Number(right.supportScore)||0))}
    {(["atk","def"] as const).map(side=>{
      const names=Array.from(new Set([...Object.keys(left[side]),...Object.keys(right[side])]));
      return names.length>0 && <details key={side}>
        <summary>{side==="atk"?"Ataque":"Defesa"} por nave · {names.length} {names.length===1?"modelo":"modelos"}</summary>
        {names.map(name=><div key={name}>{line(shipLabel(name),fmt(left[side][name]??0),fmt(right[side][name]??0))}</div>)}
      </details>;
    })}
    <button disabled={busy} onClick={simulate}>{busy?"Simulando…":"Simular os dois · 3 ticks"}</button>
    {failed && <p role="alert">Não foi possível comparar os resultados. Tente novamente.</p>}
    {a && b && <div role="status">
      {line("Resultado",verdict[a.winner],verdict[b.winner])}
      {line("Ataque no fim",fmt(count(a.finalAttacker)),fmt(count(b.finalAttacker)))}
      {line("Defesa no fim",fmt(count(a.finalDefender)),fmt(count(b.finalDefender)))}
      {line("Pontos perdidos no ataque",fmt(a.aScoreLostTotal),fmt(b.aScoreLostTotal))}
      {line("Pontos perdidos na defesa",fmt(a.dScoreLostTotal),fmt(b.dScoreLostTotal))}
      {(left.targetRoids || right.targetRoids) && line("Saque estimado",captured(a,left),captured(b,right))}
    </div>}
  </>;
}

export function CombatScenarios({current,load,busy}:{current:Setup;load:(s:Setup)=>void;busy:boolean}) {
  const [saved,setSaved]=useState<Saved[]>([]);
  const [name,setName]=useState("");
  const [first,setFirst]=useState("");
  const [second,setSecond]=useState("");
  const [previous,setPrevious]=useState<Setup>();
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [confirm,setConfirm]=useState("");
  const selected=saved.find(s=>s.name===first);
  const other=saved.find(s=>s.name===second);
  const right=other ?? current;
  const empty=!count(current.atk) && !count(current.def);
  useEffect(()=>{
    function refresh() {
      try { setSaved(readSaved()); setError(""); }
      catch { setError("Não foi possível ler os cenários deste navegador."); }
    }
    function changed(e:StorageEvent) { if(!e.key || e.key===storageKey) refresh(); }
    refresh();
    window.addEventListener("storage",changed);
    return ()=>window.removeEventListener("storage",changed);
  },[]);
  function persist(remove=false) {
    setMessage(""); setError("");
    try {
      const list=readSaved();
      const label=name.trim();
      if(!remove && list.some(s=>s.name.toLocaleLowerCase("pt-BR")===label.toLocaleLowerCase("pt-BR"))) {
        setError("Já existe um cenário com esse nome. Escolha outro."); return;
      }
      const next=remove ? list.filter(s=>s.name!==first) : [...list,{name:label,...current}];
      localStorage.setItem(storageKey,JSON.stringify(next));
      setSaved(next); setConfirm(""); setSecond("");
      if(remove) { setFirst(""); setMessage("Cenário excluído."); }
      else {
        if(selected) setSecond(label); else setFirst(label);
        setName(""); setMessage("Cenário salvo neste navegador.");
      }
    } catch { setError("Não foi possível salvar a alteração. Verifique o armazenamento do navegador."); }
  }
  function slot(side:"A"|"B",item:Saved|undefined) {
    const isA=side==="A";
    return <div className="scenario-slot">
      <select aria-label={"Cenário "+side} value={item?.name??""} onChange={e=>{
        const value=e.target.value;
        setMessage(""); setConfirm("");
        if(isA) {
          setFirst(value);
          if(!value || value===second) setSecond("");
        } else setSecond(value);
      }}>
        <option value="">{isA?"Escolha o cenário A":"Montagem atual"}</option>
        {saved.filter(s=>isA || s!==selected).map(s=><option key={s.name} value={s.name}>{s.name}</option>)}
      </select>
      {item && <button disabled={busy} onClick={()=>{
        setPrevious(current); load(item); setMessage("Carregado · "+item.name); setConfirm("");
      }}>Carregar {side}</button>}
      {isA && item && <button onClick={()=>setConfirm(first)}>Excluir</button>}
    </div>;
  }
  return <details className="sim-scenarios">
    <summary>Cenários salvos · {saved.length}</summary>
    <form onSubmit={e=>{e.preventDefault();if(name.trim() && !empty && !busy) persist();}}>
      <input value={name} maxLength={60} aria-label="Nome do cenário" placeholder="Nome da montagem atual" onChange={e=>{setName(e.target.value);setError("");setMessage("");}}/>
      <button disabled={!name.trim() || empty || busy}>Salvar cenário</button>
      {previous && <button type="button" disabled={busy} onClick={()=>{load(previous);setPrevious(undefined);setMessage("Montagem anterior restaurada.");}}>Voltar à montagem anterior</button>}
    </form>
    <small>{empty?"Monte uma frota para salvar ou carregue um cenário. ":""}Frotas, pontos e roids ficam salvos apenas neste navegador.</small>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {saved.length>0 && <div className="scenario-picks">
      {slot("A",selected)}
      {selected && slot("B",other)}
    </div>}
    {selected && confirm===first && <div className="scenario-confirm">
      Excluir “{first}”? <button onClick={()=>persist(true)}>Confirmar exclusão</button>
      <button onClick={()=>setConfirm("")}>Cancelar</button>
    </div>}
    {selected && (other || !empty) && <div className="scenario-results">
      <div className="scenario-line"><strong>Comparação</strong><strong>A · {first}</strong><strong>B · {other?.name ?? "Montagem atual"}</strong></div>
      <Compare key={JSON.stringify([selected,right])} left={selected} right={right}/>
    </div>}
  </details>;
}
