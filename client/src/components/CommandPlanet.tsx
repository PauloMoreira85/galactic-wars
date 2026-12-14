import { Suspense, useEffect, useRef, useState } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { SceneBoundary } from "./ShipScene";
import { PlanetUltra } from "./PlanetUltra";
import { RotatingPlanet } from "./RotatingPlanet";

export default function CommandPlanet({skin}:{skin:string}) {
  const [ready,setReady]=useState<boolean|null>(false);
  const [moving,setMoving]=useState(false);
  const viewport=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible=true;
    const update=()=>setMoving(visible && !reduce.matches && !document.hidden);
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();});
    if(viewport.current) observer.observe(viewport.current);
    update();
    reduce.addEventListener?.("change",update);
    document.addEventListener("visibilitychange",update);
    return ()=>{
      observer.disconnect();
      reduce.removeEventListener?.("change",update);
      document.removeEventListener("visibilitychange",update);
    };
  },[]);
  const thumbnail=<RotatingPlanet skin={skin}/>;
  if(ready===null) return thumbnail;
  return <SceneBoundary fallback={thumbnail}>
    {!ready && thumbnail}
    <div ref={viewport} className="command-render" style={{opacity:ready?1:0}}>
      <Canvas camera={{position:[0,.12,skin==="anelado"?6.15:4.45],fov:41}} dpr={[1,2]}
        frameloop={moving?"always":"demand"} gl={{alpha:true,antialias:true}}>
        <hemisphereLight intensity={1.1}/>
        <directionalLight position={[0,4,5]} intensity={2.2} color="#d8f3ff"/>
        <directionalLight position={[-4,2,2]} intensity={2.4}/>
        <directionalLight position={[3,1,-2]} intensity={1.5} color="#91d9ff"/>
        <group rotation={[skin==="anelado" ? .35:.15,-.52,-.24]}>
          <Suspense fallback={null}><PlanetUltra skin={skin} spin={moving} onReady={setReady}/></Suspense>
        </group>
      </Canvas>
    </div>
  </SceneBoundary>;
}
