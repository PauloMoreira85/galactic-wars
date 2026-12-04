// UniverseMap3D — mapa do universo no conceito da mockup "Galáxia Ômega":
// UMA galáxia espiral de fundo; cada galáxia do GW (par setor:paralelo) é um PONTO
// luminoso sobre os braços da espiral, rotulado por cor (sua/aliada/neutra). Clicar
// num ponto dá zoom no SISTEMA dela (GalaxyMap3D) com os planetas reais. Painel
// lateral + legenda por cima. NÃO muda coordenada nem mecânica do jogo.
import { useMemo, useRef, useState, lazy, Suspense } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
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

// Recorta a arte da galáxia num DISCO redondo (tira os cantos pretos do .jpg),
// com borda difusa — pra cada galaxiazinha ficar redonda sobre o fundo. Cacheado.
let _galDiskTex: THREE.Texture | null = null;
function galaxyDiskTexture(img: THREE.Texture): THREE.Texture {
  if (_galDiskTex) return _galDiskTex;
  const src = img.image as HTMLImageElement | undefined;
  const S = 256;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!;
  if (src && src.width) {
    const side = Math.min(src.width, src.height);
    const sx = (src.width - side) / 2, sy = (src.height - side) / 2;
    g.drawImage(src, sx, sy, side, side, 0, 0, S, S);
  }
  const mask = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S / 2);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(0.72, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = mask; g.fillRect(0, 0, S, S);
  _galDiskTex = new THREE.CanvasTexture(c);
  return _galDiskTex;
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

// Grade radial + rótulos "Setor N" (clicáveis) ao redor do núcleo.
function SectorGrid({ setores, onPick }: { setores: number; onPick: (s: number) => void }) {
  const R = OMEGA_H * 0.47;
  const items = useMemo(() => {
    const arr: { ang: number; label: number }[] = [];
    for (let s = 0; s < setores; s++) arr.push({ ang: (s / setores) * Math.PI * 2, label: s + 1 });
    return arr;
  }, [setores]);
  const lines = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts: number[] = [];
    for (let s = 0; s < setores; s++) {
      const a = ((s + 0.5) / setores) * Math.PI * 2;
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
          <Html key={it.label} center position={[Math.cos(it.ang) * lr, Math.sin(it.ang) * lr, 0]} distanceFactor={34}>
            <button className="u3d-sector-btn" onClick={() => onPick(it.label)}>Setor {it.label}</button>
          </Html>
        );
      })}
    </group>
  );
}

