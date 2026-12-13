import * as THREE from "three";

// Cada braço contém um setor. Cada volta fechada une um paralelo.
// A perspectiva elíptica é apenas visual, nunca entra no cálculo de TEC.
export function armPos(sector:number, parallel:number, sectors:number, parallels:number) {
  const t=(parallel-1)/Math.max(1,parallels-1);
  const r=3.1+8.55*t;
  const a=2*Math.PI*(sector-1)/sectors + (t-1)*.92;
  return new THREE.Vector3(1.36*r*Math.cos(a), r*Math.sin(a), .15+.46*Math.sin(2*a)*t);
}

export function corridor(from:string,to:string,sectors:number,parallels:number) {
  const [s,p]=from.split(":").map(Number);
  const [dest,q]=to.split(":").map(Number);
  let delta=dest-s;
  if(Math.abs(delta)>sectors/2) delta-=Math.sign(delta)*sectors;
  // Se ambos mudam, percorremos o braço até o paralelo de destino e
  // seguimos o anel. A curva é ilustrativa e não implica uma parada.
  const points:THREE.Vector3[]=[];
  if(p!==q) for(let i=0;i<32;i++) points.push(armPos(s,p+(q-p)*i/32,sectors,parallels));
  if(delta) for(let i=0;i<64;i++) points.push(armPos(s+delta*i/64,q,sectors,parallels));
  points.push(armPos(dest,q,sectors,parallels));
  return points;
}
