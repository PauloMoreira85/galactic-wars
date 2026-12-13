import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { BufferGeometry, Float32BufferAttribute, SRGBColorSpace } from "three";

// Reconstrução aproximada. A distância à borda controla a espessura de cada
// seção. Proa em +Z, dorso em +Y. Os dois lados compartilham a borda da malha.
function buildHull(image: HTMLImageElement) {
  const c = document.createElement("canvas");
  const scale = 112 / Math.max(image.width, image.height);
  const w = c.width = Math.round(image.width * scale) + 2;
  const h = c.height = Math.round(image.height * scale) + 2;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(image,1,1,w-2,h-2);
  const rgba = ctx.getImageData(0,0,w,h).data;
  const distance = new Float32Array(w*h);
  for (let i=0;i<distance.length;i++) distance[i] = rgba[i*4+3] > 112 ? 200 : 0;
  for (const step of [1,-1]) {
    for (let i=step>0 ? 0 : w*h-1; i>=0 && i<w*h; i+=step) {
      if (!distance[i]) continue;
      distance[i] = Math.min(distance[i], distance[i-step]+1, distance[i-w*step]+1,
        distance[i-(w+1)*step]+1.414, distance[i-(w-1)*step]+1.414);
    }
  }
  const positions:number[] = [], uvs:number[] = [], indices:number[] = [];
  const vertices = new Map<number,number>();
  function vertex(i:number, side:number) {
    const d = distance[i];
    const key = side<0 && d ? i+w*h : i;
    if (vertices.has(key)) return vertices.get(key)!;
    const x = i%w, y = Math.floor(i/w);
    const light = rgba[4*i+1]/255;
    const height = d ? 1.8 + Math.min(11, d*.48) + light*1.55 : 0;
    positions.push((y-(h-1)/2)/112, side*height/112, (x-(w-1)/2)/112);
    uvs.push((x-.5)/(w-2),1-(y-.5)/(h-2));
    const id = positions.length/3-1;
    vertices.set(key,id);
    return id;
  }
  for (let y=0;y<h-1;y++) for (let x=0;x<w-1;x++) {
    const i=y*w+x;
    if (!distance[i] && !distance[i+1] && !distance[i+w] && !distance[i+w+1]) continue;
    for (const side of [1,-1]) {
      const a=vertex(i,side), b=vertex(i+1,side), c=vertex(i+w,side), d=vertex(i+w+1,side);
      if (side>0) indices.push(a,b,c,c,b,d);
      else indices.push(a,c,b,c,d,b);
    }
  }
  const geo = new BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position",new Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uvs,2));
  geo.computeVertexNormals();
  return geo;
}

export function ReliefShip({ slug }: { slug:string }) {
  const map = useTexture("/art/ship-plans/"+slug+".webp");
  const hull = useMemo(() => {
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return buildHull(map.image);
  },[map]);
  return <mesh geometry={hull}>
    <meshStandardMaterial map={map} alphaTest={.26} metalness={.25} roughness={.54} />
  </mesh>;
}
