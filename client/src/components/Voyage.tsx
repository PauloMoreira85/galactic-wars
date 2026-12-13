import { useUHD } from "./useUHD";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls, Stars } from "@react-three/drei";
import { AdditiveBlending, CanvasTexture, Group, CubicBezierCurve3, MathUtils, Vector3 } from "three";
import { api } from "../api";
import { shipModels } from "../shipModels";
import { shipClassOf } from "../shipClass";
import { ReliefShip } from "./ReliefShip";
import { PlanetUltra } from "./PlanetUltra";
import { WorldBoundary, RockyWorld, Ship } from "./OrbitalWorld";
import { Vessel, SceneBoundary } from "./ShipScene";
import type { RouteProps } from "./Route3D";

const duration = 18;
const departure = .16, arrival = .82;
const transit = new CubicBezierCurve3(
  new Vector3(-3.6,.35,1.85), new Vector3(-1.5,.35,1.85),
  new Vector3(1.5,.35,1.85), new Vector3(3.6,.35,1.85)
);
// Os arcos orbitais e a curva de transferência têm a mesma velocidade nas junções.
const angularRate = .76 * 3 * (transit.v1.x - transit.v0.x) / ((arrival-departure)*1.85);
function flightPoint(progress:number, point:Vector3) {
  if (progress < departure || progress >= arrival) {
    const start = progress < departure;
    const angle = (progress - (start ? departure : arrival)) * angularRate;
    return point.set((start ? -3.6 : 3.6)+1.85*Math.sin(angle),.35,1.85*Math.cos(angle));
  }
  const u = (progress-departure)/(arrival-departure);
  const t = .76*u + .24*MathUtils.smoothstep(u,0,1);
  transit.getPoint(t,point);
  point.y += .55*Math.sin(Math.PI*t)**2;
  return point;
}

type Phase = { at:number; label:string; detail:string };
function itinerary(from:string,to:string): Phase[] {
  const [sector,parallel]=from.split(":");
  const [end,ring]=to.split(":");
  const steps=[{at:0,label:"Saída de órbita",detail:from}];
  if(parallel!==ring) steps.push({at:departure,label:"Braço "+sector,detail:"Paralelo "+parallel+" → "+ring});
  if(sector!==end) steps.push({at:parallel===ring ? departure : .42,label:"Anel "+ring,detail:"Setor "+sector+" → "+end});
  if(steps.length===1) steps.push({at:departure,label:"Voo local",detail:"Sistema "+sector+":"+parallel});
  steps.push({at:.65,label:"Aproximação",detail:to},{at:arrival,label:"Órbita",detail:to});
  return steps;
}

type Playback = {
  time: {current:number}; slider:{current:HTMLInputElement|null}; phases:Phase[];
  select:(phase:number)=>void;
};
function Formation({ route, playing, follow, playback }: {
  route: RouteProps; playing: boolean; follow: boolean; playback: Playback;
}) {
  const group = useRef<Group>(null);
  const color = route.returning ? "#83ceff" : route.attack ? "#ff6a49" : "#38ffcd";
  const ships = useMemo(() => {
    const names = route.models?.filter(name => shipClassOf(name)) ?? [];
    const classes = ["Ca","Co","Fr","De","Cr","Na"];
    return names.sort((a,b) => classes.indexOf(shipClassOf(b)) - classes.indexOf(shipClassOf(a))
      || Number(shipModels.has(b)) - Number(shipModels.has(a)));
  }, [route.models]);
  const points = useMemo(() => Array.from({length:121},(_,i)=>flightPoint(i/120,new Vector3())), []);
  const next = useMemo(() => new Vector3(), []);
  const last = useRef(-1);
  useFrame(({ camera }, dt) => {
    const g = group.current;
    if (!g) return;
    if (playing) playback.time.current += Math.min(dt,.1);
    const elapsed=playback.time.current/duration;
    const progress=Math.min(1,elapsed);
    let phase=0;
    while (phase+1<playback.phases.length && playback.phases[phase+1].at<=progress+1e-8) phase++;
    if (phase!==last.current) { last.current=phase; playback.select(phase); }
    if(playback.slider.current && playing) playback.slider.current.value=String(Math.round(progress*1000));
    flightPoint(elapsed,g.position);
    g.lookAt(flightPoint(elapsed+.0001,next));
    const t=MathUtils.smoothstep(progress,departure,arrival);
    const leaving=1-MathUtils.smoothstep(progress,.03,.41);
    const entering=MathUtils.smoothstep(progress,.60,arrival);
    g.rotateZ(Math.sin(t*Math.PI*2)*.16-.14*(entering+leaving));
    if(follow) {
      const angle=1.66-1.08*t+.4*leaving+Math.max(0,elapsed-arrival)*angularRate;
      const distance=3.25+.47*leaving;
      camera.position.set(-distance*Math.cos(angle),1.65+.55*Math.sin(t*Math.PI),distance*Math.sin(angle)).add(g.position);
      next.set(leaving ? -3.6 : 3.6,0,0).sub(g.position).multiplyScalar(.38*(entering+leaving)).add(g.position);
      camera.lookAt(next);
    }
  });
  return <>
    {!follow && <Line points={points} color={color} dashed dashSize={0.12} gapSize={0.09} transparent opacity={0.65} />}
    <group ref={group}>
      <Flagship name={ships[0]} color={color} />
      {Array.from({length: Math.min(4, Math.max(0, (route.count ?? 3)-1))}, (_, i) => {
        const row = 1 + Math.floor(i/2);
        const name = ships[(i+1) % Math.max(1, ships.length)];
        return <group key={i} position={[(i%2 ? 1 : -1)*0.53*row,0.16*row,-0.48*row]} scale={shipClassOf(name) === "Ca" ? .4 : .55}>
          <Flagship name={name} color={color} />
        </group>;
      })}
    </group>
  </>;
}

