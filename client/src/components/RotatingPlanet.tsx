import { useEffect, useRef } from "react";

// Projeção ortográfica. Pré-calcula latitude, longitude e luz uma vez por tamanho.
function renderer(canvas:HTMLCanvasElement, img:HTMLImageElement, skin:string) {
  const n=Math.min(matchMedia("(pointer: coarse)").matches ? 448 : 896,Math.max(256,Math.round(canvas.clientWidth*devicePixelRatio)));
  const atlas=document.createElement("canvas");
  atlas.width=2048; atlas.height=1024;
  const source=atlas.getContext("2d")!;
  source.drawImage(img,0,0,2048,1024);
  const pixels=source.getImageData(0,0,2048,1024).data;
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext("2d")!;
  const frame=ctx.createImageData(n,n);
  const offsets=new Uint32Array(n*n), light=new Float32Array(n*n), rim=new Float32Array(n*n);
  const lava=skin==="vulcanico";
  for(let i=0;i<n*n;i++) {
    const x=2*(i%n+.5)/n-1,y=2*(Math.floor(i/n)+.5)/n-1;
    const z2=1-x*x-y*y;
    if(z2<=0)continue;
    const z=Math.sqrt(z2);
    const u=Math.floor((Math.atan2(.97*x+.24*y,z)/Math.PI+1)*1024);
    const v=Math.floor((Math.asin(.97*y-.24*x)/Math.PI+.5)*1024);
    offsets[i]=v*2048+u;
    light[i]=.13+1.12*Math.max(0,-.74*x-.38*y+.48*z);
    rim[i]=Math.pow(1-z,3);
    frame.data[i*4+3]=255;
  }
  return (turn:number)=>{
    const advance=Math.floor(turn*2048);
    for(let i=0;i<offsets.length;i++) {
      if(!light[i])continue;
      const pos=offsets[i], p=((pos&~2047)+((pos+advance)&2047))*4;
      const brightness=lava && pixels[p]>155 ? Math.max(light[i],.98) : light[i];
      frame.data[i*4]=pixels[p]*brightness+rim[i]*(lava?195:68);
      frame.data[i*4+1]=pixels[p+1]*brightness+rim[i]*(lava?65:130);
      frame.data[i*4+2]=pixels[p+2]*brightness+rim[i]*(lava?20:210);
    }
    ctx.putImageData(frame,0,0);
  };
}

export function RotatingPlanet({skin}:{skin:string}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current!;
    const texture=new Image();
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    let visible=false, timer=0, angle=0, last=0;
    let draw:ReturnType<typeof renderer> | undefined;
    function update(){
      window.clearTimeout(timer);
      if(!visible || document.hidden || !texture.naturalWidth)return;
      try { draw ??= renderer(canvas,texture,skin); }
      catch { return; } // Mantém a miniatura se o navegador recusar o canvas.
      const now=performance.now();
      if(last && !reduce.matches)angle=(angle+Math.min(200,now-last)/120000)%1;
      last=now;
      draw(angle);
      canvas.style.opacity="1";
      canvas.parentElement!.classList.add("painted");
      if(!reduce.matches)timer=window.setTimeout(update,65);
    }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();});
    observer.observe(canvas);
    texture.onload=update;
    texture.src="/art/planets3d/uhd/"+skin+".webp";
    reduce.addEventListener?.("change",update);
    document.addEventListener("visibilitychange",update);
    return ()=>{
      texture.onload=null;
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange",update);
      reduce.removeEventListener?.("change",update);
    };
  },[skin]);
  return <div className={"planet-backup "+(skin==="anelado"?"with-rings":"")}>
    <img src={"/art/planets3d/thumbs/"+skin+".webp"} alt=""/>
    <canvas ref={ref} aria-hidden="true"/>
  </div>;
}
