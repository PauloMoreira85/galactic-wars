import { useMemo, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { noiseVolume, surfaceVertex } from "./worldSurface";
import { diskFraction, solarImage } from "./solarImage";

const photosphere = `
precision highp sampler3D;
uniform sampler3D field;
uniform sampler2D photo;
uniform bool ready;
uniform float crop;
uniform float time;
varying vec3 localP,worldNormal,eye;
float noiseAt(vec3 p){ return texture(field,p).r-.5; }
void main(){
  vec3 p=normalize(localP);
  float a=time*.012;
  p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
  float mu=clamp(dot(normalize(worldNormal),normalize(eye)),0.,1.);
  float large=noiseAt(p*.083);
  vec3 uv=p+vec3(large,noiseAt(p.zxy*.102),noiseAt(p.yzx*.13))*.045;
  float fine=noiseAt(uv*.42+time*.0015)*.38+noiseAt(uv.zxy*.93)*.62;
  float grain=.025*large+.09*fine;
  float patches=smoothstep(.33,.48,large+.16*fine)*.14;
  vec3 color=mix(vec3(1.,.62,.24),vec3(1.,.955,.79),pow(mu,.65));
  if(ready){
    // Projeção ortográfica da foto sobre o hemisfério visível.
    vec3 viewN=mat3(viewMatrix)*normalize(worldNormal);
    vec2 uvDisk=vec2(.5)+.5*crop*viewN.xy;
    vec3 disk=texture2D(photo,uvDisk).rgb;
    color=mix(disk*vec3(1.55,1.53,1.),color,.46);
  }
  gl_FragColor=vec4(color+grain-patches,1.);
}`;

// Coroa contínua. A distância ao raio de visão mantém a borda alinhada no zoom.
const corona = `
varying vec3 worldNormal,eye;
void main(){
  vec3 e=normalize(eye), n=normalize(worldNormal);
  float r=length(n-e*dot(e,n))*3.6;
  float d=max(0.,r-1.);
  float light=.55*exp(-d*11.)+.26*exp(-d*1.95);
  vec3 color=mix(vec3(1.,.84,.54),vec3(1.,.54,.22),smoothstep(0.,.85,d));
  gl_FragColor=vec4(color,light*(1.-smoothstep(2.4,3.6,r)));
}`;

export function SolarStar(){
  const uniforms=useMemo(()=>({
    field:{value:noiseVolume()},time:{value:0},crop:{value:diskFraction},
    photo:{value:null as THREE.Texture|null},ready:{value:false}
  }),[]);
  useEffect(()=>{
    const tex=new THREE.TextureLoader().load(solarImage,()=>{
      if(uniforms.photo.value===tex) uniforms.ready.value=true;
    });
    uniforms.photo.value=tex;
    return ()=>{ uniforms.ready.value=false; uniforms.photo.value=null; tex.dispose(); };
  },[uniforms]);
  const reduce=useMemo(()=>matchMedia("(prefers-reduced-motion: reduce)"),[]);
  useFrame((_,dt)=>{if(!reduce.matches) uniforms.time.value+=Math.min(.1,dt);});
  return <group>
    <pointLight intensity={5} distance={90} decay={.25} color="#fff0ce"/>
    <mesh>
      <sphereGeometry args={[1.7,96,64]}/>
      <shaderMaterial uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={photosphere}/>
    </mesh>
    <mesh>
      <sphereGeometry args={[1.7*3.6,64,48]}/>
      <shaderMaterial transparent depthWrite={false} side={THREE.BackSide}
        blending={THREE.AdditiveBlending} vertexShader={surfaceVertex} fragmentShader={corona}/>
    </mesh>
  </group>;
}
