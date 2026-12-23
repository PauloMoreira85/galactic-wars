import { SystemView, type CameraAction, type SystemActions } from "./SystemView";
import { atPlanet, flightColor } from "./liveRoutes";
// Sistema orbital. As animações ilustram o tráfego visível no radar.
import { Suspense, type ComponentRef, type MutableRefObject, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars, Line, Instances, Instance } from "@react-three/drei";
import { SolarStar } from "./SolarStar";
import { OrbitalDock } from "./OrbitalDock";
import { Flagship } from "./FlightHull";
import { flightFormation, wingPose } from "./flightFormation";
import { PlanetUltra } from "./PlanetUltra";
import { World, WorldBoundary, RockyWorld, Ship } from "./OrbitalWorld";
import * as THREE from "three";

// ---- Tipos (prontos pra vir da API) ----
export type Race = "Humanos" | "Daharan" | "Rakshasa" | "c-Mech" | "Insecta";
export type Status = "self" | "ally" | "enemy" | "neutral";
export interface Planet3D {
  slot: number; name: string; commander: string; race?: Race; shipyard?: boolean; producing?: boolean;
  roids: number; score?: number; status: Status; coord: string;
  online?: boolean; skin?: string;
}
export interface Fleet3D { name?:string; target?:string; side?:number; lane?:number; id?:string; progress?:number; exiting?:boolean; ownUnits?: Record<string,number>; returning?: boolean; origin?: string; ticks?: number; ships?: number; stationed?: boolean; fromSlot: number | null; toSlot: number; mission: "attack" | "defense"; }
interface Props extends SystemActions {
  followId?: string;
  initialCoord?: string;
  name?: string; planets?: Planet3D[]; fleets?: Fleet3D[];
  slots?: number; fullscreen?: boolean; onPlanetClick?: (p: Planet3D) => void;
}

const STATUS_COLOR: Record<Status, string> = {
  self: "#4ea8ff", ally: "#36e0a0", enemy: "#ff5a5a", neutral: "#9fb0c8",
};
const RACE_SKIN: Record<Race, string> = {
  Humanos: "oceanico", Daharan: "gas", Rakshasa: "toxico", "c-Mech": "lunar", Insecta: "vulcanico",
};


import { orbitFor, orbitPoint, placeLabels, systemFrame } from "./sectorGeometry";

// halo anular suave (transparente no miolo, brilho na borda) pra moldura do planeta
function makeHaloTexture(): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 70, 128, 128, 128);
  grd.addColorStop(0.0, "rgba(255,255,255,0)");
  grd.addColorStop(0.7, "rgba(255,255,255,0)");
  grd.addColorStop(0.85, "rgba(255,255,255,0.9)");
  grd.addColorStop(1.0, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function LocalOrbit({ planet }: { planet: Planet3D }) {
  const dock = useRef<THREE.Group>(null);
  useFrame((_,dt)=>{ if(dock.current) dock.current.rotation.y+=dt*.065; });
  if (!planet.shipyard) return null;
  return <group ref={dock} rotation={[0,.32,0]}>
    <group position={[planet.skin==="anelado"?2.4:1.45,.23,0]}>
      <OrbitalDock active={!!planet.producing}/>
    </group>
  </group>;
}

function PlanetNode({ p, selected, focused, onClick, radius }: {
  p: Planet3D; selected: boolean; focused: boolean; onClick: () => void; radius:number;
}) {
  const skin = p.skin ?? (p.race ? RACE_SKIN[p.race] : "terra");
  const ringTex = useMemo(makeHaloTexture, []);
  useEffect(()=>()=>ringTex.dispose(),[ringTex]);
  const grp = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const o = useMemo(() => orbitFor(p.slot), [p.slot]);
  const col = STATUS_COLOR[p.status];

  // linha da órbita (anel fino no plano, com a mesma inclinação)
  const ring = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) pts.push(orbitPoint(o, (i / 96) * Math.PI * 2));
    return pts;
  }, [o]);

  useFrame(({ clock }) => {
    if (grp.current) grp.current.position.copy(orbitPoint(o, o.phase + clock.elapsedTime * o.speed));
  });
  const R = radius * 2;
  return (
    <>
      <Line points={ring} color={hover || selected || p.status==="self" ? col : "#7fb4d2"} lineWidth={hover || selected ? 1.5 : 1}
        transparent opacity={focused ? 0.1 : hover ? 0.8 : 0.35} />
      <group ref={grp}>
        {/* anel de seleção no "chão" */}
        {hover && !focused && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -R * 0.55, 0]}>
            <ringGeometry args={[R * 0.62, R * 0.72, 48]} />
            <meshBasicMaterial color={col} transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        )}
        <group
          onClick={(e) => { e.stopPropagation(); onClick(); }}
          onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
          onPointerOut={() => { setHover(false); document.body.style.cursor = "auto"; }}
        >
          <group scale={R / 2} rotation={[0.25, 0, 0.18]}>
            <WorldBoundary key={skin}>
              <Suspense fallback={<RockyWorld />}>
                {selected ? <PlanetUltra skin={skin} spin systemView /> : <World skin={skin} systemView />}
              </Suspense>
            </WorldBoundary>
            {selected && <LocalOrbit planet={p} />}
          </group>
          {/* realce de seleção/hover em volta */}
          {hover && !focused && (
            <sprite scale={[R * 1.26, R * 1.26, 1]} position={[0, 0, -0.02]}>
              <spriteMaterial map={ringTex} color={col} transparent opacity={0.6}
                blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
            </sprite>
          )}
        </group>
      </group>
    </>
  );
}

