import { useEffect, useState } from "react";
import { TechGuide, type GuideActions } from "./MissionGuide";
import type { PlanetView, TechItem } from "../api";
import { BUILDING_ART } from "../buildingArt";
import { TECH_ICON } from "../techIcons";

type Props = {
  view: PlanetView;
  labels: Record<string,string>;
  branches: string[];
  available: (t:TechItem)=>boolean;
  busy: string|null;
  upgrade: (key:string)=>void;
  guide?: GuideActions & {target:string};
};

const kinds={research:"Pesquisas",building:"Construções"} as const;
const fmt=(v:number)=>v.toLocaleString("pt-BR");
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

export function TechnologyMap({view,labels,branches,available,busy,upgrade,guide}:Props) {
  const [selected,select]=useState(guide?.target ?? "");
  const [query,search]=useState("");
  useEffect(()=>{
    if(guide?.target) { search(""); select(guide.target); }
  },[guide?.target]);
  const {tech,queue,planet}=view;
  const running=(t:TechItem)=>queue.find(q=>q.kind==="tech" && q.key===t.key);
  const terms=normalize(query.trim()).split(/\s+/);
  const matches=(t:TechItem)=>{
    const text=normalize([t.name,labels[t.category],kinds[t.kind],t.kind==="building"?"construção":"pesquisa",
      t.desc,...(t.unlocksSabotages??[])].join(" "));
    return terms.every(term=>text.includes(term));
  };
  const results=tech.filter(matches);
  const current=results.find(t=>t.key===selected) ?? results.find(available) ??
    results.find(running) ?? results.find(t=>!t.maxed) ?? results[0];
  const stage=(t:TechItem)=>t.maxed?"done":running(t)?"active":available(t)?"ready":"locked";
  const status={done:"Concluída",active:"Em andamento",ready:"Disponível",locked:"Indisponível"};
  function inspect(t:TechItem) {
    const track=tech.filter(x=>x.category===t.category);
    const index=track.indexOf(t);
    const task=running(t);
    const building=t.kind==="building";
    const occupied=queue.some(q=>q.kind==="tech" && q.techKind===t.kind);
    const previous=track[index-1], next=track[index+1];
    const missing=t.requires.filter(r=>!track.some(x=>x.name===r.name && x.level>=r.level));
    const cost=t.cost;
    return <article className="study-detail" data-guided={guide?.target === t.key} aria-live="polite">
      {BUILDING_ART.has(t.key) && <img src={"/art/buildings/"+t.key+".webp"} alt=""/>}
      <div className="study-copy">
        <small>{building?"Construção":"Pesquisa"} · Etapa {index+1} de {track.length}{t.max>1 && " · Nível "+t.level+"/"+t.max}</small>
        <h3>{t.name}</h3>
        <p>{t.desc}</p>
        {!t.reqsMet && missing.length>0 && <p>Conclua primeiro {missing.map(r=>r.name+(r.level>1?" nível "+r.level:"")).join(" e ")}.</p>}
        <div className="study-links">
          {previous && <button onClick={()=>{search("");select(previous.key)}}>← {previous.name}</button>}
          {next && <button onClick={()=>{search("");select(next.key)}}>{next.name} →</button>}
        </div>
      </div>
      <div className="study-order">
        {t.maxed ? <strong>✓ Concluída</strong> : task ? <strong>Em andamento · {task.ticksRemaining} ticks</strong> : <>
          {cost && (["metalium","carbonum","plutonium"] as const).map(key=>cost[key]>0 &&
            <div key={key}><span>{key}</span><b>{fmt(cost[key])}</b>
              {cost[key]>planet.resources[key] && <small>Faltam {fmt(cost[key]-planet.resources[key])}</small>}
            </div>)}
          {occupied && t.reqsMet && <small>{building?"Construção":"Pesquisa"} em andamento na fila</small>}
          <button data-guide-focus={building?"Localizar construção":"Localizar pesquisa"}
            disabled={!available(t) || busy!==null} onClick={()=>upgrade(t.key)}>
            {busy===t.key?"Iniciando…":building?"Construir":"Pesquisar"} · {t.ticks} {t.ticks===1?"tick":"ticks"}
          </button>
        </>}
      </div>
    </article>;
  }
  return <section className="study-map" aria-label="Árvore de tecnologia">
    {guide && <TechGuide {...guide} view={view} selected={current?.key === guide.target}
      restore={() => { search(""); select(guide.target); }}/>}
    <div className="study-toolbar">
      <input type="search" aria-label="Buscar tecnologia" placeholder="Buscar tecnologia ou efeito" value={query} onChange={e=>search(e.target.value)}/>
      <div className="study-legend">{Object.entries(status).map(([key,text])=><span key={key} data-step={key}>{text}</span>)}</div>
    </div>
    {!current && <p>Nenhuma tecnologia encontrada. <button onClick={()=>search("")}>Limpar busca</button></p>}
    {branches.map(cat=>{
      const items=tech.filter(t=>t.category===cat);
      if(!items.some(matches)) return null;
      return <section className="study-track" key={cat}>
        <div className="study-line">
          <h2>{labels[cat]} <small>{items.filter(t=>t.maxed).length} / {items.length}</small></h2>
          <div className="study-groups">
            {(["research","building"] as const).map(kind=>{
              const group=items.filter(t=>t.kind===kind);
              if(!group.some(matches)) return null;
              const operations=group.flatMap(t=>t.unlocksSabotages??[]);
              const shared=group.filter(t=>(t.unlocksSabotages?.length??0)>1 && matches(t));
              return <div key={kind} className="study-group" role="group" aria-label={labels[cat]+" · "+kinds[kind]}>
                <div className="study-kind">{kinds[kind]} <span>{group.filter(t=>t.maxed).length}/{group.length}
                  {operations.length>0 && " · "+operations.length+" operações"}</span></div>
                <div className="study-nodes">
                  {group.map(t=>{
                    const step=items.indexOf(t)+1;
                    const label=[kinds[kind],"Etapa "+step,t.name,...(t.unlocksSabotages??[]),status[stage(t)]].join(" · ");
                    return <button key={t.key} data-step={stage(t)} aria-label={label} title={label}
                      aria-pressed={current?.key===t.key} disabled={!matches(t)} onClick={()=>select(t.key)}>
                      {TECH_ICON[t.key]?<i style={{maskImage:"url("+TECH_ICON[t.key]+")"}}/>:step}
                    </button>;
                  })}
                </div>
                {shared.map(t=><div className="study-unlocks" key={t.key}>
                  <button onClick={()=>select(t.key)}>{t.name} libera {t.unlocksSabotages?.join(" e ")}</button>
                </div>)}
              </div>;
            })}
          </div>
        </div>
        {current?.category===cat && inspect(current)}
      </section>;
    })}
  </section>;
}
