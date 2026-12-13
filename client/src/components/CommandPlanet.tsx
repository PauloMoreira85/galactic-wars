import { Suspense, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { SceneBoundary } from "./ShipScene";
import { PlanetUltra } from "./PlanetUltra";

export default function CommandPlanet({skin}:{skin:string}) {
  const [ready,setReady]=useState<boolean|null>(false);
  const [moving,setMoving]=useState(false);
  useEffect(()=>{
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>setMoving(!reduce.matches && !document.hidden);
    update();
    reduce.addEventListener("change",update);
    document.addEventListener("visibilitychange",update);
    return ()=>{
      reduce.removeEventListener("change",update);
      document.removeEventListener("visibilitychange",update);
    };
  },[]);
  const thumbnail=<img src={`/art/planets3d/thumbs/${skin}.webp`} alt=""/>;
  return <SceneBoundary fallback={thumbnail}>
    {!ready && thumbnail}
    <div className="command-render" style={{opacity:ready?1:0}}>
      <Canvas camera={{position:[0,.12,skin==="anelado"?4.65:3.15],fov:41}} dpr={[1,2]}
        frameloop={moving?"always":"demand"} gl={{alpha:true,antialias:true}}>
        <hemisphereLight intensity={.46}/>
        <directionalLight position={[-4,2,2]} intensity={2.4}/>
        <group rotation={[skin==="anelado" ? .35:.15,-.52,-.24]}>
          <Suspense fallback={null}><PlanetUltra skin={skin} spin={moving} onReady={setReady}/></Suspense>
        </group>
      </Canvas>
    </div>
  </SceneBoundary>;
}
