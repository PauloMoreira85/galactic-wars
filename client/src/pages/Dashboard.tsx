import { BUILDING_ART } from "../buildingArt";
import { shipModels } from "../shipModels";
import { ShipComparison } from "../components/ShipComparison";
import { RotatingPlanet } from "../components/RotatingPlanet";
import "./command-pages.css";
import { MapGuard } from "../components/MapGuard";
import { OrbitSummary, type Radar } from "../components/OrbitSummary";
import { useEffect, useRef, useState, Fragment, lazy, Suspense } from "react";
import { api, clearToken, IS_RUR, MAIN_URL, RUR_URL, CAMPANHA_URL, REFRESH_MS, type PlanetView, type Resource, type TechItem, type UnitItem } from "../api";
import { CoordNavContext, CoordLink } from "../components/CoordLink";
import { InfoHint } from "../components/InfoHint";
import { VersionBadge } from "../components/VersionBadge";
import { Galaxy } from "./Galaxy";
import { Missoes } from "./Missoes";
import { Trafego } from "./Trafego";
import { Enquetes } from "./Enquetes";
import { Frotas } from "./Frotas";
import { Combats } from "./Combats";
import { Votacao, FundoGalaxia, CargoCG, CargoME, CargoMG, CargoMD, InfoEconomia } from "./Governo";
import { Noticias } from "./Noticias";
import { Aliancas } from "./Aliancas";
import { Ranking, Relacoes } from "./Ranking";
import { Associados } from "./Associados";
import { Museu } from "./Museu";
import { Forum } from "./Forum";
import { Chat } from "./Chat";
import { Mensagens } from "./Mensagens";
import { Sabotagem } from "./Sabotagem";
import { Inteligencia } from "./Inteligencia";
import { Preferencias } from "./Preferencias";
import { RaceChoiceScreen } from "../components/RaceChoiceScreen";
import { AdBanner } from "../components/AdBanner";
import { ShipIcon } from "../components/ShipIcon";
import { ShipTimeline } from "../components/ShipTimeline";

const RES_META: { key: Resource; label: string }[] = [
  { key: "metalium", label: "Metalium" },
  { key: "carbonum", label: "Carbonum" },
  { key: "plutonium", label: "Plutonium" },
];

function fmt(n: number) {
  return n.toLocaleString("pt-BR");
}

// Ordem canônica das classes (Caça > Corveta > Fragata > Destroyer > Cruzador > Nave-mãe > Roider).
const CLASS_ORDER: Record<string, number> = { Ca: 0, Co: 1, Fr: 2, De: 3, Cr: 4, Na: 5, Ro: 6 };

// Agrupa o catálogo de naves por RAÇA (a sua primeiro, depois as capturadas de
// outras raças — útil pro c-Mech, que acumula naves de várias raças). Dentro de
// cada raça, ordena por classe. Só mostra cabeçalho se houver mais de uma raça.
function groupUnitsByRace(units: UnitItem[], ownRace: string) {
  const byRace = new Map<string, UnitItem[]>();
  for (const u of units) {
    const arr = byRace.get(u.race) ?? [];
    arr.push(u);
    byRace.set(u.race, arr);
  }
  const multi = byRace.size > 1;
  // Própria raça primeiro; as demais (capturadas) em ordem alfabética.
  const races = [...byRace.keys()].sort((a, b) => {
    if (a === ownRace) return -1;
    if (b === ownRace) return 1;
    return a.localeCompare(b, "pt-BR");
  });
  return races.map((race) => ({
    race,
    captured: race !== ownRace,
    showHeader: multi,
    units: (byRace.get(race) ?? []).sort((a, b) =>
      (CLASS_ORDER[a.classe] ?? 9) - (CLASS_ORDER[b.classe] ?? 9) || a.name.localeCompare(b.name, "pt-BR")),
  }));
}

// Imagem de arte com fallback: tenta .png, depois .jpg/.jpeg/.webp; se nenhuma
// existir mostra um placeholder. (Recomendado PNG transparente; JPG tem fundo.)
// Se passar onZoom, clicar amplia a imagem no lightbox.
function ArtImg({ src, alt, className, placeholder, onZoom }: { src: string; alt: string; className?: string; placeholder: string; onZoom?: (src: string, alt: string) => void }) {
  const base = src.replace(/\.png$/i, "");
  const exts = [".png", ".jpg", ".jpeg", ".webp"];
  const [i, setI] = useState(0);
  if (i >= exts.length) return <span className={`art-missing ${className ?? ""}`} title="sem arte ainda">{placeholder}</span>;
  const cur = base + exts[i];
  return (
    <img
      src={cur} alt={alt} className={`${className ?? ""} ${onZoom ? "zoomable" : ""}`} loading="lazy"
      title={onZoom ? "Clique para ampliar" : undefined}
      onError={() => setI(i + 1)}
      onClick={onZoom ? () => onZoom(cur, alt) : undefined}
    />
  );
}

const CAT_LABELS: Record<string, string> = {
  mineracao: "Mineração", tec: "Deslocamento", espionagem: "Inteligência", sabotagem: "Sabotagem", naves: "Naves",
};
const CAT_ORDER = ["mineracao", "tec", "espionagem", "sabotagem", "naves"];

// Ícone + rótulo do item na fila: distingue Pesquisa / Construção / Nave.
function queueTag(q: { kind: string; techKind: string | null }) {
  if (q.kind === "ship") return { icon: "🚀", tag: "Nave", color: "var(--accent)" };
  if (q.techKind === "research") return { icon: "🔬", tag: "Pesquisa", color: "#37e07a" };
  return { icon: "🛠️", tag: "Construção", color: "var(--carbonum)" };
}

function useCountdown(view: PlanetView | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!view?.game.lastTickAt) return null;
  const last = new Date(view.game.lastTickAt).getTime();
  const next = last + view.game.tickIntervalSeconds * 1000;
  const remaining = Math.max(0, Math.floor((next - now) / 1000));
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

function fmtDur(secs: number) {
  if (secs <= 0) return "0s";
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  if (h > 0) return `${h}h ${m.toString().padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, "0")}s`;
  return `${s}s`;
}

// Status do round no ciclo diário: começando, rodando (termina em…) ou
// encerrado (próximo round em…). Recalcula a cada segundo.
function useRoundStatus(view: PlanetView | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!view?.game.roundStartAt) return null;
  const start = new Date(view.game.roundStartAt).getTime();
  const end = start + view.game.roundTicks * view.game.tickIntervalSeconds * 1000;
  if (now < start) return { label: "Começa em", time: fmtDur(Math.floor((start - now) / 1000)) };
  if (now < end) return { label: "Termina em", time: fmtDur(Math.floor((end - now) / 1000)) };
  // Round encerrado: conta pro próximo início agendado (o servidor calcula —
  // respeita 1 ou vários rounds por dia). `at` = horário absoluto HH:MM (Brasília).
  const next = view.game.nextRoundStartAt ? new Date(view.game.nextRoundStartAt).getTime() : start + 24 * 3600 * 1000;
  const at = new Date(next).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return { label: "Próximo round", time: fmtDur(Math.floor((next - now) / 1000)), at, ended: true };
}

type Section = "planeta" | "missoes" | "galaxia" | "frotas" | "trafego" | "tecnologia" | "naves" | "recursos" | "combates" | "votacao" | "cargoCG" | "cargoME" | "cargoMG" | "cargoMD" | "economia" | "noticias" | "aliancas" | "ranking" | "associados" | "preferencias" | "forum" | "forumgalaxia" | "chat" | "chatGalaxia" | "chatAlianca" | "chatAtaque" | "mensagens" | "sabotagem" | "intel" | "enquetes" | "museu";

interface MenuItem {
  key: string;
  label: string;
  soon?: boolean;
}
// Estrutura espelhada do menu original (versão "mais atual"): grupos separados
// por linhas, só texto. Itens ainda não implementados ficam marcados "soon".
const CommandPlanet = lazy(()=>import("../components/CommandPlanet"));
const groupTitles = ["Comando","Desenvolvimento","Operações","Comunicações","Comunidade","Governo","Perfil e alianças","Ferramentas"];
const symbols:Record<string,string> = {
  planeta:"dashboard", noticias:"news", missoes:"mission", galaxia:"galaxy", combates:"combat", trafego:"traffic",
  frotas:"fleet", recursos:"trees/mineracao", tecnologia:"trees/deslocamento", naves:"trees/naves", intel:"intel",
  sabotagem:"sabotage", forumgalaxia:"forum", forum:"forum", mensagens:"message", chat:"message",chatGalaxia:"message",
  chatAlianca:"message",chatAtaque:"combat", enquetes:"poll", votacao:"government", aliancas:"shield",
  ranking:"rank", associados:"premium", museu:"museum", preferencias:"settings", ferramentas:"calculator"
};
function SymbolIcon({name}:{name:string}){
  return <i aria-hidden="true" className="command-icon" style={{maskImage:`url(/art/ui/orbital/icons/${name}.svg)`}}/>;
}

const MENU: MenuItem[][] = [
  [
    { key: "planeta", label: "🪐 Página Principal" },
    { key: "noticias", label: "📰 Notícias" },
    { key: "missoes", label: "🎖️ Missões" },
    { key: "galaxia", label: "🌌 Galáxia" },
    { key: "combates", label: "⚔️ Combates" },
    { key: "trafego", label: "📡 Tráfego" },
    { key: "frotas", label: "🚀 Frotas" },
  ],
  [
    { key: "recursos", label: "💎 Recursos" },
    { key: "tecnologia", label: "🔬 Tecnologia" },
    { key: "naves", label: "🛠️ Naves" },
  ],
  [
    { key: "intel", label: "🛰️ Inteligência" },
    { key: "sabotagem", label: "🕵️ Sabotagem" },
  ],
  [
    { key: "forumgalaxia", label: "💬 Fórum da Galáxia" },
    { key: "mensagens", label: "✉️ Mensagem Privada" },
    { key: "forum", label: "🗣️ Fórum do Universo" },
    { key: "chat", label: "💬 Chat do Universo" },
    { key: "chatGalaxia", label: "🌠 Chat da Galáxia" },
    // 🤝 Chat da Aliança e ⚔️ Sala de Ataque são injetados aqui no render,
    // só pra quem está numa aliança (marcados com as keys chatAlianca/chatAtaque).
  ],
  [
    { key: "anotacoes", label: "📝 Anotações", soon: true },
    { key: "enquetes", label: "📊 Enquetes" },
    { key: "amigos", label: "👥 Lista de Amigos", soon: true },
    { key: "indique", label: "🎁 Indique a um amigo", soon: true },
  ],
  [
    { key: "votacao", label: "🏛️ Votação / Governo" },
    // Itens de CARGO (👑 CG, 💰 ME, ⚔️ MG, 🕊️ MD) são injetados dinamicamente
    // no render, só pra quem ocupa o cargo (marcados com a key cargo*).
  ],
  [
    { key: "aliancas", label: "🤝 Alianças" },
    { key: "ranking", label: "🏆 Rankings" },
    { key: "associados", label: "⭐ Associados" },
    { key: "museu", label: "🏛️ Museu GW" },
    { key: "preferencias", label: "⚙️ Preferências" },
  ],
  [
    { key: "ferramentas", label: "🧰 Ferramentas" },
    { key: "whatsapp", label: "💬 Grupo do WhatsApp" },
    { key: "equipe", label: "👔 Equipe Galactic War", soon: true },
  ],
];

