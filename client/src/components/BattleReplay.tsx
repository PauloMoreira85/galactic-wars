import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { useFrame } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import * as THREE from "three";
import { api } from "../api";
import { PlanetUltra } from "./PlanetUltra";
import { RockyWorld, WorldBoundary } from "./OrbitalWorld";
import { MapGuard, useLightMaps } from "./MapGuard";
import { SoftwareBattle } from "./SoftwareBattle";
import { battleFrame, combatPair, duration, effects, type Pair, type BattleEvent as Event } from "./battleScene";
import { Flagship, exhaust } from "./FlightHull";
import { useUHD } from "./useUHD";

type Report = Awaited<ReturnType<typeof api.combat>>["detail"];
type Clock={current:number};

function Squadron({side,sign}:{side:Pair["left"];sign:number}) {
  const drive=useRef(.35);
  return <group>
    {Array.from({length:Math.min(3,side.count)},(_,i)=>
      <group key={i} position={i===0?[0,0,0]:[(i===1?1:-1)*.94,.23,-.88]} scale={side.scale*(i===0?1:.7)}>
        <Flagship key={side.name} name={side.name} color={sign===1?"#ff8855":"#48dfed"} drive={drive}/>
      </group>)}
  </group>;
}

function Clash({event,time,pair}:{event:Event;time:Clock;pair:Pair}) {
  const left=useRef<THREE.Group>(null);
  const right=useRef<THREE.Group>(null);
  const spark=useRef<THREE.Group>(null);
  const pulse=useRef<THREE.Group>(null);
  const light=useRef<THREE.PointLight>(null);
  const flash=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=128;
    const c=canvas.getContext("2d")!;
    const gradient=c.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,"#ffffef");
    gradient.addColorStop(.18,"#ffe799d0");
    gradient.addColorStop(.49,"#ff71153a");
    gradient.addColorStop(1,"#ab240000");
    c.fillStyle=gradient;c.fillRect(0,0,128,128);
    return new THREE.CanvasTexture(canvas);
  },[]);
  useEffect(()=>()=>flash.dispose(),[flash]);
  const shards=useMemo(()=>{
    const p=new Float32Array(144*3);
    for(let i=0;i<144;i++){
      const z=1-2*(i+.5)/144, r=Math.sqrt(1-z*z), a=i*2.39996;
      const speed=.25+.8*((i*37)%53)/53;
      p.set([Math.cos(a)*r*speed,Math.sin(a)*r*speed,z*speed],3*i);
    }
    return p;
  },[]);
  const fragments=useMemo(()=>{
    const positions=new Float32Array(60*6);
    for(let i=0;i<60;i++){
      const len=.07+.22*((i*19)%29)/29;
      for(let j=0;j<3;j++){
        positions[6*i+j]=shards[3*i+j]*(1.25-len);
        positions[6*i+j+3]=shards[3*i+j]*1.25;
      }
    }
    return positions;
  },[shards]);
  const color=effects[event.action].color;
  const {beam,bolts}=battleFrame(event,0);
  const end=useMemo(()=>new THREE.Vector3(),[]);
  useFrame(({camera})=>{
    const l=left.current!,r=right.current!,s=spark.current!,p=pulse.current!;
    const t=time.current;
    const frame=battleFrame(event,t);
    const {left:L,right:R,impact:v,hit,advance}=frame;
    l.position.set(L.x,L.y,L.z);
    r.position.set(R.x,R.y,R.z);
    l.lookAt(r.position);r.lookAt(l.position);
    l.rotateZ(L.bank);r.rotateZ(R.bank);
    const a=event.side==="a"?l:r,b=event.side==="a"?r:l;
    end.copy(b.position);
    if(!hit)end.y+=1;
    p.children.forEach((shot,i)=>{
      const bolt=frame.bolts[i];
      shot.visible=bolt.visible;
      shot.position.lerpVectors(a.position,end,bolt.t);
      shot.position.y+=bolt.offset;
      shot.lookAt(end);
    });
    s.position.copy(b.position);
    s.visible=hit && v>0 && v<1;
    s.scale.setScalar(.16+Math.sqrt(v)*1.32);
    s.rotation.z=t;
    if(event.action==="assim"){
      s.position.lerp(a.position,v*v);
      s.scale.multiplyScalar(1-v*.85);
    }
    const fade=1-v;
    for(const child of s.children) {
      if("material" in child) (child.material as THREE.Material).opacity=fade*fade;
    }
    light.current!.intensity=s.visible ? 8*fade**3 : 0;
    const focus=hit?Math.sin(Math.PI*v)*.33:0;
    camera.position.set(1.4*Math.sin(t*.54),2.55+.4*Math.cos(t*.52),6.7-1.32*advance);
    camera.lookAt(b.position.x*focus,b.position.y*focus,0);
  });
  return <>
    <group ref={left}><Squadron side={pair.left} sign={1}/></group>
    <group ref={right}><Squadron side={pair.right} sign={-1}/></group>
    <group ref={pulse}>
      {bolts.map((_,i)=><group key={i}>
        <mesh scale={[.018,.018,.26]}><sphereGeometry args={[1,12,8]}/><meshBasicMaterial color="#fffcf2" toneMapped={false}/></mesh>
        <mesh scale={[.043,.043,.35]}><sphereGeometry args={[1,12,8]}/><meshBasicMaterial color={beam} transparent opacity={.58} blending={THREE.AdditiveBlending} depthWrite={false}/></mesh>
        <sprite scale={.46}><spriteMaterial map={exhaust()} color={beam} transparent blending={THREE.AdditiveBlending} depthWrite={false}/></sprite>
      </group>)}
    </group>
    <group ref={spark}>
      <pointLight ref={light} color={color} distance={3}/>
      {event.action==="destroy" ? <points>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[shards,3]}/></bufferGeometry>
        <pointsMaterial size={.058} color="#ffb14f" transparent depthWrite={false} blending={THREE.AdditiveBlending}/>
      </points> : <mesh>
        <icosahedronGeometry args={[.88,2]}/>
        <meshBasicMaterial wireframe color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending}/>
      </mesh>}
      {event.action==="destroy" && Array.from({length:22},(_,i)=>{
        const radius=.48*Math.sqrt(i/22);
        return <sprite key={i} position={[radius*Math.cos(i*2.4),radius*Math.sin(i*2.4),.35]} scale={.6-i*.013}>
          <spriteMaterial map={flash} color={i<5?"#fff5b6":"#ff7727"} transparent
            blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false}/>
        </sprite>;
      })}
      <sprite scale={2.2}><spriteMaterial color={color} map={event.action==="destroy"?flash:exhaust()} transparent depthWrite={false} blending={THREE.AdditiveBlending}/></sprite>
      {event.action==="destroy"?<lineSegments>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[fragments,3]}/></bufferGeometry>
        <lineBasicMaterial color="#ffcc74" transparent depthWrite={false} blending={THREE.AdditiveBlending}/>
      </lineSegments>:<mesh><torusGeometry args={[.84,.017,8,80]}/><meshBasicMaterial color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending}/></mesh>}
    </group>
  </>;
}

