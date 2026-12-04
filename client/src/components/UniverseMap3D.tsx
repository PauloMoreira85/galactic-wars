// UniverseMap3D — mapa do universo como CAMPO DE GALÁXIAS 3D.
// Cada galáxia do GW (par setor:paralelo) é um disquinho espiral (a arte Ômega)
// flutuando no espaço, com PROFUNDIDADE real (paralaxe ao girar). Agrupadas por
// SETOR em anéis concêntricos; cor da borda/halo = relação (sua/aliada/neutra).
// Orbita em 3D de verdade; clicar entra no SISTEMA dela (GalaxyMap3D) com os
// planetas reais. NÃO muda coordenada nem mecânica do jogo.
import { useMemo, useRef, useState, lazy, Suspense } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import * as THREE from "three";
import type { Planet3D, Fleet3D } from "./GalaxyMap3D";

const GalaxyMap3D = lazy(() => import("./GalaxyMap3D"));

// ---- Tipos vindos da API /game/universe ----
export interface Gal {
  setor: number; paralelo: number; coord: string; name: string | null;
  planets: number; hasAlly: boolean; isMine: boolean; distanceTicks: number;
}
interface Props {
  galaxies: Gal[];
  myCoord: string;                 // "setor:paralelo:slot"
  onOpenGalaxy: (setor: number, paralelo: number) => Promise<{ planets: Planet3D[]; fleets: Fleet3D[]; name: string }>;
}

const DOT: Record<"mine" | "ally" | "neutral", string> = {
  mine: "#ffd23f", ally: "#36e0a0", neutral: "#9fc0ff",
};

// Textura radial (brilho que cai a 0 na borda) pro halo — evita o quadrado do sprite.
let _glowTex: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (_glowTex) return _glowTex;
  const S = 128;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.3, "rgba(255,255,255,0.7)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

// Anel fino (ring) pra marcar a relação da galáxia sem tapar a arte.
let _ringTex: THREE.Texture | null = null;
function ringTexture(): THREE.Texture {
  if (_ringTex) return _ringTex;
  const S = 128;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, S, S);
  g.strokeStyle = "rgba(255,255,255,1)"; g.lineWidth = 7;
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 8, 0, Math.PI * 2); g.stroke();
  _ringTex = new THREE.CanvasTexture(c);
  return _ringTex;
}

// Recorta a arte da galáxia num CÍRCULO (tira os cantos pretos do .jpg) e deixa a
// borda difusa, pra o disquinho ficar redondo sobre o fundo. Cacheado.
let _galDiskTex: THREE.Texture | null = null;
function galaxyDiskTexture(img: THREE.Texture): THREE.Texture {
  if (_galDiskTex) return _galDiskTex;
  const src = img.image as HTMLImageElement | undefined;
  const S = 256;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!;
  if (src && src.width) {
    // cobre o quadrado recortando o centro quadrado da imagem
    const side = Math.min(src.width, src.height);
    const sx = (src.width - side) / 2, sy = (src.height - side) / 2;
    g.drawImage(src, sx, sy, side, side, 0, 0, S, S);
  }
  // máscara radial: opaco no miolo, some na borda → vira disco redondo sem cantos
  const mask = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S / 2);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(0.72, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = mask; g.fillRect(0, 0, S, S);
  _galDiskTex = new THREE.CanvasTexture(c);
  return _galDiskTex;
}

const RING_GAP = 9;    // distância entre anéis de setor
const RING0 = 8;       // raio do primeiro anel

// Posição 3D de uma galáxia: setor = anel (distância do centro) + ângulo-base;
// paralelo espalha ao redor do anel; altura (Y) alternada dá o volume 3D.
function galPos(setor: number, paralelo: number, paralelos: number): THREE.Vector3 {
  const ring = RING0 + (setor - 1) * RING_GAP * 0.6;
  const base = setor * 2.399963;                       // ângulo áureo por setor
  const ang = base + (paralelo / Math.max(1, paralelos)) * Math.PI * 2;
  const x = Math.cos(ang) * ring;
  const z = Math.sin(ang) * ring;
  const y = (((setor * 3 + paralelo * 7) % 11) - 5) * 1.0; // altura → profundidade
  return new THREE.Vector3(x, y, z);
}