// Link do grupo de WhatsApp da comunidade (aberto pelo item do menu).
const WHATSAPP_GROUP_URL = "https://chat.whatsapp.com/Jsk9vvRbLHs41oSG8YWSkT";

// Separa o emoji inicial do texto do label (labels são "🪐 Texto").
function labelText(label: string) {
  const i = label.indexOf(" ");
  return i >= 0 ? label.slice(i + 1) : label;
}

const TITLES: Record<Section, string> = {
  planeta: "Visão geral",
  missoes: "Missões",
  galaxia: "Galáxia",
  frotas: "Frotas",
  trafego: "Tráfego",
  tecnologia: "Tecnologia",
  naves: "Naves",
  recursos: "Recursos",
  combates: "Combates",
  votacao: "Votação / Governo",
  cargoCG: "👑 Comandante da Galáxia",
  cargoME: "💰 Ministro da Economia",
  cargoMG: "⚔️ Ministério da Guerra",
  cargoMD: "🕊️ Ministro da Diplomacia",
  economia: "💰 Informação de Economia",
  noticias: "Notícias",
  aliancas: "Alianças",
  ranking: "Rankings",
  associados: "Associados",
  preferencias: "Preferências",
  forum: "Fórum do Universo",
  forumgalaxia: "Fórum da Galáxia",
  chat: "Chat do Universo",
  chatGalaxia: "Chat da Galáxia",
  chatAlianca: "Chat da Aliança",
  chatAtaque: "Sala de Ataque",
  mensagens: "Mensagem Privada",
  sabotagem: "Sabotagem",
  intel: "Inteligência",
  enquetes: "Enquetes",
  museu: "Museu GW",
};

