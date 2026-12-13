import { Component, createRef, type ReactNode } from "react";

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
