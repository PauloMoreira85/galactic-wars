import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { DoubleSide, type Group } from "three";
import type { UnitItem } from "../api";
import { SceneBoundary, Vessel } from "./ShipScene";
import { OrbitalDock } from "./OrbitalDock";
import { ReliefShip } from "./ReliefShip";
import { Ship } from "./OrbitalWorld";
import { shipModels } from "../shipModels";
import { shipSlug } from "./ShipIcon";
import { OrbitBackup, patrol, phases, shipSize } from "./OrbitBackup";
import { PlanetUltra } from "./PlanetUltra";
import { RotatingPlanet } from "./RotatingPlanet";

type Props = {skin:string; shipyard:boolean; producing:boolean; units:UnitItem[]};



function Formation({skin,shipyard,producing,units,moving}:Props & {moving:boolean}) {
  const orbit=useRef<Group>(null);
  const ships=patrol(units);
  const radius=skin==="anelado"?2.33:1.42;
  useFrame((_,dt)=>{
    if(moving && orbit.current) orbit.current.rotation.y+=Math.min(dt,.08)*.13*(1.42/radius)**1.5;
  });
  if(!ships.length && !shipyard) return null;
  return <group rotation={[.43,0,.29,"ZXY"]}>
    <mesh rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[radius-.003,radius+.003,240]}/>
      <meshBasicMaterial transparent opacity={.29} color="#d8e6fb" depthWrite={false} side={DoubleSide}/>
    </mesh>
    <group ref={orbit}>
      {shipyard && <group rotation={[0,-.33,0]}>
        <group position={[radius,0,0]} scale={skin==="anelado"?1.28:.93}>
          <OrbitalDock active={producing}/>
        </group>
      </group>}
      {ships.map((u,i)=>{
        const model=shipModels.get(u.name);
        const size=(shipSize[u.classe]??.21)*(skin==="anelado"?1.35:1);
        const fallback=<Ship color="#b2ebff"/>;
        return <group key={u.name} rotation={[0,phases[i],0]}>
          <group position={[radius,i===1 ? -.10 : i===2 ? .06 : 0,0]} rotation={[0,Math.PI,-.12]} scale={size}>
            <SceneBoundary fallback={fallback}>
              <Suspense fallback={fallback}>
                {model ? <group scale={.34}><Vessel model={model} moving={false}/></group> :
                  <ReliefShip slug={shipSlug(u.name)}/>}
              </Suspense>
            </SceneBoundary>
            <mesh position={[0,0,-.45]}>
              <sphereGeometry args={[.044,10,8]}/>
              <meshBasicMaterial color="#d8faff" toneMapped={false}/>
            </mesh>
          </group>
        </group>;
      })}
    </group>
  </group>;
}

export default function CommandPlanet(props:Props) {
  const {skin}=props;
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
    reduce.addEventListener("change",update);
    document.addEventListener("visibilitychange",update);
    return ()=>{
      observer.disconnect();
      reduce.removeEventListener("change",update);
      document.removeEventListener("visibilitychange",update);
    };
  },[]);
  const thumbnail=<RotatingPlanet skin={skin}/>;
  if(ready===null) return <OrbitBackup {...props}/>;
  return <SceneBoundary fallback={<OrbitBackup {...props}/>}>
    {!ready && thumbnail}
    <div ref={viewport} className="command-render" style={{opacity:ready?1:0}}>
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
