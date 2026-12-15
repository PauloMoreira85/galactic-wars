import { useUHD } from "./useUHD";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls, Stars } from "@react-three/drei";
import { AdditiveBlending, Group, MathUtils, Vector3, PointLight, BufferAttribute, LineBasicMaterial } from "three";
import { api } from "../api";
import { flightFormation, wingPose } from "./flightFormation";
import { PlanetUltra } from "./PlanetUltra";
import { WorldBoundary, RockyWorld } from "./OrbitalWorld";
import { MapGuard, setLightMaps, useLightMaps } from "./MapGuard";
import { SoftwareVoyage } from "./SoftwareVoyage";
import { Flagship } from "./FlightHull";
import { departure, arrival, flightPlan, flightPoint, orbitAngle, transitPower } from "./flightPath";
import type { RouteProps } from "./Route3D";

export { Flagship, exhaust } from "./FlightHull";

type Plan = ReturnType<typeof flightPlan>;
type Playback = {
  time: {current:number}; slider:{current:HTMLInputElement|null}; plan:Plan;
  select:(phase:number)=>void; finish:()=>void;
};

// Partículas em profundidade. A posição depende do relógio do replay, inclusive ao arrastar.
function TransitDust({playback}:{playback:Playback}) {
  const material=useRef<LineBasicMaterial>(null);
  const lines=useMemo(()=>new BufferAttribute(new Float32Array(160*6),3),[]);
  useFrame(()=>{
    if (!material.current) return;
    const t=playback.time.current/playback.plan.duration;
    const strength=MathUtils.smoothstep(t,.28,.46)*(1-MathUtils.smoothstep(t,.54,.72));
    material.current.opacity=.52*strength;
    if (!strength) return;
    for(let i=0;i<160;i++) {
      const x=((i*.618+t*6)%1-.5)*18;
      const angle=i*2.4;
      const r=1.55+(i*1.713%6);
      const y=1.3+r*Math.sin(angle), z=3.45+r*Math.cos(angle);
      lines.setXYZ(i*2,x,y,z);
      lines.setXYZ(i*2+1,x+.03+strength*(.2+(i%9)*.07),y,z);
    }
    lines.needsUpdate=true;
  });
  return <lineSegments frustumCulled={false}>
    <bufferGeometry><primitive object={lines} attach="attributes-position"/></bufferGeometry>
    <lineBasicMaterial ref={material} color="#9fcfff" transparent depthWrite={false} blending={AdditiveBlending}/>
  </lineSegments>;
}