let plume: CanvasTexture | undefined;
export function exhaust() {
  if (plume) return plume;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,"#ffffff");
  g.addColorStop(.12,"#c3f9fffa");
  g.addColorStop(.27,"#48d9ff99");
  g.addColorStop(.55,"#157bee40");
  g.addColorStop(1,"#085dff00");
  ctx.fillStyle = g;
  ctx.fillRect(0,0,128,128);
  return plume = new CanvasTexture(canvas);
}

export function Flagship({ name, color }: { name?: string; color: string }) {
  const marker = <Ship color={color} />;
  if (!name) return marker;
  const model = shipModels.get(name);
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  return <SceneBoundary fallback={marker}><Suspense fallback={marker}>
    {model ? <group scale={0.36}><Vessel model={model} moving={false} /></group> : <ReliefShip slug={slug} />}
    {!model && <sprite position={[0,0,-.46]} scale={.23}>
      <spriteMaterial map={exhaust()} blending={AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
    </sprite>}
    {model === "amon-ra" && [-1,0,1].map(i => <sprite key={i} position={[i*.143, -.008, -.55]} scale={.33}>
      <spriteMaterial map={exhaust()} blending={AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
    </sprite>)}
  </Suspense></SceneBoundary>;
}

function Overview() {
  const camera=useThree(s=>s.camera);
  useLayoutEffect(()=>{
    camera.position.set(0,3.5,11);
    camera.lookAt(0,0,0);
  },[camera]);
  return <OrbitControls enablePan={false} minDistance={4} maxDistance={22} />;
}

export default function Voyage(route: RouteProps) {
  const uhd = useUHD("rota");
  const [follow, setFollow] = useState(true);
  const [skins, setSkins] = useState<(string | undefined)[]>();
  const [playing, setPlaying] = useState(true);
  const time = useRef(0);
  const slider = useRef<HTMLInputElement>(null);
  const phases = useMemo(()=>itinerary(route.from,route.to),[route.from,route.to]);
  const [phase,select] = useState(0);
  function seek(fraction:number, play:boolean) {
    time.current=fraction*duration;
    if(slider.current) slider.current.value=String(Math.round(fraction*1000));
    setPlaying(play);
  }
  useEffect(() => {
    let active = true;
    const systems = new Map<string, ReturnType<typeof api.galaxy>>();
    time.current=0;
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
  if (!skins) return <p>Localizando planetas…</p>;
  return <SceneBoundary fallback={<p>Visualização 3D indisponível.</p>}>
    <div className="route-space">
      <Canvas onCreated={root => { uhd.renderer.current = root; }} camera={{ position: [0, 2.6, 11], fov: 40 }} dpr={[1.5, 2]}>
        <hemisphereLight args={["#b7dfff", "#627399", 1.2]} />
        <directionalLight position={[-1, 4, 3]} intensity={3} />
        <directionalLight position={[3, 1, -3]} color="#6bbaff" intensity={3} />
        <Stars radius={50} count={2700} factor={3} speed={0} />
        {skins.map((skin, i) => <group key={i} position={[i ? 3.6 : -3.6,0,0]} scale={skin === "anelado" ? 0.66 : 1}>
          {skin ? <WorldBoundary><Suspense fallback={<RockyWorld />}><PlanetUltra key={skin} skin={skin} spin={playing} /></Suspense></WorldBoundary> : <RockyWorld />}
        </group>)}
        <Formation playback={{time,slider,phases,select}} route={route} playing={playing} follow={follow} />
        {!follow && <Overview />}
      </Canvas>
    </div>
    <div className="voyage-track">
      <div className="voyage-steps">
        {phases.map((step,i)=><button key={step.at} type="button"
          aria-current={i===phase?"step":undefined} onClick={()=>seek(step.at,playing)}>
          {step.label}<small>{step.detail}</small>
        </button>)}
      </div>
      <input ref={slider} aria-label="Posição na animação" type="range" defaultValue={0} min={0} max={1000}
        onChange={e=>seek(Number(e.currentTarget.value)/1000,false)}/>
    </div>
    {skins.includes(undefined) && <small>Planeta sem dados exibido em cinza.</small>}
    <div className="world-actions">
      <button onClick={() => setFollow(!follow)}>{follow ? "Visão geral" : "Seguir frota"}</button>
      {uhd.button}
      <button onClick={() => setPlaying(!playing)}>{playing ? "Pausar" : "Continuar"}</button>
      <button onClick={() => { seek(0,true); }}>Repetir viagem</button>
    </div>
  </SceneBoundary>;
}
