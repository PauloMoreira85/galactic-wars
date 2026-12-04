// UniverseMap3D — mapa do universo no conceito da mockup "Galáxia Ômega":
// UMA galáxia espiral de fundo; cada galáxia do GW (par setor:paralelo) é um PONTO
// luminoso sobre os braços da espiral, rotulado por cor (sua/aliada/neutra). Clicar
// num ponto dá zoom no SISTEMA dela (GalaxyMap3D) com os planetas reais. Painel
// lateral + legenda por cima. NÃO muda coordenada nem mecânica do jogo.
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

// Tamanho do pôster da galáxia (plano vertical, de FRENTE pra câmera).
const OMEGA_W = 52, OMEGA_H = 29;   // 16:9 aprox, preenche a tela

// Posição de cada galáxia (setor:paralelo) SOBRE os braços da espiral, no plano
// XY (a galáxia é vista de frente). Setor = braço (ângulo), paralelo = avanço do
// núcleo pra borda. Espiral logarítmica pra acompanhar os braços da arte.
function armPos(setor: number, paralelo: number, setores: number, paralelos: number): THREE.Vector3 {
  const arm = (setor - 1) / setores;
  const t0 = (paralelo - 0.5) / paralelos;           // 0 (núcleo) .. 1 (borda)
  const t = Math.sqrt(Math.max(0, t0));              // empurra pontos pra fora do miolo
  const spin = 2.3;
  const ang = arm * Math.PI * 2 + t * Math.PI * 2 * spin;
  // raio: começa longe do núcleo e vai até quase a borda do pôster
  const R_MIN = 5.5, R_MAX = OMEGA_H * 0.47;
  const rad = R_MIN + t * (R_MAX - R_MIN);
  const jr = (((setor * 7 + paralelo * 13) % 10) / 10 - 0.5) * 1.4; // ruído
  const x = Math.cos(ang) * (rad + jr);
  const y = Math.sin(ang) * (rad + jr);
  return new THREE.Vector3(x, y, 0.1); // plano puro, logo acima da arte
}

// ============ Galáxia de fundo: pôster vertical, de FRENTE ============
function OmegaDisk() {
  const tex = useLoader(THREE.TextureLoader, "/art/galaxies/omega.jpg");
  return (
    <mesh position={[0, 0, -1]}>
      <planeGeometry args={[OMEGA_W, OMEGA_H]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.96} side={THREE.DoubleSide} />
    </mesh>
  );
}

// Grade radial + rótulos "Setor N" ao redor do núcleo (estilo mockup do BGN).
function SectorGrid({ setores }: { setores: number }) {
  const R = OMEGA_H * 0.47;
  const items = useMemo(() => {
    const arr: { ang: number; label: number }[] = [];
    for (let s = 0; s < setores; s++) {
      arr.push({ ang: (s / setores) * Math.PI * 2, label: s + 1 });
    }
    return arr;
  }, [setores]);
  // geometria das linhas radiais (do miolo até a borda), uma por fronteira de setor
  const lines = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts: number[] = [];
    for (let s = 0; s < setores; s++) {
      const a = ((s + 0.5) / setores) * Math.PI * 2; // fronteira entre setores
      pts.push(Math.cos(a) * 4, Math.sin(a) * 4, 0, Math.cos(a) * R, Math.sin(a) * R, 0);
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [setores, R]);
  return (
    <group position={[0, 0, 0.05]}>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color="#5a7fb5" transparent opacity={0.18} />
      </lineSegments>
      {items.map((it) => {
        const lr = R * 0.82;
        return (
          <Html key={it.label} center position={[Math.cos(it.ang) * lr, Math.sin(it.ang) * lr, 0]}
            style={{ pointerEvents: "none" }} distanceFactor={34}>
            <div className="u3d-sector">Setor {it.label}</div>
          </Html>
        );
      })}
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
  // Pontos bem mais DESTACADOS que a arte de fundo (pedido do FC).
  const r = 0.34 + Math.min(7, gal.planets) * 0.03;
  useFrame((st) => {
    if (ref.current) {
      const s = 1 + Math.sin(st.clock.elapsedTime * 2 + gal.setor + gal.paralelo) * 0.14;
      ref.current.scale.setScalar(hover || selected ? s * 1.5 : s);
    }
  });
  return (
    <group position={pos}>
      {/* halo forte (textura radial — sem quadrado) pra sobressair na arte */}
      <sprite scale={[r * 7, r * 7, 1]}>
        <spriteMaterial map={glow} color={col} transparent opacity={kind === "mine" ? 1 : 0.7}
          blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {/* anel/borda branca pra contrastar com o fundo */}
      <mesh>
        <ringGeometry args={[r * 1.15, r * 1.5, 24]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* ponto visível (núcleo sólido) */}
      <mesh ref={ref}>
        <sphereGeometry args={[r, 16, 16]} />
        <meshBasicMaterial color={col} />
      </mesh>
      {/* hit-area invisível bem maior — facilita clicar/hover no ponto pequeno */}
      <mesh
        onClick={(e) => { e.stopPropagation(); onOpen(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); onHover(true); }}
        onPointerOut={() => { setHover(false); onHover(false); }}>
        <sphereGeometry args={[Math.max(0.9, r * 2.4), 10, 10]} />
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
      <Suspense fallback={null}><OmegaDisk /></Suspense>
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
      {/* Galáxia fixa de FRENTE: só zoom (sem girar — a arte é 2D, o verso ficaria
          vazio). Zoom com scroll/pinça; sem pan nem rotação. */}
      <OrbitControls enablePan={false} enableRotate={false}
        minDistance={18} maxDistance={46} />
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

      <Canvas camera={{ position: [0, 0, 34], fov: 50 }} dpr={1} gl={{ antialias: false, powerPreference: "high-performance" }} onCreated={onCreated}>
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
