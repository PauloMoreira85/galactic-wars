import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { UnitItem } from "../api";
import { SceneBoundary, Vessel } from "./ShipScene";
import { OrbitalDock } from "./OrbitalDock";
import { ReliefShip } from "./ReliefShip";
import { Ship } from "./OrbitalWorld";
import { shipModels } from "../shipModels";
import { shipSlug } from "./ShipIcon";
import { PlanetUltra } from "./PlanetUltra";
import { RotatingPlanet } from "./RotatingPlanet";

type Props = {skin:string; shipyard:boolean; producing:boolean; units:UnitItem[]};

function Formation({skin,shipyard,producing,units,moving}:Props & {moving:boolean}) {
  const orbit=useRef<Group>(null);
  const dock=useRef<Group>(null);
  const ships=units.filter(u=>u.count>0).sort((a,b)=>b.count-a.count).slice(0,3);
  useFrame((_,dt)=>{
    if(!moving) return;
    const step=Math.min(dt,.05);
    if(orbit.current) orbit.current.rotation.y+=step*.075;
    if(dock.current) dock.current.rotation.y+=step*.045;
  });
  const radius=skin==="anelado"?1.88:1.27;
  return <>
    {shipyard && <group rotation={[.27,0,-.12]}>
      <group ref={dock} rotation={[0,-.95,0]}>
        <group position={[radius+.16,0,0]} scale={.88}><OrbitalDock active={producing}/></group>
      </group>
    </group>}
    <group rotation={[-.16,0,-.18]}>
      <group ref={orbit} rotation={[0,-2.04,0]}>
        {ships.map((u,i)=>{
          const model=shipModels.get(u.name);
          const size=({Ca:.12,Co:.15,Fr:.18,De:.21,Cr:.23,Na:.26} as Record<string,number>)[u.classe] ?? .16;
          const fallback=<Ship color="#63dcff"/>;
          return <group key={u.name} rotation={[0,-i*.18,0]}>
            <group position={[radius,i===1 ? .14 : i===2 ? -.12 : 0,0]} rotation={[.96,Math.PI,0]} scale={size}>
              <SceneBoundary fallback={fallback}>
                <Suspense fallback={fallback}>
                  {model ? <group scale={.34}><Vessel model={model} moving={false}/></group> :
                    <ReliefShip slug={shipSlug(u.name)}/>}
                </Suspense>
              </SceneBoundary>
            </group>
          </group>;
        })}
      </group>
    </group>
  </>;
}

export default function CommandPlanet(props:Props) {
  const {skin}=props;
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
  const thumbnail=<RotatingPlanet skin={skin}/>;
  if(ready===null) return thumbnail;
  return <SceneBoundary fallback={thumbnail}>
    {!ready && thumbnail}
    <div className="command-render" style={{opacity:ready?1:0}}>
      <Canvas camera={{position:[0,.12,skin==="anelado"?6.15:4.45],fov:41}} dpr={[1,2]}
        frameloop={moving?"always":"demand"} gl={{alpha:true,antialias:true}}>
        <hemisphereLight intensity={1.1}/>
        <directionalLight position={[0,4,5]} intensity={2.2} color="#d8f3ff"/>
        <directionalLight position={[-4,2,2]} intensity={2.4}/>
        <directionalLight position={[3,1,-2]} intensity={1.5} color="#91d9ff"/>
        <Formation {...props} moving={moving}/>
        <group rotation={[skin==="anelado" ? .35:.15,-.52,-.24]}>
          <Suspense fallback={null}><PlanetUltra skin={skin} spin={moving} onReady={setReady}/></Suspense>
        </group>
      </Canvas>
    </div>
  </SceneBoundary>;
}
