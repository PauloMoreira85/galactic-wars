import { useState } from "react";
import { OrbitalScope, Panel, PageHead, OrbitalButton, Tag, Notice } from "../components/orbital";
import { PlanetGLB } from "../components/PlanetGLB";
import { PlanetScene } from "../components/PlanetScene";

// ============================================================
// /ui-demo — vitrine ISOLADA da modernização gráfica (UI 02).
// Sem login, dados MOCKADOS, só pra avaliação visual e capturas
// pelo ChatGPT. NÃO usa a API nem toca em dados reais.
// Renderiza o SHELL do Dashboard (classes reais + .gw-dash-orbital)
// com a tela Associados dentro — mesmo visual que o jogo logado terá.
// ============================================================

const SKINS = [
  { key: "terra", name: "Terra" }, { key: "oceanico", name: "Oceânico" },
  { key: "deserto", name: "Deserto" }, { key: "gelo", name: "Gelo" },
  { key: "vulcanico", name: "Vulcânico" }, { key: "gas", name: "Gasoso" },
  { key: "anelado", name: "Anelado" }, { key: "toxico", name: "Tóxico" },
  { key: "cidade", name: "Metrópole" }, { key: "purpura", name: "Cristal" },
  { key: "lunar", name: "Lunar" },
];

// Espelha a estrutura do menu real do Dashboard (só pra demo visual).
const MENU: { key: string; label: string; icon: string }[][] = [
  [
    { key: "planeta", label: "Página Principal", icon: "dashboard" },
    { key: "noticias", label: "Notícias", icon: "news" },
    { key: "galaxia", label: "Galáxia", icon: "galaxy" },
    { key: "combates", label: "Combates", icon: "combat" },
    { key: "trafego", label: "Tráfego", icon: "traffic" },
    { key: "frotas", label: "Frotas", icon: "fleet" },
  ],
  [
    { key: "intel", label: "Inteligência", icon: "intel" },
    { key: "sabotagem", label: "Sabotagem", icon: "sabotage" },
  ],
  [
    { key: "aliancas", label: "Alianças", icon: "government" },
    { key: "ranking", label: "Rankings", icon: "rank" },
    { key: "associados", label: "Associados", icon: "premium" },
    { key: "museu", label: "Museu GW", icon: "museum" },
    { key: "preferencias", label: "Preferências", icon: "settings" },
  ],
];
const ICON_DIR = "/art/ui/orbital/icons";

const RES = [
  { key: "metalium", label: "Metalium", val: "1.284.550", prod: "+12.400" },
  { key: "carbonum", label: "Carbonum", val: "986.120", prod: "+9.800" },
  { key: "plutonium", label: "Plutonium", val: "412.300", prod: "+3.150" },
];