// ============ ESQUADRILHA DE NAVES COM RASTRO ============
function Fleet({ fleet, index, focused, tracking, planetRadius }: { tracking?:THREE.Vector3; fleet: Fleet3D; index: number; focused: boolean; planetRadius:number }) {
  // Só o mapa privado recebe a composição. No radar público usamos o marcador genérico.
  const flight=useRef(fleet.progress??.5);
  const drive=useRef(.55);
  const formation=useMemo(()=>fleet.ownUnits ? flightFormation({
    from:"",to:"",label:"",attack:fleet.mission==="attack",units:fleet.ownUnits,count:Math.min(3,fleet.ships??1)
  }) : [],[fleet.ownUnits,fleet.ships,fleet.mission]);
  const col = flightColor(fleet);
  const tracer=useRef<THREE.Mesh>(null);
  const grp = useRef<THREE.Group>(null);
  const from = useMemo(() => fleet.fromSlot ? orbitFor(fleet.fromSlot) : null, [fleet.fromSlot]);
  const to = useMemo(() => orbitFor(fleet.toSlot), [fleet.toSlot]);
  const pulse = useRef<THREE.Group>(null);
  const field = useRef<THREE.MeshBasicMaterial>(null);
  const focusStart = useRef<number | null>(null);
  const curve = useMemo(() => new THREE.QuadraticBezierCurve3(), []);
  const next = useMemo(() => new THREE.Vector3(), []);
  const path = useMemo(() => new THREE.BufferAttribute(new Float32Array(49 * 3), 3)
    .setUsage(THREE.DynamicDrawUsage), []);
  const segments = useMemo(() => new THREE.BufferAttribute(new Uint16Array(Array.from({length:48}, (_,i) => [i,i+1]).flat()),1), []);
  useFrame(({ clock,camera },delta) => {
    const g = grp.current;
    if (!g) return;
    const t = clock.elapsedTime;
    if (!focused) focusStart.current = null;
    else focusStart.current ??= t;
    const phase = index * 2.4 + fleet.toSlot;
    const dest = orbitPoint(to, to.phase + t * to.speed);
    const scale = focused ? .34 : tracking ? 1.35 : Math.max(1.35,planetRadius*.94);
    if (fleet.stationed) {
      drive.current=.16;
      const a = focusStart.current == null ? t * .22 + phase :
        Math.atan2(-dest.z,-dest.x) + .38 + .22 * (t - focusStart.current) + index * 2.4;
      const radius = planetRadius + (focused ? .52 : 1.35) + .14 * (index % 3);
      g.position.set(radius*Math.cos(a), .52*Math.sin(a+phase), radius*Math.sin(a)).add(dest);
      tracking?.copy(g.position);
      next.set(-radius*Math.sin(a), .52*Math.cos(a+phase), radius*Math.cos(a)).add(g.position);
      g.lookAt(next);
      g.rotateZ(-.24);
      g.scale.setScalar(scale);
      // Sinalização visual da batalha. Nenhum dano ou resultado é calculado aqui.
      if (pulse.current && field.current) {
        const cycle = (t*.46 + index*.39)%1;
        const fx = pulse.current;
        fx.position.copy(g.position);
        fx.lookAt(dest);
        const distance = g.position.distanceTo(dest)-planetRadius;
        fx.scale.z = distance;
        fx.visible = cycle < .24;
        fx.children[0].position.z = Math.min(.91,cycle*5);
        fx.children[1].visible = cycle > .14;
        field.current.opacity = Math.max(0,1-Math.abs(cycle-.19)*18)*.75;
      }
      return;
    }
    // Na visão geral o ponto de saída acompanha a borda da tela mesmo ao girar a câmera.
    const external=(point:THREE.Vector3)=>{
      if(fleet.side && !tracking && !focused){
        const depth=point.project(camera).z;
        point.set(fleet.side,1-2*(fleet.lane??.5),depth).unproject(camera);
      } else point.set((fleet.side??1)*40,6,((fleet.lane??.5)-.5)*42);
    };
    if(fleet.exiting) external(dest);
    curve.v2.copy(dest);
    if (from) curve.v0.copy(orbitPoint(from, from.phase + t * from.speed));
    else external(curve.v0.copy(dest));
    curve.v1.lerpVectors(curve.v0, dest, .5);
    curve.v1.y += fleet.lane!=null ? (.6-fleet.lane)*18 : curve.v0.distanceTo(dest)*.28+3+index%3;
    // Encurta o arco nas duas extremidades para manter a formação fora da superfície.
    if (from) curve.v0.addScaledVector(next.subVectors(curve.v1,curve.v0).normalize(), planetRadius + .85);
    if(!fleet.exiting) curve.v2.addScaledVector(next.subVectors(curve.v1,dest).normalize(), planetRadius + .85);
    for (let i=0; i<path.count; i++) {
      curve.getPoint(i/(path.count-1),next);
      path.setXYZ(i,next.x,next.y,next.z);
    }
    path.needsUpdate = true;
    // O sinal indica o sentido da viagem sem alterar a posição estimada pelo tick.
    if(tracer.current){
      const phase=(t*.31+index*.37)%1;
      curve.getPoint(phase,tracer.current.position);
      tracer.current.scale.setScalar((focused ? .044 : scale*.115)*Math.sin(Math.PI*phase));
    }
    const u=flight.current=THREE.MathUtils.damp(flight.current,fleet.progress??.5,2,delta);
    drive.current=.22+.78*Math.sin(Math.PI*u);
    if(formation.length)g.children.forEach((ship,i)=>{
      const pose=wingPose(i,u);
      ship.position.set(pose.lateral,pose.lift,-pose.trail);
      ship.rotation.z=pose.roll;
    });
    const fraction=fleet.side ? .12+.76*u : u;
    curve.getPoint(fraction, g.position);
    tracking?.copy(g.position);
    g.lookAt(curve.getPoint(fraction + .001, next));
    g.rotateZ(.22 * Math.sin(u * Math.PI * 2));
    g.scale.setScalar(scale);
  }, -3);
  return <>
    {fleet.stationed && fleet.mission==="attack" && <group ref={pulse}>
      <mesh scale={[.014,.014,.09]}>
        <sphereGeometry args={[1,12,8]} />
        <meshBasicMaterial color="#ffb691" toneMapped={false} />
      </mesh>
      <mesh position={[0,0,.99]}>
        <ringGeometry args={[.065,.09,32]} />
        <meshBasicMaterial ref={field} transparent depthWrite={false} side={THREE.DoubleSide}
          color="#ff8759" blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>}
    {!fleet.stationed && <mesh ref={tracer}>
      <sphereGeometry args={[1,8,6]}/>
      <meshBasicMaterial color={col} toneMapped={false}/>
    </mesh>}
    {!fleet.stationed && <lineSegments frustumCulled={false}>
      <bufferGeometry>
        <primitive object={segments} attach="index" />
        <primitive object={path} attach="attributes-position" />
      </bufferGeometry>
      <lineBasicMaterial color={col} transparent opacity={focused ? .24 : .65} depthWrite={false} toneMapped={false} />
    </lineSegments>}
    <group ref={grp}>
      {formation.length ? formation.map(({name,scale},i)=><group key={i}
        position={[i===0?0:i===1?-.58:.58,i*.07,i===0?0:-.73]} scale={scale}>
        <Flagship name={name} color={col} drive={drive}/>
      </group>) : <Ship color={col}/>}
    </group>
  </>;
}

