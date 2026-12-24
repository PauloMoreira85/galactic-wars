// Galáxia do Galactic War. Cada coordenada combina setor, paralelo e planeta.
import { useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { useFrame, useThree } from "@react-three/fiber";
import { armPos, corridor } from "./universeGeometry";
import { currentMission } from "./liveRoutes";
import { dustHeight, dustWidth, galacticDust } from "./galacticDust";
import { Html, Line } from "@react-three/drei";
import { ChartCamera, type CameraLink, type ChartMemory } from "./ChartCamera";
import * as THREE from "three";
import { MissionPanel, MissionPaths, type Mission } from "./MissionPaths";
import type { Planet3D, Fleet3D } from "./GalaxyMap3D";

const GalaxyMap3D = lazy(() => import("./GalaxyMap3D"));

// ---- Tipos vindos da API /game/universe ----
export interface Gal {
  setor: number; paralelo: number; coord: string; name: string | null;
  planets: number; hasAlly: boolean; isMine: boolean; distanceTicks: number;
}
interface Props {
  memory?:ChartMemory;
  initialCoord?: string;
  galaxies: Gal[];
  myCoord: string;                 // "setor:paralelo:slot"
  tick?: number;
  fleets?: Mission[];
  onNavigate?: (setor: number, paralelo: number, coord?: string) => void;
  onOpenGalaxy?: (setor: number, paralelo: number) => Promise<{ planets: Planet3D[]; fleets: Fleet3D[]; name: string }>;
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

function Spiral({ sectors, parallels, home, target,pickSector }: {
  pickSector:(n:number)=>void; sectors:number; parallels:number; home:Gal|undefined; target:Gal|undefined;
}) {
  const glow=useMemo(glowTexture,[]);
  const narrow = useThree(s => s.size.width < 600);
  const dust=useMemo(()=>{
    const tex=new THREE.CanvasTexture(galacticDust(sectors,parallels,narrow));
    tex.colorSpace=THREE.SRGBColorSpace;
    return tex;
  },[sectors,parallels,narrow]);
  useEffect(()=>()=>dust.dispose(),[dust]);
  const guides=useMemo(()=>{
    const arms=Array.from({length:sectors},(_,i)=>Array.from({length:65},(_,j)=>
      armPos(i+1,1+(parallels-1)*j/64,sectors,parallels)));
    const rings=Array.from({length:parallels},(_,i)=>Array.from({length:181},(_,j)=>
      armPos(1+sectors*j/180,i+1,sectors,parallels)));
    return {arms,rings};
  },[sectors,parallels]);
  const stars=useMemo(()=>{
    let seed=173;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const points=[],colors=[];
    for(let i=0;i<(narrow ? 2800 : 19000);i++) {
      const t=rand()*1.23-.23;
      const v=armPos(1+i%sectors,1+t*(parallels-1),sectors,parallels);
      const spread=.34+rand()**2*3.6;
      points.push(v.x+(rand()-rand())*spread,v.y+(rand()-rand())*spread,v.z-.34+(rand()-rand())*spread*.64);
      const b=.25+.75*rand();
      if(t<.08 || rand()<.17)colors.push(b,b*.73,b*.46);
      else colors.push(.49*b,.76*b,b);
    }
    return {points:new Float32Array(points),colors:new Float32Array(colors)};
  },[sectors,parallels,narrow]);
  const path=useMemo(()=>target && home && target.coord!==home.coord ?
    corridor(home.coord,target.coord,sectors,parallels):null,[home,target,sectors,parallels]);
  return <>
    <mesh position-z={-.58} renderOrder={-3}>
      <planeGeometry args={[dustWidth,dustHeight]}/>
      <meshBasicMaterial map={dust} transparent depthWrite={false} toneMapped={false}/>
    </mesh>
    {[7,3.1,1.52,.65].map((size,i)=><sprite key={size} position={[0,0,-.1]} scale={[size*1.45,size,1]}>
      <spriteMaterial map={glow} color={["#412843","#ea9160","#ffe3af","#fffcf2"][i]}
        transparent opacity={.55+i*.14} depthWrite={false} blending={THREE.AdditiveBlending}/>
    </sprite>)}
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[stars.points,3]} />
        <bufferAttribute attach="attributes-color" args={[stars.colors,3]} />
      </bufferGeometry>
      <pointsMaterial vertexColors size={.047} transparent opacity={.56} depthWrite={false} blending={THREE.AdditiveBlending}/>
    </points>
    <points>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[stars.points,3]} /></bufferGeometry>
      <pointsMaterial map={glow} color="#85bfff" size={.17} transparent opacity={.12} depthWrite={false} blending={THREE.AdditiveBlending}/>
    </points>
    {guides.arms.map((points,i)=><Line key={"s"+i} points={points} color="#5af1cf"
      lineWidth={1.35} transparent opacity={home?.setor===i+1 ? .84:.43} depthWrite={false}/>)}
    {guides.rings.map((points,i)=><Line key={"p"+i} points={points} color="#99aaff"
      lineWidth={1.2} transparent opacity={home?.paralelo===i+1 ? .83:.38} depthWrite={false}/>)}
    {path && <Line points={path} color="#ffd696" lineWidth={3} transparent opacity={.94} depthWrite={false}/>}
    {guides.arms.map((_,i)=>{
      const a=i*2*Math.PI/sectors;
      return <Html key={i} center position={[18.4*Math.cos(a),13.55*Math.sin(a),0]} zIndexRange={[4,2]}>
        <button className="u3d-sector-btn" aria-label={`Setor ${i+1}`} style={narrow ? {padding:"4px",fontSize:10} : undefined}
          onClick={()=>pickSector(i+1)}>{narrow ? "S" : "Setor "}{i+1}</button>
      </Html>;
    })}
  </>;
}

