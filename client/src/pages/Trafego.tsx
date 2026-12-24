import { useCallback, useEffect, useRef, useState } from "react";
import { api, REFRESH_MS } from "../api";
import { useLayoutMode } from "./DisplaySettings";
import "./radar.css";

type Traffic = Awaited<ReturnType<typeof api.traffic>>;
type Fleet = Traffic["fleets"][number];
type Filter = "all" | "attack" | "defense";
const fmt = (n:number) => n.toLocaleString("pt-BR");
const attack = (f:{mission:string}) => f.mission === "attack";
const ticks = (n:number) => n === 1 ? "1 tick" : fmt(n)+" ticks";
const bySlot = (a:string,b:string) => a.localeCompare(b,"pt-BR",{numeric:true});
function timing(f:Pick<Fleet,"status"|"ticks">) {
  if (f.status === "engaged") return "Em combate";
  if (f.status === "garrison") return "No local";
  if (f.status === "returning") return f.ticks ? "Retorno em "+ticks(f.ticks) : "Retornando";
  return f.ticks ? "Em "+ticks(f.ticks) : "Chegando";
}
function order(a:Fleet,b:Fleet) {
  return Number(attack(b))-Number(attack(a)) ||
    Number(a.status==="outbound")-Number(b.status==="outbound") || a.ticks-b.ticks;
}