export function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [view, setView] = useState<PlanetView | null>(null);
  const [ranking, setRanking] = useState<Awaited<ReturnType<typeof api.ranking>>["ranking"]>([]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(""); // falha ao carregar o /me (fora loading eterno)
  const [busy, setBusy] = useState<Resource | null>(null);
  const [compact,setCompact]=useState(false);
  const [shipFilter,setShipFilter]=useState("all");
  const [shipModel,setShipModel]=useState("");
  const [shipClasses,setShipClasses]=useState<string[]>([]);
  const [branch,setBranch]=useState("");
  const [techFilter,setTechFilter]=useState("all");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [shipBusy, setShipBusy] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("planeta");
  const [menuOpen, setMenuOpen] = useState(false); // menu retrátil no celular
  // Categorias de Tecnologia recolhidas (por nome). Guarda a escolha do jogador
  // no navegador pra não reabrir tudo a cada visita. Default: tudo recolhido.
  const [techCollapsed, setTechCollapsed] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem("gw_techCollapsed") || "{}"); } catch { return {}; }
  });
  const toggleTechCat = (cat: string, collapsed:boolean) => setTechCollapsed((prev) => {
    const next = { ...prev, [cat]: !collapsed };
    try { localStorage.setItem("gw_techCollapsed", JSON.stringify(next)); } catch {}
    return next;
  });
  // Recolhe (true) ou expande (false) TODAS as categorias de tecnologia de uma vez.
  const setTechCat = (collapsed: boolean) => {
    const cats = view?.tech ? Array.from(new Set(view.tech.map((t) => t.category))) : [];
    const next: Record<string, boolean> = {};
    for (const c of cats) next[c] = collapsed;
    setTechCollapsed(next);
    try { localStorage.setItem("gw_techCollapsed", JSON.stringify(next)); } catch {}
  };
  const statsPanel=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    function dismiss(event:PointerEvent) {
      if(statsPanel.current?.open && !statsPanel.current.contains(event.target as Node)) statsPanel.current.open=false;
    }
    document.addEventListener("pointerdown",dismiss);
    return ()=>document.removeEventListener("pointerdown",dismiss);
  },[]);
  const [showIntro, setShowIntro] = useState(() => localStorage.getItem("gw_intro_hidden") !== "1");
  const [mktFrom, setMktFrom] = useState<Resource>("metalium");
  const [mktTo, setMktTo] = useState<Resource>("carbonum");
  const [mktAmt, setMktAmt] = useState(0);
  const [mktErr, setMktErr] = useState("");
  const [mktBusy, setMktBusy] = useState(false);
  // Troca com o fundo da galáxia (painel separado do Mercado Negro).
  const [fgFrom, setFgFrom] = useState<Resource>("metalium");
  const [fgTo, setFgTo] = useState<Resource>("carbonum");
  const [fgAmt, setFgAmt] = useState(0);
  const [fgErr, setFgErr] = useState("");
  const [fgBusy, setFgBusy] = useState(false);
  // Doação do ME direto da aba Recursos (destino por coordenada).
  const [meGov, setMeGov] = useState<Awaited<ReturnType<typeof api.gov>> | null>(null);
  // Contribuir PRA o fundo (qualquer planeta).
  const [contrib, setContrib] = useState({ metalium: 0, carbonum: 0, plutonium: 0 });
  const [contribErr, setContribErr] = useState("");
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);
  const [alerts, setAlerts] = useState({ underAttack: false, incomingDefense: false, galaxyUnderAttack: false });
  const [radar,setRadar] = useState<Radar | null>(null);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [newsUnread, setNewsUnread] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const [chatByRoom, setChatByRoom] = useState<Record<string, number>>({});
  const [roidQty, setRoidQty] = useState<Record<string, number>>({}); // qtd de roids a iniciar por recurso
  const countdown = useCountdown(view);
  const roundStatus = useRoundStatus(view);
  const [pmTo, setPmTo] = useState(""); // coordenada pré-preenchida ao mandar msg pela Galáxia
  const [galaxyGoto, setGalaxyGoto] = useState(""); // coord p/ abrir direto ao clicar no ranking

  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZoom(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);

  // Clicar numa coordenada na aba das Ferramentas volta pra cá com ?goto=<coord>.
  // Abrimos a Galáxia naquela coord e limpamos o parâmetro da URL.
  useEffect(() => {
    try {
      const goto = new URLSearchParams(window.location.search).get("goto");
      if (goto && /^\d+:\d+(:\d+)?$/.test(goto)) {
        setGalaxyGoto(goto + "#" + Date.now());
        setSection("galaxia");
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch {}
  }, []);

  // "⚔️ atacar" no Quadro de Ataque da aliança (ou !pego do chat) pede pra abrir a
  // aba Frotas já com a coord do alvo nos campos de envio. A Frotas lê o preset
  // gw_fleet_target do localStorage ao montar; aqui só trocamos de seção.
  useEffect(() => {
    const onGotoFrota = () => setSection("frotas");
    window.addEventListener("gw:goto-frota", onGotoFrota);
    return () => window.removeEventListener("gw:goto-frota", onGotoFrota);
  }, []);

  async function refresh() {
    try {
      // SÓ o /me decide se o jogo carrega. Ranking/tráfego/mensagens são SECUNDÁRIOS:
      // se qualquer um falhar, NÃO pode travar o jogo em "Carregando o universo..."
      // (bug: Promise.all([me, ranking]) — se o ranking desse 500, o view ficava null
      // pra sempre). Cada secundário tem seu próprio try isolado.
      const v = await api.me();
      setView(v);
      setLoadError("");
      setNewsUnread(v.newsUnread ?? 0);
      try { setRanking((await api.ranking()).ranking); } catch {}
      try {
        const t = await api.traffic();
        setRadar(t);
        setAlerts({
          underAttack: t.fleets.some((f) => f.toMe && !f.own && f.mission === "attack"),
          incomingDefense: t.fleets.some((f) => f.toMe && !f.own && f.mission === "transport"),
          galaxyUnderAttack: t.incomingAttacks > 0,
        });
      } catch { setRadar(null); }
      try { setUnreadMsgs((await api.pmUnread()).unread); } catch {}
      try { const cu = await api.chatUnread(); setChatUnread(cu.unread); setChatByRoom(cu.byRoom ?? {}); } catch {}
    } catch (e: any) {
      // Token inválido/expirado OU conta apagada (ex: depois de um reset de round):
      // o token continua "válido" mas o /me responde "Planeta/Usuário não encontrado".
      // Em qualquer desses casos, desloga (limpa o token) em vez de travar no loading.
      const msg = String(e?.message ?? "");
      if (/autenticado|token|encontrad/i.test(msg)) {
        onLogout();
      } else if (!view) {
        // /me falhou por OUTRO motivo (500, rede, servidor reiniciando no deploy...) e
        // ainda não temos estado: mostra erro + botão recarregar em vez de loading eterno.
        setLoadError(msg || "Não foi possível carregar o jogo. Tente novamente.");
      }
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(t);
  }, []);

  // Ao abrir as Notícias, marca como lidas e apaga o aviso amarelo.
  useEffect(() => {
    if (section === "noticias") { setNewsUnread(0); api.newsSeen(); }
    // Abrir qualquer sala de chat marca tudo como lido (zera os alertas amarelos).
    // IMPORTANTE: zera as CONTAGENS mas MANTÉM as chaves do byRoom — a presença da
    // chave "alianca" é o sinal de que o jogador está numa aliança (mostra os itens
    // Chat da Aliança / Sala de Ataque no menu). Apagar o mapa fazia esses itens
    // sumirem até o próximo poll (bug do Enders).
    if (section === "chat" || section === "chatGalaxia" || section === "chatAlianca" || section === "chatAtaque") {
      setChatUnread(0);
      setChatByRoom((prev) => { const z: Record<string, number> = {}; for (const k of Object.keys(prev)) z[k] = 0; return z; });
      api.chatSeen?.();
    }
    // Abrindo Recursos: carrega o governo (fundo + livro-caixa, visível a todos).
    if (section === "recursos") { api.gov().then(setMeGov).catch(() => {}); }
  }, [section]);

  async function build(resource: Resource, count = 1) {
    setError("");
    const lbl = RES_META.find((r) => r.key === resource)?.label ?? resource;
    const custo = roidTotalCost(resource, count);
    // No RUR (tick 5s) as confirmações atrapalham demais — pula. No principal, confirma.
    if (!IS_RUR && !window.confirm(`Iniciar ${count} roid${count > 1 ? "s" : ""} de ${lbl}?\n\nCusto: ${fmt(custo)} de ${lbl}.`)) return;
    setBusy(resource);
    try {
      setView(await api.buildRoid(resource, count));
      setRoidQty((q) => ({ ...q, [resource]: 0 })); // limpa o campo após iniciar
    } catch (e: any) {
      setError(e.message ?? "Falha");
    } finally {
      setBusy(null);
    }
  }
  // Custo total de iniciar `n` roids de `resource` (progressivo: cada um +1000).
  // O 1º custa roidCost(resource) e cada seguinte +1000 sobre o anterior.
  function roidTotalCost(resource: Resource, n: number) {
    let base = roidCost(resource), total = 0;
    for (let i = 0; i < n; i++) { total += base; base += 1000; }
    return total;
  }

  async function doTradeMN() {
    setMktErr("");
    if (mktFrom === mktTo) { setMktErr("Escolha recursos diferentes."); return; }
    if (mktAmt <= 0) { setMktErr("Informe uma quantidade."); return; }
    const lFrom = RES_META.find((r) => r.key === mktFrom)?.label ?? mktFrom;
    const lTo = RES_META.find((r) => r.key === mktTo)?.label ?? mktTo;
    const recebe = Math.floor(mktAmt * 0.75);
    if (!IS_RUR && !window.confirm(`Mercado Negro (taxa 25%):\n\nVocê DÁ ${fmt(mktAmt)} de ${lFrom}\nVocê RECEBE ${fmt(recebe)} de ${lTo}\n\nConfirmar a troca?`)) return;
    setMktBusy(true);
    try { setView(await api.marketTrade(mktFrom, mktTo, mktAmt)); setMktAmt(0); }
    catch (e: any) { setMktErr(e.message ?? "Falha na troca"); }
    finally { setMktBusy(false); }
  }

  async function doTradeFundo() {
    setFgErr("");
    if (fgFrom === fgTo) { setFgErr("Escolha recursos diferentes."); return; }
    if (fgAmt <= 0) { setFgErr("Informe uma quantidade."); return; }
    if (!view) return;
    const lFrom = RES_META.find((r) => r.key === fgFrom)?.label ?? fgFrom;
    const lTo = RES_META.find((r) => r.key === fgTo)?.label ?? fgTo;
    const recebe = Math.floor(fgAmt * (1 - view.galaxyFund.marketFee / 100));
    if (!IS_RUR && !window.confirm(`Trocar com o FUNDO da galáxia (taxa ${view.galaxyFund.marketFee}%):\n\nVocê DÁ ${fmt(fgAmt)} de ${lFrom}\nVocê RECEBE ${fmt(recebe)} de ${lTo}\n\nConfirmar a troca?`)) return;
    setFgBusy(true);
    try { setView(await api.marketFundTrade(fgFrom, fgTo, fgAmt)); setFgAmt(0); }
    catch (e: any) { setFgErr(e.message ?? "Falha na troca"); }
    finally { setFgBusy(false); }
  }

  async function doCancel(id: string, label?: string) {
    const what = label ? `"${label}"` : "este item";
    if (!window.confirm(`Cancelar ${what}? O reembolso é proporcional ao tempo que ainda falta (parte dos recursos é perdida).`)) return;
    setError("");
    try { setView(await api.cancelOrder(id)); } catch (e: any) { setError(e.message ?? "Falha ao cancelar"); }
  }

  async function doUpgrade(key: string) {
    setError("");
    setShipBusy(key);
    try {
      setView(await api.upgrade(key));
    } catch (e: any) {
      setError(e.message ?? "Falha");
    } finally {
      setShipBusy(null);
    }
  }

  async function doBuildUnit(name: string) {
    setError("");
    setShipBusy(name);
    try {
      setView(await api.buildUnit(name, Math.max(1, qty[name] || 1)));
      setQty((q) => ({ ...q, [name]: 0 })); // zera o campo após mandar produzir
    } catch (e: any) {
      setError(e.message ?? "Falha");
    } finally {
      setShipBusy(null);
    }
  }

  function go(it: MenuItem) {
    if (it.soon) return;
    if (it.key === "ferramentas") { window.open("/ferramentas", "_blank", "noopener"); return; }
    if (it.key === "forum") { window.open("https://forum.galacticwar.com.br", "_blank", "noopener"); return; }
    if (it.key === "whatsapp") { window.open(WHATSAPP_GROUP_URL, "_blank", "noopener"); setMenuOpen(false); return; }
    // Abrir a Galáxia pelo MENU sempre começa na galáxia do próprio jogador
    // (limpa a coord de um link anterior). Links de coordenada passam por fora daqui.
    if (it.key === "galaxia") setGalaxyGoto("");
    setSection(it.key as Section);
    window.scrollTo({top:0,behavior:"instant"});
    setMenuOpen(false); // fecha o menu retrátil ao escolher uma seção (celular)
  }

  if (!view) {
    if (loadError) return (
      <div className="app" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        <div style={{ color: "var(--danger)" }}>⚠️ Não foi possível carregar o universo.</div>
        <div className="roid-count">{loadError}</div>
        <div className="roid-count">O servidor pode estar reiniciando (deploy). Aguarde alguns segundos e recarregue.</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => { setLoadError(""); refresh(); }}>🔄 Tentar de novo</button>
          <button className="btn-danger" onClick={onLogout}>Sair</button>
        </div>
      </div>
    );
    return <div className="app">Carregando o universo...</div>;
  }

  // Início de round: tela obrigatória de escolha de raça (bloqueia o jogo).
  if (view.mustChooseRace) return <RaceChoiceScreen view={view} onChosen={refresh} onLogout={onLogout} />;

  const { planet, game } = view;
  const shipyard = view.tech.find(t=>t.key==="estaleirosOrbitais")?.level ?? 0;
  const producing = view.queue.some(q=>q.kind==="ship") && !view.sabotageEffects?.some(s=>s.kind==="prodfreeze");
  const thumbnail = <RotatingPlanet skin={planet.skin || "terra"}/>;

  // Menu dinâmico: injeta os itens de CARGO (só pra quem ocupa) logo depois de
  // "Votação". Assim quem é CG vê "👑 Comandante", o ME vê "💰 Economia", etc.
  const gf = view.galaxyFund;
  const cargoItems: MenuItem[] = [
    ...(gf.iAmCG ? [{ key: "cargoCG", label: "👑 Comandante" }] : []),
    ...(gf.iAmME ? [{ key: "cargoME", label: "💰 Ministro Economia" }] : []),
    ...(gf.iAmMD ? [{ key: "cargoMD", label: "🕊️ Ministro Diplomacia" }] : []),
    // Ministério da Guerra (aba única: força militar + ataques/defesas/produção/combates
    // por planeta). MG vê tudo; CG vê a Informação de Guerra. (juntado — pedido Lythorf)
    ...((gf.iAmMG || gf.iAmCG) ? [{ key: "cargoMG", label: "⚔️ Ministério da Guerra" }] : []),
    // Informação de Economia: recursos e roids de cada planeta (ME + CG).
    ...((gf.iAmME || gf.iAmCG) ? [{ key: "economia", label: "💰 Informação de Economia" }] : []),
  ];
  // Chats de aliança só pra quem está numa aliança. O endpoint /chat/unread só inclui
  // as salas "alianca"/"ataque" no byRoom quando o jogador é membro — usamos isso como sinal.
  const inAlliance = "alianca" in chatByRoom;
  const chatAllyItems: MenuItem[] = inAlliance
    ? [{ key: "chatAlianca", label: "🤝 Chat da Aliança" }, { key: "chatAtaque", label: "⚔️ Sala de Ataque" }]
    : [];
  const menuGroups: MenuItem[][] = MENU.map((group) => {
    // Esconde itens ainda não implementados ("soon") — pesavam o menu à toa,
    // principalmente no celular (foco do RUR).
    let g = group.filter((it) => !it.soon);
    if (g.some((it) => it.key === "votacao")) g = [...g, ...cargoItems];
    if (g.some((it) => it.key === "chatGalaxia")) g = [...g, ...chatAllyItems];
    return g;
  }).filter((g) => g.length > 0);

  // Atalhos da barra inferior no celular (os 4 mais usados + o Menu).
  const bottomNav: { key: Section; label: string }[] = [
    { key: "planeta", label: "Planeta" },
    { key: "galaxia", label: "Galáxia" },
    { key: "frotas", label: "Frotas" },
    { key: "tecnologia", label: "Tecnologia" },
  ];

  // Cada roid é pago no PRÓPRIO recurso (canon original): roid de Plutonium gasta
  // Plutonium, etc. planet.nextRoidCost[r] = custo (no recurso r) do próximo roid de r.
  const roidCost = (r: Resource) => planet.nextRoidCost[r];
  const canAffordRoid = (r: Resource) => planet.resources[r] >= roidCost(r);

  // Árvore de Tecnologia: Pesquisa + Construção JUNTAS, na ordem do canon, por
  // categoria (mesmo esquema da referência). Construção só libera depois da sua
  // pesquisa (reqsMet) — exceto a 1ª construção das trilhas que começam construindo.
  const available=(t:TechItem)=>t.canStart && !t.maxed && !view.queue.some(q=>q.kind==="tech" && (q.key===t.key || q.techKind===t.kind));
  const branches=CAT_ORDER.filter(cat=>view.tech.some(t=>t.category===cat));
  const groupIndex=menuGroups.findIndex(group=>group.some(item=>item.key===section));
  const chosenTech=view.tech.filter(t=>!branch || t.category===branch);
  function renderTechTree() {
    const cats = branches.filter(c=>!branch || c===branch);
    return cats.map((cat) => {
      const items = view!.tech.filter((t) => t.category === cat);
      const shown = items.filter(t=>techFilter==="all" || (techFilter==="ready" ? available(t) : !t.maxed));
      // Resumo da categoria (pro cabeçalho): quantos itens já no máximo, quantos
      // disponíveis pra agir agora, e se tem algo em andamento.
      const total = items.length;
      const done = items.filter((t) => t.maxed).length;
      const running = items.some((t) => view!.queue.some((q) => q.kind === "tech" && q.key === t.key));
      const canAct = items.some(available);
      // Default de abertura: aberta se tem algo rolando OU disponível; recolhida se
      // está tudo concluído. A escolha do jogador (se houver) sempre vence.
      const userChoice = techCollapsed[cat];
      const collapsed = userChoice ?? !(running || canAct);
      if(!shown.length) return null;
      return (
      <div className="panel tech-cat" key={cat}>
        <button className="tech-cat-head" onClick={() => toggleTechCat(cat,collapsed)}
          aria-expanded={!collapsed}>
          <span className="tech-cat-caret">{collapsed ? "▸" : "▾"}</span>
          <SymbolIcon name={"trees/"+(cat==="tec"?"deslocamento":cat==="espionagem"?"inteligencia":cat)}/>
          <span className="tech-cat-title">{CAT_LABELS[cat]}</span>
          <span className="tech-cat-sum">
            {running && <span className="tech-cat-run">● em andamento</span>}
            {canAct && !running && <span className="tech-cat-act">● disponível</span>}
            <span className="roid-count">{done}/{total} no máx</span>
          </span>
        </button>
        <progress aria-label={CAT_LABELS[cat]} max={total} value={done}/>
        {!collapsed && shown.map((t: TechItem) => {
          const isR = t.kind === "research";
          const inQueue = view!.queue.some((q) => q.kind === "tech" && q.key === t.key);
          const kindPending = view!.queue.some((q) => q.techKind === t.kind); // 1 pesquisa + 1 construção por vez
          const verb = isR ? "Pesquisar" : "Construir";
          const progress = isR ? "Pesquisando…" : "Construindo…";
          const badge: React.CSSProperties = {
            fontFamily: "ui-monospace, monospace", fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 6,
            color: isR ? "#7aa2ff" : "#ffb24d", background: isR ? "#7aa2ff1a" : "#ffb24d1a",
            border: `1px solid ${isR ? "#7aa2ff55" : "#ffb24d55"}`, whiteSpace: "nowrap",
          };
          return (
            <div className="roid-row tech-stage" key={t.key} data-stage={t.maxed?"complete":inQueue?"running":available(t)?"ready":"pending"}
              style={inQueue ? { background: "rgba(255,150,40,0.14)", borderLeft: "3px solid #ff9628", borderRadius: 6 } : undefined}>
              <div className="roid-label">
                {BUILDING_ART.has(t.key) && <img className="stage-img" src={`/art/buildings/${t.key}.webp`} alt="" loading="lazy"/>}
                <div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={badge}>{isR ? "Pesquisa" : "Construção"}</span>
                    <b style={inQueue ? { color: "#ff9628" } : undefined}>{t.name}</b>
                    {inQueue && <span className="roid-count" style={{ color: "#ff9628", fontWeight: 700 }}>● em andamento</span>}
                    {t.max > 1 && <span className="roid-count">nível {t.level}/{t.max}</span>}
                    {t.max === 1 && t.level >= 1 && <span style={{ color: "var(--carbonum)" }}>✓ feito</span>}
                  </div>
                  <div className="roid-count">{t.desc}</div>
                  {!t.reqsMet && t.requires.length > 0 && (
                    <div className="roid-count" style={{ color: "var(--danger)" }}>🔒 requer: {t.requires.map((r) => r.name).join(", ")}</div>
                  )}
                  {t.reqsMet && !t.maxed && !t.affordable && (
                    <div className="roid-count" style={{ color: "#e6a23c" }}>⚠️ liberado — faltam recursos</div>
                  )}
                  {t.cost && (
                    <div className="roid-count">{fmt(t.cost.metalium)} M · {fmt(t.cost.carbonum)} C · {t.ticks} ticks</div>
                  )}
                </div>
              </div>
              <div>
                {t.maxed ? <span className="roid-count">máx</span> : (
                  <button disabled={!t.canStart || shipBusy !== null || inQueue || kindPending}
                    title={kindPending && !inQueue ? `Já há ${isR ? "uma pesquisa" : "uma construção"} em andamento — cancele na fila pra trocar` : undefined}
                    onClick={() => doUpgrade(t.key)}>
                    {shipBusy === t.key ? "..." : inQueue ? progress : verb}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      );
    });
  }

  return (
    <CoordNavContext.Provider value={(c, focus3D) => { setGalaxyGoto(c + (focus3D ? "#3d#" : "#") + Date.now()); setSection("galaxia"); }}>
    <div className="layout gw-dash-orbital command-ui">
      {/* ===== Barra mobile: só aparece no celular — logo + ☰ + seção atual ===== */}
      <div className="mobile-bar">
        <button aria-expanded={menuOpen} className="mobile-bar-menu" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
          {menuOpen ? "✕" : "☰"}
        </button>
        <img src="/art/ui/orbital/icons/mark.svg" alt="GW" className="mobile-bar-logo" onClick={() => { setSection("planeta"); setMenuOpen(false); }} />
        <span className="mobile-bar-title">{TITLES[section]}</span>
      </div>
      {/* Fundo escuro ao abrir o menu no celular (toca fora pra fechar) */}
      {menuOpen && <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />}

      {/* ===== Barra lateral ===== */}
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <img src="/art/ui/orbital/icons/mark.svg" alt="" width="43" height="43" /> <strong>GALACTIC <b>WAR</b></strong>
        </div>

        <nav className="menu">
          {menuGroups.map((group, gi) => (
            <div key={gi}>
              <div className="command-group">{groupTitles[gi]}</div>
              {group.map((it) => {
                // Não-lidas por sala de chat (cada item tem seu próprio alerta amarelo).
                const CHAT_ROOM: Record<string, string> = { chat: "universo", chatGalaxia: "galaxia", chatAlianca: "alianca", chatAtaque: "ataque" };
                const chatN = CHAT_ROOM[it.key] ? (chatByRoom[CHAT_ROOM[it.key]] ?? 0) : 0;
                return (
                <button
                  key={it.key}
                  className={`menu-link ${section === it.key ? "active" : ""} ${it.soon ? "soon" : ""} ${it.key === "mensagens" && unreadMsgs > 0 ? "alert-msg" : ""} ${it.key === "noticias" && newsUnread > 0 ? "alert-news" : ""} ${chatN > 0 ? "alert-msg" : ""}`}
                  aria-current={section===it.key?"page":undefined}
                  disabled={it.soon}
                  title={it.soon ? "Em breve" : ""}
                  onClick={() => go(it)}
                >
                  <SymbolIcon name={symbols[it.key] ?? "government"} />
                  <span>{it.key==="planeta"?"Visão geral":labelText(it.label)}</span>
                  {it.key === "mensagens" && unreadMsgs > 0 ? ` (${unreadMsgs})` : ""}{it.key === "noticias" && newsUnread > 0 ? ` (${newsUnread})` : ""}{chatN > 0 ? ` (${chatN})` : ""}
                </button>
                );
              })}
            </div>
          ))}
          <div className="menu-sep" />
          <a className="menu-link" href={IS_RUR ? MAIN_URL : RUR_URL} target="_blank" rel="noopener noreferrer"
            style={{ color: "var(--accent)", fontWeight: 700, lineHeight: 1.25 }}>
            {IS_RUR ? "🌍 Jogo principal ↗" : "⚡ Jogar o RUR ↗"}
            <div style={{ fontSize: 11, fontWeight: 400, opacity: 0.75 }}>
              {IS_RUR ? "modo clássico · nova janela" : "round ultra-rápido · nova janela"}
            </div>
          </a>
          <a className="menu-link" href={CAMPANHA_URL} target="_blank" rel="noopener noreferrer"
            style={{ color: "var(--accent)", fontWeight: 700, lineHeight: 1.25 }}>
            🎯 Campanha Solo ↗
            <div style={{ fontSize: 11, fontWeight: 400, opacity: 0.75 }}>
              treinar sozinho · nova janela
            </div>
          </a>
          {view.admin && (
            <a className="menu-link" href="/admin" target="_blank" rel="noopener noreferrer" style={{ color: "#ffb020", fontWeight: 700 }}>
              🛠️ Admin (anúncios) ↗
            </a>
          )}
          <div className="menu-sep" />
          <button className="menu-link logout" onClick={() => { clearToken(); onLogout(); }}>
            Logout
          </button>
        </nav>
      </aside>

      {/* ===== Barra inferior (só celular): atalhos rápidos + Menu ===== */}
      <nav className="bottom-nav" aria-label="Atalhos">
        {bottomNav.map((b) => (
          <button
            key={b.key}
            className={`bn-item ${section === b.key ? "active" : ""}`}
            onClick={() => { setSection(b.key); setMenuOpen(false); }}
          >
            <SymbolIcon name={symbols[b.key]}/>
            <span className="bn-label">{b.label}</span>
          </button>
        ))}
        <button
          className={`bn-item ${menuOpen ? "active" : ""}`}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span className="bn-icon">{menuOpen ? "✕" : "☰"}</span>
          <span className="bn-label">Menu</span>
        </button>
      </nav>

      {/* ===== Conteúdo ===== */}
      <main className={`content sec-${section}`}>
        {game.roundEnded && (
          <div className="panel round-ended">
            🏆 <b>Round encerrado!</b>{ranking[0] && <> Campeão: <b>{ranking[0].username}</b> — {ranking[0].planet} (<CoordLink c={ranking[0].coords} />)</>}. As ações estão congeladas.{roundStatus ? <> Próximo round começa às <b>{(roundStatus as any).at}</b> (em <b>{roundStatus.time}</b>).</> : " Aguarde o próximo round."}
          </div>
        )}

        {/* Cabeçalho de status no topo, como no print da época */}
        <div className="command-top">
        <div className="status-header">
          <div className="sh-commander">
            {/* Emblema = a aparência (skin) de planeta escolhida em Associados,
                recortada em círculo. Fallback pro ícone 🪐 se não houver skin. */}
            {planet.skin
              ? <img className="sh-avatar" src={`/art/planets3d/thumbs/${planet.skin}.webp`} alt="" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", border: "1px solid var(--border)" }} />
              : <span className="sh-planet-icon">🪐</span>}
            <div>
              <div className="sh-name">
                {view.commanderTitle}
                {planet.protection?.active && (
                  <span className="prot-badge has-text" title={`Proteção de novato — ninguém pode te atacar (faltam ${planet.protection.ticksLeft} ticks)`}>
                    🛡️ {planet.protection.ticksLeft}t
                  </span>
                )}
              </div>
              <div className="sh-cargo">{planet.cargo ?? "Comandante"}</div>
            </div>
          </div>
          <details ref={statsPanel} className="command-details" key={section} onKeyDown={e=>{if(e.key==="Escape") e.currentTarget.open=false;}}><summary>Estatísticas</summary>
          <div className="sh-grid">
            <div className="sh-cell"><span>Planeta</span><b>{planet.name}</b></div>
            <div className="sh-cell"><span>Coordenadas</span><b><CoordLink c={planet.coords} /></b></div>
            <div className="sh-cell"><span>Raça</span><b>{view.race.name}</b></div>
            <div className="sh-cell"><span>Roids</span><b>{fmt(planet.roids.total)}</b></div>
            <div className="sh-cell"><span>Pontuação</span><b>{fmt(planet.score)}</b></div>
            <div className="sh-cell"><span>Ranking</span><b>#{planet.rank}</b></div>
            <div className="sh-cell"><span>Tick</span><b>#{game.tickNumber} / {game.roundTicks}{countdown ? ` · ${countdown}` : ""}</b></div>
            {roundStatus && <div className="sh-cell"><span>{roundStatus.label}</span><b>{roundStatus.time}</b></div>}
            <div className="sh-cell"><span>Online</span><b>{view.onlineCount}</b></div>
            <div className="sh-cell"><span>Moral <InfoHint title="Moral">
              A <b>moral</b> vai de <b>0 a 100</b> e começa cheia (100). Ela mexe na sua <b>produção de recursos</b>:
              moral 100 = produção normal; conforme cai, você produz menos (lá embaixo, moral 0, você produz só 70%).<br /><br />
              Você <b>perde</b> moral com o tempo (−1 a cada 5 ticks) e ao <b>atacar quem é bem mais fraco</b>.
              Você <b>recupera</b> roidando/atacando quem é forte, pesquisando, criando frota, sabotando.<br /><br />
              O número <b>entre parênteses ({planet.moralePct}%)</b> é quanto da sua produção a moral está rendendo agora.
            </InfoHint></span><b style={{ color: planet.morale >= 100 ? "#37e07a" : planet.morale >= 70 ? "var(--text)" : "#ff6b6b" }}>{planet.morale} <span style={{ fontWeight: 400, opacity: 0.7, fontSize: 12 }}>({planet.moralePct}%)</span></b></div>
          </div></details>
        </div>

        {/* Ações rápidas (como os botões do topo do print) */}
        <div className="action-tabs">
          {([
            ["mensagens", "Mensagens"],
            ["forumgalaxia", "Fórum"],
            ["noticias", "Notícias"],
          ] as [Section, string][]).map(([key, label]) => (
            <button key={key} className={`action-tab ${section === key ? "active" : ""} ${key === "mensagens" && unreadMsgs > 0 ? "alert-msg" : ""} ${key === "noticias" && newsUnread > 0 ? "alert-news" : ""}`} onClick={() => setSection(key)}>
              <SymbolIcon name={symbols[key]}/>{label}{key === "mensagens" && unreadMsgs > 0 ? ` (${unreadMsgs})` : ""}{key === "noticias" && newsUnread > 0 ? ` (${newsUnread})` : ""}
            </button>
          ))}
          {/* Radar: acende quando ALGUÉM da sua galáxia está sob ataque */}
          <button aria-label="Radar do sistema"
            className={`action-tab ${alerts.galaxyUnderAttack ? "alert-atk" : ""}`}
            title={alerts.galaxyUnderAttack ? "Alerta: planeta(s) do sistema sob ataque!" : "Radar do sistema em paz"}
            onClick={() => setSection("trafego")}
          ><SymbolIcon name="traffic"/>Radar</button>
          {/* Defesa (verde se reforço chegando) e Ataque (vermelho se sob ataque).
              blur() remove o realce de foco do botão após clicar. */}
          <button
            className={`action-tab ${alerts.incomingDefense ? "alert-def" : ""}`}
            onClick={(e) => { e.currentTarget.blur(); setSection("trafego"); }}
          >
            <SymbolIcon name="shield"/>Defesa
          </button>
          <button
            className={`action-tab ${alerts.underAttack ? "alert-atk" : ""}`}
            onClick={(e) => { e.currentTarget.blur(); setSection("trafego"); }}
          >
            <SymbolIcon name="combat"/>Ataque
          </button>
        </div>

        </div>
        {/* Barra de recursos sempre visível (como nos prints) — com o TICK junto */}
        <div className="resource-bar">
          <div className="resbar-item resbar-tick" title={`Tick ${game.tickNumber} de ${game.roundTicks}${countdown ? ` · próximo em ${countdown}` : ""}`}>
            <SymbolIcon name="mission"/><span className="resbar-label">Tick</span>
            <span className="resbar-value">#{game.tickNumber}</span>
            {countdown && <span className="resbar-prod">{countdown}</span>}
          </div>
          {RES_META.map(({ key, label }) => (
            <div className={`resbar-item res-${key}`} key={key}>
              <SymbolIcon name={`resources/${key}`}/>
              <span className="resbar-label">{label}</span>
              <span className="resbar-value">{fmt(planet.resources[key])}</span>
              <span className="resbar-prod">+{fmt(planet.productionPerTick[key])}/t</span>
            </div>
          ))}
        </div>

        {section!=="planeta" && <header className="page-command">
          <SymbolIcon name={symbols[section] ?? "government"}/>
          <div>
            <small>{groupTitles[groupIndex] ?? "Governo"}</small>
            <h1 className="section-title">{TITLES[section]}</h1>
          </div>
          <select aria-label="Ir para outra página" value="" onChange={event=>{
            const target=menuGroups.flat().find(item=>item.key===event.target.value);
            if(target)go(target);
          }}>
            <option disabled value="">Ir para…</option>
            {menuGroups.map((items,i)=><optgroup label={groupTitles[i]} key={i}>
              {items.map(item=><option key={item.key} value={item.key} disabled={item.key===section}>{labelText(item.label)}</option>)}
            </optgroup>)}
          </select>
        </header>}

        {section === "planeta" && (
          <>
            {view.sabotageEffects && view.sabotageEffects.length > 0 && (
              <div className="panel" style={{ borderColor: "var(--danger)", background: "rgba(255,80,80,0.06)" }}>
                <h2 style={{ color: "var(--danger)" }}>💥 Sabotagens em vigor</h2>
                <div className="roid-count" style={{ marginBottom: 6 }}>Efeitos de sabotagem ativos no seu planeta — somem quando o tempo acabar.</div>
                {view.sabotageEffects.map((s, i) => (
                  <div className="roid-row" key={i} style={{ alignItems: "center" }}>
                    <div><b style={{ color: "#ffd9d9" }}>{s.label}</b></div>
                    <div className="roid-count">faltam <b style={{ color: "var(--danger)" }}>{s.ticksRemaining}t</b></div>
                  </div>
                ))}
              </div>
            )}
            <section className="command-world" aria-label="Visão geral do planeta">
              <div className="command-globe" aria-hidden="true">
                <MapGuard key={planet.skin} fallback={thumbnail}>
                  <Suspense fallback={thumbnail}>
                    <CommandPlanet skin={planet.skin || "terra"} shipyard={shipyard>0} producing={producing} units={view.units}/>
                  </Suspense>
                </MapGuard>
              </div>
              <div className="command-info">
                <div className="command-location"><SymbolIcon name="galaxy"/> Setor {planet.coords.split(":")[0]} · Paralelo {planet.coords.split(":")[1]} · Slot {planet.coords.split(":")[2]}</div>
                <h1>{planet.name}</h1>
                <div className="command-race">{view.race.name} <span> / </span> {planet.coords}</div>
                <dl>
                  <div><dt>Pontuação</dt><dd>{fmt(planet.score)}</dd></div>
                  <div><dt>Ranking</dt><dd>#{planet.rank}</dd></div>
                  <div><dt>Roids</dt><dd>{fmt(planet.roids.total)}</dd></div>
                  <div><dt>Moral</dt><dd>{planet.morale}%</dd></div>
                </dl>
                <div className="command-buttons">
                  <button onClick={()=>{setGalaxyGoto(planet.coords+"#3d#"+Date.now());setSection("galaxia");}}><SymbolIcon name="planet"/>Ver órbita 3D</button>
                  <button onClick={()=>{setGalaxyGoto("");setSection("galaxia");}}><SymbolIcon name="galaxy"/>Galáxia</button>
                  <button onClick={()=>setSection("recursos")}><SymbolIcon name="trees/mineracao"/>Recursos</button>
                </div>
              </div>
            </section>
            <OrbitSummary view={view} radar={radar} shipyard={shipyard} producing={producing}
              go={setSection} openOrbit={coord=>{setGalaxyGoto(coord+"#3d#"+Date.now());setSection("galaxia");}}/>
            <div className="command-heading">
              <h2>Operações</h2>
              <button onClick={()=>setSection("trafego")} className={alerts.underAttack || alerts.galaxyUnderAttack ? "threat":""}>
                <SymbolIcon name="traffic"/>{alerts.underAttack?"Ataque ao planeta":alerts.galaxyUnderAttack?"Ataque no sistema":alerts.incomingDefense?"Reforços a caminho":"Ver tráfego"}
              </button>
            </div>
            <div className="command-queues">
              <button onClick={()=>setSection("frotas")}>
                <strong><SymbolIcon name="fleet"/> Frotas <span>↗</span></strong>
                <div>Frotas criadas <b>{planet.fleetSlots} / 5</b></div>
              </button>
              {(["tech","ship"] as const).map(kind=>{
                const items=view.queue.filter(q=>q.kind===kind);
                const key=kind==="tech"?"tecnologia":"naves";
                return <button key={key} onClick={()=>setSection(key)}>
                  <strong><SymbolIcon name={symbols[key]}/>{kind==="tech"?"Tecnologia":"Estaleiro"}<span>↗</span></strong>
                  {!items.length && <div>{kind==="tech"?"Iniciar pesquisa":"Construir naves"}</div>}
                  {items.slice(0,3).map(q=><div key={q.id}>
                    <span>{q.kind==="ship"?`${q.quantity} × ${q.shipClass ?? q.label}`:q.label}</span>
                    <b>{q.ticksRemaining} {q.ticksRemaining===1?"tick":"ticks"}</b>
                  </div>)}
                  {items.length>3 && <div>+{items.length-3} na fila</div>}
                </button>;
              })}
            </div>
            {showIntro ? (
              <details className="panel intro-guide"><summary><SymbolIcon name="mission"/>Primeiros passos <span>Como jogar</span></summary>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <h2 style={{ margin: 0 }}>Guia do comandante</h2>
                  <button className="link" onClick={() => { localStorage.setItem("gw_intro_hidden", "1"); setShowIntro(false); }}>ocultar</button>
                </div>
                <ol className="intro-steps">
                  <li><b>Minere roids</b> em <b>Recursos</b> (botão "⛏️ minerar …") — você paga pra abrir cada roid. Mais roids = mais recursos por tick.</li>
                  <li><b>Pesquise</b> (🔬) pra desbloquear e depois <b>construa</b> (🛠️). Em <b>Naves, Inteligência e Sabotagem</b> a cadeia é: pesquisa → construção → libera a próxima.</li>
                  <li>Construa <b>naves</b> (em Naves) e monte uma <b>frota</b> em <b>Frotas</b>, com as coordenadas do alvo.</li>
                  <li>Você pode <b>atacar</b> por até 3 ticks ou <b>defender</b> por até 6: no <b>seu sistema</b> só dá pra <b>defender</b> (aliados); em <b>outros sistemas</b> dá pra <b>atacar e defender</b>. Cada nave <b>roider</b> (⛏️) rouba <b>Qarm roids por tick</b> (ex.: Netuno 2/tick); o total por tick é limitado pelo <b>roidcap</b> (fórmula clássica): <b>cap% = 15% × √(pontuação do alvo ÷ pontuação da sua frota de combate)</b>. Ou seja: atacar com frota de valor <b>igual ou menor</b> que o alvo pega o <b>máximo (15%)</b>; quanto <b>mais você esmaga</b> (frota muito maior que o alvo), <b>menos</b> rouba — cai suave até o piso de <b>2%</b>. A <b>pontuação do alvo</b> é a dele <b>inteira</b> (roids, estoque, pesquisa, naves) + as <b>defesas aliadas</b>. Frota <b>só de roiders</b> (sem naves de combate) pega sempre os <b>15%</b>.</li>
                  <li><b>Inteligência</b>: treine agentes <b>P/M/T/D</b> pra espionar (gasta 1 por missão). Pra se defender, treine <b>Contra-Espionagem (CE)</b>: a disputa é <b>AE do atacante vs seu CE</b> — quanto mais CE acima do AE dele, menor a chance de ele passar (com o dobro de CE você bloqueia a grande maioria; nunca é 100%). Sabotagem tem <b>cooldown de 5 ticks</b> entre tentativas.</li>
                  <li><b>Sabotagem</b> prejudica o alvo (atrasa produção, rouba recurso/tecnologia…) — também é barrada pelo CE de quem você ataca.</li>
                  <li>Você tem <b>proteção de novato por 72 ticks</b> — ninguém te ataca. Cresça à vontade.</li>
                </ol>
                <div className="roid-count">💡 A raça dos inimigos é segredo — descubra com um <b>Agente Padrão</b> (Inteligência). Tudo detalhado na <b>Árvore Tecnológica</b> (Ferramentas).</div>
              </details>
            ) : (
              <button className="link" style={{ marginBottom: 12 }} onClick={() => { localStorage.removeItem("gw_intro_hidden"); setShowIntro(true); }}>Mostrar guia</button>
            )}
            <div className="panel race-banner">
              {view.race.img && (
                <ArtImg src={view.race.img} alt={view.race.name} className="race-portrait" placeholder="🛸" onZoom={(s, a) => setZoom({ src: s, alt: a })} />
              )}
              <div>
                <h2 style={{ marginBottom: 4 }}>Raça: {view.race.name}</h2>
                <div className="sub" style={{ marginBottom: 8 }}>{view.race.tagline}</div>
                <div className="race-lore">{view.race.lore}</div>
              </div>
            </div>

            <div className="panel">
              <h2>Ranking — comandantes do universo ({ranking.length})</h2>
              <table>
                <thead>
                  <tr><th className="rank-num">#</th><th>Comandante</th><th>Planeta</th><th>Coord.</th><th title="🔵 mesmo sistema · 🟢 aliado">Relações</th><th>Pontuação</th><th>Roids</th></tr>
                </thead>
                <tbody>
                  {ranking.map((r, i) => (
                    <tr key={i} className={r.you ? "rank-me" : undefined}>
                      <td className="rank-num">{r.you && "⭐ "}{i + 1}</td>
                      <td><b>{r.username}</b>{r.you && <span className="roid-count" style={{ color: "var(--accent)" }}> (você)</span>}</td>
                      <td>{r.planet}</td>
                      <td>
                        <button className="coord-link" title={`Ver o planeta ${r.coords}`}
                          onClick={() => { setGalaxyGoto(r.coords + "#" + Date.now()); setSection("galaxia"); }}>
                          {r.coords}
                        </button>
                      </td>
                      <td>{r.you ? <span className="roid-count">–</span> : <Relacoes sameGalaxy={r.sameGalaxy} ally={r.ally} iAttack={r.iAttack} attacksMe={r.attacksMe} attacksMyGalaxy={r.attacksMyGalaxy} attacksAlly={r.attacksAlly} />}</td>
                      <td><b>{(r.score ?? 0).toLocaleString("pt-BR")}</b></td>
                      <td>{r.roids}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {section === "recursos" && (
          <>
          <div className="panel">
            <h2>Mineração · {fmt(planet.roids.total)} roids</h2>
            <div className="cost">
              Inicie a mineração de roids — cada roid é pago <b>no próprio recurso</b> (roid de Plutonium gasta Plutonium). Digite a <b>quantidade</b> pra iniciar vários de uma vez (o jogo soma o custo progressivo). O custo sobe <b>+1.000</b> a cada roid daquele recurso. Cada roid produz <b>250</b>/tick. Teto: <b>{fmt(30000000)}</b> por recurso (o que passar é perdido).
            </div>
            <div className="mine-grid">
            {RES_META.map(({ key, label }) => (
              <div className="roid-row" key={key}>
                <div className="roid-label">
                  <span className={`dot ${key}`} />
                  <div>
                    <div>{label}</div>
                    <div className="roid-count">{planet.roids[key]} roids · +{fmt(planet.productionPerTick[key])}/tick</div>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="roid-count" style={!canAffordRoid(key) ? { color: "var(--danger)" } : undefined}>próximo: {fmt(roidCost(key))} {label}{(roidQty[key] || 0) > 1 ? ` · ${roidQty[key]}x = ${fmt(roidTotalCost(key, roidQty[key]))}` : ""}{!canAffordRoid(key) && ` ⚠️ falta ${label}`}</div>
                  <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", alignItems: "center" }}>
                    <input aria-label={"Quantidade de roids de "+label} type="number" min={1} placeholder="1" value={roidQty[key] || ""}
                      onChange={(e) => setRoidQty((q) => ({ ...q, [key]: e.target.value === "" ? 0 : Math.max(1, Math.floor(Number(e.target.value))) }))}
                      style={{ width: 64, margin: 0, padding: "4px 6px", textAlign: "center" }} />
                    <button disabled={!canAffordRoid(key) || busy !== null} onClick={() => build(key, Math.max(1, roidQty[key] || 1))}
                      style={{ minWidth: 150, whiteSpace: "nowrap" }}>
                      {busy === key ? "..." : `⛏️ minerar ${(roidQty[key] || 0) > 1 ? roidQty[key] + "x" : label}`}
                    </button>
                  </div>
                </div>
              </div>
            ))}
            </div>
            {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
          </div>

          <div className="panel">
            <h2>Fundo da Galáxia</h2>
            <div className="cost" style={{ marginBottom: 10 }}>
              O <b>imposto</b> da galáxia ({view.galaxyFund.taxRate}% da produção) e as trocas abastecem este fundo — o <b>Ministro da Economia</b> doa recursos aos planetas e define a taxa do mercado.
            </div>
            <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
              <div><span className="dot metalium" /> Metalium: <b>{fmt(view.galaxyFund.metalium)}</b></div>
              <div><span className="dot carbonum" /> Carbonum: <b>{fmt(view.galaxyFund.carbonum)}</b></div>
              <div><span className="dot plutonium" /> Plutonium: <b>{fmt(view.galaxyFund.plutonium)}</b></div>
            </div>

            <div style={{ borderTop: "1px solid var(--border)", margin: "12px 0 10px" }} />
            <div className="cost" style={{ marginBottom: 8 }}>
              Trocar <b>com o fundo</b>: o que você dá entra no fundo, o que recebe sai dele. Taxa <b>{view.galaxyFund.marketFee}%</b> (do ME) fica de lucro pro fundo. {view.galaxyFund.marketLocked && <b style={{ color: "#ff6b6b" }}>🔒 trancado pelo ME</b>}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <select value={fgFrom} onChange={(e) => { const v = e.target.value as Resource; setFgFrom(v); if (fgTo === v) setFgTo(RES_META.find((r) => r.key !== v)!.key); }}
                style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
                {RES_META.map((r) => <option key={r.key} value={r.key}>{r.label} (tem {fmt(planet.resources[r.key])})</option>)}
              </select>
              <span>→</span>
              <select value={fgTo} onChange={(e) => setFgTo(e.target.value as Resource)}
                style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
                {RES_META.filter((r) => r.key !== fgFrom).map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
              <input type="number" min={1} value={fgAmt || ""} placeholder="quantidade"
                onChange={(e) => setFgAmt(Math.max(0, Math.floor(Number(e.target.value))))}
                style={{ width: 140, margin: 0, padding: "6px 10px" }} />
              <button disabled={fgBusy || fgAmt <= 0 || fgFrom === fgTo || view.galaxyFund.marketLocked} onClick={doTradeFundo}>{fgBusy ? "..." : view.galaxyFund.marketLocked ? "🔒 trancado" : "🏦 trocar"}</button>
            </div>
            <div className="roid-count" style={{ marginTop: 8 }}>
              Você recebe: <b style={{ color: "var(--text)" }}>{fmt(Math.floor(fgAmt * (1 - view.galaxyFund.marketFee / 100)))}</b> de {RES_META.find((r) => r.key === fgTo)?.label} · fundo tem <b>{fmt(view.galaxyFund[fgTo])}</b>
            </div>
            {fgErr && <div className="error" style={{ marginTop: 10 }}>{fgErr}</div>}

            {/* Doar PRA o fundo — qualquer planeta da galáxia pode contribuir. */}
            <div style={{ borderTop: "1px solid var(--border)", margin: "12px 0 10px" }} />
            <div className="cost" style={{ marginBottom: 8 }}>
              🤝 <b>Doar recursos PRA o fundo</b> (o ME distribui depois aos planetas):
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <input type="number" min={0} placeholder="M" value={contrib.metalium || ""} onChange={(e) => setContrib({ ...contrib, metalium: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 100, margin: 0, padding: "6px 8px" }} />
              <input type="number" min={0} placeholder="C" value={contrib.carbonum || ""} onChange={(e) => setContrib({ ...contrib, carbonum: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 100, margin: 0, padding: "6px 8px" }} />
              <input type="number" min={0} placeholder="P" value={contrib.plutonium || ""} onChange={(e) => setContrib({ ...contrib, plutonium: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} style={{ width: 100, margin: 0, padding: "6px 8px" }} />
              <button disabled={contrib.metalium + contrib.carbonum + contrib.plutonium <= 0} onClick={async () => {
                setContribErr("");
                try { await api.govContribute(contrib.metalium, contrib.carbonum, contrib.plutonium); setContrib({ metalium: 0, carbonum: 0, plutonium: 0 }); await refresh(); }
                catch (e: any) { setContribErr(e.message ?? "Falha ao doar ao fundo"); }
              }}>🤝 doar ao fundo</button>
            </div>
            {contribErr && <div className="error" style={{ marginTop: 10 }}>{contribErr}</div>}
          </div>

          {/* Doação do fundo (ME) migrou pro item de menu 💰 Ministro Economia. */}

          {/* Livro caixa do fundo — transparência pra galáxia (quem doou o quê). */}
          {(meGov?.donations?.length ?? 0) > 0 && (
            <div className="panel">
              <h2>📒 Livro caixa do fundo</h2>
              <div className="cost" style={{ marginBottom: 6 }}>Últimas doações do fundo da galáxia (quem deu, pra quem).</div>
              <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 6 }}>
                <table style={{ width: "100%", fontSize: 12 }}>
                  <thead><tr><th>Tick</th><th>De</th><th>Para</th><th>M / C / P</th></tr></thead>
                  <tbody>
                    {meGov!.donations!.map((d, i) => (
                      <tr key={i}>
                        <td className="roid-count">#{d.tick}</td>
                        <td>{d.from}</td>
                        <td><b>{d.to}</b></td>
                        <td className="roid-count">{fmt(d.metalium)} / {fmt(d.carbonum)} / {fmt(d.plutonium)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="panel">
            <h2>🕳️ Mercado Negro</h2>
            <div className="cost" style={{ marginBottom: 10 }}>
              Troca com taxa <b>fixa de 25%</b>, <b>sempre disponível</b> (não passa pelo fundo — o recurso trocado é consumido).
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <select value={mktFrom} onChange={(e) => { const v = e.target.value as Resource; setMktFrom(v); if (mktTo === v) setMktTo(RES_META.find((r) => r.key !== v)!.key); }}
                style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
                {RES_META.map((r) => <option key={r.key} value={r.key}>{r.label} (tem {fmt(planet.resources[r.key])})</option>)}
              </select>
              <span>→</span>
              <select value={mktTo} onChange={(e) => setMktTo(e.target.value as Resource)}
                style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 8px" }}>
                {RES_META.filter((r) => r.key !== mktFrom).map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
              <input type="number" min={1} value={mktAmt || ""} placeholder="quantidade"
                onChange={(e) => setMktAmt(Math.max(0, Math.floor(Number(e.target.value))))}
                style={{ width: 140, margin: 0, padding: "6px 10px" }} />
              <button disabled={mktBusy || mktAmt <= 0 || mktFrom === mktTo} onClick={doTradeMN}>{mktBusy ? "..." : "🕳️ trocar"}</button>
            </div>
            <div className="roid-count" style={{ marginTop: 8 }}>
              Você recebe: <b style={{ color: "var(--text)" }}>{fmt(Math.floor(mktAmt * 0.75))}</b> de {RES_META.find((r) => r.key === mktTo)?.label}
            </div>
            {mktErr && <div className="error" style={{ marginTop: 10 }}>{mktErr}</div>}
          </div>
          </>
        )}

        {section === "tecnologia" && (
          <>
            {view.queue.some((q) => q.kind === "tech") && (
              <div className="panel">
                <h2>Em andamento</h2>
                {view.queue.filter((q) => q.kind === "tech").map((q) => {
                  const t = queueTag(q);
                  // Descobre a ÁRVORE (categoria) do item pela chave — só pelo nome às
                  // vezes não dá pra saber a qual trilha pertence (pedido do jogador).
                  const cat = view.tech.find((x) => x.key === q.key)?.category;
                  const arvore = cat ? CAT_LABELS[cat] ?? cat : null;
                  return (
                  <div className="roid-row" key={q.id}>
                    <div>
                      {t.icon} <span className="roid-count" style={{ color: t.color }}>{t.tag}:</span> {q.label}
                      {arvore && <span className="roid-count" style={{ marginLeft: 6, padding: "1px 7px", borderRadius: 10, background: "rgba(37,211,255,0.14)", color: "var(--accent)", fontSize: 11, fontWeight: 700 }}>🌳 {arvore}</span>}
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className="roid-count">{q.ticksRemaining} tick(s)</span>
                      <button onClick={() => doCancel(q.id, q.label)} title="Cancelar — reembolso proporcional ao tempo que falta" style={{ padding: "2px 8px", fontSize: 11 }}>cancelar</button>
                    </div>
                  </div>
                ); })}
              </div>
            )}
            <div className="cost" style={{ marginBottom: 12 }}>
              Você pode manter uma pesquisa e uma construção em andamento ao mesmo tempo.
              <br />Minas: <span>+{fmt(view.planet.miningBonus.metalium)} M</span> · <span>+{fmt(view.planet.miningBonus.carbonum)} C</span> · <span>+{fmt(view.planet.miningBonus.plutonium)} P</span> por tick · viagem: <span>−{view.planet.travelReduction} tick(s)</span>.
            </div>
            <div className="research-branches" role="group" aria-label="Áreas de tecnologia">
              {["",...branches].map(cat=>{
                const entries=view.tech.filter(t=>!cat || t.category===cat);
                const done=entries.filter(t=>t.maxed).length;
                return <button key={cat} aria-pressed={branch===cat} onClick={()=>{
                  setBranch(cat);
                  if(cat) setTechCollapsed(prev=>({...prev,[cat]:false}));
                }}>
                  <b>{CAT_LABELS[cat] ?? "Visão geral"}</b>
                  <span>Progresso · {done}/{entries.length}</span>
                  <progress max={entries.length || 1} value={done}/>
                  <span>Disponíveis · {entries.filter(available).length}</span>
                </button>;
              })}
            </div>
            <div className="ops-head tech-tools">
              <div className="ops-switch">
                {["all","pending","ready"].map((value,i)=><button key={value} aria-pressed={techFilter===value}
                  onClick={()=>{setTechFilter(value);if(value!=="all") setTechCat(false);}}>
                  {["Todas","Pendentes","Disponíveis"][i]}
                </button>)}
              </div>
              <button className="link" onClick={() => setTechCat(true)}>▸ recolher tudo</button>
              <button className="link" onClick={() => setTechCat(false)}>▾ expandir tudo</button>
            </div>
            {techFilter==="ready" && !chosenTech.some(available) && <p>Nenhuma tecnologia pode ser iniciada agora.</p>}
            {techFilter==="pending" && chosenTech.every(t=>t.maxed) && <p>Todas as tecnologias estão no nível máximo.</p>}
            {renderTechTree()}
            {error && <div className="error">{error}</div>}
          </>
        )}

        {section === "naves" && (() => {
          // Linha de produção paralisada por sabotagem (Blackout/Vírus Industrial):
          // as naves na fila só retomam quando o congelamento acabar, e as novas que
          // o jogador mandar construir também só começam depois. Mostramos isso aqui.
          const classes = [...new Map(view.units.map(u => [u.classe, u.classeLabel])).entries()]
            .sort(([a], [b]) => (CLASS_ORDER[a] ?? 9) - (CLASS_ORDER[b] ?? 9));
          const models = view.units.filter(u => (!shipClasses.length || shipClasses.includes(u.classe)))
            .sort((a,b) => a.name.localeCompare(b.name,"pt-BR"));
          const visibleUnits=models.filter(u=>(!shipModel || u.name === shipModel) &&
            (shipFilter==="all" || (shipFilter==="open" && u.unlocked) || (shipFilter==="owned" && u.total>0) ||
             (shipFilter==="locked" && !u.unlocked && !u.captured) || (shipFilter==="captured" && u.captured)));
          const freeze = view.sabotageEffects?.find((s) => s.kind === "prodfreeze");
          return (
          <>
            {freeze && (
              <div className="panel" style={{ borderColor: "var(--danger)", background: "rgba(255,80,80,0.08)" }}>
                <h2 style={{ color: "var(--danger)", margin: 0 }}>🏭🚫 Produção de naves sabotada</h2>
                <div className="roid-count" style={{ marginTop: 6 }}>
                  Sua linha de produção de naves está <b style={{ color: "#ffd9d9" }}>paralisada</b> por sabotagem (Blackout/Vírus Industrial).
                  As naves na fila ficam <b>bloqueadas</b> e qualquer nave que você mandar construir agora <b>só começa</b> quando o congelamento acabar.
                  <br />Volta a produzir em <b style={{ color: "var(--danger)" }}>{freeze.ticksRemaining}t</b>.
                </div>
              </div>
            )}
            {/* Fila de produção no TOPO (pedido do lythorf). */}
            {view.queue.some((q) => q.kind === "ship") && (
              <div className="panel" style={{ borderColor: freeze ? "var(--danger)" : "var(--accent)" }}>
                <h2>Em produção {freeze && <span style={{ color: "var(--danger)", fontSize: 13 }}>⏸️ sabotado</span>}</h2>
                <ShipTimeline items={view.queue} />
                {view.queue.filter((q) => q.kind === "ship").map((q) => (
                  <div className="roid-row" key={q.id} style={{ alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      {q.shipClass && <ShipIcon name={q.shipClass} size={36} />}
                      <div>
                        <b style={{ color: "#eafcff" }}>{q.quantity}x {q.shipClass ?? q.label}</b>
                        {freeze ? (
                          <div className="roid-count" style={{ color: "var(--danger)" }}>⏸️ sabotado — retoma em <b>{freeze.ticksRemaining}t</b>, conclui em <b>{q.ticksRemaining}t</b></div>
                        ) : (
                          <div className="roid-count">faltam <b style={{ color: "var(--accent)" }}>{q.ticksRemaining}t</b></div>
                        )}
                      </div>
                    </div>
                    <button className="btn-danger" onClick={() => doCancel(q.id, q.label)} title="Cancelar — reembolso proporcional ao tempo que falta" style={{ padding: "2px 10px", fontSize: 11 }}>cancelar</button>
                  </div>
                ))}
              </div>
            )}
            <div className="panel dock-panel">
              <div className="ops-head">
                <h2>Hangar · {view.race.name}</h2>
                <div className="ops-switch" aria-label="Visualização">
                  <button aria-pressed={!compact} onClick={()=>setCompact(false)}>Galeria</button>
                  <button aria-pressed={compact} onClick={()=>setCompact(true)}>Tabela</button>
                </div>
              </div>
              <ShipComparison units={view.units} onZoom={(src,alt)=>setZoom({src,alt})}/>
              <div className="dock-tools">
                <select aria-label="Modelo de nave" value={shipModel} onChange={e=>setShipModel(e.target.value)}>
                  <option value="">Todos os modelos</option>
                  {models.map(u => <option key={u.name} value={u.name}>{u.name}</option>)}
                </select>
                <select aria-label="Filtrar naves" value={shipFilter} onChange={e=>setShipFilter(e.target.value)}>
                  <option value="all">Todas as naves</option>
                  <option value="open">Desbloqueadas</option>
                  <option value="owned">Em serviço</option>
                  <option value="locked">Bloqueadas</option>
                  <option value="captured">Capturadas</option>
                </select>
                <div className="dock-classes" role="group" aria-label="Classes de nave">
                  {classes.map(([code,label]) => (
                    <label key={code}>
                      <input type="checkbox" checked={shipClasses.includes(code)} onChange={e=>{
                        const next = e.target.checked ? [...shipClasses,code] : shipClasses.filter(c=>c!==code);
                        setShipClasses(next);
                        if (next.length && !view.units.some(u=>u.name===shipModel && next.includes(u.classe))) setShipModel("");
                      }}/>
                      {label}
                    </label>
                  ))}
                </div>
                <span aria-live="polite">{visibleUnits.length} de {view.units.length} modelos</span>
                {(shipClasses.length > 0 || shipModel || shipFilter !== "all") &&
                  <button type="button" className="link" onClick={()=>{setShipClasses([]);setShipModel("");setShipFilter("all");}}>Limpar filtros</button>}
              </div>
              {!visibleUnits.length && <p>Nenhum modelo encontrado.</p>}
              <div className="dock-scroll">
              <table className={compact?"dock-list":"dock-gallery"}>
                <thead>
                  <tr>
                    <th>Nave</th><th>Classe</th><th>Alvos</th><th>⚔️ Tiros</th><th>🛡️ Fusel</th><th>Ini</th><th title="custo e tempo de produção de 1 nave">Custo (M/C/P) · ⏱️</th><th title="total que você tem: base + todas as frotas">Total</th><th>Construir</th>
                  </tr>
                </thead>
                <tbody>
                  {groupUnitsByRace(visibleUnits, view.race.table).map((grp) => (
                    <Fragment key={grp.race}>
                      {grp.showHeader && (
                        <tr className="ship-race-head">
                          <td colSpan={9}>
                            {grp.captured ? "🛸 " : "⚙️ "}{grp.race}{grp.captured ? " (capturadas)" : ""}
                          </td>
                        </tr>
                      )}
                      {grp.units.map((u) => (
                    <tr key={u.name} className={u.unlocked || u.captured ? "" : "dock-locked"}>
                      <td>
                        <div className="ship-cell" data-class={u.classe}>
                          <ArtImg src={u.img} alt={u.name} className="ship-thumb" placeholder="◇" onZoom={(s, a) => setZoom({ src: s, alt: a })} />
                          <span><b>{u.name}</b>{shipModels.has(u.name) && <small className="dock-model">3D</small>}{u.roider && <span style={{ color: "var(--carbonum)" }}> ⛏️</span>}</span>
                        </div>
                      </td>
                      <td>{u.classeLabel}</td>
                      <td className="roid-count">{u.roider ? `rouba ${u.stats.qarm} roid${u.stats.qarm > 1 ? "s" : ""}/tick` : u.alvos.join(", ") || "—"}</td>
                      <td>{u.roider ? <span className="roid-count" title="roiders não atiram — roubam roids">⛏️ {u.stats.qarm}/tick</span> : `${u.stats.qarm}×${u.stats.pfog}${u.tipo === "PEM" ? " PEM" : ""}`}</td>
                      <td>{u.stats.fusel}</td>
                      <td>{u.stats.ini}</td>
                      <td className="roid-count">{fmt(u.cost.metalium)}/{fmt(u.cost.carbonum)}/{fmt(u.cost.plutonium)} · <b style={{ color: "var(--accent)" }}>{u.ticks}t</b></td>
                      <td title={u.total !== u.count ? `${fmt(u.count)} na base · ${fmt(u.total - u.count)} em frotas` : "tudo na base"}>{fmt(u.total)}</td>
                      <td>
                        {u.unlocked ? (
                          <div>
                            <div style={{ display: "flex", gap: 6 }}>
                              <input
                                aria-label={`Quantidade de ${u.name}`} type="number" min={1} placeholder="1" value={qty[u.name] || ""}
                                onChange={(e) => setQty({ ...qty, [u.name]: e.target.value === "" ? 0 : Math.max(1, Math.floor(Number(e.target.value))) })}
                                style={{ width: 80, margin: 0, padding: "4px 6px" }}
                              />
                              <button aria-label={`Construir ${u.name}`} disabled={shipBusy !== null} onClick={() => doBuildUnit(u.name)}>
                                {shipBusy === u.name ? "..." : "Construir"}
                              </button>
                            </div>
                            {(() => {
                              const n = qty[u.name] || 0;
                              if (n < 1) return null;
                              const tm = u.cost.metalium * n, tc = u.cost.carbonum * n, tp = u.cost.plutonium * n;
                              // Dá pra pagar? (compara com os recursos em estoque)
                              const ok = view.planet.resources.metalium >= tm && view.planet.resources.carbonum >= tc && view.planet.resources.plutonium >= tp;
                              return (
                                <div className="roid-count" style={{ marginTop: 3, fontSize: 11, color: ok ? undefined : "var(--danger)" }}>
                                  total: {fmt(tm)}/{fmt(tc)}/{fmt(tp)}{!ok && " ⚠️ falta recurso"}
                                </div>
                              );
                            })()}
                          </div>
                        ) : u.captured ? (
                          <span className="roid-count" title="nave de outra raça, assimilada — não dá pra construir, mas pode carregar em frota">🛸 capturada</span>
                        ) : (
                          <span className="roid-count">Requer fábrica da classe</span>
                        )}
                      </td>
                    </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              </div>
              {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
            </div>
          </>
          );
        })()}

        {section === "missoes" && <Missoes />}
        {section === "enquetes" && <Enquetes />}

        {section === "galaxia" && <Galaxy view={view} gotoCoords={galaxyGoto} onChanged={refresh} onMessage={(c) => { setPmTo(c); setSection("mensagens"); }} />}

        {section === "frotas" && <Frotas view={view} onChanged={refresh} />}

        {section === "trafego" && <Trafego onGoto={(c) => { setGalaxyGoto(c + "#" + Date.now()); setSection("galaxia"); }} />}

        {section === "combates" && <Combats />}

        {section === "votacao" && <Votacao />}
        {section === "cargoCG" && <CargoCG />}
        {section === "cargoME" && <CargoME />}
        {section === "cargoMG" && <CargoMG />}
        {section === "cargoMD" && <CargoMD />}
        {section === "economia" && <InfoEconomia />}

        {section === "noticias" && <Noticias />}

        {section === "aliancas" && <Aliancas />}
        {section === "ranking" && <Ranking />}

        {section === "associados" && <Associados onChanged={refresh} />}
        {section === "museu" && <Museu />}
        {section === "preferencias" && <Preferencias view={view} onChanged={refresh} />}

        {section === "forum" && <Forum />}

        {section === "forumgalaxia" && (() => {
          // Key do fórum = galaxyId(setor, paralelo), igual ao servidor ((setor-1)*6+paralelo).
          // Antes usava só o setor (gal-7), dava "Fórum de outra galáxia" e misturava galáxias.
          const [setor, paralelo] = planet.coords.split(":").map(Number);
          const galId = (setor - 1) * 6 + paralelo;
          return <Forum board={{ key: `gal-${galId}`, name: `Fórum da Galáxia ${setor}:${paralelo}` }} />;
        })()}

        {section === "chat" && <Chat myName={view.commander} initialRoom="universo" />}
        {section === "chatGalaxia" && <Chat myName={view.commander} initialRoom="galaxia" />}
        {section === "chatAlianca" && <Chat myName={view.commander} initialRoom="alianca" />}
        {section === "chatAtaque" && <Chat myName={view.commander} initialRoom="ataque" />}

        {section === "mensagens" && <Mensagens initialTo={pmTo} />}

        {section === "sabotagem" && <Sabotagem view={view} onChanged={refresh} />}

        {section === "intel" && <Inteligencia onChanged={refresh} />}

        <AdBanner variant="partners" placement="game" />
        <VersionBadge />
      </main>

      {/* Lightbox: clique na arte amplia; clique em qualquer lugar (ou Esc/X) fecha */}
      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)}>
          <button className="lightbox-close" onClick={() => setZoom(null)} aria-label="Fechar">✕</button>
          <HangarZoom {...zoom} />
          <div className="lightbox-cap">{zoom.alt}</div>
        </div>
      )}

    </div>
    </CoordNavContext.Provider>
  );
}

const ShipScene = lazy(() => import("../components/ShipScene"));
function HangarZoom({ src, alt }: { src: string; alt: string }) {
  const model = shipModels.get(alt);
  const photo = <img src={src} alt={alt} onClick={e => e.stopPropagation()} />;
  if (!model) return photo;
  return (
    <Suspense fallback={photo}>
      <ShipScene key={model} model={model} fallback={photo} />
    </Suspense>
  );
}
