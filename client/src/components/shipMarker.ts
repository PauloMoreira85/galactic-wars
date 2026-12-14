const plans=new Map<string,HTMLImageElement>();

// Só as formações privadas recebem nomes de naves.
export function shipMarker(c:CanvasRenderingContext2D,name:string|undefined,radius:number,color:string){
  let image=name?plans.get(name):undefined;
  if(name && !image){
    image=new Image();
    image.src="/art/ship-plans/"+name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()+".webp";
    plans.set(name,image);
  }
  c.save();
  c.scale(radius,radius);
  const jet=c.createLinearGradient(-2,0,-.35,0);
  jet.addColorStop(0,"transparent");jet.addColorStop(.65,color);jet.addColorStop(1,"white");
  c.fillStyle=jet;
  c.beginPath();c.moveTo(-2,0);c.lineTo(-.35,.16);c.lineTo(-.35,-.16);c.fill();
  c.shadowColor=color;c.shadowBlur=5;
  if(image?.naturalWidth){
    const scale=2/Math.max(image.naturalWidth,image.naturalHeight);
    const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
    c.drawImage(image,-w/2,-h/2,w,h);
  }else{
    c.fillStyle="#edf8ff";c.beginPath();c.moveTo(1,0);c.lineTo(-.8,.58);
    c.lineTo(-.5,0);c.lineTo(-.8,-.58);c.fill();
  }
  c.restore();
}
