import { Component, createRef, type ReactNode } from "react";
import type { Gal } from "./UniverseMap3D";
import { armPos } from "./universeGeometry";

export class MapGuard extends Component<{children: ReactNode; fallback: ReactNode; onFailure?:()=>void}, {failed:boolean}> {
  state = {failed:false};
  private host = createRef<HTMLDivElement>();
  private timer?: number;
  private onLoss = (event: Event) => {
    const canvas = event.target;
    if (!(canvas instanceof HTMLCanvasElement)) return;
    event.preventDefault();
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (this.host.current?.contains(canvas)) {
        this.setState({failed:true});
        this.props.onFailure?.();
      }
    }, 2500);
  };
  private onRestore = () => window.clearTimeout(this.timer);
  componentDidMount() {
    this.host.current?.addEventListener("webglcontextlost", this.onLoss, true);
    this.host.current?.addEventListener("webglcontextrestored", this.onRestore, true);
  }
  componentWillUnmount() {
    window.clearTimeout(this.timer);
    this.host.current?.removeEventListener("webglcontextlost", this.onLoss, true);
    this.host.current?.removeEventListener("webglcontextrestored", this.onRestore, true);
  }
  static getDerivedStateFromError() { return {failed:true}; }
  componentDidCatch(error: Error) {
    console.error("Falha ao exibir mapa 3D", error);
    this.props.onFailure?.();
  }
  render() { return <div ref={this.host}>{this.state.failed ? this.props.fallback : this.props.children}</div>; }
}

export function LightGalaxy({galaxies, select}: {galaxies: Gal[]; select:(g:Gal)=>void}) {
  const sectors = Math.max(5,...galaxies.map(g=>g.setor));
  const parallels = Math.max(6,...galaxies.map(g=>g.paralelo));
  function point(s:number,p:number) {
    const v = armPos(s,p,sectors,parallels);
    return [500+v.x*28,380-v.y*28];
  }
  return <div>
    <label>Mapa leve · Abrir lista do setor
      <select value="" onChange={e=>{
        const g=galaxies.find(g=>g.coord===e.target.value);
        if(g) select(g);
      }}>
        <option value="">Escolha um sistema</option>
        {galaxies.map(g=><option key={g.coord} value={g.coord}>{g.coord} · {g.name || g.planets+" planetas"}</option>)}
      </select>
    </label>
    <svg viewBox="0 0 1000 760" width="100%" aria-label="Galáxia em espiral" style={{background:"radial-gradient(ellipse,#384980,#091127 14%,#040812 82%)",borderRadius:12}}>
      {Array.from({length:parallels},(_,i)=>{
        const r=28*(3.1+8.55*i/(parallels-1));
        return <ellipse key={i} cx={500} cy={380} rx={1.36*r} ry={r} fill="none" stroke="#52679e" opacity=".5"/>;
      })}
      {Array.from({length:sectors},(_,i)=><polyline key={i} fill="none" stroke="#7ef8ed" strokeWidth={2} opacity=".65"
        points={Array.from({length:65},(_,j)=>point(i+1,1+j*(parallels-1)/64).join(",")).join(" ")}/>)}
      <ellipse cx={500} cy={380} rx={16} ry={8} fill="#fff"/>
      {galaxies.map(g=>{
        const [x,y]=point(g.setor,g.paralelo);
        const color=g.isMine?"#ffce69":g.hasAlly?"#5bf1bd":"#d6eaff";
        return <g key={g.coord} transform={`translate(${x} ${y})`} style={{cursor:"pointer"}} onClick={()=>select(g)}>
          <title>{g.coord} · {g.name || "Sistema"}</title>
          <circle r={24} fill="transparent"/>
          <circle r={15} fill={color} opacity=".2"/>
          <circle r={g.planets?8:4} fill={color}/>
          <text y={30} textAnchor="middle" fontSize={19} fill={color}>{g.coord}</text>
        </g>;
      })}
    </svg>
  </div>;
}
