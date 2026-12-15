import {type ComponentRef, type MutableRefObject, useLayoutEffect, useRef} from "react";
import {useThree} from "@react-three/fiber";
import {OrbitControls} from "@react-three/drei";
import {Vector3} from "three";

type Pose={eye:Vector3;center:Vector3};
export type ChartMemory={
  sector?:number;
  pin?:string;
  mission?:string;
  pose?:Pose;
  destination?:string;
};
export type CameraLink={
  memory:ChartMemory;
  travel:MutableRefObject<((coord:string,done:()=>void)=>void)|null>;
};

// Guarda só posições, sem reter a cena ou o contexto WebGL do mapa anterior.
export function ChartCamera({link,sector}:{link:CameraLink;sector?:number}){
  const controls=useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera=useThree(s=>s.camera);
  const scene=useThree(s=>s.scene);
  const invalidate=useThree(s=>s.invalidate);
  const aspect=useThree(s=>Math.max(1,s.size.width)/Math.max(1,s.size.height));
  const min=sector?16:12;
  const max=sector?Math.max(140,40/aspect):Math.max(50,55/aspect);
  const initial=useRef(link.memory.sector===sector?link.memory.pose:undefined);
  useLayoutEffect(()=>{
    const c=controls.current!;
    const pose=initial.current;
    initial.current=undefined;
    const distance=sector?Math.max(31,33/aspect):Math.max(34,46/aspect);
    const normal=pose??{eye:new Vector3(0,0,distance),center:new Vector3()};
    let raf=0;
    function apply(view:Pose){
      camera.position.copy(view.eye);
      c.target.copy(view.center);
      camera.lookAt(view.center);
      camera.updateMatrixWorld();
      invalidate();
    }
    function move(start:Pose,end:Pose,done?:()=>void){
      cancelAnimationFrame(raf);
      if(matchMedia("(prefers-reduced-motion: reduce)").matches){
        c.enabled=true;
        apply(end);
        done?.();
        return;
      }
      const view={eye:new Vector3(),center:new Vector3()};
      const began=performance.now();
      c.enabled=false;
      function frame(now:number){
        const t=Math.min(1,Math.max(0,(now-began)/480));
        const u=t*t*(3-2*t);
        view.eye.lerpVectors(start.eye,end.eye,u);
        view.center.lerpVectors(start.center,end.center,u);
        apply(view);
        if(t<1)raf=requestAnimationFrame(frame);
        else {c.enabled=true;done?.();}
      }
      apply(start);
      raf=requestAnimationFrame(frame);
    }
    function closeup(coord:string,from:Pose){
      const node=scene.getObjectByName("system-"+coord);
      if(!node)return;
      const center=node.getWorldPosition(new Vector3());
      const eye=from.eye.clone().sub(from.center).setLength(sector?7:5);
      if(!sector)eye.y-=1.2;
      return {eye:eye.add(center),center};
    }
    const near=pose && link.memory.destination && closeup(link.memory.destination,pose);
    if(near)move(near,normal);
    else apply(normal);
    link.travel.current=(coord,done)=>{
      const start={eye:camera.position.clone(),center:new Vector3(c.target.x,c.target.y,c.target.z)};
      const target=closeup(coord,start);
      link.memory.pose=start;
      link.memory.destination=coord;
      if(target)move(start,target,done);
      else done();
    };
    return ()=>{
      cancelAnimationFrame(raf);
      c.enabled=true;
      link.travel.current=null;
    };
  },[aspect,camera,scene,invalidate,link,sector]);
  return <OrbitControls ref={controls} enablePan={!sector} enableRotate
    minDistance={min} maxDistance={max}
    minPolarAngle={sector?Math.PI*.2:1.19} maxPolarAngle={sector?Math.PI*.8:1.95}
    minAzimuthAngle={sector?-Infinity:-.45} maxAzimuthAngle={sector?Infinity:.45}/>;
}
