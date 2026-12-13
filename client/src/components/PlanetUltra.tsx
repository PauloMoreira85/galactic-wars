import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Atmosphere, World } from "./OrbitalWorld";
import { surfaceVertex } from "./worldSurface";

const hues: Record<string, string> = {
  anelado:"#ffd493", gas:"#ffc6a4", deserto:"#ffa95b", lunar:"#aeb9ce",
  toxico:"#a4fe99", vulcanico:"#ff643a", purpura:"#bc82ff", gelo:"#9beafa",
};

const fragment = `
uniform bool systemView;
varying vec3 localP, worldNormal, eye, sun;
varying vec2 atlasUV;
uniform sampler2D atlas;
uniform vec3 haze;
uniform int kind;
void main(){
  vec3 V=normalize(eye), N=normalize(worldNormal), L=normalize(sun);
  vec3 base=texture2D(atlas,atlasUV).rgb;
  float height=dot(base, vec3(.299,.587,.114));
  float sea=kind==1?smoothstep(.005,.04,base.b-base.r)*(1.-smoothstep(.06,.31,base.r)):0.;
  float power=kind==3?.00016:.00135;
  vec3 dx=dFdx(-eye), dy=dFdy(-eye);
  vec3 a=cross(dy,N), b=cross(N,dx);
  float determinant=dot(dx,a);
  vec3 grad=sign(determinant)*(a*dFdx(height)+b*dFdy(height));
  vec3 normal=normalize(max(abs(determinant),1.e-12)*N-power*(1.-sea)*grad);
  float light=dot(N,L), day=smoothstep(-.18,.23,light);
  float edge=1.-max(dot(N,V),0.);
  float lambert=max(dot(normal,L),0.)*day;
  vec3 rgb=base*(vec3(.013,.022,.038)+vec3(1.34,1.27,1.2)*lambert);
  if(kind==1){
    rgb+=vec3(1.,.93,.8)*sea*pow(max(dot(reflect(-L,N),V),0.),100.)*(systemView?.23:.68);
    vec2 block=floor(atlasUV*vec2(4096.,2048.));
    float lights=fract(sin(dot(block,vec2(41.23,32.14)))*12543.);
    float shore=texture2D(atlas,atlasUV+.002).b;
    rgb+=vec3(1.,.48,.12)*smoothstep(.95,1.,lights)*step(.09,shore)*step(.025,base.r)*(1.-sea)*(1.-day);
  }
  if(kind==2)rgb+=base*vec3(1.8,.85,.22)*smoothstep(.16,.85,base.r);
  if(kind==4)rgb+=base*vec3(1.8,1.2,.86)*smoothstep(.05,.65,base.r);
  if(kind==5)rgb+=base*vec3(1.,.42,1.25)*smoothstep(.25,.94,base.b);
  if(kind==6){
    float t=-localP.y/L.y;
    float r=length(localP+t*L);
    if(t>0. && r>1.18 && r<2.04)rgb*=.34+.18*sin(r*95.);
  }
  if(systemView) rgb+=base*vec3(.07,.09,.13);
  rgb+=haze*(.045+.95*day)*(pow(edge,3.)*.64+pow(edge,15.)*.9);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface Atlas { ground: THREE.Texture; clouds?: THREE.Texture }
type Props = { skin:string; spin:boolean; systemView?:boolean; onReady?:(ready:boolean | null)=>void };

export function PlanetUltra({ skin, spin, onReady, systemView=false }: Props) {
  const gl = useThree(s=>s.gl);
  const [maps,setMaps] = useState<Atlas>();
  const [failed,setFailed] = useState(false);
  const body = useRef<THREE.Group>(null);
  const clouds = useRef<THREE.Mesh>(null);
  useEffect(() => {
    let active=true;
    const owned: THREE.Texture[]=[];
    const load = async (key:string) => {
      const tex = await new THREE.TextureLoader().loadAsync("/art/planets3d/uhd/"+key+".webp");
      if (!active) { tex.dispose(); return tex; }
      owned.push(tex);
      tex.wrapS=THREE.RepeatWrapping;
      tex.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());
      tex.colorSpace=key==="nuvens" ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      return tex;
    };
    onReady?.(false);
    Promise.all([load(skin), ["terra","oceanico"].includes(skin) ? load("nuvens") : undefined])
      .then(([ground,clouds]) => {
        if (!active) return;
        setMaps({ground,clouds});
        onReady?.(true);
      }).catch(() => { if (active) { setFailed(true); onReady?.(null); } });
    return () => { active=false; owned.forEach(t=>t.dispose()); };
  },[skin,gl,onReady]);
  const uniforms = useMemo(() => {
    const kinds:Record<string,number>={terra:1,oceanico:1,vulcanico:2,gas:3,cidade:4,purpura:5,anelado:6};
    return { atlas:{value:maps?.ground}, kind:{value:kinds[skin] ?? 0},
      haze:{value:new THREE.Color(hues[skin] ?? "#438eff")}, systemView:{value:systemView} };
  }, [maps,skin,systemView]);
  useFrame((_,dt) => {
    if (!spin || !body.current) return;
    const delta=Math.min(.05,dt);
    body.current.rotation.y+=delta*.052;
    if (clouds.current) clouds.current.rotation.y+=delta*.012;
  });
  if(failed || (systemView && !maps)) return <World systemView={systemView} skin={skin} spin={spin} />;
  if(!maps) return null;
  return <group ref={body}>
    <mesh>
      <sphereGeometry args={[1,384,192]} />
      <shaderMaterial uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={fragment} />
    </mesh>
    {maps.clouds && <mesh ref={clouds} scale={1.009}>
      <sphereGeometry args={[1,256,128]} />
      <meshStandardMaterial transparent depthWrite={false} alphaMap={maps.clouds} opacity={.91} />
    </mesh>}
    <Atmosphere skin={skin} uniforms={uniforms} />
  </group>;
}
