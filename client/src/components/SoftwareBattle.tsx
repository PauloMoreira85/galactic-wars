import {useEffect,useRef} from "react";
import {sceneLoop} from "./sceneLoop";
import {shipModels} from "../shipModels";
import {shipMarker} from "./shipMarker";
import {battleFrame,duration,type BattleEvent,type Pair} from "./battleScene";

type Props={
  event:BattleEvent; pair:Pair; index:number; playing:boolean;
  time:{current:number}; change:(index:number)=>void; skin?:string;
};

export function SoftwareBattle(props:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const state=useRef(props);
  state.current=props;
  const pictures=useRef(new Map<string,HTMLCanvasElement>());
  const loop=useRef<ReturnType<typeof sceneLoop>|null>(null);
  useEffect(()=>{loop.current?.wake();});
  const {pair,skin}=props;
  useEffect(()=>{
    let active=true;
    async function project(){
      const {loadHull}=await import("./softwareHull");
      for(const side of [pair.left,pair.right]){
        if(!active)return;
        const slug=shipModels.get(side.name);
        if(!slug || pictures.current.has(side.name))continue;
        try {
          const render=await loadHull(slug);
          if(!active)return;
          pictures.current.set(side.name,render(Math.PI/2,1,272));
          if(pictures.current.size>6){
            const old=[...pictures.current.keys()].find(name=>name!==pair.left.name && name!==pair.right.name);
            if(old)pictures.current.delete(old);
          }
          loop.current?.wake();
        }catch{ /* Mantém a planta do modelo. */ }
      }
    }
    void project().catch(()=>{});
    return ()=>{active=false;};
  },[pair]);
  useEffect(()=>{
    const el=canvas.current!,c=el.getContext("2d")!;
    const planet=new Image();
    function frame(dt:number){
      const {playing,time,change,index,event,pair}=state.current;
      if(playing){
        time.current+=dt;
        if(time.current>=(index+1)*duration){
          time.current=(index+1)*duration-.0001;
          change(index+1);
          return;
        }
      }
      const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio,2);
      if(!w||!h)return;
      if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
        el.width=Math.round(w*d);el.height=Math.round(h*d);
      }
      c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
      if(planet.naturalWidth){
        c.save();c.globalAlpha=.72;c.drawImage(planet,-w*.08,h*.66,w*1.16,w*1.16);c.restore();
      }
      const f=battleFrame(event,time.current);
      const k=Math.min(w/7,h/4.2)*(1+f.advance*.12);
      c.translate(w/2,h*.5);c.scale(k,k);
      function draw(side:Pair["left"],pose:typeof f.left,sign:number){
        const hull=pictures.current.get(side.name);
        c.save();c.translate(pose.x,-pose.y+pose.z*.36);
        c.scale(sign,1);c.rotate(.12*Math.sin(f.u*Math.PI*2)+pose.bank*.32);
        for(let i=Math.min(3,side.count)-1;i>=0;i--){
          const scale=side.scale*(i ? .6 : .82);
          c.save();c.translate(i?-.79:0,i===0?0:i===1?-.72:.72);
          if(hull)c.drawImage(hull,-scale,-scale,2*scale,2*scale);
          else shipMarker(c,side.name,scale,f.beam);
          c.restore();
        }
        c.restore();
      }
      draw(pair.left,f.left,1);draw(pair.right,f.right,-1);
      const x=f.from.x,y=-f.from.y+f.from.z*.36;
      const tx=f.target.x,ty=-f.target.y+f.target.z*.36-(f.hit?0:1);
      c.save();c.globalCompositeOperation="lighter";
      c.shadowColor=f.beam;c.shadowBlur=10*d;
      for(const shot of f.bolts){
        if(!shot.visible)continue;
        c.beginPath();
        c.moveTo(x+(tx-x)*(shot.t-.12),y+(ty-y)*(shot.t-.12)+shot.offset);
        c.lineTo(x+(tx-x)*shot.t,y+(ty-y)*shot.t+shot.offset);
        c.lineCap="round";c.strokeStyle=f.beam;c.lineWidth=.052;c.stroke();
        c.strokeStyle="white";c.lineWidth=.018;c.stroke();
      }
      const v=f.impact;
      if(f.hit && v>0 && v<1){
        const pull=event.action==="assim"?v*v:0;
        c.translate(tx+(x-tx)*pull,ty+(y-ty)*pull);
        const r=(.12+Math.sqrt(v))*(1-.82*pull);
        c.globalAlpha=1-v;c.shadowBlur=0;
        const glow=c.createRadialGradient(0,0,0,0,0,r);
        glow.addColorStop(0,"white");glow.addColorStop(.3,f.color);glow.addColorStop(1,f.color+"00");
        c.fillStyle=glow;c.fillRect(-r,-r,r*2,r*2);
        c.lineWidth=.023;c.strokeStyle=f.color;
        if(event.action==="destroy"){
          c.beginPath();
          for(let i=0;i<52;i++){
            const a=i*2.4,l=r*(.38+(i*23%31)/25);
            c.moveTo(Math.cos(a)*l,Math.sin(a)*l);c.lineTo(Math.cos(a)*l*1.14,Math.sin(a)*l*1.14);
          }
          c.stroke();
        }else for(let i=1;i<=3;i++){
          c.beginPath();c.ellipse(0,0,r,r*.46,i+v*4,0,2*Math.PI);c.stroke();
        }
      }
      c.restore();
    }
    const current=loop.current=sceneLoop(el,33,frame,()=>state.current.playing);
    planet.onload=current.wake;
    if(skin)planet.src="/art/planets3d/thumbs/"+skin+".webp";
    return ()=>{planet.onload=null;current.stop();};
  },[skin]);
  return <canvas ref={canvas} aria-label="Combate em modo leve" style={{display:"block",width:"100%",height:"100%"}}/>;
}
