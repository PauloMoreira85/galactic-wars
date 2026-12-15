import {globe,type Atlas} from "./softwareGlobe";
import {sceneLoop} from "./sceneLoop";
import {shipMarker} from "./shipMarker";
import {flightFormation,wingPose} from "./flightFormation";
import { FlightLabels, PlanetCard } from "./FlightLabels";
import { progress,flightColor } from "./liveRoutes";
import { useEffect, useRef, useState } from "react";
import type { Gal } from "./UniverseMap3D";
import type { ChartMemory } from "./ChartCamera";
import type { Fleet3D, Planet3D } from "./GalaxyMap3D";
import { armPos, corridor } from "./universeGeometry";
import { dustHeight,dustWidth,galacticDust } from "./galacticDust";
import { orbitFor, orbitPoint } from "./sectorGeometry";
import { MissionPanel, systemOf, type Mission } from "./MissionPaths";
import "./software-maps.css";
import { diskFraction, solarImage } from "./solarImage";

type Pen=CanvasRenderingContext2D;
function glow(c:Pen,x:number,y:number,r:number,color:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color); g.addColorStop(.25,color+"77"); g.addColorStop(1,color+"00");
  c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
}
function surface(el:HTMLCanvasElement) {
  const w=el.clientWidth,h=el.clientHeight,d=Math.min(2,window.devicePixelRatio);
  el.width=Math.round(w*d); el.height=Math.round(h*d);
  const c=el.getContext("2d")!;
  c.scale(d,d);
  return {w,h,c};
}
type Nav=(s:number,p:number,coord?:string)=>void;
export function SoftwareGalaxy({galaxies,myCoord,fleets,onNavigate,memory}:{
  memory?:ChartMemory;
  galaxies:Gal[];myCoord:string;fleets:Mission[];onNavigate:Nav;
}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [pin,setPin]=useState(memory?.pin??"");
  const [chosen,choose]=useState(memory?.mission??"");
  const [motion,setMotion]=useState("");
  const [sector,setSector]=useState(memory?.sector??0);
  function navigate(s:number,p:number,coord?:string){
    if(memory){
      memory.pin=pin;
      memory.mission=chosen;
      memory.sector=sector||undefined;
      memory.pose=undefined;
    }
    onNavigate(s,p,coord);
  }
  const [ms,mp]=myCoord.split(":").map(Number);
  const sectors=Math.max(5,...galaxies.map(g=>g.setor));
  const parallels=Math.max(6,...galaxies.map(g=>g.paralelo));
  const target=galaxies.find(g=>g.coord===pin);
  const missions=fleets.filter(f=>f.totalShips>0 && f.status!=="idle" && f.origin && f.target);
  const selected=missions.find(f=>f.id===chosen)??missions[0];
  const go=(coord:string)=>{const [s,p]=coord.split(":").map(Number);navigate(s,p,coord);};
  const hits=useRef<{x:number;y:number;g:Gal}[]>([]);
  useEffect(()=>{
    const el=canvas.current!;
    function draw(){
      const {w,h,c}=surface(el);
      if(!w||!h)return;
      const small=w<680, ox=w/2,oy=h*(small?.53:.5);
      const k=Math.min(w/(small?40:44),h/31);
      const pos=(s:number,p:number)=>{
        const a=armPos(s,p,sectors,parallels);
        return {x:ox+a.x*k,y:oy-a.y*k};
      };
      let seed=173;
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      c.drawImage(galacticDust(sectors,parallels,small),ox-dustWidth*k/2,oy-dustHeight*k/2,dustWidth*k,dustHeight*k);
      c.globalCompositeOperation="lighter";
      for(let p=1;p<=parallels;p++){
        const r=k*(3.1+8.55*(p-1)/(parallels-1));
        c.beginPath(); c.ellipse(ox,oy,r*1.36,r,0,0,Math.PI*2);
        c.strokeStyle=p===mp?"#91aaff77":"#92ade334"; c.stroke();
      }
      for(let s=1;s<=sectors;s++){
        c.beginPath();
        for(let i=0;i<=90;i++){
          const a=pos(s,1+(parallels-1)*i/90);c.lineTo(a.x,a.y);
        }
        c.strokeStyle=s===ms || s===sector?"#8cfbea9f":"#78cbcc55";c.stroke();
      }
      for(let i=0;i<(small?5200:23000);i++){
        const a=pos(i%sectors+1,1+(rand()*1.23-.23)*(parallels-1));
        const r=k*(.34+rand()**2*3.6);
        c.fillStyle=i%6?"#c0dcff":"#fff1cb"; c.globalAlpha=rand()*.55;
        const size=.35+rand()*.95;
        c.fillRect(a.x+(rand()-rand())*r,a.y+(rand()-rand())*r,size,size);
      }
      c.globalAlpha=1;
      c.save(); c.translate(ox,oy);c.scale(1.5,1);
      glow(c,0,0,3*k,"#412843");glow(c,0,0,1.55*k,"#ea9160");glow(c,0,0,.72*k,"#ffe3af");
      c.fillStyle="white";c.beginPath();c.arc(0,0,k*.25,0,Math.PI*2);c.fill();c.restore();
      function path(from:string,to:string,color:string,active=false){
        if(from===to||![from,to].every(coord=>galaxies.some(g=>g.coord===coord)))return;
        c.beginPath();
        for(const v of corridor(from,to,sectors,parallels))c.lineTo(ox+v.x*k,oy-v.y*k);
        if(active){
          c.save();c.globalCompositeOperation="source-over";
          c.strokeStyle="#031223";c.lineWidth=6;c.stroke();c.restore();
        }
        c.strokeStyle=color;c.lineWidth=active?3:2;c.stroke();c.lineWidth=1;
      }
      if(pin) path(systemOf(myCoord),pin,"#ffe0a9");
      let route="";
      for(const f of fleets)if(f.status!=="idle" && f.origin && f.target && f.totalShips>0) {
        const back=f.status==="returning";
        const from=systemOf(back?f.target:f.origin),to=systemOf(back?f.origin:f.target);
        const color=back?"#40dfff":f.status==="scheduled"?"#ffce78":f.mission==="attack"?"#ff816e":"#54ebbe";
        const end=galaxies.find(g=>g.coord===to);
        if(!end)continue;
        if(f.status==="engaged" || f.status==="garrison"){
          const point=armPos(end.setor,end.paralelo,sectors,parallels);
          c.beginPath();c.arc(ox+point.x*k,oy-point.y*k,small?8:14,0,Math.PI*2);
          c.strokeStyle=color;c.stroke();continue;
        }
        if(from===to || !galaxies.some(g=>g.coord===from))continue;
        if(f.status==="scheduled")c.setLineDash([5,5]);
        path(from,to,color,f.id===selected?.id);
        c.setLineDash([]);
        if(f.id===selected?.id) {
          for(const coord of [from,to]){
            const [s,p]=coord.split(":").map(Number);
            const a=pos(s,p);
            c.beginPath();c.arc(a.x,a.y,small?7:12,0,Math.PI*2);
            c.lineWidth=coord===to?2:1;c.stroke();c.lineWidth=1;
          }
        }
        if(f.id===selected?.id && f.status!=="scheduled")
          route=corridor(from,to,sectors,parallels).map((p,i)=>(i?"L":"M")+(ox+p.x*k)+" "+(oy-p.y*k)).join(" ");
      }
      setMotion(route);
      c.globalCompositeOperation="source-over";
      c.textAlign="center";c.font="bold "+(small?9:12)+"px monospace";
      hits.current=galaxies.map(g=>{
        const {x,y}=pos(g.setor,g.paralelo);
        const color=g.isMine?"#ffdc72":g.hasAlly?"#54ffbe":"#afccff";
        const r=(small?2.3:4)*(g.isMine?1.4:g.planets?1:.75);
        glow(c,x,y,r*3.7,color);
        if(g.isMine||g.hasAlly){
          c.beginPath();c.arc(x,y,r*1.65,0,Math.PI*2);
          c.strokeStyle=color;c.lineWidth=1.2;c.stroke();
        }
        c.fillStyle=g.planets?"#fff5d7":color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
        if(pin===g.coord||sector===g.setor){c.strokeStyle=color;c.beginPath();c.arc(x,y,r+4,0,Math.PI*2);c.stroke();}
        c.lineWidth=3;c.strokeStyle="#040a14";c.strokeText(g.coord,x,y+r+(small?9:14));
        c.fillStyle=g.isMine||g.hasAlly?color:"#daeaff";c.fillText(g.coord,x,y+r+(small?9:14));
        return {x,y,g};
      });
      el.parentElement!.querySelectorAll<HTMLElement>(".sector-tag").forEach((tag,i)=>{
        const a=i*2*Math.PI/sectors;
        tag.style.left=Math.min(w-14,Math.max(14,ox+18.4*k*Math.cos(a)))+"px";
        tag.style.top=oy-13.65*k*Math.sin(a)+"px";
      });
    }
    const resize=new ResizeObserver(draw);resize.observe(el);draw();
    return ()=>resize.disconnect();
  },[galaxies,sectors,parallels,ms,mp,myCoord,pin,sector,fleets,selected?.id]);
  return <div className="g3d-wrap software-map">
    <canvas ref={canvas} aria-label="Galáxia em espiral" onClick={e=>{
      const {offsetX:x,offsetY:y}=e.nativeEvent;
      const dist=(p:{x:number;y:number})=>Math.hypot(x-p.x,y-p.y);
      const hit=hits.current.slice().sort((a,b)=>dist(a)-dist(b))[0];
      if(hit && dist(hit)<23)navigate(hit.g.setor,hit.g.paralelo);
    }}/>
    {motion && <svg aria-hidden="true" width="100%" height="100%" style={{position:"absolute",inset:0,pointerEvents:"none"}}>
      <g style={{filter:"drop-shadow(0 0 4px #78deff)",offsetPath:`path("${motion}")`,offsetDistance:`${selected?progress(selected)*100:0}%`,offsetAnchor:"0 0"}}>
        <path fill="#95ddfa" d="M-18 0 -4 -2 -4 2Z"/>
        <path fill="white" d="M8 0 -6 -4 -4 0 -6 4Z"/>
      </g>
    </svg>}
    {Array.from({length:sectors},(_,i)=><button className="sector-tag u3d-sector-btn" key={i} onClick={()=>{setSector(i+1);setPin("");}}><span>Setor </span>{i+1}</button>)}
    <div className="u3d-panel">
      <div className="u3d-panel-h">Galáxia</div>
      {[["Sistemas",galaxies.length],["Setores",sectors],["Planetas",galaxies.reduce((n,g)=>n+g.planets,0)]].map(([label,n])=><div className="u3d-row" key={label}><span>{label}</span><b>{n}</b></div>)}
      <div className="u3d-legend">
        <div><i className="u3d-dot" style={{background:"#ffdc72"}}/>Seu sistema</div>
        <div><i className="u3d-dot" style={{background:"#54ffbe"}}/>Tem aliado</div>
        <div><i className="u3d-dot" style={{background:"#afccff"}}/>Neutro</div>
        <div className="spiral-key"><div>Sistema · TEC · 50%</div><div>Mesmo setor ou paralelo · +2t · 75%</div><div>Ambos diferentes · +4t · 100%</div><small>% do combustível da frota</small></div>
      </div>
      <button className="system-home" onClick={()=>go(myCoord)}>Meu planeta · {myCoord}</button>
      <select aria-label="Traçar rota" value={pin} onChange={e=>{setPin(e.target.value);setSector(0);}}>
        <option value="">Traçar rota de {ms}:{mp}</option>
        {galaxies.map(g=><option value={g.coord} key={g.coord}>{g.coord} · +{g.distanceTicks} ticks</option>)}
      </select>
    </div>
    {target || sector ? <div className="u3d-sys-card">
      <button aria-label="Fechar seleção" onClick={()=>{setPin("");setSector(0);}}>×</button>
      {target ? <button onClick={()=>navigate(target.setor,target.paralelo)}>Entrar no sistema {target.coord} ›</button> :
        galaxies.filter(g=>g.setor===sector).map(g=><button key={g.coord} onClick={()=>navigate(g.setor,g.paralelo)}>{g.coord} · {g.planets} planetas</button>)}
    </div>:<div className="g3d-title" style={{left:"auto",right:16}}>selecione um setor ou sistema</div>}
    <MissionPanel missions={missions} selected={selected?.id??""} choose={choose} go={go}/>
  </div>;
}