function Formation({ route, playing, follow, playback }: {
  route: RouteProps; playing: boolean; follow: boolean; playback: Playback;
}) {
  const group=useRef<Group>(null);
  const reflection=useRef<PointLight>(null);
  const {span,duration,phases,local}=playback.plan;
  const color=route.returning ? "#83ceff" : route.attack ? "#ff6a49" : "#38ffcd";
  const ships=useMemo(()=>flightFormation(route),[route.units,route.models,route.count]);
  const drives=useMemo(()=>ships.map(()=>({current:0})),[ships]);
  const points=useMemo(()=>Array.from({length:201},(_,i)=>flightPoint(i/200,span,new Vector3())),[span]);
  const [next,center,aim]=useMemo(()=>[new Vector3(),new Vector3(),new Vector3()],[]);
  const last=useRef(-1);
  useFrame(({camera,size},dt)=>{
    const g=group.current;
    if (!g) return;
    if (playing && !g.children.some(ship=>ship.children[0]?.name==="loading-hull")) {
      playback.time.current=Math.min(duration,playback.time.current+Math.min(dt,.1));
      if(playback.time.current===duration) playback.finish();
    }
    const p=playback.time.current/duration;
    let step=0;
    while (step+1<phases.length && phases[step+1].at<=p+1e-8) step++;
    if(step!==last.current){last.current=step;playback.select(step);}
    if(playback.slider.current && playing) playback.slider.current.value=String(Math.round(p*1000));
    const boost=transitPower(p);
    flightPoint(p,span,center);
    g.position.copy(center);
    g.lookAt(flightPoint(p+.0001,span,next));
    g.rotateZ(-.18*(1-boost)+.09*Math.sin(2*Math.PI*p));
    g.children.forEach((ship,i)=>{
      const pose=wingPose(i,p);
      ship.position.set(pose.lateral,pose.lift,-pose.trail);
      ship.rotation.z=pose.roll;
      drives[i].current=.12+.28*pose.thrust*(1-MathUtils.smoothstep(p,.62,.86))+.6*boost;
    });
    if(reflection.current) {
      reflection.current.position.copy(center);
      reflection.current.position.x-=.72;
      reflection.current.intensity=.12+.34*boost;
    }
    if(!follow) return;
    const turn=MathUtils.smoothstep(p,.06,.55);
    const entering=MathUtils.smoothstep(p,.58,arrival);
    const leaving=1-MathUtils.smoothstep(p,.06,.36);
    // A câmera acompanha a tangente da órbita, mantendo o destino atrás da frota.
    const orbit=orbitAngle(p);
    const yaw=1.95-1.67*turn+1.05*entering+orbit+.35*Math.sin(orbit);
    const dist=(3.05+.75*leaving+1.06*entering+(ships.length>3?1.1+.86*boost:.68*boost))*Math.max(1,1.64*size.height/size.width);
    camera.position.set(-Math.cos(yaw)*dist,dist*(.31+.19*turn-.21*boost+.18*Math.sin(orbit)),Math.sin(yaw)*dist).add(center);
    aim.copy(center);
    aim.addScaledVector(next.sub(center).normalize(),ships.length>3?-.76:-.33);
    aim.lerp(next.set(p<.5?-span:span,0,0),.26*leaving+.38*entering);
    camera.lookAt(aim);
  });
  return <>
    {!follow && <Line points={points} color={color} dashed dashSize={.12} gapSize={.09} transparent opacity={.6}/>}
    {follow && !local && <TransitDust playback={playback}/>}
    <pointLight ref={reflection} color="#56cfff" distance={1.45}/>
    <group ref={group}>
      {ships.map(({name,scale},i)=><group key={i} scale={scale}>
        <Flagship name={name} color={color} drive={drives[i]}/>
      </group>)}
    </group>
  </>;
}

function Overview({span}:{span:number}) {
  const camera=useThree(s=>s.camera);
  const aspect=useThree(s=>s.size.width/s.size.height);
  useLayoutEffect(()=>{
    camera.position.set(0,span*.92,(span+3.7)*3.0/aspect);
    camera.lookAt(0,0,0);
  },[camera,span,aspect]);
  return <OrbitControls enablePan={false} minDistance={4} maxDistance={Math.max(span*4,(span+4)*4/aspect)} />;
}