export function UiDemo() {
  const [skin, setSkin] = useState("deserto");
  const [active, setActive] = useState("associados");
  const sel = SKINS.find((s) => s.key === skin)!;

  return (
    <div className="layout gw-dash-orbital" style={{ minHeight: "100vh" }}>
      {/* ===== Sidebar (classes reais do Dashboard) ===== */}
      <aside className="sidebar open">
        <div className="sidebar-brand" style={{ display: "flex", alignItems: "center", gap: 10, padding: "20px 16px" }}>
          <img src="/art/ui/orbital/icons/mark.svg" alt="" style={{ width: 40, height: 40 }} />
          <div>
            <strong style={{ display: "block", fontFamily: "Orbitron, sans-serif", fontSize: 16, letterSpacing: ".12em", color: "#eafbff" }}>GALACTIC WAR</strong>
            <small style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: "#8ca3ae", letterSpacing: ".12em" }}>ORBITAL COMMAND</small>
          </div>
        </div>
        <nav className="menu">
          {MENU.map((group, gi) => (
            <div key={gi}>
              {gi > 0 && <div className="menu-sep" />}
              {group.map((it) => (
                <button key={it.key} className={`menu-link ${active === it.key ? "active" : ""}`} onClick={() => setActive(it.key)}
                  style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: "9px 12px", fontSize: 13 }}>
                  <i className="icon" aria-hidden style={{ width: 18, height: 18, background: "currentColor", WebkitMask: `url('${ICON_DIR}/${it.icon}.svg') center/contain no-repeat`, mask: `url('${ICON_DIR}/${it.icon}.svg') center/contain no-repeat` }} />
                  <span>{it.label}</span>
                </button>
              ))}
            </div>
          ))}
          <div className="menu-sep" />
          <button className="menu-link logout" style={{ padding: "9px 12px" }}>Logout</button>
        </nav>
      </aside>

      {/* ===== Conteúdo ===== */}
      <main className="content">
        {/* status header (cabeçalho do jogador) */}
        <div className="status-header" style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "14px 18px", marginBottom: 16, flexWrap: "wrap" }}>
          <div className="sh-commander" style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <img className="sh-avatar" src={`/art/planets/${skin}.jpg`} alt="" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover" }} />
            <div>
              <div className="sh-name" style={{ fontWeight: 700 }}>Comandante Vortex</div>
              <div className="sh-cargo" style={{ fontSize: 12, color: "#8ca3ae" }}>Ministro da Guerra</div>
            </div>
          </div>
          <div className="sh-grid" style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
            {[["Planeta", "Zoeira"], ["Coordenadas", "3:1:6"], ["Roids", "341"], ["Pontuação", "2.063.636"], ["Ranking", "#4"], ["Tick", "#1463"]].map(([l, v]) => (
              <div className="sh-cell" key={l} style={{ display: "grid" }}><span style={{ fontSize: 11, color: "#8ca3ae" }}>{l}</span><b>{v}</b></div>
            ))}
          </div>
        </div>

        {/* barra de recursos */}
        <div className="resource-bar" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, padding: 10, marginBottom: 16 }}>
          <div className="resbar-item resbar-tick" style={{ padding: 12 }}>
            <span className="resbar-label" style={{ display: "block", fontSize: 11 }}>⏱ Tick</span>
            <span className="resbar-value" style={{ fontSize: 18 }}>#1463</span>
            <span className="resbar-prod"> · 42s</span>
          </div>
          {RES.map((r) => (
            <div className="resbar-item" key={r.key} style={{ padding: 12 }}>
              <span className="resbar-label" style={{ display: "block", fontSize: 11 }}>{r.label}</span>
              <span className="resbar-value" style={{ fontSize: 18 }}>{r.val}</span>
              <span className="resbar-prod"> {r.prod}/t</span>
            </div>
          ))}
        </div>

        {/* ---- a tela Associados em si ---- */}
        <OrbitalScope>
          <PageHead eyebrow="Interface / Premium" title="Associados" desc="Benefícios e personalização visual." serial="GW · 19 /.23" />
          <div className="layout split">
            <Panel title="Aparência do planeta" icon="planet" headExtra={<Tag>{SKINS.length} aparências</Tag>}>
              <p style={{ marginBottom: 12 }}>Escolha como seu planeta aparece no mapa da galáxia. A aparência é só visual e <b>não revela sua raça</b>.</p>
              <div className="planetgrid">
                {SKINS.map((s) => (
                  <button key={s.key} type="button" className={`planetcard ${skin === s.key ? "active" : ""}`} onClick={() => setSkin(s.key)} aria-pressed={skin === s.key}>
                    <img src={`/art/planets/${s.key}.jpg`} alt={s.name} loading="lazy" />
                    <span>{s.name}</span>
                  </button>
                ))}
              </div>
            </Panel>
            <Panel title={sel.name} icon="planet" variant="selected" headExtra={<Tag tone="amber">Selecionado</Tag>}>
              <div className="planetpreview">
                <PlanetGLB skin={sel.key} size={300} spin alt={sel.name} />
                <span className="scantext">PREVIEW 3D · {sel.name.toUpperCase()}</span>
              </div>
              <PlanetScene skin={sel.key} />
              <Notice>A aparência não altera recursos, atributos ou mecânicas.</Notice>
            </Panel>
          </div>
          <Panel title="Benefícios de Associado" icon="premium" className="sectiongap">
            <div className="item"><div style={{ flex: 1 }}><b>Premium</b><small>Gestão dos benefícios existentes</small></div><Tag>—</Tag></div>
            <div className="item"><div style={{ flex: 1 }}><b>Escudo</b><small>Opções já existentes</small></div><Tag>—</Tag></div>
            <div className="item"><div style={{ flex: 1 }}><b>Galáxia privada</b><small>Configuração já existente</small></div><Tag>—</Tag></div>
            <div className="actions">
              <OrbitalButton variant="primary" icon="check">Confirmar aparência</OrbitalButton>
              <OrbitalButton>Cancelar</OrbitalButton>
            </div>
          </Panel>
        </OrbitalScope>
      </main>
    </div>
  );
}
