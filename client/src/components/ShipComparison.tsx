import { useState } from "react";
import type { UnitItem } from "../api";
import "./ship-comparison.css";

const fields: [string, (u: UnitItem) => string | number][] = [
  ["Classe", u => u.classeLabel],
  ["Tipo", u => u.tipo],
  ["Alvos", u => u.roider ? "Roids" : u.alvos.join(", ") || "—"],
  ["Tiros / coleta", u => u.roider ? u.stats.qarm+" roids/tick" : u.stats.qarm+" × "+u.stats.pfog],
  ["Fuselagem", u => u.stats.fusel],
  ["Iniciativa", u => u.stats.ini],
  ["Viagem", u => u.travelTec+" ticks"],
  ["Metalium", u => u.cost.metalium],
  ["Carbonum", u => u.cost.carbonum],
  ["Plutonium", u => u.cost.plutonium],
  ["Construção", u => u.captured ? "Capturada" : !u.unlocked ? "Bloqueada" : u.ticks+" ticks"],
  ["Na base", u => u.count],
  ["Em frotas", u => u.total-u.count],
];

export function ShipComparison({units,onZoom}: {units:UnitItem[];onZoom:(src:string,name:string)=>void}) {
  const [open,setOpen] = useState(false);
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
      {fields.map(([label,get])=><div className="compare-row" key={label}>
        <span>{label}</span>
        {pair.map(u=><b key={u.name}>{get(u).toLocaleString("pt-BR")}</b>)}
      </div>)}
    </>}
  </section>;
}