type SystemSceneProps={
  selected:Planet3D|null; tracking?:THREE.Vector3; command:MutableRefObject<CameraAction|null>;
  planets:Planet3D[]; labels:RefObject<HTMLDivElement>; fleets:Fleet3D[]; followId?:string;
  focus:(planet:Planet3D)=>void;
};
const fov=24;
const tangent=Math.tan(fov*Math.PI/360);
function SystemScene({selected,tracking,command,planets,labels,fleets,followId,focus}:SystemSceneProps) {
  const size=useThree(s=>s.size);
  const extent=Math.max(14,...planets.map(p=>orbitFor(p.slot).radius));
  const frame=useMemo(()=>systemFrame(size.width,size.height,extent),[size.width,size.height,extent]);
  const radius=selected ? orbitFor(selected.slot).size*1.3 : frame.planet;
  const sun=frame.planet*1.3;
  const orbits=useMemo(()=>planets.map(p=>({slot:p.slot,o:orbitFor(p.slot),ring:p.skin==="anelado"})),[planets]);
  useFrame(({clock,camera})=>{
    if(!labels.current)return;
    camera.updateMatrixWorld();
    const {width:w,height:h}=size;
    const projected=orbits.map(({slot,o,ring})=>{
      const v=orbitPoint(o,o.phase+clock.elapsedTime*o.speed).applyMatrix4(camera.matrixWorldInverse);
      const r=radius*h/Math.max(1,-2*tangent*v.z);
      v.applyMatrix4(camera.projectionMatrix);
      return {slot,x:(1+v.x)*w/2,y:(1-v.y)*h/2,r:ring?r*1.48:r};
    });
    placeLabels(labels.current,projected,w,h,sun*h/(2*tangent*camera.position.length()));
  });
  return <>
    <group scale={sun/1.7}><SolarStar/></group>
    {!selected && <AsteroidBelt count={580} radius={36} />}
    {(selected ? [selected] : planets).map(p=><PlanetNode key={p.coord} p={p} radius={radius}
      focused={!!selected} selected={selected===p} onClick={()=>focus(p)}/>)}
    {fleets.map((f,i)=>(!selected || atPlanet(f,selected.slot)) &&
      <Fleet key={f.id ? f.id+":"+!!f.returning : "contact-"+i+f.origin+f.toSlot}
        index={i} planetRadius={radius} focused={!!selected} tracking={f.id===followId?tracking:undefined} fleet={f}/>)}
    <SystemCamera selected={selected} tracking={tracking} command={command} frame={frame}/>
  </>;
}

