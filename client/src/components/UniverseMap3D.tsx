// UniverseMap3D — mapa 3D do UNIVERSO: cada galáxia do GW vira um disco espiral
// flutuando no espaço, agrupado por setor. Clicar numa galáxia abre o sistema 3D
// dela (GalaxyMap3D) com os planetas reais. NÃO muda coordenada/mecânica — é só
// uma visão de navegação por cima da API /game/universe e /game/galaxy.
import { useMemo, useRef, useState, lazy, Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars, Html } from "@react-three/drei";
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

// ============ Artes de galáxia (geradas por IA, em /art/galaxies) ============
// Sua galáxia = azul · aliada = verde · neutra = violeta/âmbar (alterna pra dar
// variedade). São billboards com AdditiveBlending (o preto da arte vira transparente).
const GAL_ART: Record<string, string> = {
  azul: "/art/galaxies/azul.jpg",
  verde: "/art/galaxies/verde.jpg",
  violeta: "/art/galaxies/violeta.jpg",
  ambar: "/art/galaxies/ambar.jpg",
};
function artFor(kind: "mine" | "ally" | "neutral", seed: number): string {
  if (kind === "mine") return GAL_ART.azul;
  if (kind === "ally") return GAL_ART.verde;
  return seed % 2 === 0 ? GAL_ART.violeta : GAL_ART.ambar; // neutras variam
}

// Carrega a arte e recorta num DISCO suave (mata qualquer moldura/canto residual
// da imagem — algumas vêm com borda que o blending não apaga). Cache por URL.
const _galDiskCache: Record<string, THREE.Texture> = {};
function galaxyDiskTexture(url: string): THREE.Texture {
  if (_galDiskCache[url]) return _galDiskCache[url];
  const S = 512;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    g.clearRect(0, 0, S, S);
    g.drawImage(img, 0, 0, S, S);
    // recorta em disco: fora do círculo vira transparente, com borda suave
    g.globalCompositeOperation = "destination-in";
    const disk = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    disk.addColorStop(0.0, "rgba(255,255,255,1)");
    disk.addColorStop(0.66, "rgba(255,255,255,1)");
    disk.addColorStop(0.92, "rgba(255,255,255,0.5)");
    disk.addColorStop(1.0, "rgba(255,255,255,0)");
    g.fillStyle = disk; g.fillRect(0, 0, S, S);
    tex.needsUpdate = true;
  };
  img.src = url;
  _galDiskCache[url] = tex;
  return tex;
}

// Posição 3D de cada galáxia: distribuída num disco grande por setor (setor =
// "fatia" angular), paralelo = anel. Assim setores ficam agrupados visualmente.
function galPos(setor: number, paralelo: number, setores: number): THREE.Vector3 {
  const slice = (setor - 0.5) / setores;      // 0..1 por setor
  const ang = slice * Math.PI * 2;
  const ringR = 9 + (paralelo - 1) * 4.6;      // paralelo = distância do centro
  const jitterA = ((setor * 7 + paralelo * 13) % 10) / 10 * 0.5 - 0.25;
  const x = Math.cos(ang + jitterA) * ringR;
  const z = Math.sin(ang + jitterA) * ringR;
  const y = (((setor * 3 + paralelo * 5) % 7) - 3) * 1.4; // leve espalhamento vertical
  return new THREE.Vector3(x, y, z);
}

