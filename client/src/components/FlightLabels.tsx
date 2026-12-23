import type {Fleet3D,Planet3D} from "./GalaxyMap3D";
import {atPlanet,flightColor} from "./liveRoutes";
import "./flight-labels.css";

export function FlightLabels({fleets}:{fleets:Fleet3D[]}) {
  return <>{fleets.map(f=>f.id && f.side && <div key={f.id} className="flight-label"
    data-side={f.side} style={{top:(f.lane??.5)*100+"%",
      borderColor:flightColor(f)}}>
    <b>{f.side===-1 ? (f.exiting?"← ":"→ ") : ""}{f.name}{f.side===1 ? (f.exiting?" →":" ←") : ""}</b>
    <span>{f.exiting?"Para":"De"} {f.exiting?f.target:f.origin}</span>
    <span>{f.ships?.toLocaleString("pt-BR")} naves · {f.ticks}t</span>
  </div>)}</>;
}

export function PlanetCard({p,fleets,onClose,prepareFleet}:{p:Planet3D;fleets:Fleet3D[];onClose:()=>void;prepareFleet?:(p:Planet3D)=>void}){
  const groups=[["orbit","Em órbita"],["in","Chegadas"],["out","Partidas"]] as const;
  return <div className="orbit-panel" aria-label="Atividade orbital">
    <header><b>{p.coord}</b><button className="g3d-card-x" aria-label="Voltar ao sistema" onClick={onClose}>‹ Sistema</button></header>
    <div className="g3d-card-name" style={{color:{self:"#83ceff",ally:"#50edbd",enemy:"#ff8787",neutral:"#cddeee"}[p.status]}}>{p.name}</div>
    <div className="g3d-card-sub">{p.commander}{p.race && " · "+p.race}{p.online!=null && (p.online?" · Online":" · Offline")}</div>
    <div className="g3d-card-stats">
      <span>Roids <b>{p.roids.toLocaleString("pt-BR")}</b></span>
      {p.score!=null && <span>Pontuação <b>{p.score.toLocaleString("pt-BR")}</b></span>}
      {p.shipyard && <span className="dock-status" data-active={!!p.producing}>Estaleiro orbital · {p.producing?"em produção":"livre"}</span>}
    </div>
    {prepareFleet && p.status!=="self" && <button className="system-prepare" onClick={()=>prepareFleet(p)}>Preparar frota</button>}
    {groups.map(([kind,title])=>{
      const rows=fleets.filter(f=>atPlanet(f,p.slot)===kind);
      if(!rows.length)return null;
      return <section className="orbit-radar" key={kind} aria-label={title}>
        <div className="orbit-kicker">{title} · {rows.length}</div>
        {rows.map((f,i)=>{
          const remote=kind==="out"?f.target:f.origin;
          const action=f.returning?"Retorno":f.mission==="attack"?(f.stationed?"Em combate":"Ataque"):"Defesa";
          return <div className="orbit-entry" key={f.id??i} style={{borderColor:flightColor(f)}}>
            <strong>{f.id && f.name && f.name+" · "}{action}</strong>
            {remote && <span>{kind==="out"?"Para":"De"} {remote}</span>}
            <span>{f.ships?.toLocaleString("pt-BR")} {f.ships===1?"nave":"naves"}{!f.id && (f.ships===1?" visível":" visíveis")}
              {!f.stationed && f.ticks!=null && " · "+f.ticks+(f.ticks===1?" tick":" ticks")}</span>
          </div>;
        })}
      </section>;
    })}
  </div>;
}