function SystemCamera({selected,tracking,command,frame}:Pick<SystemSceneProps,"selected"|"tracking"|"command"> & {frame:ReturnType<typeof systemFrame>}) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const size = useThree(s => s.size);
  const orbit = useMemo(() => selected ? orbitFor(selected.slot) : null, [selected?.slot]);
  const center = useMemo(() => new THREE.Vector3(), []);
  const offset = useMemo(() => new THREE.Vector3(), []);
  const angles = useMemo(() => new THREE.Spherical(), []);
  const overview = useMemo(() => new THREE.Spherical(), []);
  const zooming = useRef(true);
  const subject = tracking ?? orbit;
  const previous = useRef(subject);
  const fitDistance=size.height/(2*tangent*frame.fit);
  useEffect(()=>{
    if(!subject)command.current="fit";
  },[frame,subject,command]);
  useFrame(({ camera, clock }, dt) => {
    const c = controls.current;
    if (!c) return;
    if (previous.current !== subject) {
      if (!previous.current) overview.setFromVector3(offset.subVectors(camera.position,c.target));
      previous.current = subject;
      zooming.current = true;
    }
    const k = 1 - Math.exp(-5 * dt);
    offset.subVectors(camera.position, c.target);
    const action=command.current;
    command.current=null;
    if(!subject && action){
      if(action==="fit"){
        overview.set(fitDistance,Math.PI/2-frame.pitch,0);
        offset.setFromSpherical(overview);
        c.target.set(0,0,0);
      }else offset.multiplyScalar(action==="in"?1/1.25:1.25);
      zooming.current=false;
    }
    if (tracking) center.copy(tracking);
    else if (orbit) center.copy(orbitPoint(orbit, orbit.phase + clock.elapsedTime * orbit.speed));
    else center.set(0,0,0);
    if (zooming.current) {
      // Distância de foco em função do raio e do campo de visão. Reserve espaço para os anéis.
      const distance = tracking ? 2.44/tangent : orbit ? orbit.size * 1.3 * (selected?.skin === "anelado" ? 2.76 : 1.56)/tangent : fitDistance;
      angles.setFromVector3(offset);
      const yaw = orbit ? Math.atan2(-center.x,-center.z) - 1.12 : overview.theta;
      const turn = yaw - angles.theta;
      angles.theta += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      angles.phi = THREE.MathUtils.lerp(angles.phi, tracking ? .72 : orbit ? 1.25 : overview.phi, k);
      offset.setFromSpherical(angles);
      const goal = distance * (subject ? Math.max(1, size.height / Math.max(1,size.width)) : 1);
      offset.setLength(THREE.MathUtils.lerp(offset.length(), goal, k));
      c.target.lerp(center, k);
      if (Math.abs(offset.length() - goal) < 0.05 && c.target.distanceTo(center) < .1) zooming.current = false;
    } else c.target.copy(center);
    camera.position.copy(c.target).add(offset);
  }, -2);
  return <OrbitControls ref={controls} enablePan={false} minDistance={subject ? 2.2 : 14}
    maxDistance={Math.max(150,fitDistance*1.6)} maxPolarAngle={Math.PI * 0.86}
    onStart={() => { zooming.current = false; }} />;
}

