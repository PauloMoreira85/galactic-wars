import { useState, lazy, Suspense } from "react";
import { getToken, clearToken } from "./api";
import { Auth } from "./pages/Auth";
import { Dashboard } from "./pages/Dashboard";
import { Ferramentas } from "./pages/Ferramentas";
import { Admin } from "./pages/Admin";
import { ResetPassword } from "./pages/ResetPassword";
import { ThemeToggle } from "./components/ThemeToggle";

const GalaxyMap3D = lazy(() => import("./components/GalaxyMap3D"));

export default function App() {
  return (<><ThemeToggle /><AppBody /></>);
}

function AppBody() {
  const [authed, setAuthed] = useState(!!getToken());
  // Mapa 3D de teste (dados fictícios) — rota isolada, sem login.
  if (window.location.pathname.replace(/\/+$/, "") === "/mapa3d") {
    return <Suspense fallback={<div style={{ padding: 24, color: "#9fb0c8" }}>Carregando o mapa 3D…</div>}>
      <GalaxyMap3D fullscreen />
    </Suspense>;
  }
  // Redefinição de senha (link do e-mail) — funciona logado ou não.
  if (window.location.pathname.replace(/\/+$/, "") === "/reset") return <ResetPassword />;
  if (!authed) return <Auth onAuthed={() => setAuthed(true)} />;
  // Painel de admin (anunciantes) — aba separada. O componente valida se é admin.
  if (window.location.pathname.replace(/\/+$/, "") === "/admin") return <Admin />;
  // Ferramentas abre numa aba separada (URL /ferramentas) — dá pra consultar
  // espionagens enquanto mexe nas frotas/naves na aba principal.
  if (window.location.pathname.replace(/\/+$/, "") === "/ferramentas") {
    return <Ferramentas onClose={() => { window.location.href = "/"; }} />;
  }
  return <Dashboard onLogout={() => { clearToken(); setAuthed(false); }} />;
}
