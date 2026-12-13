import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { noiseVolume, surfaceVertex } from "./worldSurface";

const plasma = `
precision highp sampler3D;
uniform sampler3D field;
uniform float time;
varying vec3 localP,worldNormal,eye;
float turbulence(vec3 p){
  float f=0.,w=.51;
  for(int i=0;i<5;i++){
    f+=w*texture(field,p).r;
    p=p.yzx*2.09+vec3(.03*f,time*.003,.22);
    w*=.51;
  }
  return f;
}
void main(){
  vec3 p=normalize(localP);
  float a=time*.057;
  p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
  float rim=1.-max(0.,dot(normalize(worldNormal),normalize(eye)));
  float warp=turbulence(.08*p+time*.004);
  float cells=turbulence(.27*p+warp*.062-time*.005);
  float grain=turbulence(.84*p+cells*.058+time*.009);
  float heat=smoothstep(.22,.74,.68*cells+.32*grain+.13*(warp-.5));
  float cycle=.5-.5*cos(time*.49);
  float vein=pow(max(0.,1.-abs(grain-.53)),21.);
  vec3 cool=mix(vec3(.68,.075,.003),vec3(.44,.014,.002),cycle);
  vec3 hot=mix(vec3(1.28,1.04,.39),vec3(1.26,.29,.025),cycle);
  vec3 c=mix(cool,hot,heat)+vec3(.43,.23,.09)*vein;
  c+=vec3(.4,.18,.025)*pow(rim,3.);
  gl_FragColor=vec4(c,1.);
}`;

// Cada faixa nasce e retorna à fotosfera. As faixas do mesmo grupo formam uma erupção.
function ribbons(){
  const points:number[]=[], faces:number[]=[];
  for(let i=0;i<18;i++)for(let strand=0;strand<10;strand++){
    for(let j=0;j<=48;j++){
      const k=points.length/3;
      points.push(j/48,i,strand,j/48,i,strand+.5);
      if(j<48)faces.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  geo.setIndex(faces);
  return geo;
}
const eruptionVertex=`
uniform float time;
varying float strength;
varying float across;
void main(){
  float i=position.y, f=position.x, s=floor(position.z);
  float phase=fract(time*.155+fract(sin(i*3.13+1.)*63.7));
  float burst=smoothstep(.0,.18,phase)*(1.-smoothstep(.27,.96,phase));
  float theta=i*2.4+time*.026, tilt=.87*sin(i*4.3);
  vec3 radial=vec3(cos(theta)*cos(tilt),sin(theta)*cos(tilt),sin(tilt));
  vec3 tangent=vec3(-sin(theta),cos(theta),0.);
  float arch=sin(f*3.14159);
  float seed=s*1.71+i;
  float wave=sin(f*28.+seed+time*3.)*.018+sin(f*73.+i-time*6.)*.009;
  wave+=sin(f*10.+i+time+seed*.08)*.065+sin(f*18.-time*2.+seed)*.029;
  float edge=fract(position.z)*4.-1.;
  across=edge;
  float height=1.63+arch*(.16+burst*(.73+.12*sin(seed)+.12*cos(i))+wave)+edge*(s<3.? .135:.017);
  vec3 v=radial*height+tangent*((f-.5)*(.48+burst*.65)+wave+arch*(sin(seed)*.084+.21*sin(i)));
  v+=cross(radial,tangent)*arch*(s-4.5)*.023;
  strength=(.08+.92*burst)*(s<3.?.31:.84)*(.64+.36*sin(f*25.-time*6.+s));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
}`;

export function SolarStar(){
  const uniforms=useMemo(()=>({field:{value:noiseVolume()},time:{value:0}}),[]);
  const arcs=useMemo(ribbons,[]);
  const reduce=useMemo(()=>matchMedia("(prefers-reduced-motion: reduce)"),[]);
  useEffect(()=>()=>arcs.dispose(),[arcs]);
  useFrame((_,dt)=>{if(!reduce.matches) uniforms.time.value+=Math.min(.1,dt);});
  return <group>
    <pointLight intensity={5} distance={90} decay={.25} color="#fff0ce"/>
    <mesh>
      <sphereGeometry args={[1.7,96,64]}/>
      <shaderMaterial uniforms={uniforms} vertexShader={surfaceVertex} fragmentShader={plasma}/>
    </mesh>
    <mesh geometry={arcs} frustumCulled={false}>
      <shaderMaterial uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending} vertexShader={eruptionVertex}
        fragmentShader={`varying float strength,across;
          void main(){gl_FragColor=vec4(1.,.22+.41*strength,.045,strength*(1.-abs(across)));}`}/>
    </mesh>
    <mesh>
      <sphereGeometry args={[3.65,64,48]}/>
      <shaderMaterial uniforms={uniforms} transparent depthWrite={false} side={THREE.BackSide}
        blending={THREE.AdditiveBlending} vertexShader={surfaceVertex} fragmentShader={`
        precision highp sampler3D;
        uniform sampler3D field;
        uniform float time;
        varying vec3 worldNormal,eye;
        void main(){
          vec3 e=normalize(eye),n=normalize(worldNormal);
          vec3 ray=n-e*dot(e,n);
          float r=length(ray)*3.65;
          vec3 dir=normalize(ray);
          float w=texture(field,dir*.33-time*.016).r;
          float v=texture(field,dir*1.27+w*.05-time*.022).r;
          float a=exp(-max(0.,r-1.7)*(4.6-2.3*w))*(.25+.8*v);
          gl_FragColor=vec4(1.,.32+.16*cos(time*.49),.045,a*(1.-smoothstep(2.7,3.65,r)));
        }`}/>
    </mesh>
  </group>;
}