function SystemDot({ gal, pos, kind, selected, onOpen, onHover, big }: {
  gal: Gal; pos: THREE.Vector3; kind: "mine" | "ally" | "neutral";
  selected: boolean; onOpen: () => void; onHover: (h: boolean) => void; big?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const spin = useRef<THREE.Group>(null);
  const glow = useMemo(glowTexture, []);
  const col = DOT[kind];
  const baseR = (big ? .92 : 0.25) + Math.min(7, gal.planets) * (big ? 0.06 : 0.018);
  const r = (hover || selected ? baseR * 1.25 : baseR) * (kind === "mine" ? 1.2 : 1);
  useFrame((st) => { if (spin.current) spin.current.rotation.z = st.clock.elapsedTime * 0.08 + gal.setor; });
  const active = hover || selected;
  return (
    <group position={pos} name={"system-"+gal.coord}>
      <sprite scale={r*3.6}>
        <spriteMaterial map={glow} color={col} transparent opacity={.65}
          blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      <mesh>
        <sphereGeometry args={[r*(big ? .32 : .56),24,16]} />
        <meshBasicMaterial color={gal.planets ? "#fff3cb" : "#849ab3"} toneMapped={false} />
      </mesh>
      {big && <group rotation={[.64,0,.22]}>
        <group ref={spin}>
          {Array.from({length:gal.planets},(_,i)=>{
            const radius=r*(.62+.82*(i+1)/gal.planets);
            const angle=i*2.4+gal.paralelo;
            return <group key={i}>
              <mesh>
                <ringGeometry args={[radius-.009,radius+.009,72]}/>
                <meshBasicMaterial color={col} transparent opacity={.58} side={THREE.DoubleSide} depthWrite={false}/>
              </mesh>
              <mesh position={[radius*Math.cos(angle),radius*Math.sin(angle),0]}>
                <sphereGeometry args={[r*.098,16,10]}/>
                <meshStandardMaterial color={["#64baff","#e9ba85","#79dbca","#dcb0ff"][i%4]}/>
              </mesh>
            </group>;
          })}
        </group>
      </group>}
      {!big && <mesh>
        <ringGeometry args={kind==="neutral"?[r*.94,r,40]:[r*1.24,r*1.43,48]} />
        <meshBasicMaterial color={col} transparent opacity={.88} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>}
      {/* hit-area pra clique/hover */}
      <mesh
        onClick={(e) => { e.stopPropagation(); onOpen(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); onHover(true); }}
        onPointerOut={() => { setHover(false); onHover(false); }}>
        <sphereGeometry args={[Math.max(0.65,r * 1.5), 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* etiqueta curta fixa embaixo (só no modo setor), estilo do desenho do bgn */}
      {!big && <Html center position={[0,-r-.32,0]} zIndexRange={[2,0]} style={{pointerEvents:"none"}}>
        <span className="spiral-id" style={{color:kind==="mine"?"#ffda78":"#e3f3ff"}}>{gal.coord}</span>
      </Html>}
      {big && !active && (
        <Html center distanceFactor={30} position={[0, -r * 1.65, 0]} style={{ pointerEvents: "none" }}>
          <div className="u3d-coord" style={{ borderColor: col }}>SISTEMA {gal.setor}:{gal.paralelo}</div>
        </Html>
      )}
      {active && big && (
        <Html center distanceFactor={big ? 26 : 30} position={[0, r * 1.35, 0]} style={{ pointerEvents: "none" }}>
          <div className="u3d-tag" style={{ borderColor: col }}>
            <b>{gal.name ?? `Sistema ${gal.setor}:${gal.paralelo}`}</b>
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

// ===== NÍVEL 1: Galáxia (visão macro, setores ao redor) =====
// Linhas de referência para os eixos de viagem do GW. Não limitam o envio de frotas.
function Connections({ list, positions, selected }: { list: Gal[]; positions: THREE.Vector3[]; selected: string | null }) {
  const [normal, active] = useMemo(() => {
    const sets: number[][] = [[], []];
    for (const axis of ["setor", "paralelo"] as const) {
      const other = axis === "setor" ? "paralelo" : "setor";
      const groups = new Map<number, number[]>();
      list.forEach((g,i) => {
        const members = groups.get(g[axis]) ?? [];
        members.push(i);
        groups.set(g[axis], members);
      });
      groups.forEach(ids => {
        ids.sort((a,b) => list[a][other] - list[b][other]);
        if (axis === "paralelo" && ids.length > 2) ids.push(ids[0]);
        for (let i=1; i<ids.length; i++) {
          const a = ids[i-1], b = ids[i];
          const highlight = selected ? list[a].coord === selected || list[b].coord === selected : list[a].isMine || list[b].isMine;
          sets[Number(highlight)].push(...positions[a].toArray(), ...positions[b].toArray());
        }
      });
    }
    return sets.map(points => new Float32Array(points));
  }, [list, positions, selected]);
  return <>{[normal,active].map((points,i) => <lineSegments key={i}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[points,3]} />
    </bufferGeometry>
    <lineBasicMaterial color={i ? "#66fbea" : "#94c8e3"} transparent opacity={i ? 0.93 : 0.45} depthWrite={false} />
  </lineSegments>)}</>;
}

function OmegaScene({ link, missions, selected, galaxies, mySetor, myParalelo, sel, setSel, openGalaxy, pickSector }: {
  link:CameraLink;
  missions: Mission[]; selected: string; galaxies: Gal[]; mySetor: number; myParalelo: number;
  sel: string | null; setSel: (c: string | null) => void;
  openGalaxy: (s: number, p: number) => void; pickSector: (s: number) => void;
}) {
  const setores = useMemo(() => Math.max(5, ...galaxies.map((x) => x.setor)), [galaxies]);
  const paralelos = useMemo(() => Math.max(6, ...galaxies.map((x) => x.paralelo)), [galaxies]);
  const positions = useMemo(() => galaxies.map(g => armPos(g.setor,g.paralelo,setores,paralelos)), [galaxies,setores,paralelos]);
  return (
    <>
      <ambientLight intensity={0.6} />
      <Starfield />
      <Spiral sectors={setores} parallels={paralelos} pickSector={pickSector}
        home={galaxies.find(g=>g.isMine)} target={galaxies.find(g=>g.coord===sel)} />
      <MissionPaths missions={missions} selected={selected} list={galaxies} positions={positions} />
      <Suspense fallback={null}>
        {galaxies.map((gal,i) => (
          <SystemDot key={gal.coord} gal={gal} pos={positions[i]}
            kind={kindOf(gal, mySetor, myParalelo)} selected={sel === gal.coord}
            onHover={(h) => setSel(h ? gal.coord : null)}
            onOpen={() => openGalaxy(gal.setor, gal.paralelo)} />
        ))}
      </Suspense>
      <ChartCamera link={link}/>
    </>
  );
}

// ===== NÍVEL 2: Aglomerado do SETOR (sistemas daquele setor) =====
function SectorScene({ link, missions, selected, galaxies, setor, mySetor, myParalelo, sel, setSel, openGalaxy }: {
  link:CameraLink;
  missions: Mission[]; selected: string; galaxies: Gal[]; setor: number; mySetor: number; myParalelo: number;
  sel: string | null; setSel: (c: string | null) => void;
  openGalaxy: (s: number, p: number) => void;
}) {
  const list = useMemo(() => galaxies.filter((g) => g.setor === setor)
    .sort((a, b) => a.paralelo - b.paralelo), [galaxies, setor]);
  // disposição 3D: sistemas espalhados em profundidade (anel + altura + Z) pra dar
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
      <ambientLight intensity={1.2} />
      <directionalLight position={[4,6,8]} intensity={2.4} />
      <Starfield />
      <Connections list={list} positions={positions} selected={sel} />
      <MissionPaths missions={missions} selected={selected} sector list={list} positions={positions} />
      <Suspense fallback={null}>
        {list.map((gal, i) => (
          <SystemDot key={gal.coord} gal={gal} pos={positions[i]} big
            kind={kindOf(gal, mySetor, myParalelo)} selected={sel === gal.coord}
            onHover={(h) => setSel(h ? gal.coord : null)}
            onOpen={() => openGalaxy(gal.setor, gal.paralelo)} />
        ))}
      </Suspense>
      <ChartCamera link={link} sector={setor}/>
    </>
  );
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

export default function UniverseMap3D({ galaxies, myCoord, initialCoord, tick, fleets=[], onOpenGalaxy, onNavigate, memory }: Props) {
  const [link]=useState<CameraLink>(()=>({memory:memory??{},travel:{current:null}}));
  const [compactGPU] = useState(() => window.matchMedia("(max-width: 760px), (pointer: coarse)").matches);
  const [lost, setLost] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [pinned,pin]=useState(link.memory.pin??"");
  const [sector, setSector] = useState<number | null>(()=>galaxies.some(g=>g.setor===link.memory.sector)?link.memory.sector??null:null);
  const [open, setOpen] = useState<{ setor: number; paralelo: number; name: string; planets: Planet3D[]; fleets: Fleet3D[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [mySetor, myParalelo] = myCoord.split(":").map(Number);

  const stats = useMemo(() => ({
    sistemas: galaxies.length,
    setores: new Set(galaxies.map((g) => g.setor)).size,
    aliadas: galaxies.filter((g) => g.hasAlly).length,
    planetas: galaxies.reduce((s, g) => s + g.planets, 0),
  }), [galaxies]);

  const [chosen, choose] = useState(link.memory.mission??"");
  const missions = fleets.filter(f=>f.totalShips>0 && f.status!=="idle" &&
    [f.origin,f.target].every(c=>/^\d+:\d+:\d+$/.test(c)));
  const selected = currentMission(missions,chosen)?.id ?? "";
  const [focus,setFocus] = useState<string>();
  const [failed,setFailed] = useState(false);
  const request = useRef(0);
  const lastTick = useRef(tick);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (!onOpenGalaxy || !open || tick === lastTick.current) return;
    let active = true;
    onOpenGalaxy(open.setor, open.paralelo).then(data => {
      if (!active) return;
      lastTick.current = tick;
      setOpen({ ...open, ...data });
      setStale(false);
    }).catch(() => { if (active) setStale(true); });
    return () => { active = false; };
  }, [tick, open]);

  async function openGalaxy(setor: number, paralelo: number, coord?:string) {
    if (onNavigate) {
      link.memory.pin=pinned;
      link.memory.mission=chosen;
      link.memory.sector=sector??undefined;
      const done=()=>onNavigate(setor,paralelo,coord);
      if(link.travel.current)link.travel.current(setor+":"+paralelo,done);
      else done();
      return;
    }
    if (!onOpenGalaxy) return;
    const id = ++request.current;
    setFailed(false);
    setLoading(true);
    try {
      const d = await onOpenGalaxy(setor, paralelo);
      if (id !== request.current) return;
      setFocus(coord);
      lastTick.current = tick;
      setStale(false);
      setOpen({ setor, paralelo, name: d.name, planets: d.planets, fleets: d.fleets });
    } catch { if (id === request.current) setFailed(true); }
    finally { if (id === request.current) setLoading(false); }
  }

  useEffect(() => {
    if (!initialCoord) return;
    const [g,s] = initialCoord.split(":").map(Number);
    void openGalaxy(g,s,initialCoord);
  }, [initialCoord]);

  function onCreated({ gl }: { gl: THREE.WebGLRenderer }) {
    const cv = gl.domElement;
    setLost(false);
    cv.addEventListener("webglcontextlost", (e) => { if (cv.isConnected) { e.preventDefault(); setLost(true); } }, false);
    cv.addEventListener("webglcontextrestored", () => { if (cv.isConnected) setLost(false); }, false);
  }

  // Zoom num sistema: mostra o GalaxyMap3D (um Canvas por vez).
  if (open) {
    return (
      <div style={{ position: "relative" }}>
        <Suspense fallback={<div className="roid-count" style={{ padding: 24 }}>Carregando o sistema…</div>}>
          <GalaxyMap3D key={focus ?? open.name} initialCoord={focus}
            back={<button className="u3d-back" onClick={() => { request.current++; setLoading(false); setOpen(null); }}>‹ {sector ? "voltar ao setor "+sector : "voltar à galáxia"}</button>}
            name={`Sistema estelar ${open.setor}:${open.paralelo}${open.name && open.name !== open.setor+":"+open.paralelo ? " · "+open.name : ""}${stale ? " · radar desatualizado" : ""}`} planets={open.planets} fleets={open.fleets} />
        </Suspense>
      </div>
    );
  }

  const destination = sel || (!sector && pinned);
  const selGal = galaxies.find(g=>g.coord===destination);

  return (
    <div className="g3d-wrap" style={{ position: "relative" }}>
      {/* Painel lateral (estilo mockup) */}
      <div className="u3d-panel" style={{top:sector ? 60 : undefined}}>
        <div className="u3d-panel-h">{sector ? `Setor ${sector}` : "Galáxia"}</div>
        {sector ? (
          <div className="u3d-row"><span>Sistemas</span><b>{galaxies.filter((g) => g.setor === sector).length}</b></div>
        ) : (
          <div className="u3d-row"><span>Sistemas</span><b>{stats.sistemas}</b></div>
        )}
        {!sector && <div className="u3d-row"><span>Setores</span><b>{stats.setores}</b></div>}
        <div className="u3d-row"><span>Planetas</span><b>{sector ? galaxies.filter(g=>g.setor===sector).reduce((total,g)=>total+g.planets,0) : stats.planetas}</b></div>
        <div className="u3d-legend">
          <div><i className="u3d-dot" style={{ background: DOT.mine }} />Seu sistema</div>
          <div><i className="u3d-dot" style={{ background: DOT.ally }} />Tem aliado</div>
          <div><i className="u3d-dot" style={{ background: DOT.neutral }} />Neutro</div>
          {!sector && <div className="spiral-key">
            <div>Sistema · TEC · 50%</div>
            <div>Mesmo setor ou paralelo · +2t · 75%</div>
            <div>Ambos diferentes · +4t · 100%</div>
            <small>% do combustível da frota</small>
          </div>}
        </div>
        <button className="system-home" onClick={()=>void openGalaxy(mySetor,myParalelo,myCoord)}>Meu planeta · {myCoord}</button>
        {!sector && <select aria-label="Traçar rota" value={pinned} onChange={e=>{pin(e.target.value);setSel(null);}}>
          <option value="">Traçar rota de {mySetor}:{myParalelo}</option>
          {galaxies.map(g=><option key={g.coord} value={g.coord}>{g.coord} · +{g.distanceTicks} ticks</option>)}
        </select>}
      </div>

      {sector && <button className="u3d-back" onClick={() => { link.memory.pose=undefined;setSector(null); setSel(null); }}>‹ voltar à galáxia</button>}

      {!selGal && <div className="g3d-title" style={{ left: "auto", right: 16 }}>
        {sector ? "selecione um sistema para ver os planetas" : "selecione um setor ou sistema"}
      </div>}
      <MissionPanel missions={missions} selected={selected} choose={choose} go={coord=>{
        const [g,s]=coord.split(":").map(Number);
        void openGalaxy(g,s,coord);
      }}/>
      {failed && <div className="u3d-loading" role="alert">Não foi possível abrir o sistema.</div>}
      {loading && <div className="u3d-loading">abrindo sistema…</div>}

      {/* Card do sistema selecionado (hover) */}
      {selGal && (
        <div className="u3d-sys-card">
          <div className="u3d-sys-h">⭐ {selGal.name ?? `Sistema ${selGal.setor}:${selGal.paralelo}`}</div>
          <div className="u3d-row"><span>Sistema estelar</span><b>{selGal.setor}:{selGal.paralelo}</b></div>
          <div className="u3d-row"><span>Planetas</span><b>{selGal.planets}</b></div>
          <div className="spiral-key">
            {selGal.isMine ? "Seu sistema" : selGal.setor===mySetor ? "Mesmo setor" : selGal.paralelo===myParalelo ? "Mesmo paralelo" : "Setor e paralelo diferentes"}
            <div>TEC da frota + {selGal.distanceTicks} ticks</div>
          </div>
          <button onClick={() => openGalaxy(selGal.setor, selGal.paralelo)}>entrar no sistema ›</button>
        </div>
      )}

      <Canvas frameloop={sector || missions.length ? "always" : "demand"} camera={{ position: [0, 0, 34], fov: 50 }} dpr={[1,compactGPU ? 1 : 1.5]} gl={{ antialias: !compactGPU, powerPreference: "high-performance" }} onCreated={onCreated}>
        {sector ? (
          <SectorScene link={link} missions={missions} selected={selected} galaxies={galaxies} setor={sector} mySetor={mySetor} myParalelo={myParalelo}
            sel={sel} setSel={setSel} openGalaxy={openGalaxy} />
        ) : (
          <OmegaScene link={link} missions={missions} selected={selected} galaxies={galaxies} mySetor={mySetor} myParalelo={myParalelo}
            sel={sel || pinned || null} setSel={setSel} openGalaxy={openGalaxy} pickSector={n=>{setSector(n);setSel(null);}} />
        )}
      </Canvas>

      {lost && (
        <div className="g3d-lost">
          A visualização 3D foi interrompida.<br />
          <button onClick={() => window.location.reload()}>recarregar</button>
        </div>
      )}
    </div>
  );
}
