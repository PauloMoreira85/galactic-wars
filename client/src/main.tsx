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

import { PageBoundary } from "./components/PageBoundary";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PageBoundary title="Galactic War" renderPage={()=><App />}/>
  </React.StrictMode>
);
