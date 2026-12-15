// Uma única fonte de visibilidade para os modos WebGL e leve.
export function observeScene(el:HTMLCanvasElement,change:(visible:boolean)=>void){
  let inside=false,active=true;
  const sync=()=>{if(active)change(inside && !document.hidden);};
  const observer=new IntersectionObserver(entries=>{
    inside=entries[entries.length-1].isIntersecting;
    sync();
  });
  observer.observe(el);
  document.addEventListener("visibilitychange",sync);
  return ()=>{
    active=false;
    observer.disconnect();
    document.removeEventListener("visibilitychange",sync);
  };
}

export function sceneLoop(el:HTMLCanvasElement,interval:number,draw:(dt:number)=>void,playing:()=>boolean){
  let visible=false,raf=0,last=0;
  function wake(){
    if(visible && !raf)raf=requestAnimationFrame(frame);
  }
  function frame(now:number){
    raf=0;
    if(!visible)return;
    if(last && now-last<interval){wake();return;}
    const dt=last?Math.min(.1,(now-last)/1000):0;
    last=now;
    draw(dt);
    if(playing())wake();
    else last=0;
  }
  const observe=observeScene(el,show=>{
    visible=show;
    if(show)wake();
    else{cancelAnimationFrame(raf);raf=last=0;}
  });
  const resize=new ResizeObserver(wake);
  resize.observe(el);
  return {wake,stop(){
    visible=false;
    observe();
    resize.disconnect();
    cancelAnimationFrame(raf);
  }};
}
