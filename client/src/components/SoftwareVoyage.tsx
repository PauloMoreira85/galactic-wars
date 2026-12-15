import {shipMarker} from "./shipMarker";
import {sceneLoop} from "./sceneLoop";
import {useEffect,useRef} from "react";
import {Vector3} from "three";
import {arrival,departure,flightPoint,flightPlan,transitPower} from "./flightPath";
import {globe} from "./softwareGlobe";
import {flightFormation,wingPose} from "./flightFormation";
import {shipModels} from "../shipModels";
import type {RouteProps} from "./Route3D";

type Props={
  route:RouteProps; skins:(string|undefined)[]; playing:boolean; follow:boolean;
  time:{current:number}; slider:{current:HTMLInputElement|null};
  select:(i:number)=>void; finish:()=>void;
  wake:{current:(()=>void)|null};
};

// Visão orbital por software. Projeta o mesmo plano de voo usado pela câmera WebGL.
export function SoftwareVoyage(props:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const state=useRef(props);
  state.current=props;
  useEffect(()=>{props.wake.current?.();});
  const {route,skins}=props;
  useEffect(()=>{
    const el=canvas.current!;
    const c=el.getContext("2d")!;
    const {span,duration,phases,local}=flightPlan(route.from,route.to);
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
          if(active){hulls.set(name,draw(Math.PI/2,1.08,320));loop.wake();}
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
        loop.wake();
      };
      if(skin)img.src="/art/planets3d/uhd/"+skin+".webp";
      return img;
    });
    let previous=-1;
    const v=new Vector3();
    function frame(dt:number){
      const {playing,time,slider,select,finish}=state.current;
      if(playing){
        time.current=Math.min(duration,time.current+dt);
        if(time.current>=duration)finish();
      }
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
        // Na segunda metade da órbita a nave volta a cruzar o eixo do trajeto.
        const axis=t>=arrival?span:t<=departure?-span:v.x;
        const u=(axis/span+1)*.5;
        return [w*(.5+.31*axis/span+.047*(v.x-axis)),h*(.62-.24*u*u*(3-2*u)+.07*v.z-.12*(v.y-.45))];
      }
      const [x,y]=point(p),[nx,ny]=point(p+.001);
      const angle=Math.atan2(ny-y,nx-x);
      const power=transitPower(p);
      const zoom=follow?2.6+.85*power:1;
      if(follow){
        if(!local && power>0){
          c.save();c.translate(w*.5,h*.5);c.rotate(angle);
          c.strokeStyle="rgba(183,221,255,"+(.45*power**3)+")";
          c.beginPath();
          for(let i=0;i<90;i++){
            const sx=((i*.61803+10-p*7)%1-.5)*w*1.6;
            const sy=((i*.41421)%1-.5)*h*1.7;
            c.moveTo(sx,sy);c.lineTo(sx+power**3*w*(.008+.004*(i%7)),sy);
          }
          c.stroke();c.restore();
        }
        c.translate(w*.5+w*.09*Math.cos(angle),h*.5+h*.12*Math.sin(angle));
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
      if(!follow){
        c.strokeStyle=color;c.lineWidth=1.4;c.beginPath();
        for(let i=0;i<=150;i++){
          const [x,y]=point(i/150);c.lineTo(x,y);
        }
        c.stroke();
      }
      c.save();c.translate(x,y);c.rotate(angle);
      const size=follow?Math.min(w*.101,h*.14)/zoom:Math.max(6,w*.019);
      c.scale(size,size);
      formation.forEach(({scale,name},i)=>{
        const pose=wingPose(i,p);
        c.save();c.translate(-pose.trail*1.46,pose.lateral*1.62);
        const hull=name && hulls.get(name);
        if(hull){
          c.scale(scale,scale*Math.cos(pose.roll));
          const tail=-1.04-(.2+.85*power)*pose.thrust;
          const glow=c.createLinearGradient(tail,0,-.5,0);
          glow.addColorStop(0,"#38afff00");glow.addColorStop(.72,"#54dfffaa");glow.addColorStop(1,"white");
          c.fillStyle=glow;c.beginPath();c.moveTo(tail,0);c.lineTo(-.5,.085);c.lineTo(-.5,-.085);c.fill();
          c.drawImage(hull,-1,-1,2,2);
        }else shipMarker(c,name,scale,color);
        c.restore();
      });
      c.restore();
    }
    const loop=sceneLoop(el,32,frame,()=>state.current.playing);
    props.wake.current=loop.wake;
    return ()=>{active=false;props.wake.current=null;loop.stop();images.forEach(img=>img.onload=null);};
  },[route.from,route.to,route.units,route.count,route.models,route.attack,route.returning,skins]);
  return <canvas aria-label="Rota orbital simplificada" ref={canvas} style={{width:"100%",height:"100%",display:"block"}}/>;
}
