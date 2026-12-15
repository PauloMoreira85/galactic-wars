import { Suspense, useLayoutEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, CanvasTexture, Group, Vector3, Raycaster } from "three";
import { shipModels } from "../shipModels";
import { ReliefShip } from "./ReliefShip";
import { Ship } from "./OrbitalWorld";
import { Vessel, SceneBoundary } from "./ShipScene";

let plume: CanvasTexture | undefined;
export function exhaust() {
  if (plume) return plume;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,"#ffffff");
  g.addColorStop(.12,"#c3f9fffa");
  g.addColorStop(.27,"#48d9ff99");
  g.addColorStop(.55,"#157bee40");
  g.addColorStop(1,"#085dff00");
  ctx.fillStyle = g;
  ctx.fillRect(0,0,128,128);
  return plume = new CanvasTexture(canvas);
}

type Drive = {current:number};

// Coordenadas locais dos bocais após a normalização em Vessel.
const enginePorts: Record<string, [number,number,number][]> = {
  "amon-ra": [[0,.063,-.562],[0,-.085,-.562],[-.127,-.014,-.536],[.127,-.014,-.536]],
  thor: [[0,.035,-.49],[0,-.069,-.49],[-.112,-.022,-.487],[.112,-.022,-.487]],
  artemis: [[-.19,-.13,-.464],[.19,-.13,-.464]],
  rainha: [[0,.018,-.56]],
  cerridwen: [[0,-.059,-.457],[-.14,0,-.435],[.14,0,-.435]],
};

// Localiza a popa uma vez, depois que a malha estiver montada e dimensionada.
function FlightHull({model,slug,drive}:{model?:string;slug:string;drive:Drive}) {
  const hull=useRef<Group>(null);
  const jets=useRef<Group>(null);
  const [ports,setPorts]=useState<Vector3[]>([]);
  useLayoutEffect(()=>{
    const body=hull.current!;
    body.updateWorldMatrix(true,true);
    if(model && enginePorts[model]) {
      setPorts(enginePorts[model].map(p=>new Vector3(...p)));
      return;
    }
    const ray=new Raycaster();
    const direction=new Vector3(0,0,1).transformDirection(body.matrixWorld);
    function hit(x:number) {
      ray.set(body.localToWorld(new Vector3(x,0,-1)),direction);
      const surface=ray.intersectObject(body,true)[0];
      return surface && body.worldToLocal(surface.point);
    }
    const middle=hit(0);
    const sides=[hit(-.135),hit(.135)].filter(p=>p && p.z<-.12);
    setPorts(sides.length===2 && (!middle || sides.every(p=>p.z<middle.z-.04))
      ? sides : middle ? [middle] : sides);
  },[model,slug]);
  useFrame(()=>{
    if(jets.current) for(const jet of jets.current.children) jet.scale.z=.38+drive.current*1.25;
  });
  return <>
    <group ref={hull}>{model ? <group scale={.36}><Vessel model={model} moving={false} /></group> : <ReliefShip slug={slug} />}</group>
    {ports.map((p,i)=><sprite key={i} position={p} scale={ports.length===1 ? .28 : .21}>
      <spriteMaterial map={exhaust()} blending={AdditiveBlending} depthWrite={false} transparent toneMapped={false}/>
    </sprite>)}
    {ports.length>0 && <group ref={jets}>
      {ports.map((p,i)=><group key={i} position={p}><mesh position-z={-.21} rotation={[-Math.PI/2,0,0]}>
        <cylinderGeometry args={[.003,ports.length===1 ? .063 : .044,.44,16,1,true]}/>
        <shaderMaterial transparent depthWrite={false} blending={AdditiveBlending}
          vertexShader={`varying float distanceAlong, edge;
            void main(){
              distanceAlong=uv.y;
              vec4 view=modelViewMatrix*vec4(position,1.);
              edge=max(0.,dot(normalize(normalMatrix*normal),normalize(-view.xyz)));
              gl_Position=projectionMatrix*view;
            }`}
          fragmentShader={`varying float distanceAlong, edge;
            void main(){
              vec3 tint=mix(vec3(.84,1.,1.),vec3(.06,.43,1.),smoothstep(.0,.55,distanceAlong));
              gl_FragColor=vec4(tint,pow(1.-distanceAlong,1.6)*smoothstep(.0,.83,edge));
            }`}/>
      </mesh></group>)}
    </group>}
  </>;
}

export function Flagship({ name, color, drive }: { name?: string; color: string; drive?:Drive }) {
  const marker = <Ship color={color} />;
  if (!name) return marker;
  const model = shipModels.get(name);
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  if (drive) return <SceneBoundary fallback={marker}><Suspense fallback={<group name="loading-hull">{marker}</group>}>
    <FlightHull model={model} slug={slug} drive={drive}/>
  </Suspense></SceneBoundary>;
  return <SceneBoundary fallback={marker}><Suspense fallback={marker}>
    {model ? <group scale={0.36}><Vessel model={model} moving={false} /></group> : <ReliefShip slug={slug} />}
    {!model && <sprite position={[0,0,-.46]} scale={.23}>
      <spriteMaterial map={exhaust()} blending={AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
    </sprite>}
    {model === "amon-ra" && [-1,0,1].map(i => <sprite key={i} position={[i*.143, -.008, -.55]} scale={.33}>
      <spriteMaterial map={exhaust()} blending={AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
    </sprite>)}
  </Suspense></SceneBoundary>;
}
