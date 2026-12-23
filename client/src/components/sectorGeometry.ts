import * as THREE from "three";

// Cada slot vira uma ÓRBITA real: raio crescente bem espaçado + velocidade e
// fase próprias. Órbitas ligeiramente inclinadas em Y pra dar profundidade 3D.
const BASE_R = 9;
const R_STEP = 3.4;
interface Orbit { radius: number; speed: number; phase: number; tilt: number; size: number; }
export function orbitFor(slot: number): Orbit {
  return {
    radius: BASE_R + (slot - 1) * R_STEP,
    speed: 0.006 * (BASE_R / (BASE_R + (slot - 1) * R_STEP)) ** 1.5,
    // Distribui os cinco primeiros slots nos dois lados da estrela.
    phase: [2.29, 4.36, .64, 3.65, 5.76, 1.36, 3.01][slot-1] ?? (slot*2.3)%(Math.PI*2),
    tilt: ((slot % 3) - 1) * 0.07,           // leve inclinação por anel
    size: 0.52 + (slot % 3) * 0.1,           // planetas pequenos, variados
  };
}
export function orbitPoint(o: Orbit, ang: number): THREE.Vector3 {
  const x = Math.cos(ang) * o.radius;
  const z = Math.sin(ang) * o.radius;
  return new THREE.Vector3(x, Math.sin(ang) * o.tilt * o.radius, z);
}

// Compartilhado pelo WebGL e pelo modo leve. Ajuste pelo último slot ocupado,
// inclusive em sistemas com vagas entre os planetas.
export function systemFrame(width:number,height:number,extent:number) {
  const short=Math.max(1,Math.min(width,height));
  const fit=Math.max(1,Math.min(width*.405,height*.76))/Math.max(14,extent);
  const pitch=THREE.MathUtils.clamp(1.02*height/Math.max(width,1)+.13,.48,1.2);
  const planet=Math.min(3.05,THREE.MathUtils.clamp(short*.078,18,58)/fit);
  return {fit,pitch,planet};
}

export type ProjectedWorld={slot:number;x:number;y:number;r:number};

// Projeta as etiquetas sem atualizar o estado React a cada quadro. As posições
// são medidas em pixels CSS, independentemente da resolução do dispositivo.
export function placeLabels(layer:HTMLDivElement|null,worlds:ProjectedWorld[],w:number,h:number,sun:number) {
  if(!layer || !w || !h)return;
  const gap=5;
  const areas=worlds.map(({x,y,r})=>({x,y,w:r*2+gap,h:r*2+gap}));
  areas.push({x:w/2,y:h/2,w:sun*2,h:sun*2});
  const labels=Array.from(layer.children,el=>{
    const button=el as HTMLButtonElement;
    return {button,world:worlds.find(p=>p.slot===Number(button.dataset.slot)),
      width:button.offsetWidth,height:button.offsetHeight};
  });
  for(const {button,world,width,height} of labels){
    if(!world || world.x<0 || world.x>w || world.y<0 || world.y>h){
      button.style.visibility="hidden";continue;
    }
    const {x,y,r}=world;
    const dy=r+height/2+2*gap,dx=r+width/2+2*gap;
    const side=x<w/2?-1:1,vertical=y<h/2?-1:1;
    const candidates=[[0,vertical*dy],[0,-vertical*dy],[side*dx,0],[-side*dx,0],
      [side*width*.45,vertical*dy],[-side*width*.45,vertical*dy],
      [side*width*.45,-vertical*dy],[-side*width*.45,-vertical*dy]];
    let bestX=0,bestY=0,best=Infinity;
    for(const [a,b] of candidates){
      const px=THREE.MathUtils.clamp(x+a,width/2+gap,w-width/2-gap);
      const py=THREE.MathUtils.clamp(y+b,height/2+gap,h-height/2-gap);
      let overlap=0;
      for(const area of areas){
        const dw=(area.w+width)/2+gap-Math.abs(px-area.x);
        const dh=(area.h+height)/2+gap-Math.abs(py-area.y);
        if(dw>0 && dh>0)overlap+=dw*dh;
      }
      if(overlap<best){best=overlap;bestX=px;bestY=py;}
      if(!overlap)break;
    }
    areas.push({x:bestX,y:bestY,w:width,h:height});
    if(button.style.visibility!=="visible")button.style.visibility="visible";
    const next="translate("+Math.round(bestX-width/2)+"px, "+Math.round(bestY-height/2)+"px)";
    if(button.style.transform!==next)button.style.transform=next;
  }
}
