// UniverseMap3D — mapa do universo no conceito da mockup "Galáxia Ômega":
// UMA galáxia espiral de fundo; cada galáxia do GW (par setor:paralelo) é um PONTO
// luminoso sobre os braços da espiral, rotulado por cor (sua/aliada/neutra). Clicar
// num ponto dá zoom no SISTEMA dela (GalaxyMap3D) com os planetas reais. Painel
// lateral + legenda por cima. NÃO muda coordenada nem mecânica do jogo.
import { useMemo, useRef, useState, lazy, Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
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

// Textura radial (brilho que cai a 0 na borda) pro halo dos pontos — evita o
// quadrado do sprite liso.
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

// Raio do disco da galáxia (no plano XZ — a galáxia fica DEITADA, girável em 3D).
const R_GAL = 26;          // raio do disco de estrelas
const SPIN = 2.6;          // quão enrolados são os braços
const NUM_ARMS = 3;        // braços da espiral de fundo

// Posição de cada galáxia (setor:paralelo) sobre o disco espiral, no plano XZ.
// Setor = ângulo de partida (espalha ao redor), paralelo = distância do núcleo.
// y (altura) pequena: dá espessura real ao disco → volume 3D de verdade.
function armPos(setor: number, paralelo: number, setores: number, paralelos: number): THREE.Vector3 {
  const arm = (setor - 1) / setores;
  const t0 = (paralelo - 0.5) / paralelos;           // 0 (núcleo) .. 1 (borda)
  const t = Math.sqrt(Math.max(0.02, t0));           // empurra pra fora do miolo
  const ang = arm * Math.PI * 2 + t * Math.PI * 2 * SPIN;
  const R_MIN = 4.5, rad = R_MIN + t * (R_GAL * 0.9 - R_MIN);
  const jr = (((setor * 7 + paralelo * 13) % 10) / 10 - 0.5) * 2.2; // ruído radial
  const x = Math.cos(ang) * (rad + jr);
  const z = Math.sin(ang) * (rad + jr);
  const y = (((setor * 5 + paralelo * 3) % 7) - 3) * 0.18;          // espessura
  return new THREE.Vector3(x, y, z);
}

// ============ Galáxia de fundo: DISCO DE PARTÍCULAS 3D (estrelas) ============
// Milhares de estrelas distribuídas em braços espirais logarítmicos, com núcleo
// denso e espessura no eixo Y. Gira em 3D de verdade — sem "verso vazio".
function GalaxyParticles() {
  const ref = useRef<THREE.Points>(null);
  const { geom, mat } = useMemo(() => {
    const N = 9000;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const cCore = new THREE.Color("#fff2cf");   // núcleo quente
    const cMid = new THREE.Color("#ffd27a");
    const cArm = new THREE.Color("#8fb6ff");    // braços azulados
    const cEdge = new THREE.Color("#b79cff");   // borda arroxeada
    for (let i = 0; i < N; i++) {
      // fração do raio com viés pro centro (núcleo mais denso)
      const t = Math.pow(Math.random(), 1.6);
      const rad = t * R_GAL;
      const arm = Math.floor(Math.random() * NUM_ARMS) / NUM_ARMS;
      // ângulo segue a espiral; espalhamento ANGULAR estreito → braços nítidos.
      // o desvio é em radianos fixos (não cresce com o raio) pra manter o braço fino.
      const spreadAng = 0.35 * (0.5 + (1 - t) * 0.8);
      const ang = arm * Math.PI * 2 + t * Math.PI * 2 * SPIN
        + (Math.random() - 0.5) * spreadAng;
      // espessura do disco: grossa no núcleo (bojo), fina e achatada nas bordas
      const thick = (0.4 + (1 - t) * 2.2) * (Math.random() - 0.5);
      // pequeno jitter radial pra não virar uma linha perfeita
      const rj = (Math.random() - 0.5) * (1.2 + t * 2.5);
      pos[i * 3] = Math.cos(ang) * (rad + rj);
      pos[i * 3 + 1] = thick;
      pos[i * 3 + 2] = Math.sin(ang) * (rad + rj);
      // cor por raio: núcleo→meio→braço→borda
      const c = t < 0.12 ? cCore : t < 0.3 ? cMid : t < 0.75 ? cArm : cEdge;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size: 0.42, vertexColors: true, transparent: true, opacity: 0.95,
      map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false,
      sizeAttenuation: true,
    });
    return { geom: g, mat: m };
  }, []);
  // giro lento automático (o disco inteiro, pontos dos sistemas acompanham via grupo pai)
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.02; });
  return <points ref={ref} geometry={geom} material={mat} />;
}

// Núcleo brilhante no centro (bojo) — dá o "miolo" da galáxia.
function GalaxyCore() {
  const glow = useMemo(glowTexture, []);
  return (
    <sprite scale={[16, 16, 1]}>
      <spriteMaterial map={glow} color="#fff0c0" transparent opacity={0.9}
        blending={THREE.AdditiveBlending} depthWrite={false} />
    </sprite>
  );
}

// Rótulos "Setor N" ao redor do disco, no plano XZ (deitado, acompanha o 3D).
function SectorGrid({ setores }: { setores: number }) {
  const R = R_GAL * 0.95;
  const items = useMemo(() => {
    const arr: { ang: number; label: number }[] = [];
    for (let s = 0; s < setores; s++) arr.push({ ang: (s / setores) * Math.PI * 2, label: s + 1 });
    return arr;
  }, [setores]);
  return (
    <group>
      {items.map((it) => (
        <Html key={it.label} center position={[Math.cos(it.ang) * R, 0.4, Math.sin(it.ang) * R]}
          style={{ pointerEvents: "none" }} distanceFactor={44}>
          <div className="u3d-sector">Setor {it.label}</div>
        </Html>
      ))}
    </group>
  );
}

