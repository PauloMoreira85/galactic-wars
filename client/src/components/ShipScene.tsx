import { useUHD } from "./useUHD";
import { useLightMaps } from "./MapGuard";
import { lazy, useCallback, Component, Suspense, useMemo, useRef, useState, type ReactNode } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars, useGLTF } from "@react-three/drei";
import { Box3, Vector3, Group, Mesh, MeshStandardMaterial } from "three";

import { World } from "./OrbitalWorld";

function OrbitalBackdrop({ moving }: { moving: boolean }) {
  return <group position={[-7.7,-16.5,-9.1]} scale={9} rotation={[1.3,0,-.3]}>
    <World skin="terra" spin={moving} />
  </group>;
}

export function Vessel({ model, moving }: { model: string; moving: boolean }) {
  const { scene } = useGLTF("/art/ships3d/" + model + ".glb");
  const rig = useRef<Group>(null);
  const gl = useThree(state => state.gl);
  const hull = useMemo(() => {
    // Drei e o cliente resolvem versões distintas de @types/three.
    const copy = scene.clone() as unknown as Group;
    const filtering = Math.min(16, gl.capabilities.getMaxAnisotropy());
    copy.traverse(node => {
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
      const m = node.material;
      for (const map of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) {
        if (map && map.anisotropy !== filtering) {
          map.anisotropy = filtering;
          map.needsUpdate = true;
        }
      }
    });
    const bounds = new Box3().setFromObject(copy, true);
    const scale = 3.8 / bounds.getSize(new Vector3()).length();
    copy.position.sub(bounds.getCenter(new Vector3())).multiplyScalar(scale);
    copy.scale.multiplyScalar(scale);
    return copy;
  }, [scene, gl]);
  useFrame((_, dt) => {
    if (moving && rig.current) rig.current.rotation.y += Math.min(dt, 0.05) * 0.22;
  });
  return <group ref={rig}><primitive object={hull} /></group>;
}

export class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onFailure?:()=>void }> {
  componentDidCatch(){this.props.onFailure?.();}
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

const HangarFlight=lazy(()=>import("./HangarFlight"));
export default function ShipScene({ model, fallback, skin="terra", initialLaunch=false }: {
  model:string; fallback:ReactNode; skin?:string; initialLaunch?:boolean;
}) {
  const uhd = useUHD(model);
  const lightMode = useLightMaps();
  const [moving, setMoving] = useState(() => initialLaunch || !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [photo, setPhoto] = useState(false);
  const [failed, setFailed] = useState(false);
  const [launch,setLaunch]=useState(initialLaunch);
  const [unavailable,setUnavailable]=useState(false);
  const loadFailed=useCallback(()=>setUnavailable(true),[]);
  const software=<Suspense fallback={<span>Carregando nave…</span>}>
    <HangarFlight model={model} skin={skin} launch={launch} moving={moving} failed={loadFailed}/>
  </Suspense>;
  if(unavailable)return <div className="hangar-view" onClick={e=>e.stopPropagation()}>{fallback}
    <div className="hangar-controls"><button onClick={()=>setUnavailable(false)}>Tentar carregar modelo 3D</button></div>
  </div>;
  return (
    <SceneBoundary fallback={fallback}>
      <div className="hangar-view" onClick={e => e.stopPropagation()}>
        {photo ? fallback : launch || failed || lightMode ? software : (
          <SceneBoundary fallback={software} onFailure={()=>setFailed(true)}>
          <Canvas camera={{ position: [4.4, 2, 1.5], fov: 42 }} dpr={2}
            gl={{ antialias: true }}
            frameloop={moving ? "always" : "demand"}
            onCreated={root => { uhd.renderer.current = root; root.gl.domElement.addEventListener("webglcontextlost", () => setFailed(true), { once: true }); }}>
            <hemisphereLight args={["#c9eaff", "#516694", 0.85]} />
            <directionalLight position={[2, 5, -4]} color="#ffebcc" intensity={4} />
            <directionalLight position={[-4, 1, 2]} color="#61cbff" intensity={6} />
            <Stars radius={45} depth={38} count={2500} factor={3} speed={0} />
            <SceneBoundary fallback={null}>
              <Suspense fallback={null}>
                <OrbitalBackdrop moving={moving} />
              </Suspense>
            </SceneBoundary>
            <Suspense fallback={null}>
              <Vessel model={model} moving={moving} />
            </Suspense>
            <OrbitControls enablePan={false} minDistance={2.4} maxDistance={9} />
          </Canvas></SceneBoundary>
        )}
        <div className="hangar-controls">
          {!photo && !launch && !failed && !lightMode && uhd.button}
          {!photo && <button onClick={()=>{setLaunch(!launch);setMoving(true);}}>{launch?"Explorar em 3D":"Ver decolagem"}</button>}
          {!photo && <button onClick={() => setMoving(!moving)}>{moving ? "Pausar" : launch ? "Continuar":"Girar"}</button>}
          <button onClick={() => {setPhoto(!photo);setLaunch(false);}}>{photo ? "Ver em 3D" : "Ver imagem"}</button>
        </div>
      </div>
    </SceneBoundary>
  );
}
