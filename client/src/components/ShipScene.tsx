import { useUHD } from "./useUHD";
import { useLightMaps } from "./MapGuard";
import { lazy, useCallback, Component, Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars, useGLTF } from "@react-three/drei";
import { Box3, Vector3, Group, Mesh, MeshStandardMaterial, Texture } from "three";

import { World } from "./OrbitalWorld";

function OrbitalBackdrop({ moving }: { moving: boolean }) {
  return <group position={[-7.7,-16.5,-9.1]} scale={9} rotation={[1.3,0,-.3]}>
    <World skin="terra" spin={moving} />
  </group>;
}

// Clones de uma nave compartilham geometria e materiais, inclusive entre cenas.
const users=new Map<string,number>();
const idle=new Map<string,{scene:Group;timer:number}>();
function releaseHull(url:string){
  const entry=idle.get(url);
  if(!entry || users.has(url))return;
  clearTimeout(entry.timer);
  idle.delete(url);
  useGLTF.clear(url);
  const assets=new Set<{dispose:()=>void}>();
  entry.scene.traverse(node=>{
    if(!(node instanceof Mesh))return;
    assets.add(node.geometry);
    for(const mat of Array.isArray(node.material)?node.material:[node.material]){
      assets.add(mat);
      for(const value of Object.values(mat))if(value instanceof Texture)assets.add(value);
    }
  });
  assets.forEach(item=>item.dispose());
}

function retainHull(url:string,scene:Group){
  const cached=idle.get(url);
  if(cached){clearTimeout(cached.timer);idle.delete(url);}
  users.set(url,(users.get(url)??0)+1);
  return ()=>{
    const count=users.get(url)!-1;
    if(count){users.set(url,count);return;}
    users.delete(url);
    idle.set(url,{scene,timer:window.setTimeout(()=>releaseHull(url),15000)});
    if(idle.size>3)releaseHull(idle.keys().next().value!);
  };
}

export function Vessel({ model, moving }: { model: string; moving: boolean }) {
  const url="/art/ships3d/" + model + ".glb";
  const { scene } = useGLTF(url);
  useLayoutEffect(()=>retainHull(url,scene as unknown as Group),[url,scene]);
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
