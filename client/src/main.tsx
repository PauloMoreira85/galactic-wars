import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import "./styles.css";
import "./light-theme.css"; // tema claro completo (override, escopado em [data-theme=light])
import "./theme-tokens.css"; // tokens da identidade da modernização (UI 02)
import "./theme-orbital.css"; // tema Orbital Command, 100% escopado em .gw-orbital-ui
import "./theme-orbital-dashboard.css"; // skin do shell do Dashboard, escopada em .gw-dash-orbital
import "./theme-orbital-auth.css"; // skin da tela Auth, escopada em .gw-auth-orbital
import "./theme-orbital-galaxy.css"; // skin da tela Galaxy, escopada em .gw-galaxy-orbital
import "./theme-orbital-planet-scenes.css"; // Atlas Planetário (vistas WebP) na Associados

class GameBoundary extends React.Component<React.PropsWithChildren, {failed:boolean}> {
  state = { failed:false };
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main role="alert" style={{padding:32}}>
      <h1>Galactic War</h1>
      <p>Não foi possível exibir o jogo. Recarregue a página para tentar novamente.</p>
      <button onClick={()=>window.location.reload()}>Recarregar</button>
    </main>;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <GameBoundary><App /></GameBoundary>
  </React.StrictMode>
);
