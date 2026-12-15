import {shipMarker} from "./shipMarker";
import {useEffect,useRef} from "react";
import {Vector3} from "three";
import {flightPoint,flightPlan} from "./flightPath";
import {globe} from "./softwareGlobe";
import {flightFormation,wingPose} from "./flightFormation";
import {shipModels} from "../shipModels";
import type {RouteProps} from "./Route3D";

type Props={
  route:RouteProps; skins:(string|undefined)[]; playing:boolean; follow:boolean;
  time:{current:number}; slider:{current:HTMLInputElement|null};
  select:(i:number)=>void; finish:()=>void;
};

// Visão orbital por software. Projeta o mesmo plano de voo usado pela câmera WebGL.
export function SoftwareVoyage(props:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const state=useRef(props);
  state.current=props;
  const {route,skins}=props;
  useEffect(()=>{
    const el=canvas.current!;
    const c=el.getContext("2d")!;
    const {span,duration,phases}=flightPlan(route.from,route.to);
    const formation=flightFormation(route);
    const hulls=new Map<string,HTMLCanvasElement>();
    let active=true;
    // Uma projeção por modelo, em série, sem manter as malhas na memória do celular.
    async function prepare(){
      if(!route.units || !formation.length)return;
      const {loadHull}=await import("./softwareHull");
      for(const name of new Set(formation.map(s=>s.name))){
        if(!active)return;
        const model=name && shipModels.get(name);
        if(!name || !model)continue;
        try{
          const draw=await loadHull(model);
          if(active)hulls.set(name,draw(Math.PI/2,1.08,320));
        }catch{ /* A planta continua disponível se o GLB falhar. */ }
      }
    }
    void prepare().catch(()=>{});
    const planets:HTMLCanvasElement[]=[];
    const images=skins.map((skin,i)=>{
      const img=new Image();
      img.onload=()=>{
        const tmp=document.createElement("canvas");
        tmp.width=1024;tmp.height=512;
        const ctx=tmp.getContext("2d")!;
        ctx.drawImage(img,0,0,1024,512);
        planets[i]=globe({pixels:ctx.getImageData(0,0,1024,512).data,width:1024,height:512},.2,i?3.7:-.55,384);
      };
      if(skin)img.src="/art/planets3d/uhd/"+skin+".webp";
      return img;
    });
    let raf=0,last=performance.now(),previous=-1;
    const v=new Vector3();
    function frame(now:number){
      raf=requestAnimationFrame(frame);
      if(document.hidden || now-last<32)return;
      const {playing,time,slider,select,finish}=state.current;
      if(playing){
        time.current=Math.min(duration,time.current+Math.min(.1,(now-last)/1000));
        if(time.current>=duration)finish();
      }
      last=now;
      const p=time.current/duration;
      if(slider.current)slider.current.value=String(Math.round(p*1000));
      let phase=0;
      while(phase+1<phases.length && p>=phases[phase+1].at)phase++;
      if(phase!==previous){previous=phase;select(phase);}
      const w=el.clientWidth,h=el.clientHeight;
      if(!w || !h)return;
      const d=Math.min(devicePixelRatio,2);
      if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
        el.width=Math.round(w*d);el.height=Math.round(h*d);
      }
      c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
      const follow=state.current.follow && !!route.units;
      function point(t:number){
        flightPoint(t,span,v);
        const axis=Math.max(-span,Math.min(v.x,span));
        return [w*(.5+.31*axis/span+.042*(v.x-axis)),h*(.5-.12*axis/span+.07*v.z-.12*v.y)];
      }
      const [x,y]=point(p),[nx,ny]=point(p+.001);
      const angle=Math.atan2(ny-y,nx-x);
      const zoom=follow?3.25:1;
      if(follow){
        c.translate(w*.52,h*.55);
        c.scale(zoom,zoom);
        c.translate(-x,-y);
      }
      const radius=w*.086;
      for(let i=0;i<2;i++){
        const x=w*(i?.81:.19),y=h*(i?.38:.62);
        c.save();c.shadowColor="#6dbdff";c.shadowBlur=16;
        if(planets[i])c.drawImage(planets[i],x-radius,y-radius,radius*2,radius*2);
        else{
          const g=c.createRadialGradient(x-radius*.4,y-radius*.4,0,x,y,radius);
          g.addColorStop(0,"#9baebe");g.addColorStop(1,"#081123");
          c.fillStyle=g;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();
        }
        c.restore();
        if(follow)continue;
        c.fillStyle="#deefff";c.textAlign="center";c.font="bold 13px monospace";
        c.fillText(i?route.to:route.from,x,y-radius-10);
      }
      const color=route.returning?"#80dfff":route.attack?"#ff896b":"#55efba";
      c.strokeStyle=color;c.lineWidth=1.4;c.beginPath();
      for(let i=0;i<=150;i++){
        const [x,y]=point(i/150);c.lineTo(x,y);
      }
      if(!follow)c.stroke();
      c.save();c.translate(x,y);c.rotate(angle);
      const size=follow?Math.min(w*.101,h*.14)/zoom:Math.max(6,w*.019);
      c.scale(size,size);
      formation.forEach(({scale,name},i)=>{
        const pose=wingPose(i,p);
        c.save();c.translate(-pose.trail*1.46,pose.lateral*1.62);
        const hull=name && hulls.get(name);
        if(hull){
          c.scale(scale,scale*Math.cos(pose.roll));
          const tail=-1.04-.76*pose.thrust;
          const glow=c.createLinearGradient(tail,0,-.5,0);
          glow.addColorStop(0,"#38afff00");glow.addColorStop(.72,"#54dfffaa");glow.addColorStop(1,"white");
          c.fillStyle=glow;c.beginPath();c.moveTo(tail,0);c.lineTo(-.5,.085);c.lineTo(-.5,-.085);c.fill();
          c.drawImage(hull,-1,-1,2,2);
        }else shipMarker(c,name,scale,color);
        c.restore();
      });
      c.restore();
    }
    raf=requestAnimationFrame(frame);
    return ()=>{active=false;cancelAnimationFrame(raf);images.forEach(img=>img.onload=null);};
  },[route.from,route.to,route.units,route.count,route.models,route.attack,route.returning,skins]);
  return <canvas aria-label="Rota orbital simplificada" ref={canvas} style={{width:"100%",height:"100%",display:"block"}}/>;
}