// Mini-galáxia sobre a espiral de fundo: um disquinho espiral (a arte recortada
// num círculo) com halo + anel coloridos (relação) e rótulo da coordenada. Bem
// mais bonita que o ponto antigo (pedido do FC / desenho do bgn).
function SystemDot({ gal, pos, kind, selected, onOpen, onHover, big }: {
  gal: Gal; pos: THREE.Vector3; kind: "mine" | "ally" | "neutral";
  selected: boolean; onOpen: () => void; onHover: (h: boolean) => void; big?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const spin = useRef<THREE.Group>(null);
  const raw = useLoader(THREE.TextureLoader, "/art/galaxies/omega.jpg");
  const tex = useMemo(() => galaxyDiskTexture(raw), [raw]);
  const glow = useMemo(glowTexture, []);
  const col = DOT[kind];
  // tamanho do disquinho (maior no modo "setor" pra ver bem a espiral)
  const baseR = (big ? 1.9 : 0.95) + Math.min(7, gal.planets) * (big ? 0.12 : 0.05);
  const r = (hover || selected ? baseR * 1.25 : baseR) * (kind === "mine" ? 1.2 : 1);
  useFrame((st) => { if (spin.current) spin.current.rotation.z = st.clock.elapsedTime * 0.08 + gal.setor; });
  // rótulo só no hover/selecionado (e sempre na sua própria galáxia); no modo setor
  // a coordenada fica embaixo fixa (etiqueta curta) pra não poluir com o card grande.
  const active = hover || selected || kind === "mine";
  return (
    <group position={pos}>
      {/* halo colorido atrás (relação) */}
      <sprite scale={[r * 2.6, r * 2.6, 1]}>
        <spriteMaterial map={glow} color={col} transparent opacity={kind === "mine" ? 0.85 : 0.5}
          blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {/* a galaxiazinha (arte recortada em disco) — gira devagar */}
      <group ref={spin}>
        <sprite scale={[r * 2, r * 2, 1]}>
          <spriteMaterial map={tex} transparent opacity={0.98} depthWrite={false} />
        </sprite>
      </group>
      {/* anel fino colorido (borda da relação) */}
      <mesh>
        <ringGeometry args={[r * 1.02, r * 1.16, 40]} />
        <meshBasicMaterial color={col} transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* hit-area pra clique/hover */}
      <mesh
        onClick={(e) => { e.stopPropagation(); onOpen(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); onHover(true); }}
        onPointerOut={() => { setHover(false); onHover(false); }}>
        <sphereGeometry args={[r * 1.2, 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* etiqueta curta fixa embaixo (só no modo setor), estilo do desenho do bgn */}
      {big && !active && (
        <Html center distanceFactor={30} position={[0, -r * 1.3, 0]} style={{ pointerEvents: "none" }}>
          <div className="u3d-coord" style={{ borderColor: col }}>GALÁXIA {gal.setor}:{gal.paralelo}</div>
        </Html>
      )}
      {active && (
        <Html center distanceFactor={big ? 26 : 30} position={[0, r * 1.35, 0]} style={{ pointerEvents: "none" }}>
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

function kindOf(gal: Gal, mySetor: number, myParalelo: number): "mine" | "ally" | "neutral" {
  return (gal.setor === mySetor && gal.paralelo === myParalelo) || gal.isMine ? "mine"
    : gal.hasAlly ? "ally" : "neutral";
}

// ===== NÍVEL 1: Galáxia Ômega (visão macro, setores ao redor) =====
function OmegaScene({ galaxies, mySetor, myParalelo, sel, setSel, openGalaxy, pickSector }: {
  galaxies: Gal[]; mySetor: number; myParalelo: number;
  sel: string | null; setSel: (c: string | null) => void;
  openGalaxy: (s: number, p: number) => void; pickSector: (s: number) => void;
}) {
  const setores = useMemo(() => Math.max(5, ...galaxies.map((x) => x.setor)), [galaxies]);
  const paralelos = useMemo(() => Math.max(6, ...galaxies.map((x) => x.paralelo)), [galaxies]);
  return (
    <>
      <ambientLight intensity={0.6} />
      <Suspense fallback={null}><OmegaDisk /></Suspense>
      <SectorGrid setores={setores} onPick={pickSector} />
      <Suspense fallback={null}>
        {galaxies.map((gal) => (
          <SystemDot key={gal.coord} gal={gal} pos={armPos(gal.setor, gal.paralelo, setores, paralelos)}
            kind={kindOf(gal, mySetor, myParalelo)} selected={sel === gal.coord}
            onHover={(h) => setSel(h ? gal.coord : null)}
            onOpen={() => openGalaxy(gal.setor, gal.paralelo)} />
        ))}
      </Suspense>
      <OrbitControls enablePan={false} enableRotate={false} minDistance={18} maxDistance={46} />
    </>
  );
}

// ===== NÍVEL 2: Aglomerado do SETOR (as galáxias daquele setor, em grade) =====
function SectorScene({ galaxies, setor, mySetor, myParalelo, sel, setSel, openGalaxy }: {
  galaxies: Gal[]; setor: number; mySetor: number; myParalelo: number;
  sel: string | null; setSel: (c: string | null) => void;
  openGalaxy: (s: number, p: number) => void;
}) {
  const list = useMemo(() => galaxies.filter((g) => g.setor === setor)
    .sort((a, b) => a.paralelo - b.paralelo), [galaxies, setor]);
  // disposição 3D: galáxias espalhadas em PROFUNDIDADE (anel + altura + Z) pra dar
  // paralaxe ao orbitar — não é mais uma grade plana.
  const GAP = 9;
  const positions = useMemo(() => list.map((_, i) => {
    const n = list.length;
    const ang = (i / Math.max(1, n)) * Math.PI * 2 + 0.3;
    const ring = 7 + (i % 2) * 5;                 // dois anéis intercalados
    const x = Math.cos(ang) * ring * 1.15;
    const z = Math.sin(ang) * ring * 0.9;          // profundidade
    const y = (((i * 5) % 7) - 3) * GAP * 0.34;    // altura alternada
    return new THREE.Vector3(x, y, z);
  }), [list]);
  return (
    <>
      <SectorCameraInit />
      <ambientLight intensity={0.8} />
      <Starfield />
      <Suspense fallback={null}>
        {list.map((gal, i) => (
          <SystemDot key={gal.coord} gal={gal} pos={positions[i]} big
            kind={kindOf(gal, mySetor, myParalelo)} selected={sel === gal.coord}
            onHover={(h) => setSel(h ? gal.coord : null)}
            onOpen={() => openGalaxy(gal.setor, gal.paralelo)} />
        ))}
      </Suspense>
      {/* 3D de verdade: orbita pra ver profundidade (paralaxe) entre as galáxias */}
      <OrbitControls enablePan={false} enableRotate makeDefault
        minDistance={16} maxDistance={70}
        minPolarAngle={Math.PI * 0.2} maxPolarAngle={Math.PI * 0.8} />
    </>
  );
}

// Coloca a câmera num ângulo elevado ao ENTRAR no setor (1x), pra começar já com
// perspectiva 3D. Depois o OrbitControls assume o giro/zoom.
function SectorCameraInit() {
  const { camera } = useThree();
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    camera.position.set(0, 15, 24);
    camera.lookAt(0, 0, 0);
    done.current = true;
  });
  return null;
}

// Campo de estrelas de fundo (3D, esparso).
function Starfield() {
  const geom = useMemo(() => {
    const N = 900, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const rr = 50 + Math.random() * 80, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = rr * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = rr * Math.sin(ph) * Math.sin(th);
      pos[i * 3 + 2] = rr * Math.cos(ph) - 20;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  return <points geometry={geom}><pointsMaterial size={0.45} color="#9fb6e0" transparent opacity={0.55} sizeAttenuation /></points>;
}

export default function UniverseMap3D({ galaxies, myCoord, onOpenGalaxy }: Props) {
  const [lost, setLost] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [sector, setSector] = useState<number | null>(null); // nível 2: setor aberto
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
        <div className="u3d-panel-h">🌌 {sector ? `Setor ${sector}` : "Galáxia Ômega"}</div>
        {sector ? (
          <div className="u3d-row"><span>Galáxias</span><b>{galaxies.filter((g) => g.setor === sector).length}</b></div>
        ) : (
          <div className="u3d-row"><span>Galáxias</span><b>{stats.sistemas}</b></div>
        )}
        <div className="u3d-row"><span>Setores</span><b>{stats.setores}</b></div>
        <div className="u3d-row"><span>Planetas</span><b>{stats.planetas}</b></div>
        <div className="u3d-legend">
          <div><i className="u3d-dot" style={{ background: DOT.mine }} />Sua galáxia</div>
          <div><i className="u3d-dot" style={{ background: DOT.ally }} />Tem aliado</div>
          <div><i className="u3d-dot" style={{ background: DOT.neutral }} />Neutra</div>
        </div>
      </div>

      {sector && <button className="u3d-back" onClick={() => { setSector(null); setSel(null); }}>‹ voltar à Galáxia Ômega</button>}

      <div className="g3d-title" style={{ left: "auto", right: 16 }}>
        {sector ? "clique numa galáxia pra ver os planetas" : "clique num setor pra ver as galáxias"}
      </div>
      {loading && <div className="u3d-loading">abrindo galáxia…</div>}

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
        {sector ? (
          <SectorScene galaxies={galaxies} setor={sector} mySetor={mySetor} myParalelo={myParalelo}
            sel={sel} setSel={setSel} openGalaxy={openGalaxy} />
        ) : (
          <OmegaScene galaxies={galaxies} mySetor={mySetor} myParalelo={myParalelo}
            sel={sel} setSel={setSel} openGalaxy={openGalaxy} pickSector={setSector} />
        )}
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