function GalaxyNode({ gal, setores, mine, onOpen }: {
  gal: Gal; setores: number; mine: boolean; onOpen: () => void;
}) {
  const kind: "mine" | "ally" | "neutral" = mine || gal.isMine ? "mine" : gal.hasAlly ? "ally" : "neutral";
  const art = useMemo(() => artFor(kind, gal.setor * 7 + gal.paralelo), [kind, gal.setor, gal.paralelo]);
  const tex = useMemo(() => galaxyDiskTexture(art), [art]);
  const ref = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const pos = useMemo(() => galPos(gal.setor, gal.paralelo, setores), [gal.setor, gal.paralelo, setores]);
  // tamanho pelo nº de planetas (galáxia mais populosa = maior)
  const size = 3.0 + Math.min(7, gal.planets) * 0.5;
  useFrame((st) => { if (ref.current) ref.current.rotation.z = st.clock.elapsedTime * 0.025 + gal.setor; });
  return (
    <group position={pos}
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); }}
      onPointerOut={() => setHover(false)}>
      {/* hit-area invisível (esfera) bem maior que o disco — facilita o clique */}
      <mesh>
        <sphereGeometry args={[size * 0.62, 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <group ref={ref} rotation={[Math.PI / 2.4, 0, 0]}>
        <mesh>
          <planeGeometry args={[size, size]} />
          <meshBasicMaterial map={tex} transparent depthWrite={false}
            opacity={hover ? 1 : 0.96} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* anel de seleção/hover + rótulo */}
      {(hover || mine) && (
        <Html center distanceFactor={26} style={{ pointerEvents: "none" }}>
          <div className="u3d-tag" style={{ borderColor: mine ? "#4ea8ff" : "#8a9ec8" }}>
            <b>{gal.name ?? `Galáxia ${gal.setor}:${gal.paralelo}`}</b>
            <span>[{gal.setor}:{gal.paralelo}] · {gal.planets} planeta(s){mine ? " · você" : ""}</span>
            {gal.distanceTicks != null && <span>+{gal.distanceTicks}t daqui</span>}
          </div>
        </Html>
      )}
    </group>
  );
}

// Névoa/estrelas de fundo + anéis-guia dos setores.
function Backdrop() {
  return (
    <>
      <Stars radius={120} depth={60} count={1400} factor={4} saturation={0} fade speed={0.2} />
      <ambientLight intensity={0.5} />
    </>
  );
}

export default function UniverseMap3D({ galaxies, myCoord, onOpenGalaxy }: Props) {
  const [lost, setLost] = useState(false);
  // galáxia aberta (zoom no sistema)
  const [open, setOpen] = useState<{ setor: number; paralelo: number; name: string; planets: Planet3D[]; fleets: Fleet3D[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const setores = useMemo(() => Math.max(5, ...galaxies.map((x) => x.setor)), [galaxies]);
  const [mySetor, myParalelo] = myCoord.split(":").map(Number);

  async function openGalaxy(setor: number, paralelo: number) {
    setLoading(true);
    try {
      const d = await onOpenGalaxy(setor, paralelo);
      setOpen({ setor, paralelo, name: d.name, planets: d.planets, fleets: d.fleets });
    } catch { /* silencioso: mantém o universo */ }
    finally { setLoading(false); }
  }

  function onCreated({ gl }: { gl: THREE.WebGLRenderer }) {
    const cv = gl.domElement;
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); }, false);
    cv.addEventListener("webglcontextrestored", () => setLost(false), false);
  }

  // Alterna entre UNIVERSO e SISTEMA no mesmo lugar — um Canvas por vez (só 1
  // contexto WebGL vivo, melhor pra GPU fraca). A perda de contexto na troca é
  // tratada (aviso em vez de tela branca).
  if (open) {
    return (
      <div className="g3d-wrap" style={{ position: "relative" }}>
        <button className="u3d-back" onClick={() => setOpen(null)}>‹ voltar ao universo</button>
        <Suspense fallback={<div className="roid-count" style={{ padding: 24 }}>Carregando o sistema…</div>}>
          <GalaxyMap3D name={`Galáxia ${open.name}`} planets={open.planets} fleets={open.fleets} />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="g3d-wrap" style={{ position: "relative" }}>
      <div className="g3d-title">🌌 Universo — clique numa galáxia pra entrar</div>
      {loading && <div className="u3d-loading">abrindo galáxia…</div>}
      <Canvas camera={{ position: [0, 24, 34], fov: 50 }} dpr={1} gl={{ antialias: false, powerPreference: "high-performance" }} onCreated={onCreated}>
        <color attach="background" args={["#04060d"]} />
        <Backdrop />
        {galaxies.map((gal) => (
          <GalaxyNode key={gal.coord} gal={gal} setores={setores}
            mine={gal.setor === mySetor && gal.paralelo === myParalelo}
            onOpen={() => openGalaxy(gal.setor, gal.paralelo)} />
        ))}
        <OrbitControls enablePan={false} minDistance={14} maxDistance={110} autoRotate autoRotateSpeed={0.18} />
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
