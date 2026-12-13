import { useEffect, useRef } from "react";
import type { Radar } from "./OrbitSummary";
import "./planet-sky.css";

const palettes: Record<string,string> = {
  vulcanico:"ember", deserto:"sand", gas:"sand", anelado:"sand",
  toxico:"jade", purpura:"violet", gelo:"ice", lunar:"ice", cidade:"violet"
};

// O campo fica estável por setor, inclusive quando chegam novos dados do radar.
export function PlanetSky({skin,coords}:{skin:string;coords:string}) {
  const stars=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=stars.current!;
    const ctx=canvas.getContext("2d");
    if(!ctx) return;
    const [sector,parallel]=coords.split(":").map(Number);
    let seed=739391+sector*7919+parallel*997;
    function random(){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(let i=0;i<1450;i++){
      const x=random()*canvas.width,y=random()*canvas.height;
      const r=.38+Math.pow(random(),6)*1.9;
      const color=["#ffdeb9","#d1eaff","#ffffff"][i%3];
      ctx.fillStyle=color;
      ctx.globalAlpha=.25+random()*.7;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
      if(r<2) continue;
      const glow=ctx.createRadialGradient(x,y,0,x,y,r*7);
      glow.addColorStop(0,color+"99");glow.addColorStop(1,color+"00");
      ctx.fillStyle=glow;ctx.fillRect(x-r*7,y-r*7,r*14,r*14);
    }
  },[coords]);
  return <div className="planet-sky" data-climate={palettes[skin]??"blue"} aria-hidden="true">
    <canvas width="2250" height="960" ref={stars}/>
  </div>;
}

export function Approach({radar,home,onOpen}:{radar:Radar|null;home:string;onOpen:()=>void}){
  const arrivals = radar?.fleets?.filter(f=>f.toMe && !f.own && f.ships>0)
    .map(f=>({type:f.mission==="attack"?"Hostil":"Reforço",ticks:f.ticks,here:f.status==="engaged"||f.status==="garrison"})) ?? [];
  const returning=radar?.movements?.find(m=>m.coords===home)?.fleets?.filter(f=>f.status==="returning" && f.ships>0)
    .map(f=>({type:"Retorno",ticks:f.ticks,here:false})) ?? [];
  const next=[...arrivals,...returning].sort((a,b)=>Number(b.type==="Hostil")-Number(a.type==="Hostil") || a.ticks-b.ticks)[0];
  if(!next) return null;
  return <button className="approach" data-hostile={next.type==="Hostil"} onClick={onOpen} title="Abrir tráfego orbital">
    <i aria-hidden="true"/>{next.type} · {next.here?"em órbita":next.ticks+" "+(next.ticks===1?"tick":"ticks")}
  </button>;
}
