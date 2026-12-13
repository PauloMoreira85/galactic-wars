// Sistema orbital. As animações ilustram o tráfego visível no radar.
import { Suspense, type ComponentRef, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars, Html, Line, Instances, Instance } from "@react-three/drei";
import { noiseVolume } from "./worldSurface";
import { OrbitalDock } from "./OrbitalDock";
import { Vessel, SceneBoundary } from "./ShipScene";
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
export interface Fleet3D { origin?: string; ticks?: number; ships?: number; stationed?: boolean; fromSlot: number | null; toSlot: number; mission: "attack" | "defense"; }
interface Props {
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


// Cada slot vira uma ÓRBITA real: raio crescente bem espaçado + velocidade e
// fase próprias. Órbitas ligeiramente inclinadas em Y pra dar profundidade 3D.
const BASE_R = 9;
const R_STEP = 3.4;
interface Orbit { radius: number; speed: number; phase: number; tilt: number; size: number; }
function orbitFor(slot: number): Orbit {
  return {
    radius: BASE_R + (slot - 1) * R_STEP,
    speed: 0.035 * (BASE_R / (BASE_R + (slot - 1) * R_STEP)) ** 1.5,              // mais longe = mais devagar
    phase: (slot * 2.3) % (Math.PI * 2),
    tilt: ((slot % 3) - 1) * 0.07,           // leve inclinação por anel
    size: 0.52 + (slot % 3) * 0.1,           // planetas pequenos, variados
  };
}
function orbitPoint(o: Orbit, ang: number): THREE.Vector3 {
  const x = Math.cos(ang) * o.radius;
  const z = Math.sin(ang) * o.radius;
  return new THREE.Vector3(x, Math.sin(ang) * o.tilt * o.radius, z);
}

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

// ============ ESTRELA CENTRAL OFUSCANTE ============
function makeGlowTexture(): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0.0, "rgba(255,255,255,1)");
  grd.addColorStop(0.14, "rgba(255,240,200,1)");
  grd.addColorStop(0.32, "rgba(255,180,80,0.8)");
  grd.addColorStop(0.6, "rgba(255,110,30,0.28)");
  grd.addColorStop(1.0, "rgba(255,80,0,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function Sun() {
  const glow = useMemo(makeGlowTexture, []);
  const uniforms = useMemo(()=>({ field:{value:noiseVolume()}, time:{value:0} }),[]);
  useFrame(({clock})=>{ uniforms.time.value=clock.elapsedTime; });
  return <group>
    <pointLight intensity={5} distance={90} decay={.25} color="#fff0ce" />
    {[16,9,6].map((s,i)=><sprite key={s} scale={[s,s,1]}>
      <spriteMaterial map={glow} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={[.34,.65,.94][i]} />
    </sprite>)}
    <mesh>
      <sphereGeometry args={[1.7,96,64]} />
      <shaderMaterial uniforms={uniforms} vertexShader={`
        varying vec3 p; varying float rim;
        void main(){
          vec4 v=modelViewMatrix*vec4(position,1.);
          rim=1.-max(0.,dot(normalMatrix*normal,normalize(-v.xyz)));
          p=normal;
          gl_Position=projectionMatrix*v;
        }`} fragmentShader={`
        precision highp sampler3D;
        uniform sampler3D field;
        uniform float time;
        varying vec3 p; varying float rim;
        void main(){
          vec3 q=p*.12+vec3(time*.002,0.,0.);
          float n=0.,w=.54;
          for(int i=0;i<5;i++){
            n+=w*texture(field,q).r;
            q=q*2.13+vec3(.01*n,time*.004,0.);
            w*=.53;
          }
          vec3 c=mix(vec3(1.,.19,.012),vec3(1.,.96,.62),smoothstep(.16,.76,n+.12-rim*.33));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`} />
    </mesh>
  </group>;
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

function PlanetNode({ p, selected, focused, onClick }: {
  p: Planet3D; selected: boolean; focused: boolean; onClick: () => void;
}) {
  const skin = p.skin ?? (p.race ? RACE_SKIN[p.race] : "terra");
  const ringTex = useMemo(makeHaloTexture, []);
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
  const R = o.size * 2.6;
  return (
    <>
      <Line points={ring} color={hover || selected ? col : "#243247"} lineWidth={hover || selected ? 1.3 : 0.6}
        transparent opacity={focused ? 0.1 : hover ? 0.8 : 0.4} />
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
        {/* HUD tático */}
        {!focused && <Html center position={[0, R + 0.5, 0]} style={{ pointerEvents: "none" }} zIndexRange={[2, 0]}>
          <div className="orbit-label" style={{color:col}}>
            <span>{p.slot}</span> {p.name}
            {hover && <small>{p.commander} · {p.coord}</small>}
          </div>
        </Html>}
      </group>
    </>
  );
}

// ============ ESQUADRILHA DE NAVES COM RASTRO ============
function Fleet({ fleet, index, focused }: { fleet: Fleet3D; index: number; focused: boolean }) {
  const col = fleet.mission === "attack" ? "#ff5454" : "#36e0a0";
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
  useFrame(({ clock }) => {
    const g = grp.current;
    if (!g) return;
    const t = clock.elapsedTime;
    if (!focused) focusStart.current = null;
    else focusStart.current ??= t;
    const phase = index * 2.4 + fleet.toSlot;
    const dest = orbitPoint(to, to.phase + t * to.speed);
    const scale = focused ? .34 : 1.35;
    if (fleet.stationed) {
      const a = focusStart.current == null ? t * .22 + phase :
        Math.atan2(-dest.z,-dest.x) + .38 + .22 * (t - focusStart.current) + (index % 3) * .62;
      const radius = to.size * 1.3 + (focused ? .52 : 1.35) + .14 * (index % 3);
      g.position.set(radius*Math.cos(a), .52*Math.sin(a+phase), radius*Math.sin(a)).add(dest);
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
        const distance = g.position.distanceTo(dest)-to.size*1.3;
        fx.scale.z = distance;
        fx.visible = cycle < .24;
        fx.children[0].position.z = Math.min(.91,cycle*5);
        fx.children[1].visible = cycle > .14;
        field.current.opacity = Math.max(0,1-Math.abs(cycle-.19)*18)*.75;
      }
      return;
    }
    curve.v2.copy(dest);
    if (from) curve.v0.copy(orbitPoint(from, from.phase + t * from.speed));
    else curve.v0.copy(dest).normalize().multiplyScalar(Math.max(38, to.radius + 10));
    curve.v1.lerpVectors(curve.v0, dest, .5);
    curve.v1.y += curve.v0.distanceTo(dest) * .28 + 3 + index % 3;
    // Encurta o arco nas duas extremidades para manter a formação fora da superfície.
    if (from) curve.v0.addScaledVector(next.subVectors(curve.v1,curve.v0).normalize(), from.size*1.3 + .85);
    curve.v2.addScaledVector(next.subVectors(curve.v1,dest).normalize(), to.size*1.3 + .85);
    for (let i=0; i<path.count; i++) {
      curve.getPoint(i/(path.count-1),next);
      path.setXYZ(i,next.x,next.y,next.z);
    }
    path.needsUpdate = true;
    // Ciclo ilustrativo. O tempo de chegada vem exclusivamente do radar.
    const u = (t * .065 + phase * .17) % 1;
    curve.getPoint(u, g.position);
    g.lookAt(curve.getPoint(u + .001, next));
    g.rotateZ(.22 * Math.sin(u * Math.PI * 2));
    g.scale.setScalar(scale * THREE.MathUtils.smoothstep(Math.min(u,1-u), 0, .09));
  });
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
    {!fleet.stationed && <lineSegments frustumCulled={false}>
      <bufferGeometry>
        <primitive object={segments} attach="index" />
        <primitive object={path} attach="attributes-position" />
      </bufferGeometry>
      <lineBasicMaterial color={col} transparent opacity={focused ? .24 : .65} depthWrite={false} toneMapped={false} />
    </lineSegments>}
    <group ref={grp}>
      <SceneBoundary fallback={<Ship color={col} />}>
        <Suspense fallback={<Ship color={col} />}>
          <group scale={.36}><Vessel model="amon-ra" moving={false} /></group>
          {[-1,0,1].map(i=><mesh key={i} position={[i*.143,0,-.8]} rotation={[-Math.PI/2,0,0]}>
            <coneGeometry args={[.048,.58,12]} />
            <meshBasicMaterial color={col} transparent opacity={.8} blending={THREE.AdditiveBlending} depthWrite={false}/>
          </mesh>)}
        </Suspense>
      </SceneBoundary>
      {(fleet.ships ?? 3) >= 2 && <group position={[-.52,.06,-.62]} scale={.65}><Ship color={col} /></group>}
      {(fleet.ships ?? 3) >= 3 && <group position={[.52,.06,-.62]} scale={.65}><Ship color={col} /></group>}
    </group>
  </>;
}

