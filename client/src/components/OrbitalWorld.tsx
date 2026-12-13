import { noiseVolume, surfaceVertex, surfaceFragment } from "./worldSurface";
import { Component, useRef, useMemo, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

export function RockyWorld() {
  return <mesh><sphereGeometry args={[1, 32, 24]} /><meshStandardMaterial color="#557492" /></mesh>;
}

export class WorldBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <RockyWorld /> : this.props.children; }
}

export function World({ skin, spin = true, systemView = false }: { skin: string; spin?: boolean; systemView?: boolean }) {
  const { scene } = useGLTF(`/art/planets3d/${skin}.glb`);
  const globe = useRef<THREE.Group>(null);
  const mesh = scene.children[0] as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const uniforms = useMemo(() => {
    const types: Record<string, number> = { terra:1, oceanico:2, gas:3, anelado:3, vulcanico:4, cidade:5 };
    const hues: Record<string, string> = { anelado:"#ffd493", gas:"#ffc6a4", deserto:"#ffa95b", lunar:"#aeb9ce", toxico:"#a4fe99", vulcanico:"#ff643a", purpura:"#bc82ff" };
    return { atlas:{value:mesh.material.map}, field:{value:noiseVolume()}, age:{value:0},
      systemView:{value:systemView}, biome:{value:types[skin] ?? 0}, haze:{value:new THREE.Color(hues[skin] ?? "#438eff")} };
  }, [mesh, skin, systemView]);
  useFrame((_, dt) => {
    if (spin && globe.current) {
      const step = Math.min(dt,0.05);
      globe.current.rotation.y += step * 0.052;
      uniforms.age.value += step;
    }
  });
  return <group ref={globe}>
    <mesh geometry={mesh.geometry}>
      <shaderMaterial uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={surfaceFragment} />
    </mesh>
    <Atmosphere skin={skin} uniforms={uniforms} />
  </group>;
}

export function Atmosphere({skin, uniforms}: {skin:string; uniforms:Record<string, THREE.IUniform>}) {
  return <>
    {skin === "anelado" && <mesh rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[1.18,2.04,256]} />
      <shaderMaterial side={THREE.DoubleSide} transparent depthWrite={false}
        vertexShader={`varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
        fragmentShader={`varying vec2 v; void main(){
          float r=length(v), bands=.62+.14*sin(r*161.)+.09*sin(r*680.)+.08*cos(r*315.);
          float density=smoothstep(1.18,1.44,r)*(1.-smoothstep(1.89,2.04,r));
          density*=smoothstep(.019,.024,abs(r-1.74))*smoothstep(.002,.006,abs(r-1.87));
          gl_FragColor=vec4(mix(vec3(.54,.49,.42),vec3(.98,.88,.71),bands),density*bands);
        }`} />
    </mesh>}
    <mesh scale={1.024}>
      <sphereGeometry args={[1,128,80]} />
      <shaderMaterial transparent depthWrite={false} side={THREE.BackSide} blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={surfaceVertex}
        fragmentShader={`varying vec3 worldNormal,eye,sun;uniform vec3 haze;
          void main(){
            vec3 N=normalize(worldNormal);
            float rim=-dot(N,normalize(eye));
            float k=smoothstep(-.32,.4,dot(N,normalize(sun)));
            gl_FragColor=vec4(sqrt(haze),(.06+.8*k)*pow(smoothstep(0.,.224,rim),4.));
          }`} />
    </mesh>
  </>;
}

// Escala local em +Z. Um único casco compartilhado pelas escoltas do mapa.
function hullGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0,.52);
  for (const side of [1,-1]) {
    const half = [[.09,.26],[.105,.09],[.29,-.19],[.29,-.36],[.15,-.28],[.1,-.42],[0,-.42]];
    if (side === -1) half.reverse();
    half.forEach(([x,z]) => shape.lineTo(side*x,z));
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape,{depth:.055,bevelSize:.014,bevelThickness:.015,bevelSegments:1});
  geo.rotateX(Math.PI/2);
  return geo;
}
const hull = hullGeometry();

export function Ship({color}:{color:string}) {
  return <group>
    <mesh geometry={hull}><meshStandardMaterial color="#8795a8" metalness={.48} roughness={.42} /></mesh>
    <mesh position={[0,.045,.035]} scale={[.095,.065,.24]}>
      <icosahedronGeometry args={[1,1]} /><meshStandardMaterial color="#203b4d" metalness={.45} />
    </mesh>
    {[-1,1].map(side=><group key={side} position={[side*.148,0,-.21]}>
      <mesh rotation={[Math.PI/2,0,0]}>
        <cylinderGeometry args={[.065,.037,.42,8]} /><meshStandardMaterial color="#aab7c7" metalness={.55} />
      </mesh>
      <mesh position={[0,0,-.216]}><sphereGeometry args={[.052,10,8]} /><meshBasicMaterial color="#edffff" /></mesh>
      <mesh position={[0,0,-.44]} rotation={[-Math.PI/2,0,0]}>
        <coneGeometry args={[.05,.45,10]} /><meshBasicMaterial color={color} transparent opacity={.6} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>)}
  </group>;
}