// Ponto luminoso de um sistema sobre a espiral.
function SystemDot({ gal, pos, kind, selected, onOpen, onHover }: {
  gal: Gal; pos: THREE.Vector3; kind: "mine" | "ally" | "neutral";
  selected: boolean; onOpen: () => void; onHover: (h: boolean) => void;
}) {
  const [hover, setHover] = useState(false);
  const ref = useRef<THREE.Mesh>(null);
  const glow = useMemo(glowTexture, []);
  const col = DOT[kind];
  const r = 0.17 + Math.min(7, gal.planets) * 0.018;
  useFrame((st) => {
    if (ref.current) {
      const s = 1 + Math.sin(st.clock.elapsedTime * 2 + gal.setor + gal.paralelo) * 0.12;
      ref.current.scale.setScalar(hover || selected ? s * 1.5 : s);
    }
  });
  return (
    <group position={pos}>
      {/* halo (textura radial — sem quadrado) */}
      <sprite scale={[r * 5, r * 5, 1]}>
        <spriteMaterial map={glow} color={col} transparent opacity={kind === "mine" ? 0.8 : 0.42}
          blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {/* ponto visível */}
      <mesh ref={ref}>
        <sphereGeometry args={[r, 16, 16]} />
        <meshBasicMaterial color={col} />
      </mesh>
      {/* hit-area invisível bem maior — facilita clicar/hover no ponto pequeno */}
      <mesh
        onClick={(e) => { e.stopPropagation(); onOpen(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); onHover(true); }}
        onPointerOut={() => { setHover(false); onHover(false); }}>
        <sphereGeometry args={[Math.max(0.8, r * 2.6), 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {(hover || selected || kind === "mine") && (
        <Html center distanceFactor={30} style={{ pointerEvents: "none" }}>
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

function Scene({ galaxies, mySetor, myParalelo, sel, setSel, openGalaxy }: {
  galaxies: Gal[]; mySetor: number; myParalelo: number;
  sel: string | null; setSel: (c: string | null) => void;
  openGalaxy: (s: number, p: number) => void;
}) {
  const setores = useMemo(() => Math.max(5, ...galaxies.map((x) => x.setor)), [galaxies]);
  const paralelos = useMemo(() => Math.max(6, ...galaxies.map((x) => x.paralelo)), [galaxies]);
  return (
    <>
      <ambientLight intensity={0.6} />
      <GalaxyCore />
      <GalaxyParticles />
      <SectorGrid setores={setores} />
      {galaxies.map((gal) => {
        const kind: "mine" | "ally" | "neutral" =
          (gal.setor === mySetor && gal.paralelo === myParalelo) || gal.isMine ? "mine"
            : gal.hasAlly ? "ally" : "neutral";
        const pos = armPos(gal.setor, gal.paralelo, setores, paralelos);
        return (
          <SystemDot key={gal.coord} gal={gal} pos={pos} kind={kind}
            selected={sel === gal.coord}
            onHover={(h) => setSel(h ? gal.coord : null)}
            onOpen={() => openGalaxy(gal.setor, gal.paralelo)} />
        );
      })}
      {/* Disco 3D girável: arraste pra orbitar, scroll pra zoom. Inclinação limitada
          pra não ver o disco totalmente de lado. */}
      <OrbitControls enablePan={false} enableRotate
        minDistance={18} maxDistance={60}
        minPolarAngle={Math.PI * 0.12} maxPolarAngle={Math.PI * 0.46} />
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
        <button className="u3d-back" onClick={() => setOpen(null)}>‹ voltar à galáxia</button>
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
        <div className="u3d-panel-h">🌌 Mapa da Galáxia</div>
        <div className="u3d-row"><span>Galáxia</span><b>Ômega</b></div>
        <div className="u3d-row"><span>Sistemas</span><b>{stats.sistemas}</b></div>
        <div className="u3d-row"><span>Setores</span><b>{stats.setores}</b></div>
        <div className="u3d-row"><span>Planetas</span><b>{stats.planetas}</b></div>
        <div className="u3d-legend">
          <div><i className="u3d-dot" style={{ background: DOT.mine }} />Sua galáxia</div>
          <div><i className="u3d-dot" style={{ background: DOT.ally }} />Tem aliado</div>
          <div><i className="u3d-dot" style={{ background: DOT.neutral }} />Neutra</div>
        </div>
      </div>

      <div className="g3d-title" style={{ left: "auto", right: 16 }}>clique numa galáxia pra entrar</div>
      {loading && <div className="u3d-loading">abrindo galáxia…</div>}

      {/* Mini-overview (visão geral) */}
      <div className="u3d-mini">
        <div className="u3d-mini-h">VISÃO GERAL</div>
        <img src="/art/galaxies/omega.jpg" alt="Galáxia Ômega" />
      </div>

      {/* Card do sistema selecionado (hover) */}
      {selGal && (
        <div className="u3d-sys-card">
          <div className="u3d-sys-h">⭐ {selGal.name ?? `Galáxia ${selGal.setor}:${selGal.paralelo}`}</div>
          <div className="u3d-row"><span>Coordenada</span><b>[{selGal.setor}:{selGal.paralelo}]</b></div>
          <div className="u3d-row"><span>Planetas</span><b>{selGal.planets}</b></div>
          <div className="u3d-row"><span>Distância</span><b>+{selGal.distanceTicks}t</b></div>
          <button onClick={() => openGalaxy(selGal.setor, selGal.paralelo)}>entrar no sistema ›</button>
        </div>
      )}

      <Canvas camera={{ position: [0, 26, 34], fov: 50 }} dpr={1} gl={{ antialias: false, powerPreference: "high-performance" }} onCreated={onCreated}>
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
