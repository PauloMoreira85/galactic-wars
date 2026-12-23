import * as THREE from "three";

// Ruído volumétrico periódico. O terreno é amostrado em coordenadas da esfera,
// sem emenda no meridiano ou estiramento nos polos.
let volume: THREE.Data3DTexture | undefined;
export function noiseVolume() {
  if (volume) return volume;
  let seed = 91581;
  const bytes = new Uint8Array(64 ** 3);
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  volume = new THREE.Data3DTexture(bytes,64,64,64);
  volume.format = THREE.RedFormat;
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
  volume.minFilter = volume.magFilter = THREE.LinearFilter;
  volume.needsUpdate = true;
  return volume;
}

export const surfaceVertex = `
varying vec3 localP, worldNormal, eye, sun;
varying vec2 atlasUV;
uniform bool systemView;
void main(){
  localP = position;
  atlasUV = uv;
  worldNormal = normalize(mat3(modelMatrix)*normal);
  vec3 world = (modelMatrix*vec4(position,1.)).xyz;
  eye = cameraPosition-world;
  sun = systemView ? -modelMatrix[3].xyz : vec3(-1.,0.62,0.42);
  gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
}`;

export const surfaceFragment = `
precision highp sampler3D;
uniform bool systemView;
uniform sampler3D field;
uniform sampler2D atlas;
uniform vec3 haze;
uniform float age;
uniform int biome;
varying vec3 localP, worldNormal, eye, sun;
varying vec2 atlasUV;
float n(vec3 p){return texture(field,p/64.).r;}
float fbm(vec3 p){
  float f=0., a=.51;
  for(int i=0;i<8;i++){
    f+=a*n(p);
    p=p.yzx*2.09+vec3(12.3,1.7,8.6);
    a*=.51;
  }
  return f;
}
void main(){
  vec3 p=normalize(localP), N=normalize(worldNormal), V=normalize(eye), L=normalize(sun);
  float light=dot(N,L), day=smoothstep(-.18,.23,light);
  float edge=1.-max(dot(N,V),0.);
  vec3 albedo=texture2D(atlas,atlasUV).rgb;
  vec3 night=vec3(0.);
  float detail=fbm(p*79.);
  float rough=fbm(p*310.);
  float relief=(detail-.5)*1.5+(rough-.5)*.85;
  float ocean=0.;
  if(biome==1 || biome==2){
    vec3 q=p*3.4+vec3(11.,8.,3.);
    float h=fbm(q+vec3(fbm(q*2.),fbm(q.zxy*2.),fbm(q.yzx*2.))*.85)+.045*relief;
    float coast=biome==1?.506:.606;
    ocean=1.-smoothstep(coast-.002,coast+.003,h);
    vec3 water=mix(vec3(.004,.027,.076),vec3(.025,.23,.28),smoothstep(coast-.057,coast,h));
    float lat=abs(p.y)+.13*relief;
    vec3 land=mix(vec3(.05,.135,.079),vec3(.36,.25,.125),smoothstep(.49,.67,fbm(q*2.+7.)+.1*relief));
    land=mix(land,vec3(.45,.42,.32),smoothstep(.62,.78,h));
    albedo=mix(land*(1.+relief),water,ocean);
    albedo=mix(albedo,vec3(.79,.85,.91),smoothstep(.82,.98,lat+max(0.,h-.54)));
    vec3 c=p*5.+vec3(.0,age*.012,0.);
    float vapor=fbm(c+1.7*vec3(fbm(c),fbm(c.yzx),fbm(c.zxy)))+.035*relief;
    float clouds=smoothstep(.49,.66,vapor);
    albedo=mix(albedo,vec3(.93,.97,1.),clouds);
    ocean*=1.-clouds;
    float cities=smoothstep(.66,.87,n(p*450.))*smoothstep(.48,.62,fbm(q*5.));
    night=vec3(1.,.51,.13)*cities*(1.-clouds)*(1.-smoothstep(.01,.055,abs(h-coast)))*step(coast,h);
  }else if(biome==3){
    float band=p.y+.035*fbm(p*9.)+.011*detail;
    albedo*=.88+.28*sin(band*132.)+.12*sin(band*403.)+.21*rough;
  }else{
    albedo*=max(.15,1.+relief);
    if(biome==4) night=albedo*vec3(2.,.7,.1)*smoothstep(.22,.65,albedo.r);
    if(biome==5) night=albedo*vec3(1.,.75,.37)*smoothstep(.42,.7,detail);
  }
  vec3 rgb=albedo*(vec3(.016,.027,.055)+vec3(1.27,1.2,1.13)*max(light,0.));
  // A mesma luz de preenchimento da vista de perto mantém o lado noturno legível.
  if(systemView) rgb+=albedo*vec3(.07,.09,.13);
  rgb+=night*(1.-day*.88);
  rgb+=vec3(1.,.92,.79)*ocean*pow(max(dot(reflect(-L,N),V),0.),90.)*.72;
  rgb+=haze*(.045+.95*day)*(pow(edge,3.)*.67+pow(edge,15.)*.8);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