// Billboard de uma galáxia: a arte espiral sempre virada pra câmera, com halo e
// anel coloridos marcando a relação. Pequena e nítida — não granulada.
function GalaxyBillboard({ gal, pos, kind, selected, onOpen, onHover }: {
  gal: Gal; pos: THREE.Vector3; kind: "mine" | "ally" | "neutral";
  selected: boolean; onOpen: () => void; onHover: (h: boolean) => void;
}) {
  const [hover, setHover] = useState(false);
  const raw = useLoader(THREE.TextureLoader, "/art/galaxies/omega.jpg");
  const tex = useMemo(() => galaxyDiskTexture(raw), [raw]);
  const glow = useMemo(glowTexture, []);
  const ring = useMemo(ringTexture, []);
  const col = DOT[kind];
  const spin = useRef<THREE.Group>(null);
  const base = 2.2 + Math.min(7, gal.planets) * 0.18;
  const size = (hover || selected ? base * 1.35 : base) * (kind === "mine" ? 1.3 : 1);
  useFrame((st) => { if (spin.current) spin.current.rotation.z = st.clock.elapsedTime * 0.09 + gal.setor; });
  return (
    <group position={pos}>
      {/* halo colorido atrás (relação) */}
      <sprite scale={[size * 2.2, size * 2.2, 1]}>
        <spriteMaterial map={glow} color={col} transparent opacity={kind === "mine" ? 0.75 : 0.42}
          blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {/* a galaxiazinha (arte) — gira devagar */}
      <group ref={spin}>
        <sprite scale={[size, size, 1]}>
          <spriteMaterial map={tex} transparent opacity={0.98} depthWrite={false} />
        </sprite>
      </group>
      {/* anel fino colorido marcando a relação */}
      <sprite scale={[size * 1.3, size * 1.3, 1]}>
        <spriteMaterial map={ring} color={col} transparent opacity={0.85}
          depthWrite={false} />
      </sprite>
      {/* hit-area pra clique/hover */}
      <mesh
        onClick={(e) => { e.stopPropagation(); onOpen(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); onHover(true); }}
        onPointerOut={() => { setHover(false); onHover(false); }}>
        <sphereGeometry args={[size * 0.75, 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {(hover || selected || kind === "mine") && (
        <Html center distanceFactor={44} position={[0, size * 0.85, 0]} style={{ pointerEvents: "none" }}>
          <div className="u3d-tag" style={{ borderColor: col }}>
            <b>{gal.name ?? `Galáxia ${gal.setor}:${gal.paralelo}`}</b>
            <span>[{gal.setor}:{gal.paralelo}] · {gal.planets} planeta(s){kind === "mine" ? " · você" : ""}</span>
            {gal.distanceTicks != null && <span>+{gal.distanceTicks}t daqui</span>}
          </div>
        </Html>
      )}
    </group>
  );
}

// Campo de estrelas de fundo (3D, esparso) — dá o espaço profundo.
function Starfield() {
  const geom = useMemo(() => {
    const N = 1400, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 60 + Math.random() * 90, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      pos[i * 3 + 2] = r * Math.cos(ph);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  return <points geometry={geom}><pointsMaterial size={0.5} color="#9fb6e0" transparent opacity={0.6} sizeAttenuation /></points>;
}

// Rótulos "Setor N" flutuando no anel de cada setor.
function SectorLabels({ setores }: { setores: number }) {
  return (
    <>
      {Array.from({ length: setores }, (_, i) => {
        const setor = i + 1;
        const ring = RING0 + (setor - 1) * RING_GAP * 0.6;
        const base = setor * 2.399963;
        return (
          <Html key={setor} center position={[Math.cos(base - 0.5) * ring, 5, Math.sin(base - 0.5) * ring]}
            style={{ pointerEvents: "none" }} distanceFactor={60}>
            <div className="u3d-sector">Setor {setor}</div>
          </Html>
        );
      })}
    </>
  );
}

function Scene({ galaxies, mySetor, myParalelo, sel, setSel, openGalaxy }: {
  galaxies: Gal[]; mySetor: number; myParalelo: number;
  sel: string | null; setSel: (c: string | null) => void;
  openGalaxy: (s: number, p: number) => void;
}) {
  const setores = useMemo(() => Math.max(5, ...galaxies.map((x) => x.setor)), [galaxies]);
  const paralelos = useMemo(() => Math.max(6, ...galaxies.map((x) => x.paralelo)), [galaxies]);
  return (
    <>
      <ambientLight intensity={0.8} />
      <Starfield />
      <SectorLabels setores={setores} />
      <Suspense fallback={null}>
        {galaxies.map((gal) => {
          const kind: "mine" | "ally" | "neutral" =
            (gal.setor === mySetor && gal.paralelo === myParalelo) || gal.isMine ? "mine"
              : gal.hasAlly ? "ally" : "neutral";
          const pos = galPos(gal.setor, gal.paralelo, paralelos);
          return (
            <GalaxyBillboard key={gal.coord} gal={gal} pos={pos} kind={kind}
              selected={sel === gal.coord}
              onHover={(h) => setSel(h ? gal.coord : null)}
              onOpen={() => openGalaxy(gal.setor, gal.paralelo)} />
          );
        })}
      </Suspense>
      {/* Campo 3D girável: orbita pra ver profundidade; zoom por scroll. */}
      <OrbitControls enablePan={false} enableRotate
        minDistance={14} maxDistance={75}
        minPolarAngle={Math.PI * 0.12} maxPolarAngle={Math.PI * 0.72} />
    </>
  );
}

export default function UniverseMap3D({ galaxies, myCoord, onOpenGalaxy }: Props) {
  const [lost, setLost] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [open, setOpen] = useState<{ setor: number; paralelo: number; name: string; planets: Planet3D[]; fleets: Fleet3D[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [mySetor, myParalelo] = myCoord.split(":").map(Number);

  const stats = useMemo(() => ({
    sistemas: galaxies.length,
    setores: new Set(galaxies.map((g) => g.setor)).size,
    aliadas: galaxies.filter((g) => g.hasAlly).length,
    planetas: galaxies.reduce((s, g) => s + g.planets, 0),
  }), [galaxies]);

  async function openGalaxy(setor: number, paralelo: number) {
    setLoading(true);
    try {
      const d = await onOpenGalaxy(setor, paralelo);
      setOpen({ setor, paralelo, name: d.name, planets: d.planets, fleets: d.fleets });
    } catch { /* silencioso */ }
    finally { setLoading(false); }
  }

  function onCreated({ gl }: { gl: THREE.WebGLRenderer }) {
    const cv = gl.domElement;
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); }, false);
    cv.addEventListener("webglcontextrestored", () => setLost(false), false);
  }

  // Zoom num sistema: mostra o GalaxyMap3D (um Canvas por vez).
  if (open) {
    return (
      <div className="g3d-wrap" style={{ position: "relative" }}>
        <button className="u3d-back" onClick={() => setOpen(null)}>‹ voltar ao universo</button>
        <Suspense fallback={<div className="roid-count" style={{ padding: 24 }}>Carregando o sistema…</div>}>
          <GalaxyMap3D name={`Sistema ${open.name}`} planets={open.planets} fleets={open.fleets} />
        </Suspense>
      </div>
    );
  }

  const selGal = sel ? galaxies.find((g) => g.coord === sel) : null;

  return (
    <div className="g3d-wrap" style={{ position: "relative" }}>
      {/* Painel lateral (estilo mockup) */}
      <div className="u3d-panel">
        <div className="u3d-panel-h">🌌 Mapa do Universo</div>
        <div className="u3d-row"><span>Galáxias</span><b>{stats.sistemas}</b></div>
        <div className="u3d-row"><span>Setores</span><b>{stats.setores}</b></div>
        <div className="u3d-row"><span>Planetas</span><b>{stats.planetas}</b></div>
        <div className="u3d-legend">
          <div><i className="u3d-dot" style={{ background: DOT.mine }} />Sua galáxia</div>
          <div><i className="u3d-dot" style={{ background: DOT.ally }} />Tem aliado</div>
          <div><i className="u3d-dot" style={{ background: DOT.neutral }} />Neutra</div>
        </div>
      </div>

      <div className="g3d-title" style={{ left: "auto", right: 16 }}>arraste pra girar · clique numa galáxia pra entrar</div>
      {loading && <div className="u3d-loading">abrindo galáxia…</div>}

      {/* Card da galáxia selecionada (hover) */}
      {selGal && (
        <div className="u3d-sys-card">
          <div className="u3d-sys-h">⭐ {selGal.name ?? `Galáxia ${selGal.setor}:${selGal.paralelo}`}</div>
          <div className="u3d-row"><span>Coordenada</span><b>[{selGal.setor}:{selGal.paralelo}]</b></div>
          <div className="u3d-row"><span>Planetas</span><b>{selGal.planets}</b></div>
          <div className="u3d-row"><span>Distância</span><b>+{selGal.distanceTicks}t</b></div>
          <button onClick={() => openGalaxy(selGal.setor, selGal.paralelo)}>entrar no sistema ›</button>
        </div>
      )}

      <Canvas camera={{ position: [0, 22, 40], fov: 52 }} dpr={1} gl={{ antialias: false, powerPreference: "high-performance" }} onCreated={onCreated}>
        <color attach="background" args={["#03040a"]} />
        <Scene galaxies={galaxies} mySetor={mySetor} myParalelo={myParalelo}
          sel={sel} setSel={setSel} openGalaxy={openGalaxy} />
      </Canvas>

      {lost && (
        <div className="g3d-lost">
          ⚠️ O navegador soltou a placa de vídeo. Tentando restaurar…<br />
          <button onClick={() => window.location.reload()}>recarregar</button>
        </div>
      )}
    </div>
  );
}
