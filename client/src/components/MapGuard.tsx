import { Component, createRef, useSyncExternalStore, type ReactNode } from "react";

const storageKey = "gw-light-maps-v1";
function readLightMode() {
  try { return localStorage.getItem(storageKey) === "1"; }
  catch { return false; }
}
let light = readLightMode();
const listeners = new Set<()=>void>();
function publish(value:boolean) {
  if (value === light) return;
  light = value;
  listeners.forEach(listener=>listener());
}
function onStorage(event:StorageEvent) {
  // Nunca reiniciar o WebGL de uma aba aberta por ação de outra aba.
  if (event.key === storageKey && event.newValue === "1") publish(true);
}
function subscribe(listener:()=>void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("storage",onStorage);
    if (readLightMode()) publish(true);
  }
  return ()=>{
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage",onStorage);
  };
}
export function useLightMaps() {
  return useSyncExternalStore(subscribe,()=>light,()=>false);
}
export function setLightMaps(value:boolean) {
  try { localStorage.setItem(storageKey,value?"1":"0"); }
  catch { /* A preferência ainda vale enquanto o jogo estiver aberto. */ }
  publish(value);
}

type Props = {children:ReactNode; fallback:ReactNode; onFailure?:()=>void};
export function MapGuard(props:Props) {
  const disabled = useLightMaps();
  return disabled ? <>{props.fallback}</> : <MapBoundary {...props}/>;
}

class MapBoundary extends Component<Props,{failed:boolean}> {
  state = {failed:false};
  private host = createRef<HTMLDivElement>();
  private onLoss = (event:Event) => {
    const canvas = event.target;
    // O Three também libera contextos ao desmontar uma cena. Ignore telas já fechadas.
    if (!(canvas instanceof HTMLCanvasElement) || !canvas.isConnected ||
        !this.host.current?.contains(canvas)) return;
    setLightMaps(true);
    this.props.onFailure?.();
  };
  componentDidMount() {
    this.host.current?.addEventListener("webglcontextlost",this.onLoss,true);
  }
  componentWillUnmount() {
    this.host.current?.removeEventListener("webglcontextlost",this.onLoss,true);
  }
  static getDerivedStateFromError() { return {failed:true}; }
  componentDidCatch(error:Error) {
    // Falha de uma textura ou de um componente não desativa os outros mapas.
    if (/webgl.*context|context.*webgl/i.test(error.message)) setLightMaps(true);
    console.error("Falha ao exibir mapa 3D",error);
    this.props.onFailure?.();
  }
  render() { return <div ref={this.host}>{this.state.failed ? this.props.fallback : this.props.children}</div>; }
}