function Timeline({time,playing,index,change}:{time:Clock;playing:boolean;index:number;change:(i:number)=>void}) {
  useFrame(({scene},dt)=>{
    if(!playing || scene.getObjectByName("loading-hull"))return;
    time.current+=Math.min(.1,dt);
    if(time.current>=(index+1)*duration) {
      time.current=(index+1)*duration-.0001;
      change(index+1);
    }
  },-1);
  return null;
}

export default function BattleReplay({log,coord,attacker,defender}:Pick<Report,"attacker"|"defender"> & {log:Event[];coord:string}) {
  const [index,setIndex]=useState(0);
  const [playing,play]=useState(true);
  const [ended,finish]=useState(false);
  const [skin,setSkin]=useState<string>();
  const time=useRef(0);
  const uhd=useUHD("combate");
  const event=log[index];
  const pair=useMemo(()=>combatPair(event,attacker,defender),[event,attacker,defender]);
  const [failed,setFailed]=useState(false);
  const light=useLightMaps();
  const lite=failed || light;
  useEffect(()=>{
    const [g,s,slot]=coord.split(":").map(Number);
    if(!g||!s||!slot) return;
    let active=true;
    api.galaxy(g,s).then(data=>{
      const planet=data.slots.find(p=>p.slot===slot && p.occupied);
      if(active && planet) setSkin(planet.skin ?? "terra");
    }).catch(()=>{});
    return ()=>{active=false;};
  },[coord]);
  function jump(i:number,preview=false) {
    if(i>=log.length){play(false);finish(true);return;}
    time.current=(i+(preview ? .55 : 0))*duration;
    finish(false);
    setIndex(i);
  }
  return <>
    {lite?<div className="route-space"><SoftwareBattle {...{event,pair,index,playing,time,skin}} change={jump}/></div>:
    <MapGuard fallback={null} onFailure={()=>setFailed(true)}>
    <div className="route-space">
      <Canvas frameloop={playing?"always":"demand"} dpr={[1,2]} camera={{fov:40,position:[0,2,6]}} onCreated={root=>{uhd.renderer.current=root;}}>
        <Timeline time={time} index={index} change={jump} playing={playing}/>
        <hemisphereLight args={["#b6dbff","#514562",1.35]}/>
        <directionalLight position={[-4,5,2]} intensity={3}/>
        <directionalLight position={[4,2,-3]} intensity={2} color="#80bfff"/>
        <Stars radius={65} count={1600} factor={3} speed={0}/>
        <group position={[.5,-13.4,-6]} scale={6.7}>
          <WorldBoundary><Suspense fallback={<RockyWorld/>}>
            {skin?<PlanetUltra key={skin} skin={skin} spin={playing}/>:<RockyWorld/>}
          </Suspense></WorldBoundary>
        </group>
        <Clash event={event} time={time} pair={pair}/>
      </Canvas>
    </div></MapGuard>}
    <div className="voyage-track">
      <div className="battle-sides">
        <span style={{color:"#ff9878"}}>Ataque · {pair.left.name}</span>
        <span style={{color:"#76ecff"}}>Defesa · {pair.right.name}</span>
      </div>
      <input type="range" aria-label="Evento do combate" min={1} max={log.length} value={index+1}
        onChange={e=>{jump(Number(e.currentTarget.value)-1,true);play(false);}}/>
      <div>{ended?"Fim · ":""}{index+1}/{log.length} · {event.ship} → {event.target} · <b style={{color:effects[event.action].color}}>
        {event.amount>0 ? effects[event.action].name+" × "+event.amount.toLocaleString("pt-BR") : "Sem efeito"}
      </b></div>
    </div>
    <div className="world-actions">
      <button disabled={!index} onClick={()=>jump(index-1,!playing)}>Anterior</button>
      <button onClick={()=>{if(ended)jump(0);play(!playing);}}>{ended?"Repetir":playing?"Pausar":"Continuar"}</button>
      <button disabled={index===log.length-1} onClick={()=>jump(index+1,!playing)}>Próximo</button>
      {!lite && uhd.button}
    </div>
    <small>{lite && "Modo leve · "}Eventos do relatório em ordem. Formações, duração e posições ilustrativas. {skin?"Aparência atual do planeta.":"Planeta sem dados em cinza."}</small>
  </>;
}