export function Trafego({ onGoto, systemCoord }: { systemCoord:string; onGoto?:(coords:string)=>void }) {
  const classic = useLayoutMode()==="classic";
  const [data,setData] = useState<Traffic|null>(null);
  const [error,setError] = useState(false);
  const [onlyMine,setOnlyMine] = useState(false);
  const [filter,setFilter] = useState<Filter>("all");
  const request = useRef(0);
  const load = useCallback(async()=>{
    const id=++request.current;
    try {
      const next=await api.traffic();
      if(id===request.current) {setData(next); setError(false);}
    } catch { if(id===request.current) setError(true); }
  },[]);
  useEffect(()=>{
    load();
    const timer=setInterval(load,REFRESH_MS);
    return ()=>{request.current++; clearInterval(timer);};
  },[load]);

  const coord = (c:string) => onGoto
    ? <button className="radar-coord" title={"Ver no mapa · "+c} onClick={()=>onGoto(c)}>{c}</button>
    : <span>{c}</span>;
  const warning = error && <div role="alert">
    {data?"Radar desatualizado. Exibindo a última leitura.":"Não foi possível consultar o radar."}
    <button onClick={load}>Tentar novamente</button>
  </div>;
  if (!data) return <section className="system-radar">{warning || <p role="status">Consultando radar…</p>}</section>;

  const myThreats=data.fleets.filter(f=>f.toMe && attack(f)).sort(order);
  const next=myThreats.find(f=>f.status==="outbound");
  const fighting=myThreats.filter(f=>f.status==="engaged").length;
  const scope=data.fleets.filter(f=>!onlyMine || f.toMe);
  const attacks=scope.filter(attack).length;
  const filters:[Filter,string,number][]=[
    ["all","Todas",scope.length],["attack","Ataques",attacks],["defense","Defesas",scope.length-attacks]
  ];
  const groups=new Map<string,Fleet[]>();
  for (const f of scope) {
    if(filter!=="all" && attack(f)!==(filter==="attack")) continue;
    if(!groups.has(f.target)) groups.set(f.target,[]);
    groups.get(f.target)!.push(f);
  }
  // O alerta pessoal não muda a ordem dos slots no radar.
  const targets=[...groups.values()].sort(([a],[b])=>bySlot(a.target,b.target));
  const moving=data.movements.reduce((n,m)=>n+m.fleets.length,0);

  return <section className="system-radar" aria-label="Radar do sistema">
    {warning}
    <header className="radar-heading">
      <div><small>Sistema {systemCoord}</small><h2>{classic ? "Frotas Chegando" : "Radar de frotas"}</h2></div>
      <div className="radar-alert" data-threat={!!myThreats.length} role="status">
        <b>{myThreats.length ? "Seu planeta sob ataque" : "Sem ataques ao seu planeta"}</b>
        {!!fighting && <span>{fighting} {fighting===1?"frota":"frotas"} em combate</span>}
        {next && <span>{next.ticks?"Próximo ataque em "+ticks(next.ticks):"Ataque chegando"}</span>}
      </div>
    </header>
    <div className="radar-tools">
      <div role="group" aria-label="Filtrar chegadas">
        {filters.map(([id,label,count])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>
          {label} <b>{count}</b>
        </button>)}
      </div>
      <button aria-pressed={onlyMine} onClick={()=>setOnlyMine(!onlyMine)}>Só meu planeta</button>
    </div>
    {!targets.length && <p>{scope.length?"Nenhuma frota com esse filtro.":onlyMine?"Nenhuma frota para seu planeta.":"Nenhuma frota chegando ou em posição no sistema."}</p>}
    {targets.map(group=>{
      const target=group[0];
      if(classic) return <div className="gw16-panel gw16-scroll" key={target.target}>
        <table className="gw16-grid gw16-traffic" aria-label={"Frotas para "+target.target}>
          <thead><tr>
            <th>{coord(target.target)}</th><th>{target.targetName || "Planeta"}{target.toMe && " (você)"}</th>
            <th>Frota</th><th>Naves visíveis</th><th title="Tempo de chegada ou situação da frota">TEC</th>
          </tr></thead>
          <tbody>{group.sort(order).map((f,i)=>
            <tr key={i} data-attack={attack(f)}>
              <td>{coord(f.origin)}</td>
              <td><span aria-label={attack(f)?"Ataque":"Defesa"} title={attack(f)?"Ataque":"Defesa"}>{attack(f)?"−":"+"}</span>{" "}
                {f.owner}{f.originName && " de "+f.originName}</td>
              <td>{f.fleetName}</td><td>{fmt(f.ships)}</td>
              <td title={timing(f)}>{f.status==="outbound" && f.ticks ? f.ticks : timing(f)}</td>
            </tr>)}</tbody>
        </table>
      </div>;
      return <article key={target.target}>
        <header><b>{target.targetName || "Planeta"}</b>{coord(target.target)}{target.toMe && <small>Seu planeta</small>}</header>
        <div className="radar-row radar-labels"><span>Missão</span><span>Origem</span><span>Frota</span><span>Naves visíveis</span><span>Chegada / estado</span></div>
        {group.sort(order).map((f,i)=><div className="radar-row" key={i} data-attack={attack(f)}>
          <b>{attack(f)?"Ataque":"Defesa"}</b>
          <div className="radar-source">{f.owner}{f.originName && <span> de {f.originName}</span>} {coord(f.origin)}</div>
          <span className="radar-name">{f.fleetName}</span>
          <span className="radar-count">{fmt(f.ships)}<span> naves visíveis</span></span>
          <strong>{timing(f)}</strong>
        </div>)}
      </article>;
    })}
    <details className="radar-moves">
      <summary>Movimentação do sistema · {moving} {moving===1?"frota":"frotas"}</summary>
      {!moving && <p>Nenhuma frota em movimento.</p>}
      {[...data.movements].sort((a,b)=>bySlot(a.coords,b.coords)).map(m=><article key={m.coords}>
        <header><b>{m.planet}</b>{m.owner} {coord(m.coords)}</header>
        <div className="radar-row radar-labels"><span>Missão</span><span>Alvo da missão</span><span>Frota</span><span>Naves visíveis</span><span>Estado</span></div>
        {m.fleets.map((f,i)=>{
          const c=f.captured;
          return <div className="radar-row" key={i} data-attack={attack(f)}>
            <b>{attack(f)?"Ataque":"Defesa"}</b>
            <div className="radar-source">{f.targetName} {coord(f.target)}</div>
            <span className="radar-name">{f.name}</span>
            <span className="radar-count">{fmt(f.ships)}<span> naves visíveis</span></span>
            <strong>{timing(f)}</strong>
            {!!(c.metalium || c.carbonum || c.plutonium) && <small>Espólio · Metalium {fmt(c.metalium)} · Carbonum {fmt(c.carbonum)} · Plutonium {fmt(c.plutonium)}</small>}
          </div>;
        })}
      </article>)}
    </details>
  </section>;
}
