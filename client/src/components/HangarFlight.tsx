import {useEffect,useRef,useState} from "react";
import {globe} from "./softwareGlobe";
import {loadHull} from "./softwareHull";
import {sceneLoop} from "./sceneLoop";

type Props={model:string; skin:string; launch:boolean; moving:boolean; failed:()=>void};
export default function HangarFlight({model,skin,launch,moving,failed}:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const loop=useRef<ReturnType<typeof sceneLoop>|null>(null);
  const [loading,setLoading]=useState(true);
  const view=useRef({yaw:.72,pitch:.45,moving,launch,time:0,drag:false,x:0,y:0});
  useEffect(()=>{
    const v=view.current;
    if(v.launch!==launch)v.time=0;
    v.moving=moving;
    v.launch=launch;
    loop.current?.wake();
  },[moving,launch]);
  useEffect(()=>{
    const el=canvas.current!,c=el.getContext("2d")!;
    const v=view.current;
    let dirty=true,disposed=false;
    let planet:HTMLCanvasElement|undefined;
    const photo=new Image();
    photo.onload=()=>{
      const temp=document.createElement("canvas");
      temp.width=1024;temp.height=512;
      const ctx=temp.getContext("2d")!;
      ctx.drawImage(photo,0,0,1024,512);
      planet=globe({width:1024,height:512,pixels:ctx.getImageData(0,0,1024,512).data},.2,-.72,960);
      dirty=true;
      loop.current?.wake();
    };
    photo.src="/art/planets3d/uhd/"+skin+".webp";
    loadHull(model).then(render=>{
      if(disposed)return;
      setLoading(false);
      let prev="";
      function draw(dt:number){
        if(v.moving&&!v.drag){
          if(v.launch)v.time=(v.time+dt)%12;
          else v.yaw+=dt*.32;
        }
        const ratio=Math.min(2,devicePixelRatio,1200/el.clientWidth);
        const w=Math.round(el.clientWidth*ratio),h=Math.round(el.clientHeight*ratio);
        const key=[w,h,v.launch,v.time,v.pitch,v.yaw].join("/");
        if(!w||!h||(!dirty&&key===prev))return;
        prev=key;dirty=false;
        if(el.width!==w || el.height!==h){el.width=w;el.height=h;}
        c.clearRect(0,0,w,h);
        const t=v.time/12;
        const p=t*t*(3-2*t);
        const radius=w*(v.launch ? .51-.28*p:.42);
        const cx=v.launch?w*(.06-.24*p):0,cy=v.launch?h*(.88-.12*p):h*1.15;
        if(planet){
          c.save();c.shadowColor="#729fe6";c.shadowBlur=w*.035;
          c.drawImage(planet,cx-radius,cy-radius,radius*2,radius*2);
          c.restore();
        }
        const span=v.launch?w*(.13+.57*p):Math.min(w,h)*.95;
        const yaw=v.launch?1.35+.94*p:v.yaw;
        const pitch=v.launch ? .65-.33*p:v.pitch;
        const ship=render(yaw,pitch,Math.max(100,Math.min(840,Math.ceil(span/64)*64)));
        c.save();
        if(v.launch){
          c.globalAlpha=Math.min(1,(1-t)*12,t*18);
          const a=-1.32+.94*p;
          const orbit=radius+.08*w;
          const x=cx+Math.cos(a)*orbit,y=cy+Math.sin(a)*orbit;
          c.translate(x+(w*.76-x)*p,y+(h*.38-y)*p);
          c.rotate(-.16-.19*p);
        }else c.translate(w*.5,h*.46);
        c.drawImage(ship,-span/2,-span/2,span,span);
        c.restore();
      }
      loop.current=sceneLoop(el,40,draw,()=>v.moving&&!v.drag);
    }).catch(()=>{if(!disposed)failed();});
    return ()=>{disposed=true;photo.onload=null;loop.current?.stop();loop.current=null;};
  },[model,skin,failed]);
  return <>
    <canvas ref={canvas} aria-label={launch?"Decolagem 3D":"Modelo 3D interativo"}
      style={{width:"100%",height:"100%",touchAction:launch?"auto":"none"}}
      onPointerDown={e=>{if(!launch){Object.assign(view.current,{drag:true,x:e.clientX,y:e.clientY});e.currentTarget.setPointerCapture(e.pointerId);}}}
      onLostPointerCapture={()=>{view.current.drag=false;loop.current?.wake();}}
      onPointerMove={e=>{
        const v=view.current;
        if(v.drag&&!launch){v.yaw+=(e.clientX-v.x)*.012;v.pitch=Math.max(-1.55,Math.min(1.55,v.pitch+(e.clientY-v.y)*.012));v.x=e.clientX;v.y=e.clientY;loop.current?.wake();}
      }}/>
    {loading && <span style={{position:"absolute",color:"white"}}>Carregando modelo 3D…</span>}
  </>;
}