// ============ CINTURÃO DE ASTEROIDES ============
function AsteroidBelt({ count = 90, radius = 40 }: { count?: number; radius?: number }) {
  const ref = useRef<THREE.Group>(null);
  const rocks = useMemo(() => Array.from({ length: count }).map((_, i) => {
    const r = radius + (Math.random() - 0.5) * 7;
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const s = .025 + Math.random() ** 4 * .21;
    return {
      pos: [r * Math.cos(a), (Math.random() - 0.5) * 3, r * Math.sin(a)] as [number, number, number],
      scale: s, rot: [Math.random() * 3, Math.random() * 3, Math.random() * 3] as [number, number, number],
    };
  }), [count, radius]);
  useFrame((st) => { if (ref.current) ref.current.rotation.y = st.clock.elapsedTime * 0.008; });
  return (
    <group ref={ref}>
      <Instances limit={count} range={count}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#5a5248" roughness={1} metalness={0.1} flatShading />
        {rocks.map((r, i) => (
          <Instance key={i} position={r.pos} scale={r.scale} rotation={r.rot} />
        ))}
      </Instances>
    </group>
  );
}

// ============ NEBULOSA ============
function Nebula() {
  const nebTex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grd.addColorStop(0, "rgba(90,120,255,0.5)");
    grd.addColorStop(0.5, "rgba(40,30,90,0.25)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }, []);
  useEffect(()=>()=>nebTex.dispose(),[nebTex]);
  const planes = [
    { pos: [-30, 6, -45] as [number, number, number], s: 60, col: "#3a5bff", op: 0.16 },
    { pos: [38, -8, -32] as [number, number, number], s: 52, col: "#8a3aff", op: 0.13 },
    { pos: [0, 14, -60] as [number, number, number], s: 80, col: "#1aa0d0", op: 0.09 },
  ];
  return (
    <group>
      {planes.map((p, i) => (
        <mesh key={i} position={p.pos}>
          <planeGeometry args={[p.s, p.s]} />
          <meshBasicMaterial map={nebTex} color={p.col} transparent opacity={p.op}
            blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}


// ---- Dados demo ----
const DEMO_SYSTEM: Planet3D[] = [
  { slot: 1, name: "planeta distante", commander: "Jah", race: "Daharan", roids: 141, score: 2850668, status: "self", coord: "4:1:1", online: true, skin: "terra", shipyard: true, producing: true },
  { slot: 2, name: "Is Back", commander: "MuOST", race: "Humanos", roids: 141, score: 2869904, status: "ally", coord: "4:1:2", online: true, skin: "oceanico" },
  { slot: 3, name: "Brasa", commander: "Ramb2016", race: "Rakshasa", roids: 165, score: 2008589, status: "ally", coord: "4:1:3", skin: "vulcanico" },
  { slot: 4, name: "Berwangerland", commander: "lordberwanger", race: "Humanos", roids: 139, score: 1295444, status: "ally", coord: "4:1:4", skin: "gelo" },
  { slot: 5, name: "bandits", commander: "lythorf", race: "Insecta", roids: 722, score: 846153, status: "ally", coord: "4:1:5", online: true, skin: "toxico" },
  { slot: 6, name: "Zoeira", commander: "JJIM", race: "Rakshasa", roids: 120, score: 432870, status: "ally", coord: "4:1:6", skin: "gas" },
  { slot: 7, name: "Valinor", commander: "Reda", race: "Daharan", roids: 724, score: 591197, status: "ally", coord: "4:1:7", skin: "anelado" },
];
const DEMO_FLEETS: Fleet3D[] = [
  { fromSlot: 2, toSlot: 1, origin:"4:1:2", mission:"defense", ships: 38, stationed:true },
  { fromSlot: null, toSlot: 1, origin:"3:2:7", mission:"attack", ships: 120, ticks: 3 },
  { fromSlot: 5, toSlot: 2, mission: "defense" },
  { fromSlot: null, toSlot: 3, mission: "attack" },
  { fromSlot: 7, toSlot: 4, mission: "defense" },
];

export default function GalaxyMap3D({ name = "Sistema 4:1", planets = DEMO_SYSTEM, fleets = DEMO_FLEETS, fullscreen = false, onPlanetClick, initialCoord, followId,back,prepareFleet }: Props) {
  const [coord, setCoord] = useState<string | null>(initialCoord ?? null);
  const sel = planets.find(p => p.coord === coord) ?? null;
  useEffect(()=>{setCoord(initialCoord ?? null);},[followId,initialCoord]);
  const flightCenter = useMemo(()=>new THREE.Vector3(),[]);
  const tracking = !sel && followId && fleets.some(f=>f.id===followId) ? flightCenter : undefined;
  const [lost, setLost] = useState(false);
  const labels=useRef<HTMLDivElement>(null);
  const command=useRef<CameraAction|null>("fit");
  function focus(p:Planet3D){setCoord(p.coord);onPlanetClick?.(p);}

  // Resiliência a perda de contexto WebGL (tela branca): em GPUs fracas/híbridas
  // o navegador pode "soltar" o contexto. Impedimos o default (que mata o canvas)
  // pra ele conseguir restaurar, e mostramos aviso se não voltar.
  function onCreated({ gl }: { gl: THREE.WebGLRenderer }) {
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); }, false);
    canvas.addEventListener("webglcontextrestored", () => setLost(false), false);
  }

  return (
    <SystemView name={name} fullscreen={fullscreen} back={back} prepareFleet={prepareFleet}
      planets={planets} fleets={fleets} selected={sel} tracking={!!tracking}
      labels={labels} focus={focus} close={()=>setCoord(null)} camera={action=>command.current=action}>
      <Canvas
        camera={{ position: [0, 34, 38], fov }}
        dpr={[1, sel ? 1.5 : 1.25]}
        frameloop="always"
        gl={{ antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false }}
        onCreated={onCreated}
        onPointerMissed={() => setCoord(null)}
      >

        <hemisphereLight args={["#badfff", "#697498", 1.15]} />
        <Stars radius={160} depth={70} count={1200} factor={4} saturation={0} fade speed={0.3} />
        <Nebula />
        <SystemScene selected={sel} tracking={tracking} command={command} planets={planets}
          labels={labels} fleets={fleets} followId={followId} focus={focus}/>
      </Canvas>
      {lost && (
        <div className="g3d-lost">
          A visualização 3D foi interrompida.<br />
          <button onClick={() => window.location.reload()}>recarregar</button>
        </div>
      )}
    </SystemView>
  );
}