function SystemCamera({ selected }: { selected: Planet3D | null }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const size = useThree(s => s.size);
  const orbit = useMemo(() => selected ? orbitFor(selected.slot) : null, [selected?.slot]);
  const center = useMemo(() => new THREE.Vector3(), []);
  const offset = useMemo(() => new THREE.Vector3(), []);
  const angles = useMemo(() => new THREE.Spherical(), []);
  const overview = useMemo(() => new THREE.Spherical().setFromVector3(new THREE.Vector3(0,34,38)), []);
  const zooming = useRef(true);
  const previous = useRef(orbit);
  useFrame(({ camera, clock }, dt) => {
    const c = controls.current;
    if (camera instanceof THREE.PerspectiveCamera) {
      const shift = orbit && size.width > 740 ? size.width * .122 : 0;
      if (shift && (!camera.view?.enabled || camera.view?.offsetX !== shift || camera.view?.height !== size.height))
        camera.setViewOffset(size.width,size.height,shift,0,size.width,size.height);
      if (!shift && camera.view?.enabled) camera.clearViewOffset();
    }
    if (!c) return;
    if (previous.current !== orbit) {
      if (!previous.current) overview.setFromVector3(offset.subVectors(camera.position,c.target));
      previous.current = orbit;
      zooming.current = true;
    }
    const k = 1 - Math.exp(-5 * dt);
    offset.subVectors(camera.position, c.target);
    if (orbit) center.copy(orbitPoint(orbit, orbit.phase + clock.elapsedTime * orbit.speed));
    else center.set(0,0,0);
    if (zooming.current) {
      // Enquadra o terminador e uma parte iluminada, preservando a vista de retorno.
      const distance = orbit ? orbit.size * 1.3 * (selected?.skin === "anelado" ? 6.5 : 3.8) : 63;
      angles.setFromVector3(offset);
      const yaw = orbit ? Math.atan2(-center.x,-center.z) - 1.12 : overview.theta;
      const turn = yaw - angles.theta;
      angles.theta += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      angles.phi = THREE.MathUtils.lerp(angles.phi, orbit ? 1.25 : overview.phi, k);
      offset.setFromSpherical(angles);
      const goal = distance * Math.max(1, size.height / size.width);
      offset.setLength(THREE.MathUtils.lerp(offset.length(), goal, k));
      c.target.lerp(center, k);
      if (Math.abs(offset.length() - goal) < 0.05 && c.target.distanceTo(center) < .1) zooming.current = false;
    } else c.target.copy(center);
    camera.position.copy(c.target).add(offset);
  }, -2);
  return <OrbitControls ref={controls} enablePan={false} minDistance={orbit ? 2.2 : 14}
    maxDistance={150} maxPolarAngle={Math.PI * 0.86} autoRotate={!orbit} autoRotateSpeed={0.35}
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

function PlanetCard({ p, fleets, onClose }: { fleets: Fleet3D[]; p: Planet3D; onClose: () => void }) {
  return (
    <div className="g3d-card orbit-panel">
      <div className="orbit-kicker">Sistema {p.coord.split(":").slice(0,2).join(":")} · Slot {p.slot}</div>
      <button className="g3d-card-x" aria-label="Voltar ao sistema" onClick={onClose}>✕</button>
      <div className="g3d-card-name" style={{ color: STATUS_COLOR[p.status] }}>{p.name}</div>
      <div className="g3d-card-sub">{p.coord} · {p.commander}{p.race && ` · ${p.race}`}</div>
      <div className="g3d-card-stats">
        {p.shipyard && <span>Estaleiro orbital{p.producing ? " · em produção" : ""}</span>}
        <span>{p.roids.toLocaleString("pt-BR")} roids</span>
        {p.score != null && <span>{p.score.toLocaleString("pt-BR")} pts</span>}
        <span>{p.online ? "Online" : "Offline"}</span>
      </div>
      {fleets.length > 0 && <div className="orbit-radar">
        <div className="orbit-kicker">Radar · formações ilustrativas</div>
        {fleets.map((f,i) => <div key={i} style={{color:f.mission === "attack" ? "#ff8787" : "#68efbe",paddingBlock:6}}>
          {f.stationed ? (f.mission === "attack" ? "Em combate" : "Em defesa") :
            (f.mission === "attack" ? "Ataque" : "Defesa")}
          {f.origin && ` · origem ${f.origin}`}
          <br />{f.ships != null && `${f.ships.toLocaleString("pt-BR")} ${f.ships === 1 ? "nave visível" : "naves visíveis"}`}
          {!f.stationed && f.ticks != null && ` · ${f.ticks} ${f.ticks === 1 ? "tick" : "ticks"}`}
        </div>)}
      </div>}
    </div>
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

export default function GalaxyMap3D({ name = "Sistema 4:1", planets = DEMO_SYSTEM, fleets = DEMO_FLEETS, fullscreen = false, onPlanetClick, initialCoord }: Props) {
  const [coord, setCoord] = useState<string | null>(initialCoord ?? null);
  const sel = planets.find(p => p.coord === coord) ?? null;
  const [lost, setLost] = useState(false);

  // Resiliência a perda de contexto WebGL (tela branca): em GPUs fracas/híbridas
  // o navegador pode "soltar" o contexto. Impedimos o default (que mata o canvas)
  // pra ele conseguir restaurar, e mostramos aviso se não voltar.
  function onCreated({ gl }: { gl: THREE.WebGLRenderer }) {
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); }, false);
    canvas.addEventListener("webglcontextrestored", () => setLost(false), false);
  }

  return (
    <div className={`g3d-wrap ${fullscreen ? "full" : ""}`}>
      <div className="g3d-title">{name}</div>
      <Canvas
        camera={{ position: [0, 34, 38], fov: 46 }}
        dpr={[1, sel ? 2 : 1.5]}
        frameloop="always"
        gl={{ antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false }}
        onCreated={onCreated}
        onPointerMissed={() => setCoord(null)}
      >

        <fog attach="fog" args={["#04060d", 60, 150]} />
        <hemisphereLight args={["#badfff", "#697498", 1.15]} />
        <Stars radius={160} depth={70} count={1200} factor={4} saturation={0} fade speed={0.3} />
        <Nebula />
        <Sun />
        {!sel && <AsteroidBelt count={580} radius={36} />}
        {(sel ? [sel] : planets).map((p) => (
          <PlanetNode key={p.slot} p={p} focused={!!sel} selected={sel?.slot === p.slot}
            onClick={() => { setCoord(p.coord); onPlanetClick?.(p); }} />
        ))}
        {fleets.map((f, i) => (!sel || f.toSlot === sel.slot || f.fromSlot === sel.slot) && <Fleet key={i} index={i} focused={!!sel} fleet={f} />)}
        <SystemCamera selected={sel} />
      </Canvas>
      {lost && (
        <div className="g3d-lost">
          ⚠️ O navegador soltou a placa de vídeo. Tentando restaurar…<br />
          <button onClick={() => window.location.reload()}>recarregar</button>
        </div>
      )}
      {!sel && <div className="g3d-picker" aria-label="Focar planeta">{planets.map(p => (
        <button key={p.slot} title={p.name} aria-label={`Focar ${p.name}, slot ${p.slot}`} style={{color: STATUS_COLOR[p.status]}} onClick={() => { setCoord(p.coord); onPlanetClick?.(p); }}>{p.slot}</button>
      ))}</div>}
      {sel && <PlanetCard p={sel} fleets={fleets.filter(f => f.toSlot === sel.slot)} onClose={() => setCoord(null)} />}
    </div>
  );
}
