// GalaxyMap3D — cena 3D cinematográfica de UMA galáxia (estilo Stellaris/EVE).
// Planetas ORBITANDO de verdade (não parados) em raios largos, com linha de
// órbita, sol ofuscante (glow aditivo + Bloom), nebulosa, cinturão de asteroides,
// esquadrilhas de naves com rastro e HUD tático. Isolado: roda com dados fictícios.
import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { OrbitControls, Stars, Html, Trail, Line, Instances, Instance } from "@react-three/drei";
import * as THREE from "three";

// ---- Tipos (prontos pra vir da API) ----
export type Race = "Humanos" | "Daharan" | "Rakshasa" | "c-Mech" | "Insecta";
export type Status = "self" | "ally" | "enemy" | "neutral";
export interface Planet3D {
  slot: number; name: string; commander: string; race: Race;
  roids: number; score?: number; status: Status; coord: string;
  online?: boolean; skin?: string;
}
export interface Fleet3D { fromSlot: number | null; toSlot: number; mission: "attack" | "defense"; }
interface Props {
  name?: string; planets?: Planet3D[]; fleets?: Fleet3D[];
  slots?: number; fullscreen?: boolean; onPlanetClick?: (p: Planet3D) => void;
}

const STATUS_COLOR: Record<Status, string> = {
  self: "#4ea8ff", ally: "#36e0a0", enemy: "#ff5a5a", neutral: "#9fb0c8",
};
const RACE_SKIN: Record<Race, string> = {
  Humanos: "oceanico", Daharan: "gas", Rakshasa: "toxico", "c-Mech": "lunar", Insecta: "vulcanico",
};
function skinUrl(s: string) { return `/art/planets/${s}.jpg`; }

// Cada slot vira uma ÓRBITA real: raio crescente bem espaçado + velocidade e
// fase próprias. Órbitas ligeiramente inclinadas em Y pra dar profundidade 3D.
const BASE_R = 9;
const R_STEP = 3.4;
interface Orbit { radius: number; speed: number; phase: number; tilt: number; size: number; }
function orbitFor(slot: number): Orbit {
  return {
    radius: BASE_R + (slot - 1) * R_STEP,
    speed: 0.14 - slot * 0.013,              // mais longe = mais devagar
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

// máscara circular: recorta o planeta billboard (mata o fundo preto do JPG e a
// borda dura). Opaco no miolo, cai a 0 na borda do disco.
let _diskMask: THREE.Texture | null = null;
function diskMask(): THREE.Texture {
  if (_diskMask) return _diskMask;
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0.0, "rgba(255,255,255,1)");
  grd.addColorStop(0.9, "rgba(255,255,255,1)");
  grd.addColorStop(0.97, "rgba(255,255,255,0.6)");
  grd.addColorStop(1.0, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  _diskMask = new THREE.CanvasTexture(c);
  return _diskMask;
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

// SOMBRA DE TERMINADOR (fake): um disco com meia-lua escura. A arte do planeta já é
// uma esfera renderizada de frente; sobrepor essa sombra (deslocada pro lado oposto
// ao sol) dá a sensação de volume/iluminação sem distorcer a arte numa esfera 3D.
let _shadeTex: THREE.Texture | null = null;
function shadeTexture(): THREE.Texture {
  if (_shadeTex) return _shadeTex;
  const S = 256;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!;
  // gradiente linear da esquerda (claro/transparente) pra direita (escuro) — a sombra
  // vai ser girada no 3D pra apontar sempre pro lado oposto ao sol.
  const grd = g.createLinearGradient(0, 0, S, 0);
  grd.addColorStop(0.0, "rgba(0,0,0,0)");
  grd.addColorStop(0.42, "rgba(0,0,0,0)");
  grd.addColorStop(0.62, "rgba(0,0,8,0.35)");
  grd.addColorStop(0.82, "rgba(0,0,6,0.72)");
  grd.addColorStop(1.0, "rgba(0,0,4,0.9)");
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  // recorta em disco (só dentro do círculo do planeta)
  g.globalCompositeOperation = "destination-in";
  const disk = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  disk.addColorStop(0.9, "rgba(255,255,255,1)");
  disk.addColorStop(1.0, "rgba(255,255,255,0)");
  g.fillStyle = disk; g.fillRect(0, 0, S, S);
  _shadeTex = new THREE.CanvasTexture(c);
  return _shadeTex;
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

// Superfície do sol gerada em canvas — cobre a esfera INTEIRA de amarelo/laranja/
// vermelho (sem a parte preta da sol.jpg). Manchas suaves pra dar textura de plasma.
let _sunSurf: THREE.Texture | null = null;
function makeSunSurface(): THREE.Texture {
  if (_sunSurf) return _sunSurf;
  const W = 1024, H = 512;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  // base: gradiente vertical quente (não há polo preto)
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0.0, "#ff7a16");
  base.addColorStop(0.5, "#ffb300");
  base.addColorStop(1.0, "#ff6a0a");
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  // manchas de plasma: amarelo claro (quentes) e laranja/vermelho (mais frias)
  const blobs = ["rgba(255,236,150,0.55)", "rgba(255,170,40,0.5)", "rgba(228,70,10,0.45)", "rgba(255,255,210,0.5)"];
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    const r = 18 + Math.random() * 70;
    const col = blobs[(Math.random() * blobs.length) | 0];
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col); rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; // emenda horizontal some na esfera
  _sunSurf = t;
  return t;
}

function Sun() {
  const tex = useMemo(makeSunSurface, []);
  const glow = useMemo(makeGlowTexture, []);
  const core = useRef<THREE.Mesh>(null);
  const flare = useRef<THREE.Sprite>(null);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    if (core.current) core.current.rotation.y = t * 0.05;
    if (flare.current) { const s = 7.4 + Math.sin(t * 1.4) * 0.35; flare.current.scale.set(s, s, 1); }
  });
  return (
    <group>
      <pointLight intensity={3.6} distance={180} decay={0.9} color="#ffe6b0" />
      {/* halo externo grande e suave (compensa a falta de Bloom) */}
      <sprite scale={[16, 16, 1]}>
        <spriteMaterial map={glow} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.4} />
      </sprite>
      {/* GLOW principal — billboard, sempre encara a câmera */}
      <sprite ref={flare} scale={[8.5, 8.5, 1]}>
        <spriteMaterial map={glow} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.95} />
      </sprite>
      <mesh ref={core}>
        <sphereGeometry args={[1.7, 64, 64]} />
        <meshBasicMaterial map={tex} color={new THREE.Color(1.25, 1.1, 0.95)} />
      </mesh>
    </group>
  );
}