export default function Voyage(route: RouteProps) {
  const [failed,setFailed]=useState(false);
  const lightMaps=useLightMaps();
  const lite=failed || lightMaps;
  const uhd = useUHD("rota");
  const [follow, setFollow] = useState(true);
  const [skins, setSkins] = useState<(string | undefined)[]>();
  const [live,setLive]=useState(route.liveProgress!=null);
  const [playing, setPlaying] = useState(route.liveProgress==null);
  const time = useRef(0);
  const wake=useRef<(()=>void)|null>(null);
  const slider = useRef<HTMLInputElement>(null);
  const plan = useMemo(()=>flightPlan(route.from,route.to),[route.from,route.to]);
  const {span,duration,phases}=plan;
  const [phase,select] = useState(0);
  function seek(fraction:number, play:boolean) {
    time.current=fraction*duration;
    if(lite)wake.current?.();
    else uhd.renderer.current?.invalidate();
    if(slider.current) slider.current.value=String(Math.round(fraction*1000));
    setPlaying(play);
  }
  useEffect(() => {
    let active = true;
    const systems = new Map<string, ReturnType<typeof api.galaxy>>();
    setLive(route.liveProgress!=null);
    if(route.liveProgress==null) seek(0,true);
    select(0);
    setSkins(undefined);
    Promise.all([route.from, route.to].map(async coord => {
      const [g,s,slot] = coord.split(":").map(Number);
      const key = g + ":" + s;
      if (!systems.has(key)) systems.set(key, api.galaxy(g,s));
      const data = await systems.get(key)!.catch(() => null);
      const body = data?.slots.find(p => p.slot === slot && p.occupied);
      return body ? body.skin ?? "terra" : undefined;
    })).then(result => { if (active) setSkins(result); });
    return () => { active = false; };
  }, [route.from, route.to]);
  useEffect(()=>{
    if(live && route.liveProgress!=null){
      // A órbita final só começa quando o servidor confirma a chegada.
      const p=route.liveProgress;
      seek(p===1?1:p===0?0:departure+p*(arrival-departure),false);
    }
  },[live,route.liveProgress,route.from,route.to,skins]);
  function replay(p:number,play:boolean){
    setLive(false);
    seek(p,play);
  }
  if (!skins) return <p>Localizando planetas…</p>;
  return <>
    <div className="voyage-mode">
      <strong>{live?"Posição estimada pelo tick":"Simulação acelerada"}</strong>
      <button type="button" onClick={()=>replay(.63,true)}>{route.returning?"Ver retorno à base":"Ver chegada"}</button>
      {route.liveProgress!=null && (live
        ? <button onClick={()=>replay(0,true)}>Simular viagem</button>
        : <button onClick={()=>setLive(true)}>Voltar à posição atual</button>)}
    </div>
    {lite ? <div className="route-space"><SoftwareVoyage route={route} skins={skins} playing={playing} follow={follow}
      wake={wake} time={time} slider={slider} select={select} finish={()=>setPlaying(false)}/></div> :
    <MapGuard fallback={null} onFailure={()=>setFailed(true)}>
    <div className="route-space">
      <Canvas frameloop={playing?"always":"demand"} onCreated={root => { uhd.renderer.current = root; }} camera={{ position: [0, 2.6, 11], fov: 40 }} dpr={[1.5, 2]}>
        <hemisphereLight args={["#b7dfff", "#627399", 1.2]} />
        <directionalLight position={[-1, 4, 3]} intensity={3} />
        <directionalLight position={[3, 1, -3]} color="#6bbaff" intensity={3} />
        <Stars radius={50} count={2700} factor={3} speed={0} />
        {skins.map((skin, i) => <group key={i} position={[i ? span : -span,0,0]} scale={skin === "anelado" ? 0.72 : 1.32}>
          {skin ? <WorldBoundary><Suspense fallback={<RockyWorld />}><PlanetUltra key={skin} skin={skin} spin={playing} /></Suspense></WorldBoundary> : <RockyWorld />}
        </group>)}
        <Formation playback={{time,slider,plan,select,finish:()=>setPlaying(false)}} route={route} playing={playing} follow={follow} />
        {!follow && <Overview span={span}/>}
      </Canvas>
    </div></MapGuard>}
    {lite && <small>Modo leve ativo · Rota sem WebGL.</small>}
    <div className="voyage-track">
      <div className="voyage-steps">
        {phases.map((step,i)=><button key={step.at} type="button"
          aria-current={i===phase?"step":undefined} onClick={()=>replay(step.at,playing)}>
          {step.label}<small>{step.detail}</small>
        </button>)}
      </div>
      <input ref={slider} aria-label="Posição na animação" type="range" defaultValue={0} min={0} max={1000}
        onChange={e=>replay(Number(e.currentTarget.value)/1000,false)}/>
    </div>
    {skins.includes(undefined) && <small>Planeta sem dados exibido em cinza.</small>}
    <div className="world-actions">
      <button onClick={() => setFollow(!follow)}>{follow ? "Visão geral" : "Seguir frota"}</button>
      {lite ? <button onClick={()=>{setLightMaps(false);setFailed(false);}}>Tentar WebGL</button> : uhd.button}
      {!live && <><button onClick={() => time.current>=duration ? seek(0,true) : setPlaying(!playing)}>{playing ? "Pausar" : "Continuar"}</button>
      <button onClick={() => { seek(0,true); }}>Repetir viagem</button></>}
    </div>
  </>;
}
