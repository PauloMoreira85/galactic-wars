// Toggle de tema claro/escuro (pedido do Lion). Aplica data-theme no <html>,
// A preferência é compartilhada pelo atalho e pelo painel de aparência.
import { useSyncExternalStore } from "react";

type Theme = "dark" | "light";

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem("gw-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch { return "dark"; }
  // Sem escolha salva: ESCURO (identidade do Galactic War, igual à landing).
  // Antes seguia o prefers-color-scheme do SO — quem tinha o sistema claro caía no
  // tema claro sem ter escolhido, e a /jogar abria clara quebrando a identidade.
  return "dark";
}

function apply(theme: Theme) {
  // Escuro é o padrão do CSS (:root), então só marca quando for claro.
  if (theme === "light") document.documentElement.setAttribute("data-theme", "light");
  else document.documentElement.removeAttribute("data-theme");
}

// Aplica já no carregamento do módulo, antes de pintar (evita flash).
let current = initialTheme();
apply(current);
function subscribe(listener:()=>void) {
  window.addEventListener("gw-theme-change",listener);
  return ()=>window.removeEventListener("gw-theme-change",listener);
}
export function useTheme(){
  return useSyncExternalStore(subscribe,()=>current);
}
export function setTheme(theme:Theme){
  current=theme;
  apply(theme);
  try { localStorage.setItem("gw-theme",theme); } catch { /* Apenas nesta página. */ }
  window.dispatchEvent(new Event("gw-theme-change"));
}
export function ThemeToggle() {
  const theme=useTheme();
  const toggle=()=>setTheme(theme==="light"?"dark":"light");
  return (
    <button
      className="theme-toggle"
      onClick={toggle}
      title={theme === "light" ? "Mudar para tema escuro" : "Mudar para tema claro"}
      aria-label="Alternar tema claro/escuro"
      style={{
        position: "fixed", top: 10, right: 12, zIndex: 9999,
        width: 36, height: 36, padding: 0, borderRadius: 9,
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        fontSize: 17, lineHeight: 1, cursor: "pointer",
        background: "var(--panel)", border: "1px solid var(--border-strong)",
        color: "var(--text)", boxShadow: "0 2px 10px rgba(0,0,0,0.3)",
      }}
    >
      {theme === "light" ? "🌙" : "☀️"}
    </button>
  );
}
