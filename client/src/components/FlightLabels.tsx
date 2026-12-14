import type {Fleet3D} from "./GalaxyMap3D";
import "./flight-labels.css";

export function FlightLabels({fleets}:{fleets:Fleet3D[]}) {
  return <>{fleets.map(f=>f.id && f.side && <div key={f.id} className="flight-label"
    data-side={f.side} style={{top:(f.lane??.5)*100+"%",
      borderColor:f.returning?"#83ceff":f.mission==="attack"?"#ff825e":"#50edbd"}}>
    <b>{f.side===-1 ? (f.exiting?"← ":"→ ") : ""}{f.name}{f.side===1 ? (f.exiting?" →":" ←") : ""}</b>
    <span>{f.exiting?"Para":"De"} {f.exiting?f.target:f.origin}</span>
    <span>{f.ships?.toLocaleString("pt-BR")} naves · {f.ticks}t</span>
  </div>)}</>;
}
