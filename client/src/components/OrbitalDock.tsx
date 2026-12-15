import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Agrupa a estrutura por acabamento para manter quatro chamadas de desenho.
function buildDock() {
  const parts: THREE.BufferGeometry[][] = [[],[],[],[]];
  function add(material:number, geo:THREE.BufferGeometry, x=0,y=0,z=0,angle=0) {
    geo.translate(x,y,z).rotateY(angle);
    parts[material].push(geo.index ? geo.toNonIndexed() : geo);
  }
  for (const [r,y,t,m] of [[.76,0,.065,0],[.76,.065,.012,2],[.92,0,.018,1],
    [.53,-.04,.024,1],[.54,-.017,.008,2],[.29,.15,.022,3],[.22,-.18,.018,2]]) {
    add(m,new THREE.TorusGeometry(r,t,8,96).rotateX(Math.PI/2),0,y);
  }
  for (const [r,s,h,y,m] of [[.26,.18,.42,0,0],[.31,.32,.08,.08,1],[.23,.29,.1,.19,1],
    [.18,.19,.02,.24,2],[.12,.19,.08,.29,0],[.012,.04,.35,.45,1],[.008,.08,.32,-.34,3]]) {
    add(m,new THREE.CylinderGeometry(r,s,h,16),0,y);
  }
  for (let i=0;i<48;i++) {
    const a=i*Math.PI/24;
    const box=(m:number,w:number,h:number,d:number,x:number,y:number,z:number) =>
      add(m,new THREE.BoxGeometry(w,h,d),x,y,z,a);
    box(i%3===0?3:1,.084,.065,.155,0,.042,.75);
    box(2,.055,.009,.009,0,.037,.832);
    if (i%6) continue;
    box(0,.11,.11,.87,0,0,.65);
    box(1,.065,.025,.39,0,.061,.42);
    box(1,.2,.17,.27,0,.021,.92);
    box(0,.16,.11,.032,0,.015,1.057);
    box(2,.13,.014,.012,0,.015,1.076);
    for (const sign of [-1,1]) {
      box(3,.018,.11,.37,sign*.103,.02,.93);
      box(1,.021,.21,.028,sign*.084,.14,.91);
      box(2,.018,.02,.022,sign*.084,.25,.91);
    }
  }
  return parts.map(p=>mergeGeometries(p));
}
export function OrbitalDock({ active }: { active:boolean }) {
  const geometry=useMemo(buildDock,[]);
  const rig=useRef<THREE.Group>(null);
  const lights=useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({clock},dt)=>{
    if(rig.current)rig.current.rotation.y+=Math.min(dt,.05)*(active ? .18 : .06);
    if(active && lights.current)lights.current.color.set("#97faff").multiplyScalar(.68+.32*Math.sin(clock.elapsedTime*3));
  });
  return <group ref={rig} scale={.27} rotation={[.24,0,-.22]}>
    {geometry.map((geo,i)=><mesh geometry={geo} key={i}>
      {i===2 ? <meshBasicMaterial ref={lights} color={active?"#97faff":"#ffbf70"} toneMapped={false}/> :
        <meshStandardMaterial metalness={.48} roughness={.36} color={["#26354c","#a0afbc","","#c48a46"][i]} />}
    </mesh>)}
  </group>;
}
