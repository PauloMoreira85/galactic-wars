import { useEffect, useRef } from "react";
import type { UnitItem } from "../api";
import { shipSlug } from "./ShipIcon";
import { RotatingPlanet } from "./RotatingPlanet";

export const shipSize:Record<string,number>={Ca:.155,Co:.19,Fr:.23,De:.27,Cr:.32,Na:.37,Ro:.21};
export const phases=[-2.25,-2.65,-3.09];
export function patrol(units:UnitItem[]) {
  return units.filter(u=>u.count>0).sort((a,b)=>b.count-a.count).slice(0,phases.length);
}

// Projeção da órbita inclinada para o modo sem WebGL. A profundidade
// alterna a camada de cada nave antes de cruzar o disco do planeta.
function Orbiter({phase,size,src,active,ringed}:{
  phase:number; size:number; src?:string; active?:boolean; ringed:boolean;
}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=ref.current!;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let previous=0;
    const keys=Array.from({length:97},(_,i)=>{
      const a=phase+i*Math.PI/48;
      const x=Math.cos(a), y=.43*Math.sin(a), z=-Math.sin(a);
      const scale=1+z*.18;
      const heading=Math.atan2(.43*x,-Math.sin(a))-.29-Math.PI/2;
      // Interpola pelo arco curto ao passar por ±π.
      previous=heading+2*Math.PI*Math.round((previous-heading)/(2*Math.PI));
      return {
        left:(50+54*(x*.958+y*.286))+"%", top:(50+54*(y*.958-x*.286))+"%",
        zIndex:z>=0?2:-1,
        transform:"translate(-50%,-50%) scale("+scale+")"+(src?" rotate("+previous+"rad)":"")
      };
    });
    const motion=node.animate(keys,{duration:ringed?101000:48300,iterations:Infinity});
    const update=()=>reduced.matches||document.hidden?motion.pause():motion.play();
    update();
    reduced.addEventListener("change",update);
    document.addEventListener("visibilitychange",update);
    return ()=>{
      motion.cancel();
      reduced.removeEventListener("change",update);
      document.removeEventListener("visibilitychange",update);
    };
  },[phase,src,ringed]);
  return <div className="orbit-backup-object" ref={ref} style={{width:size+"%"}}>
    {src ? <img alt="" src={src} onError={e=>{e.currentTarget.hidden=true;}}/> :
      <svg viewBox="-50 -50 100 100" fill="none" stroke="#95a6b8" strokeWidth="4">
        <g transform="scale(1 .58)">
          <circle r="40" stroke="#334254" strokeWidth="13"/>
          <circle r="40" strokeDasharray="9 2" strokeWidth="8"/>
          <circle r="32" stroke={active?"#96f7ff":"#ffd18b"} strokeWidth="2"/>
          {Array.from({length:8},(_,i)=><path key={i} d="M0 0V46h5v-8" transform={`rotate(${45*i})`}/>)}
        </g>
        <path d="M0 -33V24" strokeWidth="2"/>
        <path d="M-10 -12L0 -17 10 -12V5L0 10 -10 5Z" fill="#384453"/>
      </svg>}
  </div>;
}

export function OrbitBackup({units,skin,shipyard,producing}:{
  units:UnitItem[]; skin:string; shipyard:boolean; producing:boolean;
}){
  const ringed=skin==="anelado";
  return <>
    <RotatingPlanet skin={skin}/>
    {shipyard && <Orbiter phase={-.33} ringed={ringed} active={producing} size={18}/>}
    {patrol(units).map((unit,i)=><Orbiter key={unit.name} phase={phases[i]} ringed={ringed}
      src={`/art/ship-plans/${shipSlug(unit.name)}.webp`} size={38*(shipSize[unit.classe]??.21)}/>)}
  </>;
}