export function SoftwareSector({planets,fleets,name,initialCoord,retry}:{
  planets:Planet3D[];fleets:Fleet3D[];name:string;initialCoord?:string;retry:()=>void;
}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [focus,setFocus]=useState(initialCoord);
  const selected=planets.find(p=>p.coord===focus);
  const formations=fleets.map(f=>f.ownUnits ? flightFormation({units:f.ownUnits,count:Math.min(3,f.ships??1),from:"",to:"",attack:f.mission==="attack",label:""}) : []);
  const patrols=new Map<number,number[]>();
  fleets.forEach((f,i)=>{
    if(!f.stationed)return;
    if(!patrols.has(f.toSlot))patrols.set(f.toSlot,[]);
    patrols.get(f.toSlot)!.push(i);
  });
  const scene=useRef({planets,fleets,selected,formations,patrols});
  scene.current={planets,fleets,selected,formations,patrols};
  const hits=useRef<{x:number;y:number;coord:string}[]>([]);
  const camera=useRef({yaw:0,pitch:.77,zoom:1});
  const drag=useRef<{x:number;y:number;moved:boolean}|null>(null);
  const skins=[...new Set(planets.map(p=>p.skin||"terra"))].sort().join(",");
  useEffect(()=>{
    const el=canvas.current!;
    const atlases=new Map<string,Atlas>();
    const photo=new Image();
    photo.src=solarImage;
    const diskCache=document.createElement("canvas");
    diskCache.width=0;
    const cache=new Map<string,{frame:number;image:HTMLCanvasElement}>();
    let stopped=false;
    for(const skin of skins.split(",").filter(Boolean)){
      const img=new Image();
      img.onload=()=>{
        if(stopped)return;
        const buffer=document.createElement("canvas");buffer.width=1024;buffer.height=512;
        const ctx=buffer.getContext("2d")!;
        ctx.drawImage(img,0,0,1024,512);
        atlases.set(skin,{pixels:ctx.getImageData(0,0,1024,512).data,width:1024,height:512});
      };
      img.src="/art/planets3d/uhd/"+skin+".webp";
    }
    let size=surface(el);
    const resize=new ResizeObserver(()=>{size=surface(el);});resize.observe(el);
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    let time=0;
    function frame(dt:number){
      if(!reduce.matches)time+=dt;
      const {c,w,h}=size;
      if(!w||!h)return;
      const {planets,fleets,selected}=scene.current;
      const {yaw,pitch,zoom}=camera.current;
      const radius=Math.max(25,...planets.map(p=>orbitFor(p.slot).radius));
      const scale=Math.min(w*.415,h*.47)*zoom/radius;
      const cx=selected && w>740?w*.36:w*.5,cy=selected && w<=740?h*.4:h*.53;
      function project(x:number,y:number,z:number){
        const depth=z*Math.cos(pitch)+y*Math.sin(pitch);
        const k=scale/(1-depth/(radius*3.5));
        return {x:cx+x*k,y:cy+(z*Math.sin(pitch)-y*Math.cos(pitch))*k,k,depth};
      }
      c.clearRect(0,0,w,h);
      const bodies=planets.map(p=>{
        const o=orbitFor(p.slot);
        const a=o.phase+time*o.speed+yaw;
        const v=orbitPoint(o,a);
        return {p,o,...project(v.x,v.y,v.z)};
      }).sort((a,b)=>a.depth-b.depth);
      if(!selected){
        c.lineWidth=1;
        for(const {p,o} of bodies){
          c.beginPath();
          for(let i=0;i<=120;i++){
            const v=orbitPoint(o,i*Math.PI/60);
            const pt=project(v.x,v.y,v.z);c.lineTo(pt.x,pt.y);
          }
          c.strokeStyle=p.status==="self"?"#80bfff66":"#8daec535";c.stroke();
        }
        const sun=Math.min(w,h)*.041*zoom;
        // Luz contínua com queda rápida junto à borda e uma coroa difusa.
        const halo=c.createRadialGradient(cx,cy,sun,cx,cy,sun*3.6);
        halo.addColorStop(0,"#ffce83cb");
        halo.addColorStop(.045,"#ffbf685f");
        halo.addColorStop(.16,"#ffac5126");
        halo.addColorStop(.42,"#ff9c430b");
        halo.addColorStop(1,"#ff9c4300");
        c.fillStyle=halo;
        c.fillRect(cx-4*sun,cy-4*sun,sun*8,sun*8);
        c.save();
        c.beginPath();c.arc(cx,cy,sun,0,Math.PI*2);c.clip();
        if(photo.naturalWidth && photo.complete){
          // Só reamostra a foto de 4096 px quando a escala do mapa muda.
          const pixels=Math.ceil(2*sun*c.getTransform().a);
          if(diskCache.width!==pixels){
            diskCache.width=diskCache.height=pixels;
            const ctx=diskCache.getContext("2d")!;
            const side=photo.naturalWidth*diskFraction, start=(photo.naturalWidth-side)/2;
            ctx.imageSmoothingQuality="high";
            ctx.filter="brightness(153%)";
            ctx.drawImage(photo,start,start,side,side,0,0,pixels,pixels);
          }
          c.drawImage(diskCache,cx-sun,cy-sun,sun*2,sun*2);
        }
        const disk=c.createRadialGradient(cx,cy,0,cx,cy,sun);
        disk.addColorStop(0,"#fff6c590");
        disk.addColorStop(.8,"#ffdc8075");
        disk.addColorStop(1,"#ffac4655");
        if(!photo.naturalWidth){c.fillStyle="#ffab32";c.fill();}
        c.fillStyle=disk;c.fill();c.restore();

        for(const [i,f] of fleets.entries()){
          const edge={x:f.side===1?w:0,y:h*(f.lane??.5)};
          const end=f.exiting?edge:bodies.find(b=>b.p.slot===f.toSlot);
          if(!end)continue;
          const start=bodies.find(b=>b.p.slot===f.fromSlot)??edge;
          const color=flightColor(f);
          c.strokeStyle=color;c.beginPath();
          if(f.stationed)continue;
          const mx=(start.x+end.x)/2,my=(start.y+end.y)/2+h*((f.lane??.5)-.62);
          c.moveTo(start.x,start.y);c.quadraticCurveTo(mx,my,end.x,end.y);c.stroke();
          const phase=(time*.31+i*.37)%1,inv=1-phase;
          glow(c,inv*inv*start.x+2*phase*inv*mx+phase*phase*end.x,
            inv*inv*start.y+2*phase*inv*my+phase*phase*end.y,6,color);
          const trim=f.side ? .09:Math.min(.31,32/Math.max(1,Math.hypot(end.x-start.x,end.y-start.y)));
          const t=trim+(1-2*trim)*(f.progress??.5),u=1-t;
          const x=u*u*start.x+2*u*t*mx+t*t*end.x,y=u*u*start.y+2*u*t*my+t*t*end.y;
          c.save();c.translate(x,y);c.rotate(Math.atan2(u*(my-start.y)+t*(end.y-my),u*(mx-start.x)+t*(end.x-mx)));
          const ships=scene.current.formations[i];
          if(!ships.length)shipMarker(c,undefined,8,color);
          ships.forEach(({name,scale},j)=>{
            const pose=wingPose(j,f.progress??.5);
            c.save();c.translate(-14*pose.trail,15*pose.lateral);
            shipMarker(c,name,12*scale,color);c.restore();
          });
          c.restore();
        }
      }
      hits.current=[];
      for(const b of bodies){
        const p=b.p;
        if(selected && p!==selected)continue;
        const x=selected?cx:b.x,y=selected?cy:b.y;
        const r=selected?Math.min(w,h)*(p.skin==="anelado" ? .18 : w<=740 ? .21 : .26):Math.max(8,b.o.size*b.k*1.5);
        function patrol(front:boolean){
          for(const i of scene.current.patrols.get(p.slot)??[]){
            const f=fleets[i];
            const angle=time*.22+i*2.4+p.slot;
            if((Math.sin(angle)>=0)!==front)continue;
            const radius=r*(p.skin==="anelado"?1.9:1.27)+(selected?8:12)+i%3*3;
            const tint=flightColor(f);
            c.save();c.translate(x+Math.cos(angle)*radius,y+.52*Math.sin(angle)*radius);
            c.rotate(Math.atan2(.52*Math.cos(angle),-Math.sin(angle)));
            const group=scene.current.formations[i];
            const scale=selected?Math.min(group.length?26:13,r*.23):8;
            glow(c,0,0,scale*1.6,tint);
            if(!group.length)shipMarker(c,undefined,scale*.72,tint);
            group.forEach(({name,scale:size},j)=>{
              const pose=wingPose(j,1);
              c.save();c.translate(-pose.trail*scale*1.6,pose.lateral*scale*1.7);
              shipMarker(c,name,scale*size,tint);c.restore();
            });
            c.restore();
          }
        }
        patrol(false);
        const color=p.status==="self"?"#83d1ff":p.status==="ally"?"#69f3bf":p.status==="enemy"?"#ffa183":"#d3e9ff";
        const atlas=atlases.get(p.skin||"terra");
        const ring=(start:number)=>{c.beginPath();c.ellipse(x,y,r*1.65,r*.49,-.28,start,start+Math.PI);c.strokeStyle="#eacda4bc";c.lineWidth=r*.31;c.stroke();};
        if(p.skin==="anelado")ring(Math.PI);
        c.save();c.shadowColor=color;c.shadowBlur=r*.33;
        if(atlas){
          const frame=Math.floor(time*(selected?8:2));
          const n=selected?Math.min(640,Math.ceil(r*2)):64;
          const key=p.coord;
          const previous=cache.get(key);
          if(previous?.frame!==frame || previous.image.width!==n)cache.set(key,{frame,image:globe(atlas,(time*.017)%1,selected?-2.5:Math.atan2(cy-y,cx-x),n)});
          c.drawImage(cache.get(key)!.image,x-r,y-r,r*2,r*2);
        }else{
          const g=c.createRadialGradient(x-r*.4,y-r*.4,0,x,y,r);
          g.addColorStop(0,color);g.addColorStop(1,"#061525");c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill();
        }
        c.restore();if(p.skin==="anelado")ring(0);
        patrol(true);
        c.font="600 "+(w<600?11:14)+"px system-ui";c.textAlign="center";
        const label=p.slot+" · "+p.name;
        const pad=Math.min(w/2,c.measureText(label).width/2+5);
        const tx=Math.max(pad,Math.min(w-pad,x)),ty=y-r-9;
        c.lineWidth=3;c.strokeStyle="#030811";c.strokeText(label,tx,ty);c.fillStyle=color;c.fillText(label,tx,ty);
        hits.current.push({x,y,coord:p.coord});
      }
    }
    const loop=sceneLoop(el,40,frame,()=>true);
    return ()=>{stopped=true;loop.stop();resize.disconnect();};
  },[skins]);
  return <div className="g3d-wrap software-map">
    <canvas ref={canvas} aria-label="Órbitas do sistema" style={{touchAction:"none",cursor:"grab"}}
      onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}}
      onPointerMove={e=>{
        const d=drag.current;if(!d)return;
        const dx=e.clientX-d.x,dy=e.clientY-d.y;
        if(!d.moved && Math.hypot(dx,dy)<4)return;
        d.moved=true;d.x=e.clientX;d.y=e.clientY;
        camera.current.yaw+=dx*.008;camera.current.pitch=Math.min(1.42,Math.max(.25,camera.current.pitch+dy*.006));
      }}
      onPointerCancel={()=>drag.current=null}
      onPointerUp={e=>{
        if(drag.current && !drag.current.moved){
          const {offsetX:x,offsetY:y}=e.nativeEvent;
          const hit=hits.current.find(p=>Math.hypot(x-p.x,y-p.y)<26);
          setFocus(selected?undefined:hit?.coord);
        }
        drag.current=null;
      }}/>
    <div className="g3d-title">{name}</div>
    {!selected && <FlightLabels fleets={fleets}/>}
    <div className="sector-camera">
      <button onClick={()=>camera.current.zoom=Math.max(.65,camera.current.zoom/1.2)} aria-label="Afastar">−</button>
      <button onClick={()=>camera.current.zoom=Math.min(3,camera.current.zoom*1.2)} aria-label="Aproximar">+</button>
      <button onClick={retry}>Tentar WebGL</button>
    </div>
    {selected?<PlanetCard p={selected} fleets={fleets} onClose={()=>setFocus(undefined)}/>:<div className="g3d-picker">
      {planets.map(p=>
        <button key={p.coord} title={p.name} aria-label={"Focar "+p.name} onClick={()=>setFocus(p.coord)}>{p.slot}</button>)}
    </div>}
  </div>;
}
