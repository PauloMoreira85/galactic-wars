import { useState, lazy, Suspense } from "react";
import { getToken, clearToken } from "./api";
import { Auth } from "./pages/Auth";
import { ResetPassword } from "./pages/ResetPassword";
import { ThemeToggle } from "./components/ThemeToggle";

const Dashboard = lazy(() => import("./pages/Dashboard").then(m=>({default:m.Dashboard})));
const Ferramentas = lazy(() => import("./pages/Ferramentas").then(m=>({default:m.Ferramentas})));
const Admin = lazy(() => import("./pages/Admin").then(m=>({default:m.Admin})));
const UiDemo = lazy(() => import("./pages/UiDemo").then(m=>({default:m.UiDemo})));
const GalaxyMap3D = lazy(() => import("./components/GalaxyMap3D"));
const UniverseMap3D = lazy(() => import("./components/UniverseMap3D"));

export default function App() {
  return <><ThemeToggle /><Suspense fallback={<p role="status" style={{padding:24}}>Carregando o jogo…</p>}><AppBody /></Suspense></>;
}

// Galáxias fictícias pro teste do universo 3D (/universo3d, sem login).
const DEMO_GALAXIES = Array.from({ length: 30 }, (_, i) => {
  const setor = Math.floor(i / 6) + 1, paralelo = (i % 6) + 1;
  return {
    setor, paralelo, coord: `${setor}:${paralelo}`, name: null,
    planets: 3 + ((setor * 2 + paralelo) % 5), hasAlly: paralelo === 2,
    isMine: setor === 4 && paralelo === 1, distanceTicks: setor === 4 && paralelo === 1 ? 0 : setor === 4 || paralelo === 1 ? 2 : 4,
  };
});

function AppBody() {
  const [authed, setAuthed] = useState(!!getToken());
  const [welcome, setWelcome] = useState(false);
  // Mapa 3D de teste (dados fictícios) — rota isolada, sem login.
  if (window.location.pathname.replace(/\/+$/, "") === "/mapa3d") {
    return <Suspense fallback={<div style={{ padding: 24, color: "#9fb0c8" }}>Carregando o mapa 3D…</div>}>
      <GalaxyMap3D fullscreen />
    </Suspense>;
  }
  // Universo 3D de teste (dados fictícios) — rota isolada, sem login.
  if (window.location.pathname.replace(/\/+$/, "") === "/universo3d") {
    return <div style={{ height: "100vh" }}><Suspense fallback={<div style={{ padding: 24, color: "#9fb0c8" }}>Carregando o universo 3D…</div>}>
      <UniverseMap3D galaxies={DEMO_GALAXIES} myCoord="4:1:1"
        onOpenGalaxy={async (setor, paralelo) => ({
          name: `${setor}:${paralelo}`,
          planets: Array.from({ length: 5 }, (_, k) => ({
            slot: k + 1, name: `Planeta ${k + 1}`, commander: `Cmd${k}`, race: "Humanos" as const,
            roids: 100 + k * 30, score: 500000, status: (k === 0 && setor === 4 ? "self" : "neutral") as any,
            coord: `${setor}:${paralelo}:${k + 1}`, online: k % 2 === 0, skin: ["terra", "gas", "toxico", "gelo", "vulcanico"][k],
          })),
          fleets: [],
        })} />
    </Suspense></div>;
  }
  // Vitrine da modernização gráfica (UI 02) — rota isolada, sem login, dados mockados.
  // Só pra avaliação visual/capturas pelo ChatGPT. Não toca em dados reais.
  if (window.location.pathname.replace(/\/+$/, "") === "/ui-demo") return <UiDemo />;
  // Redefinição de senha (link do e-mail) — funciona logado ou não.
  if (window.location.pathname.replace(/\/+$/, "") === "/reset") return <ResetPassword />;
  if (!authed) {
    const p = window.location.pathname.replace(/\/+$/, "");
    // /jogar (e /reset acima) abrem o login/cadastro real. A raiz "/" mostra a
    // landing estática (client/public/landing) — vitrine pra quem ainda não tem conta.
    if (p === "" ) {
      const landing = new URL("/landing/index.html",location.origin);
      const query = new URLSearchParams(location.search);
      for(const key of ["utm_source","utm_medium","utm_campaign","utm_content"]){
        const value=query.get(key);
        if(value && /^[a-z0-9_-]{1,48}$/i.test(value)) landing.searchParams.set(key,value);
      }
      window.location.replace(landing.href);
      return null;
    }
    return <Auth onAuthed={registered => { setWelcome(registered); setAuthed(true); }} />;
  }
  // Painel de admin (anunciantes) — aba separada. O componente valida se é admin.
  if (window.location.pathname.replace(/\/+$/, "") === "/admin") return <Admin />;
  // Ferramentas abre numa aba separada (URL /ferramentas) — dá pra consultar
  // espionagens enquanto mexe nas frotas/naves na aba principal.
  if (window.location.pathname.replace(/\/+$/, "") === "/ferramentas") {
    return <Ferramentas onClose={() => { window.location.href = "/"; }} />;
  }
  return <Dashboard welcome={welcome} onDismissWelcome={() => setWelcome(false)}
    onLogout={() => { clearToken(); setWelcome(false); setAuthed(false); }} />;
}