// ============ PLANETA ORBITANDO ============
function PlanetNode({ p, selected, onClick }: {
  p: Planet3D; selected: boolean; onClick: () => void;
}) {
  const skin = p.skin ?? RACE_SKIN[p.race];
  const tex = useLoader(THREE.TextureLoader, skinUrl(skin));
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

  const shade = useRef<THREE.Sprite>(null);
  useFrame((st) => {
    const ang = o.phase + st.clock.elapsedTime * o.speed;
    if (grp.current) {
      const pos = orbitPoint(o, ang);
      grp.current.position.copy(pos);
      // Sombra de terminador: gira o sprite da sombra pra que o lado escuro aponte
      // pro lado OPOSTO ao sol (que está no centro 0,0,0). Em coords de tela do
      // billboard, o ângulo pro centro projetado dá a rotação certa.
      if (shade.current) {
        // direção do planeta → centro, no plano XZ (aprox. o que a câmera vê de topo)
        const toSun = Math.atan2(-pos.x, -pos.z); // ângulo pro sol
        shade.current.material.rotation = toSun + Math.PI / 2;
      }
    }
  });

  const R = o.size * 2.6; // billboard: a arte já é um planeta completo
  return (
    <>
      <Line points={ring} color={hover || selected ? col : "#243247"} lineWidth={hover || selected ? 1.3 : 0.6}
        transparent opacity={hover || selected ? 0.8 : 0.4} />
      <group ref={grp}>
        {/* anel de seleção no "chão" */}
        {(hover || selected) && (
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
          {/* glow de atmosfera ATRÁS (borda luminosa fina do planeta) */}
          <sprite scale={[R * 1.14, R * 1.14, 1]} position={[0, 0, -0.01]}>
            <spriteMaterial map={ringTex} color={col} transparent opacity={0.35}
              blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </sprite>
          {/* PLANETA = billboard (a arte já é uma esfera renderizada de frente),
              recortado em disco pela alphaMap pra sumir o fundo preto do JPG */}
          <sprite scale={[R, R, 1]}>
            <spriteMaterial map={tex} alphaMap={diskMask()} transparent alphaTest={0.02} toneMapped={false} />
          </sprite>
          {/* SOMBRA DE TERMINADOR por cima — dá volume (lado escuro = oposto ao sol) */}
          <sprite ref={shade} scale={[R * 1.005, R * 1.005, 1]} position={[0, 0, 0.01]}>
            <spriteMaterial map={shadeTexture()} transparent depthWrite={false} opacity={0.9} toneMapped={false} />
          </sprite>
          {/* realce de seleção/hover em volta */}
          {(hover || selected) && (
            <sprite scale={[R * 1.26, R * 1.26, 1]} position={[0, 0, -0.02]}>
              <spriteMaterial map={ringTex} color={col} transparent opacity={0.6}
                blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
            </sprite>
          )}
        </group>
        {/* HUD tático */}
        <Html center position={[0, R + 0.5, 0]} distanceFactor={26} style={{ pointerEvents: "none" }} zIndexRange={[10, 0]}>
          <div className={`g3d-tac ${selected ? "sel" : ""}`} style={{ "--sc": col } as any}>
            <div className="g3d-tac-box">
              <b>{p.name}</b>
              <span className="g3d-tac-coord">[{p.coord}]</span>
              <span className="g3d-tac-cmd">{p.commander}{p.online && <i className="g3d-dot" />}</span>
            </div>
          </div>
        </Html>
      </group>
    </>
  );
}

// ============ ESQUADRILHA DE NAVES COM RASTRO ============
function Ship({ color }: { color: string }) {
  // nariz aponta para +Z (a Fleet orienta o grupo com lookAt)
  return (
    <group>
      {/* casco alongado */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.16, 0.9, 4]} />
        <meshStandardMaterial color="#aeb9cc" metalness={0.85} roughness={0.35} />
      </mesh>
      {/* asas */}
      <mesh position={[0, 0, -0.18]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.52, 0.04, 0.22]} />
        <meshStandardMaterial color="#6b7890" metalness={0.8} roughness={0.4} />
      </mesh>
      {/* motor brilhante na traseira */}
      <mesh position={[0, 0, -0.5]}>
        <sphereGeometry args={[0.1, 12, 12]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}
function Fleet({ fleet }: { fleet: Fleet3D }) {
  const col = fleet.mission === "attack" ? "#ff4040" : "#36e0a0";
  const grp = useRef<THREE.Group>(null);
  // usa posição estática média das órbitas de origem/destino (naves cruzam o sistema)
  const curve = useMemo(() => {
    const oTo = orbitFor(fleet.toSlot);
    const to = orbitPoint(oTo, oTo.phase);
    const from = fleet.fromSlot != null
      ? (() => { const of = orbitFor(fleet.fromSlot!); return orbitPoint(of, of.phase); })()
      : to.clone().normalize().multiplyScalar(BASE_R + 26);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    mid.y += from.distanceTo(to) * 0.28 + 3;
    return new THREE.QuadraticBezierCurve3(from, mid, to);
  }, [fleet]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((st) => {
    if (!grp.current) return;
    const t = (st.clock.elapsedTime * 0.1 + fleet.toSlot * 0.2) % 1;
    const pt = curve.getPoint(t);
    const nx = curve.getPoint(Math.min(1, t + 0.01));
    grp.current.position.copy(pt);
    grp.current.lookAt(tmp.copy(nx));
  });
  return (
    <group ref={grp}>
      <Trail width={1.1} length={4} color={new THREE.Color(col)} attenuation={(w) => w * w * w}>
        <Ship color={col} />
      </Trail>
    </group>
  );
}

// ============ CINTURÃO DE ASTEROIDES ============
function AsteroidBelt({ count = 90, radius = 40 }: { count?: number; radius?: number }) {
  const ref = useRef<THREE.Group>(null);
  const rocks = useMemo(() => Array.from({ length: count }).map((_, i) => {
    const r = radius + (Math.random() - 0.5) * 7;
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const s = 0.14 + Math.random() * 0.4;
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

function PlanetCard({ p, onClose }: { p: Planet3D; onClose: () => void }) {
  return (
    <div className="g3d-card">
      <button className="g3d-card-x" onClick={onClose}>✕</button>
      <div className="g3d-card-name" style={{ color: STATUS_COLOR[p.status] }}>{p.name}</div>
      <div className="g3d-card-sub">{p.commander} · [{p.coord}] · {p.race}</div>
      <div className="g3d-card-stats">
        <span>💎 {p.roids.toLocaleString("pt-BR")} roids</span>
        {p.score != null && <span>⭐ {p.score.toLocaleString("pt-BR")} pts</span>}
        <span>{p.online ? "🟢 online" : "⚫ offline"}</span>
      </div>
    </div>
  );
}

// ---- Dados demo ----
const DEMO_SYSTEM: Planet3D[] = [
  { slot: 1, name: "planeta distante", commander: "Jah", race: "Daharan", roids: 141, score: 2850668, status: "self", coord: "4:1:1", online: true, skin: "terra" },
  { slot: 2, name: "Is Back", commander: "MuOST", race: "Humanos", roids: 141, score: 2869904, status: "ally", coord: "4:1:2", online: true, skin: "oceanico" },
  { slot: 3, name: "Brasa", commander: "Ramb2016", race: "Rakshasa", roids: 165, score: 2008589, status: "ally", coord: "4:1:3", skin: "vulcanico" },
  { slot: 4, name: "Berwangerland", commander: "lordberwanger", race: "Humanos", roids: 139, score: 1295444, status: "ally", coord: "4:1:4", skin: "gelo" },
  { slot: 5, name: "bandits", commander: "lythorf", race: "Insecta", roids: 722, score: 846153, status: "ally", coord: "4:1:5", online: true, skin: "toxico" },
  { slot: 6, name: "Zoeira", commander: "JJIM", race: "Rakshasa", roids: 120, score: 432870, status: "ally", coord: "4:1:6", skin: "gas" },
  { slot: 7, name: "Valinor", commander: "Reda", race: "Daharan", roids: 724, score: 591197, status: "ally", coord: "4:1:7", skin: "anelado" },
];
const DEMO_FLEETS: Fleet3D[] = [
  { fromSlot: 5, toSlot: 2, mission: "defense" },
  { fromSlot: null, toSlot: 3, mission: "attack" },
  { fromSlot: 7, toSlot: 4, mission: "defense" },
];

export default function GalaxyMap3D({ name = "Galáxia 4:1", planets = DEMO_SYSTEM, fleets = DEMO_FLEETS, fullscreen = false, onPlanetClick }: Props) {
  const [sel, setSel] = useState<Planet3D | null>(null);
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
      <div className="g3d-title">🌌 {name}</div>
      <Canvas
        camera={{ position: [0, 16, 46], fov: 46 }}
        dpr={1}
        frameloop="always"
        gl={{ antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false }}
        onCreated={onCreated}
        onPointerMissed={() => setSel(null)}
      >
        <color attach="background" args={["#04060d"]} />
        <fog attach="fog" args={["#04060d", 60, 150]} />
        <ambientLight intensity={0.16} />
        <Stars radius={160} depth={70} count={1200} factor={4} saturation={0} fade speed={0.3} />
        <Nebula />
        <Sun />
        {planets.map((p) => (
          <PlanetNode key={p.slot} p={p} selected={sel?.slot === p.slot}
            onClick={() => { setSel(p); onPlanetClick?.(p); }} />
        ))}
        {fleets.map((f, i) => <Fleet key={i} fleet={f} />)}
        <OrbitControls enablePan={false} minDistance={14} maxDistance={90} maxPolarAngle={Math.PI * 0.86} autoRotate autoRotateSpeed={0.35} />
      </Canvas>
      {lost && (
        <div className="g3d-lost">
          ⚠️ O navegador soltou a placa de vídeo. Tentando restaurar…<br />
          <button onClick={() => window.location.reload()}>recarregar</button>
        </div>
      )}
      {sel && <PlanetCard p={sel} onClose={() => setSel(null)} />}
    </div>
  );
}
