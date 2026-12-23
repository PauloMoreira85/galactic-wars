import type {CSSProperties, ReactNode, RefObject} from "react";
import type {Planet3D,Fleet3D} from "./GalaxyMap3D";
import {FlightLabels,PlanetCard} from "./FlightLabels";
import {atPlanet} from "./liveRoutes";
import "./system-view.css";

export type SystemActions={
  back?:ReactNode;
  prepareFleet?:(p:Planet3D)=>void;
};
export type CameraAction="in"|"out"|"fit";

type Props=SystemActions & {
  children:ReactNode; name:string; planets:Planet3D[]; fleets:Fleet3D[];
  selected?:Planet3D|null; tracking?:boolean; fullscreen?:boolean;
  labels:RefObject<HTMLDivElement>; focus:(p:Planet3D)=>void; close:()=>void;
  camera:(action:CameraAction)=>void; retry?:()=>void; light?:boolean;
};
const colors={self:"#8bd6ff",ally:"#71edc9",enemy:"#ff9c85",neutral:"#e1eaff"};
const tint=(p:Planet3D)=>({"--world-color":colors[p.status]} as CSSProperties);

export function SystemView({children,name,planets,fleets,selected,tracking,labels,focus,close,
  fullscreen,camera,retry,light,back,prepareFleet}:Props){
  const overview=!selected && !tracking;
  const traffic=overview && fleets.some(f=>f.id && f.side);
  return <div className={"g3d-wrap orbit-system"+(fullscreen?" full":"")+(light?" software-map":"")}>
    <header className="system-heading">
      {back}
      <strong className="g3d-title" title={name}>{name}</strong>
      {overview && <div role="group" className="system-zoom" aria-label="Câmera do sistema">
        <button aria-label="Afastar" title="Afastar" onClick={()=>camera("out")}>−</button>
        <button aria-label="Aproximar" title="Aproximar" onClick={()=>camera("in")}>+</button>
        <button aria-label="Enquadrar sistema" title="Enquadrar sistema" onClick={()=>camera("fit")}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/><circle cx="12" cy="12" r="3"/>
          </svg>
        </button>
      </div>}
      {overview && retry && <button className="retry-gl" onClick={retry}>Tentar WebGL</button>}
    </header>
    <div className="system-stage">
      <div className="system-space">
        {children}
        {overview && <div ref={labels} className="system-labels">
          {planets.map(p=><button key={p.coord} data-slot={p.slot} style={tint(p)} title={p.coord+" · "+p.name+" · "+p.commander}
            aria-label={"Ver "+p.name+" em "+p.coord} onClick={()=>focus(p)}>
            <b>{p.slot}</b><span>{p.name}</span>
          </button>)}
        </div>}
        {!planets.length && <p className="system-empty">Nenhum planeta ocupado neste sistema.</p>}
      </div>
      {selected && <PlanetCard key={selected.coord} p={selected} fleets={fleets} onClose={close} prepareFleet={prepareFleet}/>}
    </div>
    {traffic && <div className="system-flights" aria-label="Frotas em trânsito"><FlightLabels fleets={fleets}/></div>}
    {!selected && planets.length>0 && <div className="g3d-picker" role="group" aria-label="Focar planeta">
      {planets.map(p=>{
        const attacked=fleets.some(f=>f.mission==="attack" && !f.returning &&
          (atPlanet(f,p.slot)==="in" || atPlanet(f,p.slot)==="orbit"));
        const info=p.roids.toLocaleString("pt-BR")+" roids";
        return <button key={p.coord} title={p.coord+" · "+p.name+" · "+info} style={tint(p)}
          aria-label={"Focar "+p.name+", slot "+p.slot+", "+info+(attacked?", sob ataque":"")}
          data-attack={attacked||undefined} onClick={()=>focus(p)}>
          <b>{p.slot}</b><span><strong>{p.name}</strong><small>{info}</small></span>
          {attacked && <i title="Sob ataque" aria-hidden="true">!</i>}
        </button>;
      })}
    </div>}
  </div>;
}
