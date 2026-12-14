import { useCallback, useEffect, useRef, useState } from "react";
import { REFRESH_MS } from "../api";
import "./operations.css";

export function useOperations<T>(fetchData:()=>Promise<T>) {
  const [data,setData]=useState<T>();
  const [issue,setIssue]=useState("");
  const request=useRef(0);
  const refresh=useCallback(async()=>{
    const id=++request.current;
    try {
      const response=await fetchData();
      if(id===request.current){ setData(response); setIssue(""); }
    } catch(e) {
      if(id===request.current)setIssue(e instanceof Error ? e.message : "Falha na atualização.");
    }
  },[fetchData]);
  useEffect(()=>{
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden)void refresh();},REFRESH_MS);
    return ()=>{clearInterval(timer);request.current++;};
  },[refresh]);
  const warning=issue ? <div role="alert" className="op-message">
    {data && "Dados desatualizados. "}{issue} <button onClick={refresh}>Tentar novamente</button>
  </div> : !data ? <p role="status">Carregando operações…</p> : null;
  return {data,refresh,warning};
}

export type Coords=[string,string,string];

export const valid=(coords:Coords)=>coords.every(c=>Number(c)>0) && Number(coords[2])<=15;

export function Target({coords,change,disabled}:{coords:Coords;change:(next:Coords)=>void;disabled:boolean}) {
  const missing=coords.findIndex((c,i)=>!(Number(c)>0) || (i===2 && Number(c)>15));
  return <fieldset className="op-target" disabled={disabled}>
    <legend>Planeta alvo</legend>
    {["Setor","Paralelo","Slot"].map((label,i)=><label key={label}>{label}
      <input inputMode="numeric" type="text" autoComplete="off" placeholder="—" value={coords[i]}
        maxLength={i===2?2:3} data-guide-focus={i===missing?"Localizar "+label.toLowerCase():undefined}
        onPaste={e=>{
          const match=e.clipboardData.getData("text").trim().match(/^(\d{1,3}):(\d{1,3}):(\d{1,2})$/);
          if(match){e.preventDefault();change([match[1],match[2],match[3]]);}
        }}
        onChange={e=>{
          const next:Coords=[...coords];
          next[i]=e.target.value.replace(/\D/g,"");
          change(next);
        }}/>
    </label>)}
    {Number(coords[2])>15 ? <span role="alert">O slot deve estar entre 1 e 15.</span> :
      <span>Você pode colar a coordenada completa. Ex. 3:1:1</span>}
  </fieldset>;
}

export function OperationsBar({stats,tabs,active,select,disabled}:{
  stats:[string,string|number][]; tabs:string[]; active:number; select:(i:number)=>void; disabled:boolean;
}) {
  return <>
    <div className="op-stats">
      {stats.map(([label,value])=><div key={label}><span>{label}</span><strong>{value.toLocaleString("pt-BR")}</strong></div>)}
    </div>
    <div className="op-tabs" role="group" aria-label="Painéis de operações">
      {tabs.map((name,i)=><button key={name} disabled={disabled} aria-pressed={active===i} onClick={()=>select(i)}>{name}</button>)}
    </div>
  </>;
}
