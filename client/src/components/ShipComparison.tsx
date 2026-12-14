import { useState } from "react";
import type { Resource, UnitItem } from "../api";
import "./ship-comparison.css";
import "./hangar-orders.css";

const materials = ["metalium","carbonum","plutonium"] as const;
type Stock = Record<Resource, number>;

export function affordableShips(u:UnitItem, stock:Stock) {
  if (!u.unlocked || u.captured) return 0;
  return materials.reduce((limit,k) => u.cost[k] > 0
    ? Math.min(limit, Math.floor(stock[k] / u.cost[k])) : limit, 100_000_000);
}

const fields: [string, (u: UnitItem) => string | number][] = [
  ["Classe", u => u.classeLabel],
  ["Tipo", u => u.tipo],
  ["Alvos", u => u.roider ? "Roids" : u.alvos.join(", ") || "—"],
  ["Tiros / coleta", u => u.roider ? u.stats.qarm+" roids/tick" : u.stats.qarm+" × "+u.stats.pfog],
  ["Fuselagem", u => u.stats.fusel],
  ["Iniciativa", u => u.stats.ini],
  ["Viagem", u => u.travelTec+" ticks"],
  ["Construção", u => u.captured ? "Capturada" : !u.unlocked ? "Bloqueada" : u.ticks+" ticks"],
  ["Na base", u => u.count],
  ["Em frotas", u => u.total-u.count],
];

export function ShipComparison({units,onZoom,stock}: {units:UnitItem[];onZoom:(src:string,name:string)=>void;stock:Stock}) {
  const [open,setOpen] = useState(false);
  const [batch,setBatch] = useState(1);
  const [names,setNames] = useState(["",""]);
  if (units.length < 2) return null;
  const first = units.find(u=>u.name===names[0]) ?? units.find(u=>u.name!==names[1])!;
  const others = units.filter(u=>u.name!==first.name);
  const second = others.find(u=>u.name===names[1]) ?? others.find(u=>u.classe==="Na") ?? others[0];
  const pair = [first,second];
  return <section className="ship-compare">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      Comparar naves <span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    {open && <>
      <div className="compare-bay">
        {pair.map((ship,i)=><div key={i} data-class={ship.classe}>
          <select aria-label={"Nave "+(i+1)} value={ship.name} onChange={e=>setNames(i ? [first.name,e.target.value] : [e.target.value,second.name])}>
            {units.map(u=><option key={u.name} value={u.name} disabled={u.name===pair[1-i].name}>{u.name}</option>)}
          </select>
          <button type="button" aria-label={"Ampliar "+ship.name} onClick={()=>onZoom(ship.img,ship.name)}>
            <img src={ship.img} alt={ship.name}/>
          </button>
        </div>)}
      </div>
      <div className="compare-info">Escala ilustrativa por classe · Toque na nave para ampliar</div>
      <label className="compare-batch">Custo por lote
        <select value={batch} onChange={e=>setBatch(Number(e.target.value))}>
          {[1,10,100,1000].map(n=><option key={n} value={n}>{n.toLocaleString("pt-BR")} {n===1?"nave":"naves"}</option>)}
        </select>
      </label>
      {materials.map(k=><div className="compare-row" key={k}>
        <span>{k[0].toUpperCase()+k.slice(1)}</span>
        {pair.map(u=><b key={u.name}>{(u.cost[k]*batch).toLocaleString("pt-BR")}</b>)}
      </div>)}
      <div className="compare-row"><span>Máx. agora</span>
        {pair.map(u=><b key={u.name}>{u.captured || !u.unlocked ? "—" : affordableShips(u,stock).toLocaleString("pt-BR")}</b>)}
      </div>
      {fields.map(([label,get])=><div className="compare-row" key={label}>
        <span>{label}</span>
        {pair.map(u=><b key={u.name}>{get(u).toLocaleString("pt-BR")}</b>)}
      </div>)}
    </>}
  </section>;
}
