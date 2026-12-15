import { useContext, useEffect, useRef, type ComponentProps } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { observeScene } from "./sceneLoop";
import { DisplayContext } from "../pages/DisplaySettings";

function VisibleFrames(){
  const visible=useRef(false);
  const get=useThree(s=>s.get);
  useEffect(()=>observeScene(get().gl.domElement,show=>{
    visible.current=show;
    if(show){
      const {clock,invalidate}=get();
      // Evita avançar a órbita pelo tempo em que o mapa ficou fora da tela.
      clock.oldTime=performance.now();
      invalidate();
    }
  }),[get]);
  useFrame(state=>{if(visible.current)state.invalidate();});
  return null;
}

export function GameCanvas({dpr,frameloop="always",children,...props}:ComponentProps<typeof Canvas>) {
  const {settings:{quality}}=useContext(DisplayContext);
  return <Canvas {...props} frameloop={frameloop==="always"?"demand":frameloop}
    dpr={quality==="auto" ? dpr : quality==="low" ? 1 : 2}>
    {frameloop==="always" && <VisibleFrames/>}
    {children}
  </Canvas>;
}
