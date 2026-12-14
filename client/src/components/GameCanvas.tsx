import { useContext, type ComponentProps } from "react";
import { Canvas } from "@react-three/fiber";
import { DisplayContext } from "../pages/DisplaySettings";

export function GameCanvas({dpr,...props}:ComponentProps<typeof Canvas>) {
  const {settings:{quality}}=useContext(DisplayContext);
  return <Canvas {...props} dpr={quality==="auto" ? dpr : quality==="low" ? 1 : 2}/>;
}
