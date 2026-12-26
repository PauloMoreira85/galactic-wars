import { CommanderTitle, MemberCrest } from "../components/MemberCrest";
import "./classic.css";
import "./compact.css";
import { ClassicHeader } from "./ClassicHeader";
import "../components/planet-rules.css";
import { BUILDING_ART } from "../buildingArt";
import { shipModels } from "../shipModels";
import { affordableShips, ShipComparison } from "../components/ShipComparison";
import { RotatingPlanet } from "../components/RotatingPlanet";
import "./resources.css";
import "./command-pages.css";
import "./game-pages.css";
import { TechnologyMap } from "./TechnologyMap";
import { MapGuard } from "../components/MapGuard";
import { PlanetSky, Approach } from "../components/PlanetSky";
import { OrbitSummary, type Radar } from "../components/OrbitSummary";
import { useAlertCenter } from "./AlertCenter";
import { CommandBrief } from "./CommandBrief";
import { useEffect, useRef, useState, Fragment, lazy, Suspense } from "react";
import { PageBoundary, pendingSection } from "../components/PageBoundary";
import { api, clearToken, IS_RUR, MAIN_URL, RUR_URL, CAMPANHA_URL, REFRESH_MS, type PlanetView, type Resource, type TechItem, type UnitItem } from "../api";
import { CoordNavContext, CoordLink } from "../components/CoordLink";
import { InfoHint } from "../components/InfoHint";
import { VersionBadge } from "../components/VersionBadge";
import { Missoes, NextMission, MissionReward, useMissions, type OpenMission } from "./Missoes";
import { firstShip, MiningGuide, ShipGuide } from "./MissionGuide";
import { Welcome } from "./Welcome";
import { Trafego } from "./Trafego";
import { Enquetes } from "./Enquetes";
import { Combats } from "./Combats";
import { Votacao, FundoGalaxia, CargoCG, CargoME, CargoMG, CargoMD, InfoEconomia } from "./Governo";
import { Noticias } from "./Noticias";
import { Aliancas } from "./Aliancas";
import { Ranking, Relacoes } from "./Ranking";
import { ScoreDialog, ScoreValue } from "../components/ScoreDialog";
import { Museu } from "./Museu";
import { recordCampaignEntry } from "../campaignEntry";
import { RoundFinale } from "./RoundFinale";
import { RoundPath, useRoundPresence } from "./RoundPath";
import { Mentoring } from "./Mentoring";
import { RurCoach } from "./RurOperation";
import { starterShip, type RurPage, type RurStep } from "./rurPlan";
import { Forum } from "./Forum";
import { Universe, useUniverse } from "./Universe";
import { Chat, chatRooms } from "./Chat";
import { Mensagens } from "./Mensagens";
import { Sabotagem } from "./Sabotagem";
import { Inteligencia } from "./Inteligencia";
import { Preferencias } from "./Preferencias";
import { DisplayContext, opensGalaxyList, useDisplaySettings, usePalette } from "./DisplaySettings";
import { PrivateInviteNotice } from "../components/PrivateInviteNotice";
import { RaceChoiceScreen, RoundBriefing } from "../components/RaceChoiceScreen";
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

function useCountdown(view: PlanetView | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!view?.game.lastTickAt || view.game.roundEnded || Date.parse(view.game.roundStartAt ?? "")>now) return null;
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
  if (!view) return null;
  if (view.game.roundEnded) {
    const next = Date.parse(view.game.nextRoundStartAt ?? "");
    if (!Number.isFinite(next) || next <= now) return null;
    const at = new Date(next).toLocaleTimeString("pt-BR", {hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"});
    return {label:"Próximo round",time:fmtDur(Math.ceil((next-now)/1000)),at};
  }
  if (!view.game.roundStartAt) return null;
  const start = new Date(view.game.roundStartAt).getTime();
  if (now < start) return { label: "Começa em", time: fmtDur(Math.ceil((start - now) / 1000)) };
  // O primeiro tick do Beta 2 já é pago na abertura. Conte as viradas restantes.
  const last = Date.parse(view.game.lastTickAt ?? "");
  const end = Number.isFinite(last) && view.game.tickNumber > 0
    ? last + (view.game.roundTicks - view.game.tickNumber) * view.game.tickIntervalSeconds * 1000
    : start + view.game.roundTicks * view.game.tickIntervalSeconds * 1000;
  if (now < end) return { label: "Termina em", time: fmtDur(Math.floor((end - now) / 1000)) };
  return null;
}

type Section = "planeta" | "missoes" | "galaxia" | "frotas" | "trafego" | "tecnologia" | "naves" | "recursos" | "combates" | "votacao" | "cargoCG" | "cargoME" | "cargoMG" | "cargoMD" | "economia" | "noticias" | "aliancas" | "ranking" | "associados" | "preferencias" | "forum" | "forumgalaxia" | "chat" | "chatGalaxia" | "chatAlianca" | "chatAtaque" | "mensagens" | "sabotagem" | "intel" | "enquetes" | "museu";

type MenuItem = { key: Section | "ferramentas" | "whatsapp"; label: string; tech?: "research" | "building" };
const menuId = (it: MenuItem) => it.tech ?? it.key;
const aliases: Partial<Record<MenuItem["key"],string>> = {
  naves:"hangar construção", recursos:"mineração mercado trocas fundo roids",
  intel:"espionagem scans", trafego:"radar", combates:"relatório de combate",
  galaxia:"sistema setor mapa 3D", mensagens:"mensagem privada mp", preferencias:"configurações",
  cargoMG:"radar de guerra", cargoMD:"pactos", cargoME:"impostos doações", chat:"universal",
  ferramentas:"calculadora"
};
const bottomShortcuts: MenuItem[] = [
  { key:"planeta", label:"Planeta" }, { key:"galaxia", label:"Galáxia" },
  { key:"frotas", label:"Frotas" }, { key:"tecnologia", label:"Tecnologia" }
];
const shortcuts: MenuItem[] = [
  ...bottomShortcuts,
  { key:"missoes", label:"Missões" },
  { key:"whatsapp", label:"WhatsApp do GW" }
];
function BrandMark() {
  return <svg className="nav-mark" aria-hidden="true" viewBox="0 0 52 52">
    <path d="M21 7 7 15v20l9 5M31 7l14 8v20l-9 5M19 43l7 4 7-4" fill="none" stroke="currentColor" strokeWidth="1.6"/>
    <path fill="currentColor" d="M26 1 12 36l14-10 14 10-14-35Zm0 13 4 11-4-3-4 3Zm0 16 6 7-6 5-6-5Z" fillRule="evenodd"/>
  </svg>;
}

const CommandPlanet = lazy(()=>import("../components/CommandPlanet"));
const Galaxy = lazy(()=>import("./Galaxy").then(m=>({default:m.Galaxy})));
const Frotas = lazy(()=>import("./Frotas").then(m=>({default:m.Frotas})));
const Associados = lazy(()=>import("./Associados").then(m=>({default:m.Associados})));

const symbols:Record<string,string> = {
  planeta:"dashboard", noticias:"news", missoes:"mission", galaxia:"galaxy", combates:"combat", trafego:"traffic",
  frotas:"fleet", recursos:"trees/mineracao", tecnologia:"trees/deslocamento", naves:"trees/naves", intel:"intel",
  sabotagem:"sabotage", forumgalaxia:"forum", forum:"forum", mensagens:"message", chat:"message",chatGalaxia:"message",
  chatAlianca:"message",chatAtaque:"combat", enquetes:"poll", votacao:"government", aliancas:"shield",
  ranking:"rank", associados:"premium", museu:"museum", preferencias:"settings", ferramentas:"calculator", whatsapp:"message"
};
function SymbolIcon({name}:{name:string}){
  return <i aria-hidden="true" className="command-icon" style={{maskImage:`url(/art/ui/orbital/icons/${name}.svg)`}}/>;
}

const WHATSAPP_GROUP_URL = "https://chat.whatsapp.com/Jsk9vvRbLHs41oSG8YWSkT";

const officeBySection: Partial<Record<MenuItem["key"], string>> = { cargoCG:"cg", cargoMG:"mg", cargoME:"me", cargoMD:"md" };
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
  cargoCG: "Comandante Geral (CG)",
  cargoME: "Ministro da Economia (ME)",
  cargoMG: "Ministro da Guerra (MG)",
  cargoMD: "Ministro da Diplomacia (MD)",
  economia: "Relatório de Economia",
  noticias: "Notícias",
  aliancas: "Alianças",
  ranking: "Rankings",
  associados: "Associados",
  preferencias: "Preferências",
  forum: "Fórum do Universo",
  forumgalaxia: "Fórum do Sistema",
  chat: "Chat do Universo",
  chatGalaxia: "Chat do Sistema",
  chatAlianca: "Chat da Aliança",
  chatAtaque: "Sala de Ataque",
  mensagens: "Mensagens privadas",
  sabotagem: "Sabotagem",
  intel: "Inteligência",
  enquetes: "Enquetes",
  museu: "Museu GW",
};

export function Dashboard({ onLogout, welcome, onDismissWelcome }: {
  onLogout: () => void;
  welcome: boolean;
  onDismissWelcome: () => void;
}) {
  const [view, setView] = useState<PlanetView | null>(null);
  const [standings, setStandings] = useState<Awaited<ReturnType<typeof api.ranking>>>();
  const [rankFailed, setRankFailed] = useState(false);
  const ranking = standings?.ranking ?? [];
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(""); // falha ao carregar o /me (fora loading eterno)
  const [busy, setBusy] = useState<Resource | null>(null);
  const [shipTable,setShipTable]=useState(false);
  const [shipSpecs,setShipSpecs]=useState(false);
  const [shipFilter,setShipFilter]=useState("all");
  const [shipModel,setShipModel]=useState("");
  const [shipClasses,setShipClasses]=useState<string[]>([]);
  const [branch,setBranch]=useState("");
  const [treeMode,setTreeMode]=useState(true);
  const [pageQuery,setPageQuery]=useState("");
  const [wide,setWide]=useState(false);
  const [techFilter,setTechFilter]=useState("all");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [shipBusy, setShipBusy] = useState<string | null>(null);
  const [section, setSection] = useState<Section>(()=>{
    const saved=pendingSection();
    return saved && Object.prototype.hasOwnProperty.call(TITLES,saved)?saved as Section:"planeta";
  });
  useEffect(()=>{try{sessionStorage.removeItem("gw-recover-section");}catch{}},[]);
  const activeVisit=useRoundPresence();
  const [mentorJump,jump]=useState(0);
  useEffect(()=>{ if(section!=="missoes")jump(0); },[section]);
  const [briefing,setBriefing] = useState<string|null>(null);
  const raceRevision = useRef(0);
  const [guide, setGuide] = useState<{section:MenuItem["key"]; target:string}>();
  const guideTarget = guide?.section === section ? guide.target : undefined;
  const miningGoal = guideTarget === "roids15" ? 15 : guideTarget === "roids" ? 11 : 0;
  const shipOrder = useRef<HTMLDivElement>(null);
  const [fleetFocus,setFleetFocus]=useState<string>();
  useEffect(()=>{ if(section!=="frotas") setFleetFocus(undefined); },[section]);
  useEffect(() => {
    if (guide && section !== guide.section) setGuide(undefined);
  }, [section, guide]);
  const [menuOpen,setMenuOpen] = useState(false);
  const [expanded,setExpanded] = useState<string | null>(null);
  const drawer = useRef<HTMLElement>(null);
  useEffect(()=>setExpanded(null),[section]);
  useEffect(()=>{
    const nav = drawer.current;
    const group = nav?.querySelector(".nav-trigger[aria-expanded=true]")?.parentElement;
    if (!nav || !group || !nav.clientHeight) return;
    // Desloca só o menu, mantendo o título do grupo e as opções juntos.
    const top = group.offsetTop;
    const bottom = top + group.offsetHeight;
    if (top < nav.scrollTop || bottom > nav.scrollTop + nav.clientHeight) {
      nav.scrollTop = Math.min(top, bottom - nav.clientHeight + 10);
    }
  },[expanded,section,menuOpen]);
  useEffect(()=>{
    if (!menuOpen) return;
    const previous = document.activeElement;
    const mobile = matchMedia("(max-width:760px)");
    const close = ()=>setMenuOpen(false);
    function onKey(event: KeyboardEvent) {
      if (event.key==="Escape") close();
      if (event.key!=="Tab") return;
      const links = Array.from(drawer.current?.querySelectorAll<HTMLElement>("a,button,input") ?? [])
        .filter(link=>link.getClientRects().length);
      const first = links[0], last = links[links.length-1];
      if (event.shiftKey && document.activeElement===first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement===last) { event.preventDefault(); first?.focus(); }
    }
    drawer.current?.querySelector<HTMLElement>(".nav-close")?.focus({preventScroll:true});
    document.addEventListener("keydown",onKey);
    mobile.addEventListener?.("change",close);
    return ()=>{
      document.removeEventListener("keydown",onKey);
      mobile.removeEventListener?.("change",close);
      if (previous instanceof HTMLElement) previous.focus({preventScroll:true});
    };
  },[menuOpen]);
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
  const scoreDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    function dismiss(event:PointerEvent) {
      if(statsPanel.current?.open && !statsPanel.current.contains(event.target as Node)) statsPanel.current.open=false;
    }
    document.addEventListener("pointerdown",dismiss);
    return ()=>document.removeEventListener("pointerdown",dismiss);
  },[]);
  const [showIntro, setShowIntro] = useState(() => {
    try { return localStorage.getItem("gw_intro_hidden") !== "1"; } catch { return true; }
  });
  function toggleIntro(visible:boolean) {
    setShowIntro(visible);
    try {
      if (visible) localStorage.removeItem("gw_intro_hidden");
      else localStorage.setItem("gw_intro_hidden","1");
    } catch { /* Preferência temporária. */ }
  }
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
  const [zoom, setZoom] = useState<{ src: string; alt: string; launch?:boolean } | null>(null);
  const [alerts, setAlerts] = useState({ underAttack: false, incomingDefense: false, galaxyUnderAttack: false });
  const [radar,setRadar] = useState<Radar | null>(null);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [newsUnread, setNewsUnread] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const [chatByRoom, setChatByRoom] = useState<Record<string, number>>({});
  const [roidQty, setRoidQty] = useState<Record<string, number>>({}); // qtd de roids a iniciar por recurso
  const countdown = useCountdown(view);
  const roundStatus = useRoundStatus(view);
  useEffect(()=>{
    if(view && !view.game.roundEnded) {
      try { sessionStorage.removeItem("gw-finale-"+view.planet.id); } catch { /* sessão privada */ }
    }
  },[view?.planet.id,view?.game.roundEnded]);
  const [pmTo, setPmTo] = useState(""); // coordenada pré-preenchida ao mandar msg pela Galáxia
  const [defenseTo,setDefenseTo]=useState("");
  useEffect(()=>{ if(section!=="mensagens") setPmTo(""); },[section]);
  function openMessage(coords:string,defense=false) {
    setDefenseTo(defense?coords:"");
    setPmTo(coords);
    go({key:"mensagens",label:TITLES.mensagens});
  }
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
      const revision = raceRevision.current;
      const v = await api.me(activeVisit());
      if (revision !== raceRevision.current) return;
      setView(v);
      if (!v.game.roundEnded && !v.game.preparing) void recordCampaignEntry();
      setLoadError("");
      setNewsUnread(v.newsUnread ?? 0);
      try { setStandings(await api.ranking()); setRankFailed(false); }
      catch { setRankFailed(true); }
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
    return n * roidCost(resource) + 1000 * n * (n - 1) / 2;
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
    const recebe = Math.floor(fgAmt * (100 - view.galaxyFund.marketFee) / 100);
    if (!IS_RUR && !window.confirm(`Trocar com o FUNDO do sistema (taxa ${view.galaxyFund.marketFee}%):\n\nVocê DÁ ${fmt(fgAmt)} de ${lFrom}\nVocê RECEBE ${fmt(recebe)} de ${lTo}\n\nConfirmar a troca?`)) return;
    setFgBusy(true);
    try { setView(await api.marketFundTrade(fgFrom, fgTo, fgAmt)); setFgAmt(0); }
    catch (e: any) { setFgErr(e.message ?? "Falha na troca"); }
    finally { setFgBusy(false); }
  }

  async function doCancel(id: string, label?: string) {
    const what = label ? `"${label}"` : "este item";
    const refund = view?.queue.find(item => item.id === id)?.refund;
    const detail = refund
      ? `Reembolso estimado no tick #${view?.game.tickNumber}\n${fmt(refund.metalium)} Metalium e ${fmt(refund.carbonum)} Carbonum${refund.plutonium ? ` e ${fmt(refund.plutonium)} Plutonium` : ""}.\nO valor diminui conforme a produção avança.`
      : "O reembolso é proporcional ao tempo que ainda falta.";
    if (!window.confirm(`Cancelar ${what}?\n\n${detail}`)) return;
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

  const [classicTech,setClassicTech] = useState<MenuItem["tech"]>();
  function selectClassicTech(kind: MenuItem["tech"]) {
    setClassicTech(kind);
    setTreeMode(false);
    setBranch("");
    setTechFilter("all");
    setTechCat(false);
  }
  function go(it: MenuItem, toolGuide = false) {
    setPageQuery("");
    setMenuOpen(false);
    if (it.key === "ferramentas") { window.open(toolGuide ? "/ferramentas?guia=missao" : "/ferramentas", "_blank", "noopener"); return; }
    if (it.key === "forum" && IS_RUR) { window.open("https://forum.galacticwar.com.br", "_blank", "noopener"); return; }
    if (it.key === "whatsapp") { window.open(WHATSAPP_GROUP_URL, "_blank", "noopener"); return; }
    // Abrir a Galáxia pelo MENU sempre começa na galáxia do próprio jogador
    // (limpa a coord de um link anterior). Links de coordenada passam por fora daqui.
    if (it.key === "galaxia") setGalaxyGoto(listFirst && view ? view.planet.coords+"#"+Date.now() : "");
    if (it.tech) selectClassicTech(it.tech);
    else setClassicTech(undefined);
    setSection(it.key);
    window.scrollTo({top:0,behavior:"instant"});

  }

  const openMission: OpenMission = (key,target) => {
    if (key === "mensagens") setPmTo("");
    setGuide(target && key !== "ferramentas" ? {section:key, target} : undefined);
    if (target && key === "tecnologia") setTreeMode(true);
    go({ key, label: key === "ferramentas" ? "Ferramentas" : TITLES[key] }, target === "tools");
  };
  const display = useDisplaySettings(view);
  const listFirst = opensGalaxyList(display.settings);
  const {mode} = display.settings;
  const classic = mode==="classic";
  const modern = mode==="modern";
  useEffect(()=>{
    setClassicTech(undefined);
    setShipTable(mode!=="modern");
    setTreeMode(mode==="modern");
  },[mode]);
  const paletteStyle = usePalette(display.settings.colors);
  const missions=useMissions(view,section==="missoes",display.settings.alerts.missoes);
  const universe = useUniverse(IS_RUR ? undefined : view?.planet.id, section==="forum");
  const center = useAlertCenter(view, radar, newsUnread, key=>go({key,label:TITLES[key]}),display.settings.alerts,
    { count:universe.count, open:()=>go({key:"forum",label:TITLES.forum}), read:universe.markRead });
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

  const opening = view.game.preparing && view.game.roundStartAt
    ? new Date(view.game.roundStartAt).toLocaleString("pt-BR", {
        timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"
      }) : null;
  // Início de round: tela obrigatória de escolha de raça (bloqueia o jogo).
  if (view.mustChooseRace) return <RaceChoiceScreen key={view.game.roundStartAt} view={view}
    status={roundStatus} onLogout={onLogout} onChosen={next=>{
      raceRevision.current++;
      setView(next);
      setRadar(null);
      setStandings(undefined);
      setGuide(undefined);
      setBriefing(next.game.roundStartAt);
      go({key:"planeta",label:TITLES.planeta});
      void refresh();
    }}/>;

  const { planet, game } = view;
  const protectionTicks=planet.protection.active ? planet.protection.ticksLeft : 0;
  const showMissions=()=>go({key:"missoes",label:TITLES.missoes});
  const normal=!IS_RUR && !!view.orientation && !game.roundEnded;
  const initial=normal && !!view.orientation && game.tickNumber<view.orientation.until;
  const roundPath=(mode:"welcome"|"planet"|"missions")=>{
    const dismiss=()=>{if(welcome)onDismissWelcome();setBriefing(null);};
    return <RoundPath key={planet.id+"-"+game.roundStartAt} mode={mode} view={view} plan={missions.plan} failed={missions.failed}
      onList={()=>{dismiss();showMissions();}}
      onMentors={()=>{dismiss();showMissions();jump(n=>n+1);}}
      onOpen={(key,target)=>{dismiss();openMission(key,target);}}/>;
  };
  const hasRurGuide=IS_RUR && !!view.rur && !game.roundEnded && !game.preparing;
  const openOperation=(key:RurPage,focus?:RurStep["focus"])=>{
    if(welcome) onDismissWelcome();
    setBriefing(null);
    setGuide(undefined);
    if(focus==="ship"){
      setShipClasses([]); setShipModel(""); setShipFilter("all");
    }
    go({key,label:TITLES[key]});
    if(key==="galaxia") setGalaxyGoto(planet.coords+"#"+Date.now());
    if(key==="frotas"){
      setFleetFocus(focus ?? "rur-fleets");
      return;
    }
    if(key==="naves") requestAnimationFrame(()=>{
      const target=focus==="ship"?shipOrder.current:document.getElementById("rur-production");
      target?.scrollIntoView({block:"center",inline:"nearest"});
      if(focus==="ship") target?.querySelector("input")?.focus({preventScroll:true});
    });
  };
  const coach=(first=false)=><RurCoach view={view} missions={missions.plan} section={section} welcome={first}
    standings={rankFailed?undefined:standings} navigate={openOperation}/>;
  const guideActions = {
    onBack: () => go({ key:"missoes", label:TITLES.missoes }),
    onDismiss: () => setGuide(undefined),
  };
  const activeGuide = guideTarget ? { ...guideActions, target: guideTarget } : undefined;
  const shipyard = view.tech.find(t=>t.key==="estaleirosOrbitais")?.level ?? 0;
  const producing = view.queue.some(q=>q.kind==="ship") && !view.sabotageEffects?.some(s=>s.kind==="prodfreeze");
  const thumbnail = <RotatingPlanet skin={planet.skin || "terra"}/>;

  const gf = view.galaxyFund;
  const offices: Section[] = [];
  if (gf.iAmCG) offices.push("cargoCG");
  if (gf.iAmME) offices.push("cargoME");
  if (gf.iAmMD) offices.push("cargoMD");
  if (gf.iAmMG || gf.iAmCG) offices.push("cargoMG");
  if (gf.iAmME || gf.iAmCG) offices.push("economia");
  // A API só inclui as salas de aliança para membros.
  const activeRoom = chatRooms.find(r=>r.section===section);
  const availableRooms = chatRooms.filter(r=>r.key==="universo" || r.key==="galaxia" || r.key in chatByRoom || r===activeRoom);
  const unread: Record<string,number> = {
    noticias:newsUnread, mensagens:unreadMsgs, forum:universe.count,
    ...Object.fromEntries(availableRooms.map(r=>[r.section,chatByRoom[r.key] ?? 0]))
  };
  const items = (...keys: Section[]): MenuItem[] => keys.map(key=>({key,label:TITLES[key]}));
  const groups: {title:string; icon:string; links:MenuItem[]}[] = classic ? [
    {title:"Principal", icon:"dashboard", links:[
      {key:"planeta",label:"Página principal"}, ...items("galaxia","combates","trafego","frotas","naves","recursos","associados","missoes")
    ]},
    {title:"Tecnologias", icon:"trees/mineracao", links:[
      {key:"tecnologia",label:"Pesquisa",tech:"research"}, {key:"tecnologia",label:"Construção",tech:"building"},
      ...items("intel","sabotagem")
    ]},
    {title:"Comunicação", icon:"message", links:[
      {key:"mensagens",label:"Mensagem privada"}, ...items("forumgalaxia","forum",...availableRooms.map(r=>r.section),"noticias","enquetes")
    ]},
    {title:"Planeta", icon:"government", links:items(...offices,"votacao","aliancas","ranking","museu")},
    {title:"Ferramentas", icon:"settings", links:[
      {key:"ferramentas",label:"Toolkit"}, ...items("preferencias"), {key:"whatsapp",label:"WhatsApp do GW"}
    ]}
  ] : [
    {title:"Comando", icon:"dashboard", links:shortcuts},
    {title:"Desenvolvimento", icon:"trees/mineracao", links:items("recursos","naves")},
    {title:"Operações", icon:"combat", links:items("trafego","combates","intel","sabotagem")},
    {title:"Comunicações", icon:"message", links:items("noticias","mensagens",...availableRooms.map(r=>r.section))},
    {title:"Governo", icon:"government", links:items("aliancas","votacao",...offices)},
    {title:"Comunidade", icon:"forum", links:[
      ...items("forumgalaxia","forum","enquetes","ranking","museu")
    ]},
    {title:"Conta e extras", icon:"settings", links:[
      ...items("preferencias","associados"), {key:"ferramentas",label:"Ferramentas"}
    ]}
  ];
  const notifications = unreadMsgs + newsUnread + chatUnread + universe.count;
  const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const query=fold(pageQuery.trim());
  const terms=query.split(/\s+/);
  const found=query ? groups.flatMap(g=>g.links.filter(item=>{
    const words=fold([item.label,classic ? item.key : "",g.title,aliases[item.key]].join(" "));
    return terms.every(word=>words.includes(word));
  })) : [];

  function menuLink(it: MenuItem) {
    const external = ["whatsapp","ferramentas"].includes(it.key) || (IS_RUR && it.key==="forum");
    const active=section===it.key && (!it.tech || (it.tech===classicTech && !treeMode));
    return <button key={menuId(it)} data-destination={it.key} className={`menu-link ${active?"active":""}`}
      aria-current={active?"page":undefined} onClick={()=>go(it)}>
      {modern && <SymbolIcon name={symbols[it.key] ?? "government"}/>}
      <span data-office={officeBySection[it.key]}>{it.label}{external && " ↗"}</span>
      {unread[it.key]>0 && <span className="nav-count">{unread[it.key]}</span>}
    </button>;
  }


  // Cada roid é pago no PRÓPRIO recurso (canon original): roid de Plutonium gasta
  // Plutonium, etc. planet.nextRoidCost[r] = custo (no recurso r) do próximo roid de r.
  const roidCost = (r: Resource) => planet.nextRoidCost[r];

  // A árvore e a lista mostram as mesmas opções, inclusive durante o tick 0.
  const available=(t:TechItem)=>t.canStart && !t.maxed && !view.queue.some(q=>q.kind==="tech" && (q.key===t.key || q.techKind===t.kind));
  const branches=CAT_ORDER.filter(cat=>view.tech.some(t=>t.category===cat));
  const techQueue=view.queue.filter(q=>q.kind==="tech");
  function queueHint() {
    if(!techQueue.length) return "Uma pesquisa e uma construção podem avançar juntas. Em cada área, conclua a etapa anterior para liberar a próxima.";
    if(techQueue.length>1) return "As filas de pesquisa e construção estão ocupadas.";
    const researchFree=techQueue[0].techKind==="building";
    const areas=branches.filter(cat=>view!.tech.some(t=>t.category===cat && available(t))).map(cat=>CAT_LABELS[cat]);
    const slot=researchFree?"Pesquisa livre":"Construção livre";
    return areas.length ? slot+" · "+areas.join(" · ") : slot+" · Nenhuma opção disponível agora.";
  }
  const currentGroup = groups.find(group=>group.links.some(item=>item.key===section));
  const displayedTech=classic && !treeMode && classicTech ? view.tech.filter(t=>t.kind===classicTech) : view.tech;
  const chosenTech=displayedTech.filter(t=>!branch || t.category===branch);
  function renderTechTree() {
    const cats = branches.filter(c=>!branch || c===branch);
    return cats.map((cat) => {
      const items = displayedTech.filter((t) => t.category === cat);
      if (!items.length) return null;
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
                {modern && BUILDING_ART.has(t.key) && <img className="stage-img" src={`/art/buildings/${t.key}.webp`} alt="" loading="lazy"/>}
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
                  {t.reqsMet && !t.maxed && !inQueue && kindPending && (
                    <div className="roid-count">{isR ? "Já há uma pesquisa em andamento." : "Já há uma construção em andamento."}</div>
                  )}
                  {t.reqsMet && !t.maxed && !inQueue && !kindPending && !t.affordable && (
                    <div className="roid-count" style={{ color: "#e6a23c" }}>⚠️ liberado — faltam recursos</div>
                  )}
                  {t.cost && (
                    <div className="roid-count">{fmt(t.cost.metalium)} M · {fmt(t.cost.carbonum)} C · {t.ticks} ticks</div>
                  )}
                </div>
              </div>
              <div>
                {t.maxed ? <span className="roid-count">máx</span> : (
                  <button disabled={!available(t) || shipBusy !== null}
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
    <CoordNavContext.Provider value={(c, focus3D) => { setGalaxyGoto(c + (focus3D && !listFirst ? "#3d#" : "#") + Date.now()); setSection("galaxia"); }}>
    <DisplayContext.Provider value={display}>
    <div className="layout gw-dash-orbital command-ui planet-overview" data-wide={!classic && wide} data-rur={IS_RUR||undefined}
      style={paletteStyle} data-mode={display.settings.mode} data-custom-nav={!!display.settings.colors.navigation} data-custom-accent={!!display.settings.colors.accent} data-size={display.settings.size} data-spacing={display.settings.spacing}>
      {center.panel}
      <ScoreDialog dialogRef={scoreDialog} breakdown={planet.scoreBreakdown}/>
      {!welcome && display.settings.alerts.missoes && missions.earned.length>0 &&
        <MissionReward feed={missions} onOpen={openMission} onList={showMissions}/>}
      {welcome && <Welcome commander={view.commander} planet={planet.name} coords={planet.coords}
        groupUrl={WHATSAPP_GROUP_URL} onDismiss={onDismissWelcome} protectionTicks={opening ? 0 : protectionTicks}>
        {opening && <section><h3>Inscrição confirmada</h3>
          {!initial && <p>Você já pode iniciar uma pesquisa e uma construção, minerar roids e usar os benefícios de associado.</p>}
          <p>Os custos são descontados agora. As filas, a produção e os prazos começam a contar no tick 1, em {opening} (Brasília).</p>
          {!initial && <button onClick={()=>{onDismissWelcome();showMissions();}}>Abrir missões</button>}
        </section>}
        {hasRurGuide && coach(true)}
        {initial && roundPath("welcome")}
        {!initial && !hasRurGuide && !opening && !game.roundEnded && <NextMission welcome key={planet.id} feed={missions}
          onOpen={(key,target)=>{ onDismissWelcome(); openMission(key,target); }}
          onList={()=>{ onDismissWelcome(); showMissions(); }}/>}
      </Welcome>}
      <div className="mobile-bar">
        <button aria-expanded={menuOpen} aria-controls="main-menu" className="mobile-bar-menu" onClick={()=>setMenuOpen(true)} aria-label="Abrir menu">☰</button>
        <button className="nav-home" onClick={()=>go(shortcuts[0])} aria-label="Meu planeta"><BrandMark/></button>
        <span className="mobile-bar-title" data-office={officeBySection[section]}>{TITLES[section]}</span>
        {center.bell}
      </div>
      {menuOpen && <div className="menu-backdrop" onClick={()=>setMenuOpen(false)}/>}
      {classic && <ClassicHeader view={view} go={key=>go({key,label:TITLES[key]})} section={section}
        countdown={countdown} roundStatus={roundStatus} alerts={alerts} messages={unreadMsgs} news={newsUnread}
        bell={center.bell} score={<ScoreValue score={planet.score} dialogRef={scoreDialog}/>}/>}
      <aside id="main-menu" ref={drawer} className={`sidebar stellar-nav ${menuOpen?"open":""}`}
        role={menuOpen?"dialog":undefined} aria-modal={menuOpen||undefined} aria-label="Menu principal">
        <div className="nav-brand">
          {modern && <BrandMark/>} Galactic War
          <button className="nav-close" aria-label="Fechar menu" onClick={()=>setMenuOpen(false)}>×</button>
        </div>
        <nav aria-label="Navegação principal">
          <input className="page-search" type="search" placeholder="Buscar página" aria-label="Buscar página"
            value={pageQuery} onChange={e=>setPageQuery(e.target.value)}
            onKeyDown={e=>{
              if(e.key==="Escape" && pageQuery){e.stopPropagation();setPageQuery("");}
              if(e.key==="Enter" && query && found.length===1){e.preventDefault();go(found[0]);}
            }}/>
          {query ? <div className="nav-shortcuts">
            {found.map(menuLink)}
            {!found.length && <p role="status">Nenhuma página encontrada.</p>}
          </div> : <>
          {!classic && <div className="nav-shortcuts">{shortcuts.map(menuLink)}</div>}
          {groups.slice(classic ? 0 : 1).map(({title,icon,links},index)=>{
            const current = links.some(it=>it.key===section);
            const open = !modern || (expanded===null ? current : expanded===title);
            const count = (links.some(it=>it.key==="mensagens") ? notifications-universe.count : 0)
              + (links.some(it=>it.key==="forum") ? universe.count : 0);
            const id = "nav-group-"+index;
            return <div key={title} className="nav-group">
              {!modern ? <strong className="classic-group">{classic && <><b>0{index+1}.</b> </>}{title}</strong> :
              <button className="menu-link nav-trigger" aria-expanded={open} aria-controls={id}
                data-current={current} onClick={()=>setExpanded(open?"":title)}>
                <SymbolIcon name={icon}/><span>{title}</span>
                {count>0 && !open && <span className="nav-count">{count}</span>}
                <i aria-hidden="true"/>
              </button>}
              <div id={id} hidden={!open} className="nav-children">
                {links.map(menuLink)}
                {(title==="Conta e extras" || title==="Ferramentas") && <>
                  <a className="menu-link" href={CAMPANHA_URL} target="_blank" rel="noopener noreferrer">Campanha Solo ↗</a>
                  <a className="menu-link" href={IS_RUR?MAIN_URL:RUR_URL} target="_blank" rel="noopener noreferrer">
                    {IS_RUR?"Clássico · Round normal":"RUR · Avançado"} ↗
                  </a>
                  {view.admin && <a className="menu-link" href="/admin" target="_blank" rel="noopener noreferrer">Administração ↗</a>}
                </>}
              </div>
            </div>;
          })}
          </>}
        </nav>
        <button className="menu-link nav-exit" onClick={()=>{clearToken();onLogout();}}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M10 3H4v18h6M9 12h12m-5-5 5 5-5 5"/>
          </svg>Sair da conta
        </button>
      </aside>

      {/* ===== Barra inferior (só celular): atalhos rápidos + Menu ===== */}
      <nav className="bottom-nav" aria-label="Atalhos">
        {bottomShortcuts.map((b) => (
          <button
            key={b.key}
            className={`bn-item ${section === b.key ? "active" : ""}`}
            aria-current={section===b.key?"page":undefined} onClick={()=>go(b)}
          >
            <SymbolIcon name={symbols[b.key]}/>
            <span className="bn-label">{b.label}</span>
          </button>
        ))}
        <button
          aria-expanded={menuOpen} aria-controls="main-menu" className={`bn-item ${menuOpen ? "active" : ""}`}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span className="bn-icon">{menuOpen ? "✕" : "☰"}</span>
          <span className="bn-label">Menu</span>{notifications>0 && <span className="nav-count">{notifications}</span>}
        </button>
      </nav>

      {/* ===== Conteúdo ===== */}
      <main className={`content sec-${section}`}>
        {opening && <div className="finale-bar" role="status"><strong>Preparação liberada</strong>
          <span>Custos descontados agora. Filas, produção e recompensas a partir do tick 1 em {opening} (Brasília).</span>
          {section==="planeta" && <>
            {!IS_RUR && game.tickNumber===0 && <button onClick={()=>{
              setGuide({section:"preferencias",target:"race"});
              go({key:"preferencias",label:TITLES.preferencias});
            }}>Trocar raça</button>}
            <button onClick={()=>go({key:"associados",label:TITLES.associados})}>Personalizar planeta</button>
          </>}
        </div>}
        {game.roundEnded && <RoundFinale game={game} planetId={planet.id} groupUrl={WHATSAPP_GROUP_URL} key={game.roundStartAt ?? planet.id}
          next={roundStatus?.at ? {at:roundStatus.at,time:roundStatus.time} : undefined}
          onMuseum={()=>go({key:"museu",label:TITLES.museu})}/>}

        {!classic && <>
        <div className="command-top">
        <div className="status-header">
          <button className="toggle-sidebar" aria-controls="main-menu" aria-expanded={!wide}
            title={wide?"Mostrar menu":"Recolher menu"} aria-label={wide?"Mostrar menu":"Recolher menu"}
            onClick={()=>setWide(!wide)}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <rect x="1.5" y="3" width="17" height="14" rx="2"/>
              <path d="M7 3V17"/><path d={wide?"M11 7l3 3-3 3":"M14 7l-3 3 3 3"}/>
            </svg>
          </button>
          <div className="sh-commander">
            {/* Emblema = a aparência (skin) de planeta escolhida em Associados,
                recortada em círculo. Fallback pro ícone 🪐 se não houver skin. */}
            {modern && planet.skin
              ? <img className="sh-avatar" src={`/art/planets3d/thumbs/${planet.skin}.webp`} alt="" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", border: "1px solid var(--border)" }} />
              : modern && <span className="sh-planet-icon">🪐</span>}
            <div>
              <div className="sh-name">
                <CommanderTitle view={view}/>
                {planet.protection?.active && (
                  <span className="prot-badge has-text" title={`Proteção de novato — ninguém pode te atacar (faltam ${planet.protection.ticksLeft} ticks)`}>
                    🛡️ {planet.protection.ticksLeft}t
                  </span>
                )}
              </div>
              <div className="sh-cargo" data-office={gf.iAmCG ? "cg" : gf.iAmMG ? "mg" : gf.iAmME ? "me" : gf.iAmMD ? "md" : undefined}>{gf.iAmCG ? "Comandante Geral (CG)" : gf.iAmMG ? "Ministro da Guerra (MG)" : gf.iAmME ? "Ministro da Economia (ME)" : gf.iAmMD ? "Ministro da Diplomacia (MD)" : planet.cargo ?? "Comandante"}</div>
            </div>
          </div>
          <details ref={statsPanel} className="command-details" key={section} onKeyDown={e=>{if(e.key==="Escape") e.currentTarget.open=false;}}><summary>Estatísticas</summary>
          <div className="sh-grid">
            <div className="sh-cell"><span>Planeta</span><b>{planet.name}</b></div>
            <div className="sh-cell"><span>Coordenadas</span><b><CoordLink c={planet.coords} /></b></div>
            <div className="sh-cell"><span>Raça</span><b>{view.race.name}</b></div>
            <div className="sh-cell"><span>Roids</span><b>{fmt(planet.roids.total)}</b></div>
            <div className="sh-cell"><span>Pontuação</span><b><ScoreValue score={planet.score} dialogRef={scoreDialog}/></b></div>
            <div className="sh-cell"><span>Ranking</span><b>{planet.rank ? "#"+planet.rank : "—"}</b></div>
            <div className="sh-cell"><span>Tick</span><b>#{game.tickNumber} / {game.roundTicks}{countdown ? ` · ${countdown}` : ""}</b></div>
            {roundStatus && <div className="sh-cell"><span>{roundStatus.label}</span><b>{roundStatus.time}</b></div>}
            <div className="sh-cell"><span>Online</span><b>{view.onlineCount}</b></div>
            <div className="sh-cell"><span>Moral <InfoHint title="Moral">
              A <b>moral</b> vai de <b>0 a 100</b> e começa cheia (100). Ela mexe na sua <b>produção de recursos</b>:
              moral 100 = produção normal; conforme cai, você produz menos (lá embaixo, moral 0, você produz só 70%).<br /><br />
              A moral também afeta sabotagens. Abra “Estabilidade planetária” no Planeta para ver regras e histórico.<br />
              O número <b>entre parênteses ({planet.moralePct}%)</b> é quanto da sua produção a moral está rendendo agora.
            </InfoHint></span><b style={{ color: planet.morale >= 100 ? "#37e07a" : planet.morale >= 70 ? "var(--text)" : "#ff6b6b" }}>{planet.morale} <span style={{ fontWeight: 400, opacity: 0.7, fontSize: 12 }}>({planet.moralePct}%)</span></b></div>
          </div></details>
          {center.bell}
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

        </>}
        {!game.roundEnded && !!view.privateInvites?.length &&
          <PrivateInviteNotice invites={view.privateInvites} onChanged={(privateInvites,joined)=>{
            raceRevision.current++;
            setView(prev=>prev && {...prev,privateInvites});
            if(joined) {
              setRadar(null);
              setGalaxyGoto("");
              setSection("planeta");
            }
            void refresh();
          }}/>}
        {section!=="planeta" && (!classic || section!=="galaxia") && <header className="page-command">
          <SymbolIcon name={symbols[section] ?? "government"}/>
          <div>
            <small>{currentGroup?.title}</small>
            <h1 className="section-title" data-office={officeBySection[section]}>{TITLES[section]}</h1>
          </div>
          <select aria-label="Ir para outra página" value="" onChange={event=>{
            const target=groups.flatMap(group=>group.links).find(item=>menuId(item)===event.target.value);
            if(target)go(target);
          }}>
            <option disabled value="">Ir para…</option>
            {groups.map(group=><optgroup label={group.title} key={group.title}>
              {group.links.map(item=><option key={menuId(item)} value={menuId(item)} disabled={item.key===section && !item.tech}>{item.label}</option>)}
            </optgroup>)}
          </select>
        </header>}

        <PageBoundary key={section} section={section} title={TITLES[section]} renderPage={()=><>
        {hasRurGuide && !welcome && !guideTarget && ["planeta","naves","frotas"].includes(section) && coach()}
        {section === "planeta" && (
          <>
            {normal && !welcome && ((initial && showIntro) || !!view.orientation?.requests) && roundPath("planet")}
            {!initial && !hasRurGuide && !welcome && !game.roundEnded && briefing && briefing===game.roundStartAt &&
              <RoundBriefing view={view} status={roundStatus} groupUrl={WHATSAPP_GROUP_URL}
                onDismiss={()=>setBriefing(null)}
                onOpen={()=>{
                  setBriefing(null);
                  const key=IS_RUR?"tecnologia":"missoes";
                  go({key,label:TITLES[key]});
                }}/>}
            <CommandBrief key={"brief-"+planet.id} priority={center.priority} effects={view.sabotageEffects}
              messages={display.settings.reminders.messages ? unreadMsgs : 0}
              ready={!game.roundEnded && display.settings.reminders.ready ? view.tech.filter(available).length : 0}
              go={key=>go({key,label:TITLES[key]})} openReady={()=>{
                setGuide(undefined); setTreeMode(false); setBranch(""); setTechFilter("ready"); setTechCat(false);
                go({key:"tecnologia",label:TITLES.tecnologia});
              }}/>
            <section className="command-world" aria-label="Visão geral do planeta">
              {modern && <PlanetSky skin={planet.skin||"terra"} coords={planet.coords}/>}
              <Approach radar={radar} home={planet.coords} onOpen={()=>setSection("trafego")}/>
              {modern && <div className="command-globe" aria-hidden="true">
                <MapGuard key={planet.skin} fallback={<img src={"/art/planets3d/thumbs/"+(planet.skin || "terra")+".webp"} alt=""/>}>
                  {matchMedia("(pointer: coarse)").matches ? thumbnail : <Suspense fallback={thumbnail}>
                    <CommandPlanet skin={planet.skin || "terra"}/>
                  </Suspense>}
                </MapGuard>
              </div>}
              <div className="command-info">
                {classic ? <>
                  <h1 className="gw16-title">{planet.name} · {planet.coords}</h1>
                  <table className="gw16-grid"><thead><tr><th>Recurso</th><th>Roids</th><th>Produção / tick</th><th>Estoque</th></tr></thead>
                    <tbody>{RES_META.map(({key,label})=><tr key={key}><td>{label}</td><td>{fmt(planet.roids[key])}</td>
                      <td>+{fmt(planet.productionPerTick[key])}</td><td>{fmt(planet.resources[key])}</td></tr>)}</tbody>
                  </table>
                </> : <>
                <div className="command-location"><SymbolIcon name="galaxy"/> Setor {planet.coords.split(":")[0]} · Paralelo {planet.coords.split(":")[1]} · Slot {planet.coords.split(":")[2]}</div>
                <h1>{planet.name}</h1>
                <div className="command-race">
                  {modern && view.race.key && <img src={`/art/races/${view.race.key}.png`} alt=""/>}
                  {view.race.name} <span> / </span> {view.commander}
                </div>
                <dl>
                  <div><dt>Pontuação</dt><dd><ScoreValue score={planet.score} dialogRef={scoreDialog}/></dd></div>
                  <div><dt>Ranking</dt><dd>{planet.rank ? "#"+planet.rank : "—"}</dd></div>
                  <div><dt>Roids</dt><dd>{fmt(planet.roids.total)}</dd></div>
                  <div><dt>Moral</dt><dd>{planet.morale}%</dd></div>
                </dl>
                </>}
                <div className="command-buttons">
                  <button onClick={()=>{setGalaxyGoto(planet.coords+"#3d#"+Date.now());setSection("galaxia");}}><SymbolIcon name="planet"/>Ver órbita 3D</button>
                  <button onClick={()=>{setGalaxyGoto("");setSection("galaxia");}}><SymbolIcon name="galaxy"/>Galáxia</button>
                  <button onClick={()=>setSection("recursos")}><SymbolIcon name="trees/mineracao"/>Recursos</button>
                </div>
              </div>
            </section>
            <details className="gw-rules">
              <summary>Estabilidade planetária · Moral {planet.morale} · Prontidão {planet.readiness} · Furtividade {planet.stealth}</summary>
              <p><b>Como funciona a moral?</b> Você começa com 100. Cada ponto acrescenta 0,3 ponto percentual à produção mínima de 70%. Hoje sua produção pela moral é de {planet.moralePct}%. A moral também melhora suas sabotagens e a prontidão do planeta.</p>
              <p>Pesquisa ou construção concluída +2, roid iniciado +1 (máximo +5 por tick), nova frota +10. Assumir o comando geral dá +10 e perder o cargo tira 10.</p>
              <p>Ao fim do cerco, vitória dá 5 e derrota tira 3. Capturar roids dá a vitória ao ataque. Sem captura, vence o planeta defensor. Boatos tira 5 e Intrigas Internas tira 10.</p>
              <p>A cada 5 ticks, a moral se aproxima de 70 em um ponto. Em férias, moral, alerta e furtividade ficam congelados. As regras de prontidão e furtividade ficam em Sabotagem.</p>
              <b>Últimas mudanças de moral</b>
              {!planet.moraleHistory?.length ? <p>Ainda não houve alteração.</p> : <ol>{planet.moraleHistory.map((h,i)=>
                <li key={i}><span>Tick {h.tick}</span><span>{h.reason}</span><b>{h.delta>0?"+":""}{h.delta}</b></li>)}</ol>}
            </details>
            <OrbitSummary view={view} radar={radar} shipyard={shipyard} producing={producing}
              go={setSection} openOrbit={coord=>{setGalaxyGoto(coord+"#3d#"+Date.now());setSection("galaxia");}}/>
            <div className="command-heading">
              <h2>Operações</h2>
              <button onClick={()=>setSection("trafego")} className={alerts.underAttack || alerts.galaxyUnderAttack ? "threat":""}>
                <SymbolIcon name="traffic"/>{alerts.underAttack?"Ataque ao planeta":alerts.galaxyUnderAttack?"Ataque no sistema":alerts.incomingDefense?"Reforços a caminho":"Ver tráfego"}
              </button>
            </div>
            {showIntro && !initial && !hasRurGuide && !welcome && !game.roundEnded && <NextMission key={planet.id} feed={missions}
              onOpen={openMission} onList={showMissions}/>}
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
                  <button className="link" onClick={() => toggleIntro(false)}>ocultar</button>
                </div>
                <p>Um tick é um turno do jogo. A cada tick, seu planeta produz recursos e as tarefas na fila avançam.</p>
                {protectionTicks>0 && <p>Proteção de novato por mais <b>{protectionTicks} {protectionTicks===1?"tick":"ticks"}</b>.</p>}
                <div className="intro-links">
                  <button onClick={showMissions}>Ver missões</button>
                  <a href={WHATSAPP_GROUP_URL} target="_blank" rel="noopener noreferrer">Pedir ajuda no WhatsApp do GW ↗</a>
                </div>
                <details><summary>Produção e pesquisa</summary>
                  <p>Em Tecnologia, inicie a construção da Fundição de Metalium e a pesquisa de Propulsores de alta velocidade. As duas filas avançam juntas. Em Recursos, minere asteroides para aumentar sua produção por tick.</p>
                  <p>Em Naves, conclua as Indústrias de Naves para liberar os caças. Depois pesquise Sistema de Múltiplos Propulsores. Ao concluir a pesquisa, você poderá iniciar a Fabricação de Corvetas.</p>
                </details>
                <details><summary>Naves, frotas e combate</summary>
                  <p>Construa naves no hangar, crie uma frota em Frotas e transfira as naves da base para ela.</p>
                  <ul className="intro-steps">
                    <li>Você pode <b>atacar</b> por até 3 ticks ou <b>defender</b> por até 6: no <b>seu sistema</b> só dá pra <b>defender</b> (aliados); em <b>outros sistemas</b> dá pra <b>atacar e defender</b>. Cada nave <b>roider</b> (⛏️) rouba <b>Qarm roids por tick</b> (ex.: Netuno 2/tick); o total por tick é limitado pelo <b>roidcap</b> (fórmula clássica): <b>cap% = 15% × √(pontuação do alvo ÷ pontuação da sua frota de combate)</b>. Ou seja: atacar com frota de valor <b>igual ou menor</b> que o alvo pega o <b>máximo (15%)</b>; quanto <b>mais você esmaga</b> (frota muito maior que o alvo), <b>menos</b> rouba — cai suave até o piso de <b>2%</b>. A <b>pontuação do alvo</b> é a dele <b>inteira</b> (roids, estoque, pesquisa, naves) + as <b>defesas aliadas</b>. Frota <b>só de roiders</b> (sem naves de combate) pega sempre os <b>15%</b>.</li>
                  </ul>
                </details>
                <details><summary>Inteligência e sabotagem</summary>
                  <ul className="intro-steps">
                    <li><b>Inteligência</b> · Treine CO para espionar e CE para defender. Use o Agente Padrão para conhecer a moral e a prontidão antes de sabotar.</li>
                    <li><b>Sabotagem</b> prejudica o alvo (atrasa produção, rouba recurso/tecnologia…) — também é barrada pelo CE de quem você ataca.</li>
                  </ul>
                  <div className="roid-count">💡 A raça dos inimigos é segredo — descubra com um <b>Agente Padrão</b> (Inteligência). Tudo detalhado na <b>Árvore Tecnológica</b> (Ferramentas).</div>
                </details>
              </details>
            ) : (
              <button className="link" style={{ marginBottom: 12 }} onClick={() => toggleIntro(true)}>Mostrar guia</button>
            )}
            <details className="planet-more">
              <summary>Raça · {view.race.name}</summary>
              <div className="race-banner">
              {modern && view.race.img && (
                <ArtImg src={view.race.img} alt={view.race.name} className="race-portrait" placeholder="🛸" onZoom={(s, a) => setZoom({ src: s, alt: a })} />
              )}
              <div>
                <div className="sub" style={{ marginBottom: 8 }}>{view.race.tagline}</div>
                <div className="race-lore">{view.race.lore}</div>
              </div>
              </div>
            </details>
            <details className="planet-more">
              <summary>Ranking dos comandantes ({ranking.length})</summary>
              <div style={{overflowX:"auto"}}>
              <table>
                <thead>
                  <tr><th className="rank-num">#</th><th>Comandante</th><th>Planeta</th><th>Coord.</th><th title="🔵 mesmo sistema · 🟢 aliado">Relações</th><th>Pontuação</th><th>Roids</th></tr>
                </thead>
                <tbody>
                  {ranking.map((r, i) => (
                    <tr key={i} className={r.you ? "rank-me" : undefined}>
                      <td className="rank-num">{r.you && "⭐ "}{i + 1}</td>
                      <td><b>{r.username}</b><MemberCrest rounds={r.memberRounds}/>{r.you && <span className="roid-count" style={{ color: "var(--accent)" }}> (você)</span>}</td>
                      <td>{r.planet}</td>
                      <td>
                        <button className="coord-link" title={`Ver o planeta ${r.coords}`}
                          onClick={() => { setGalaxyGoto(r.coords + "#" + Date.now()); setSection("galaxia"); }}>
                          {r.coords}
                        </button>
                      </td>
                      <td>{r.you ? <span className="roid-count">–</span> : <Relacoes sameGalaxy={r.sameGalaxy} ally={r.ally} iAttack={r.iAttack} attacksMe={r.attacksMe} attacksMyGalaxy={r.attacksMyGalaxy} />}</td>
                      <td><b>{(r.score ?? 0).toLocaleString("pt-BR")}</b></td>
                      <td>{r.roids}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </details>
          </>
        )}

        {section === "recursos" && (
          <section className="economy">
            {miningGoal > 0 && <MiningGuide {...guideActions} goal={miningGoal} total={planet.roids.total}
              canMine={RES_META.some(({key}) => planet.resources[key] >= roidCost(key))}/>}
            <div className="mine-head">
              <h2>Mineração</h2>
              <span>{fmt(planet.roids.total)} roids em atividade</span>
            </div>
            <div className="mine-share" aria-hidden="true">
              {RES_META.map(({key})=><i key={key} data-ore={key} style={{flex:planet.roids[key]}}/>)}
            </div>
            <div className="mine-columns">
              {RES_META.map(({key,label})=>{
                const balance=planet.resources[key];
                const requested=roidQty[key] || 1;
                let limit=0;
                while(limit<1000 && roidTotalCost(key,limit+1)<=balance) limit++;
                const count=Math.min(requested,limit);
                const cost=roidTotalCost(key,count);
                const change=(n:number)=>setRoidQty(q=>({...q,[key]:Math.max(0,Math.min(1000,Math.floor(n)||0))}));
                return <article key={key} data-ore={key}>
                  <header><SymbolIcon name={"resources/"+key}/><h3>{label}</h3>
                    <span>{fmt(planet.roids[key])} roids</span>
                  </header>
                  <div className="mine-rate">+{fmt(planet.productionPerTick[key])} <small>líquido por tick</small></div>
                  <dl>
                    <div><dt>Em estoque</dt><dd>{fmt(balance)}</dd></div>
                    <div><dt>Imposto por tick</dt><dd>{fmt(planet.productionTax[key])}</dd></div>
                    <div><dt>Próximo roid</dt><dd>{fmt(roidCost(key))}</dd></div>
                  </dl>
                  {balance>=30000000 ? <small role="status">Estoque cheio. A produção excedente será perdida.</small> :
                    balance + planet.productionPerTick[key] > 30000000 &&
                      <small role="status">Só cabem mais {fmt(30000000-balance)}. A produção de um tick supera esse espaço.</small>}
                  <div className="mine-order" data-guided={planet.roids.total < miningGoal && limit > 0}>
                    <input data-guide-focus="Localizar quantidade" aria-label={"Quantidade de roids de "+label} type="number" min={1} max={1000} placeholder="1"
                      value={roidQty[key] || ""} onChange={e=>change(e.currentTarget.valueAsNumber)}/>
                    <button disabled={!limit} onClick={()=>change(limit)} aria-label={"Máximo de roids de "+label}>Máx.</button>
                    <button className="mine-buy" disabled={!count || busy!==null} onClick={()=>build(key,count)}>
                      {busy===key?"Minerando…":count>1?"Minerar ×"+count:"Minerar"}
                    </button>
                  </div>
                  <small aria-live="polite">{!limit ? "Faltam "+fmt(roidCost(key)-balance)+" de "+label :
                    <>{count<requested && <strong>Saldo para {count} de {requested}. </strong>}Custo {fmt(cost)} · Restam {fmt(balance-cost)}</>}</small>
                </article>;
              })}
            </div>
            {error && <div role="alert" className="error">{error}</div>}
            <details className="mine-help">
              <summary>Como funciona a mineração?</summary>
              <p>Cada roid produz 250 unidades por tick. A moral ajusta a produção dos roids e os bônus de mineração. O imposto vai para o fundo e o restante entra no estoque, até 30 milhões por recurso. Durante as férias, produção e imposto ficam suspensos.</p>
              <p>Você paga com o próprio recurso. Cada novo roid desse tipo custa mais 1.000 unidades.</p>
            </details>
            <h2>Trocas e doações</h2>
            {(["fund","market"] as const).map(channel=>{
              const fund=channel==="fund";
              const from=fund?fgFrom:mktFrom, to=fund?fgTo:mktTo;
              const setFrom=fund?setFgFrom:setMktFrom, setTo=fund?setFgTo:setMktTo;
              const amount=fund?fgAmt:mktAmt;
              const fee=fund?view.galaxyFund.marketFee:25;
              const locked=fund && view.galaxyFund.marketLocked;
              const percent=100-fee;
              const received=Math.floor(amount*percent/100);
              const balance=planet.resources[from];
              const room=Math.max(0,30_000_000-planet.resources[to]);
              const available=fund ? Math.min(room,view.galaxyFund[to]) : room;
              const best=Math.min(available,Math.floor(balance*percent/100));
              // Menor custo que atinge o maior recebimento possível, com o mesmo arredondamento do servidor.
              const maximum=Math.ceil(best*100/percent);
              const fromLabel=RES_META.find(r=>r.key===from)!.label;
              const toLabel=RES_META.find(r=>r.key===to)!.label;
              const trading=fgBusy || mktBusy;
              const changeAmount=(n:number)=>{
                (fund?setFgErr:setMktErr)("");
                (fund?setFgAmt:setMktAmt)(Number.isFinite(n)?Math.max(0,Math.floor(n)):0);
              };
              const warning=locked ? "O ministro bloqueou as trocas com o fundo. O Mercado Negro continua disponível." :
                !room ? "Estoque de "+toLabel+" cheio." :
                !available ? "O fundo está sem "+toLabel+"." :
                amount>balance ? "Saldo insuficiente. Você tem "+fmt(balance)+" de "+fromLabel+"." :
                !best ? "Saldo insuficiente para receber uma unidade após a taxa." :
                amount>0 && !received ? "Aumente a quantidade para receber pelo menos uma unidade." :
                received>room ? "Só cabem mais "+fmt(room)+" de "+toLabel+". Use Máx. para evitar perdas." :
                received>available ? "O fundo só tem "+fmt(available)+" de "+toLabel+". Use Máx. para ajustar." : "";
              const message=fund?fgErr:mktErr;
              const fields = <>
                <div className="exchange-fields trade-fields">
                  <label>Entregar<select disabled={trading} value={from} onChange={e=>{
                    const next=e.target.value as Resource;
                    changeAmount(0);
                    setFrom(next);
                    if(next===to)setTo(from);
                  }}>{RES_META.map(r=><option key={r.key} value={r.key}>{r.label} ({fmt(planet.resources[r.key])})</option>)}</select></label>
                  <div className="trade-quantity">
                    <label>Quantidade<input type="number" inputMode="numeric" min={1} disabled={trading || locked} placeholder="0" value={amount||""}
                      onChange={e=>changeAmount(e.currentTarget.valueAsNumber)}/></label>
                    <button type="button" disabled={trading || locked || !maximum} title={"Entregar "+fmt(maximum)+" de "+fromLabel}
                      onClick={()=>changeAmount(maximum)}>Máx.</button>
                  </div>
                  <label>Receber<select disabled={trading} value={to} onChange={e=>{setTo(e.target.value as Resource);changeAmount(0);}}>
                    {RES_META.filter(r=>r.key!==from).map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
                  </select></label>
                  <button disabled={!!warning || trading || amount<=0 || from===to} onClick={fund?doTradeFundo:doTradeMN}>
                    {(fund?fgBusy:mktBusy)?"Trocando…":"Trocar"}</button>
                </div>
                <div className="trade-preview" aria-live="polite">
                  {warning ? <strong>{warning}</strong> : amount ? <>
                    <div>Você recebe<b>{fmt(received)} de {toLabel}</b></div>
                    <div>Taxa de {fee}% e arredondamento<b>{fmt(amount-received)}</b></div>
                    <div>Saldo após a troca<b className="trade-balances">
                      <span>{fromLabel} {fmt(balance-amount)}</span>
                      <span>{toLabel} {fmt(planet.resources[to]+received)}</span>
                    </b></div>
                  </> : <span>Você pode receber até <b>{fmt(best)} de {toLabel}</b> por {fmt(maximum)} de {fromLabel}.</span>}
                </div>
                {message && <div className="error" role="alert">{message}</div>}
              </>;
              return fund ? <FundoGalaxia key={channel} stock={view.galaxyFund} resources={planet.resources} refresh={refresh} tick={game.tickNumber}>
                {fields}
              </FundoGalaxia> : <details className="exchange" key={channel}>
                <summary>Mercado Negro<span>Taxa de {fee}%</span></summary>
                <p>Troca direta com taxa fixa de 25%, independente do saldo do fundo.</p>
                {fields}
              </details>;
            })}
          </section>
        )}

        {section === "tecnologia" && (
          <>
            <div className="study-queue">
              {techQueue.map(q=>{
                const cat=view.tech.find(t=>t.key===q.key)?.category;
                return <div key={q.id}>
                  <span>{q.techKind==="research"?"Pesquisa":"Construção"}{cat && " · "+CAT_LABELS[cat]}</span>
                  <b>{q.label}</b>
                  <time>{q.ticksRemaining > 0
                    ? `${q.ticksRemaining} ${q.ticksRemaining===1?"tick":"ticks"} · conclusão #${view.game.tickNumber + q.ticksRemaining}`
                    : "Concluindo…"}</time>
                  <button disabled={q.ticksRemaining===0} onClick={()=>doCancel(q.id,q.label)} aria-label={"Cancelar "+q.label}
                    title="Reembolso proporcional ao tempo restante">Cancelar</button>
                </div>;
              })}
            </div>
            <div className="study-modes">
              <div className="ops-switch" role="group" aria-label="Exibição de tecnologias">
                <button aria-pressed={treeMode} onClick={()=>setTreeMode(true)}>Árvore</button>
                <button aria-pressed={!treeMode} onClick={()=>{setGuide(undefined); setTreeMode(false);}}>Lista</button>
              </div>
              <span role="status">{queueHint()}</span>
              <details><summary>Bônus ativos</summary>
                <p>{RES_META.map(({key,label})=><span key={key}>{label} +{fmt(planet.miningBonus[key])} por tick</span>)}
                <span>Viagem −{planet.travelReduction} ticks</span></p>
              </details>
            </div>
            {error && <div className="error" role="alert">{error}</div>}
            {treeMode ? <TechnologyMap view={view} labels={CAT_LABELS} branches={branches} available={available} busy={shipBusy} upgrade={doUpgrade}
              guide={guideTarget ? {...guideActions, target:guideTarget} : undefined}/> : <>
            {classic && <div className="gw16-tech" role="group" aria-label="Tipo de tecnologia">
              {([undefined,"research","building"] as const).map((kind,i)=>
                <button key={i} aria-pressed={classicTech===kind} onClick={()=>selectClassicTech(kind)}>
                  {["Todas","Pesquisa","Construção"][i]}
                </button>)}
            </div>}
            <div className="research-branches" role="group" aria-label="Áreas de tecnologia">
              {["",...branches].map(cat=>{
                const entries=displayedTech.filter(t=>!cat || t.category===cat);
                if (!entries.length) return null;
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
            </>}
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
          const orders = view.queue.filter(q=>q.kind==="ship").sort((a,b)=>a.ticksRemaining-b.ticksRemaining);
          const nextDelivery = orders[0]?.ticksRemaining;
          const shipCount = (n:number) => fmt(n)+(n===1?" nave":" naves");
          const suggested = guideTarget === "ship" ? firstShip(view)
            : hasRurGuide && !guideTarget && !orders.length && !view.units.some(u=>u.total>0) ? starterShip(view) : undefined;
          return (
          <>
            {guideTarget === "ship" && <ShipGuide {...guideActions} view={view} unit={suggested}
              quantity={suggested ? qty[suggested.name] || 1 : 1}
              locate={() => {
                if (!suggested) return;
                if (!visibleUnits.includes(suggested)) {
                  setShipModel(suggested.name); setShipClasses([]); setShipFilter("all");
                }
                requestAnimationFrame(() => shipOrder.current?.scrollIntoView({ block:"center", inline:"nearest" }));
              }}
              factory={() => {
                setGuide({section:"tecnologia", target:"fundicaoCacas"}); setTreeMode(true);
                go({key:"tecnologia", label:TITLES.tecnologia});
              }}/>}
            {freeze && (
              <div className="panel" style={{ borderColor: "var(--danger)", background: "rgba(255,80,80,0.08)" }}>
                <h2 style={{ color: "var(--danger)", margin: 0 }}>🏭🚫 Produção de naves sabotada</h2>
                <div className="roid-count" style={{ marginTop: 6 }}>
                  Sua linha de produção de naves está <b style={{ color: "#ffd9d9" }}>paralisada</b> por sabotagem (Blackout/Vírus Industrial).
                  Os lotes mantêm o progresso e o valor de reembolso durante a pausa. Novos lotes aguardam a retomada.
                  <br />Volta a produzir em <b style={{ color: "var(--danger)" }}>{freeze.ticksRemaining}t</b>.
                </div>
              </div>
            )}
            {/* Fila de produção no TOPO (pedido do lythorf). */}
            {orders.length > 0 && (
              <div className="panel" style={{ borderColor: freeze ? "var(--danger)" : "var(--accent)" }}>
                <h2>Em produção · {shipCount(orders.reduce((sum,q)=>sum+q.quantity,0))}</h2>
                <div id="rur-production" className="hangar-next">Próxima entrega · Tick #{view.game.tickNumber+nextDelivery}
                  <b>{shipCount(orders.filter(q=>q.ticksRemaining===nextDelivery).reduce((sum,q)=>sum+q.quantity,0))}</b>
                </div>
                <details className="hangar-timeline"><summary>Linha do tempo · {orders.length} {orders.length===1?"lote":"lotes"}</summary>
                  <ShipTimeline items={orders} />
                </details>
                {orders.map((q) => (
                  <div className="roid-row" key={q.id} style={{ alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      {q.shipClass && <ShipIcon name={q.shipClass} size={36} />}
                      <div>
                        <b>{fmt(q.quantity)} × {q.shipClass ?? q.label}</b>
                        {freeze ? (
                          <div className="roid-count" style={{ color: "var(--danger)" }}>⏸️ sabotado — retoma em <b>{freeze.ticksRemaining}t</b>, conclui em <b>{q.ticksRemaining}t</b></div>
                        ) : (
                          <div className="roid-count">Tick #{view.game.tickNumber+q.ticksRemaining} · {q.ticksRemaining}t</div>
                        )}
                      </div>
                    </div>
                    <button className="btn-danger" disabled={q.ticksRemaining===0} onClick={() => doCancel(q.id, q.label)} title="Cancelar — reembolso proporcional ao tempo que falta" style={{ padding: "2px 10px", fontSize: 11 }}>{q.ticksRemaining===0?"Concluindo…":"Cancelar"}</button>
                  </div>
                ))}
              </div>
            )}
            <div className="panel dock-panel">
              <div className="ops-head">
                <h2>Hangar · {view.race.name}</h2>
                <div className="ops-switch" aria-label="Visualização">
                  <button aria-pressed={!shipTable} onClick={()=>setShipTable(false)}>Galeria</button>
                  <button aria-pressed={shipTable} onClick={()=>setShipTable(true)}>Tabela</button>
                </div>
              </div>
              <ShipComparison units={view.units} stock={planet.resources} onZoom={(src,alt)=>setZoom({src,alt})}/>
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
                {!shipTable && <button type="button" className="dock-specs" aria-pressed={shipSpecs} onClick={()=>setShipSpecs(!shipSpecs)}>
                  {shipSpecs?"Ocultar ficha técnica":"Mostrar ficha técnica"}
                </button>}
                {(shipClasses.length > 0 || shipModel || shipFilter !== "all") &&
                  <button type="button" className="link" onClick={()=>{setShipClasses([]);setShipModel("");setShipFilter("all");}}>Limpar filtros</button>}
              </div>
              {!visibleUnits.length && <p>Nenhum modelo encontrado.</p>}
              <div className="dock-scroll">
              <table className={shipTable?"dock-list":"dock-gallery"} data-specs={shipSpecs}>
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
                      {grp.units.map((u) => {
                        const max = affordableShips(u,planet.resources);
                        const amount = qty[u.name] || 1;
                        const missing = RES_META.filter(({key})=>u.cost[key]*amount>planet.resources[key]);
                        return (
                    <tr key={u.name} className={u.unlocked || u.captured ? "" : "dock-locked"}>
                      <td>
                        <div className="ship-cell" data-class={u.classe}>
                          {(modern || !shipTable) && <ArtImg src={u.img} alt={u.name} className="ship-thumb" placeholder="◇" onZoom={(s, a) => setZoom({ src: s, alt: a })} />}
                          <span><b>{u.name}</b>{u.roider && <span style={{ color: "var(--carbonum)" }}> ⛏️</span>}</span>
                          {(modern || !shipTable) && shipModels.has(u.name) && <div className="dock-model">
                            <button type="button" onClick={()=>setZoom({src:u.img,alt:u.name})}>Ver em 3D</button>
                            <button type="button" onClick={()=>setZoom({src:u.img,alt:u.name,launch:true})}>Ver decolagem</button>
                          </div>}
                          {!shipTable && <small className="dock-stock">Base {fmt(u.count)} · Em frotas {fmt(u.total-u.count)}</small>}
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
                            <div ref={suggested === u ? shipOrder : undefined} data-guide-ship={suggested === u} className="hangar-order">
                              <input
                                aria-label={`Quantidade de ${u.name}`} type="number" inputMode="numeric" min={1} placeholder="1" value={qty[u.name] || ""}
                                disabled={shipBusy!==null}
                                onChange={e => setQty({...qty, [u.name]:Math.min(100_000_000, Math.max(0,Math.floor(e.currentTarget.valueAsNumber)||0))})}
                              />
                              <button aria-label={"Máximo de "+u.name} title={"Máximo: "+fmt(max)} disabled={!max || shipBusy!==null}
                                onClick={()=>setQty({...qty,[u.name]:max})}>Máx.</button>
                              <button data-guide-focus="Localizar construção" aria-label={`Construir ${u.name}`} disabled={shipBusy !== null || amount>max} onClick={() => doBuildUnit(u.name)}>
                                {shipBusy === u.name ? "..." : "Construir"}
                              </button>
                            </div>
                            <div className="hangar-estimate">
                              Máx. {fmt(max)}{amount<=max && " · Entrega #"+(view.game.tickNumber+u.ticks+(freeze?.ticksRemaining??0))}
                              {amount>1 && <div>Lote · {RES_META.filter(({key})=>u.cost[key]>0).map(({key,label})=>fmt(u.cost[key]*amount)+" "+label[0]).join(" / ")}</div>}
                              {!!missing.length && <strong>Falta · {missing.map(({key,label})=>fmt(u.cost[key]*amount-planet.resources[key])+" "+label).join(" · ")}</strong>}
                            </div>
                          </div>
                        ) : u.captured ? (
                          <span className="roid-count" title="nave de outra raça, assimilada — não dá pra construir, mas pode carregar em frota">🛸 capturada</span>
                        ) : (
                          <span className="roid-count">Requer fábrica da classe</span>
                        )}
                      </td>
                    </tr>
                      );})}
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

        {section==="missoes" && normal && <>
          {roundPath("missions")}
          <Mentoring key={planet.id+"-"+game.roundStartAt} jump={mentorJump} requests={view.orientation!.requests} onMessage={openMessage}/>
        </>}
        {section === "missoes" && <Missoes feed={missions} groupUrl={WHATSAPP_GROUP_URL} onOpen={openMission}/>}
        {section === "enquetes" && <Enquetes />}

        {section === "galaxia" && <Galaxy view={view} radar={radar?.fleets} standings={rankFailed ? undefined : standings} guide={guideTarget === "galaxy" ? guideActions : undefined} gotoCoords={galaxyGoto} onChanged={refresh} onMessage={openMessage} />}

        {section === "frotas" && <Frotas view={view} standings={rankFailed ? undefined : standings} guide={activeGuide}
          focusPanel={fleetFocus} onLocated={()=>setFleetFocus(undefined)} onChanged={refresh} />}

        {section === "trafego" && <Trafego systemCoord={planet.coords.split(":").slice(0,2).join(":")} onGoto={(c) => { setGalaxyGoto(c + "#" + Date.now()); setSection("galaxia"); }} />}

        {section === "combates" && <Combats />}

        {section === "votacao" && <Votacao guide={activeGuide} />}
        {section === "cargoCG" && <CargoCG
          onOpen={key => go({key, label:TITLES[key]})}
          onMessage={openMessage} />}
        {section === "cargoME" && <CargoME tick={game.tickNumber} />}
        {section === "cargoMG" && <CargoMG />}
        {section === "cargoMD" && <CargoMD />}
        {section === "economia" && <InfoEconomia />}

        {section === "noticias" && <Noticias guide={activeGuide} />}

        {section === "aliancas" && <Aliancas guide={activeGuide} myPlanetId={planet.id} recruitment={normal}
          onChat={()=>go({key:"chatAlianca",label:TITLES.chatAlianca})}
          onMessage={openMessage} />}
        {section === "ranking" && <Ranking data={standings} failed={rankFailed}
          historyKey={`gw-ranking-${planet.id}-${view.game.roundStartAt}`}/>}

        {section === "associados" && <Associados onChanged={refresh} started={game.tickNumber > 0} />}
        {section === "museu" && <Museu standings={rankFailed ? undefined : standings} />}
        {section === "preferencias" && <Preferencias view={view} focusRace={guideTarget==="race"} onChanged={next=>{
          if(next) {
            raceRevision.current++;
            setView(next);
            setNewsUnread(next.newsUnread ?? 0);
            setShipModel(""); setShipClasses([]); setQty({});
          }
          void refresh();
        }} />}

        {section === "forum" && !IS_RUR && <Universe state={universe} view={view}/>}

        {section === "forumgalaxia" && (() => {
          // Key do fórum = galaxyId(setor, paralelo), igual ao servidor ((setor-1)*6+paralelo).
          // Antes usava só o setor (gal-7), dava "Fórum de outra galáxia" e misturava galáxias.
          const [setor, paralelo] = planet.coords.split(":").map(Number);
          const galId = (setor - 1) * 6 + paralelo;
          return <Forum board={{ key: `gal-${galId}`, name: `Fórum do Sistema ${setor}:${paralelo}` }} />;
        })()}

        {activeRoom && <Chat myName={view.commander} active={activeRoom} rooms={availableRooms}
          onOpen={key=>go({key,label:TITLES[key]})}/>}

        {section === "mensagens" && <Mensagens initialTo={pmTo} botDefense={!!pmTo && pmTo===defenseTo} guide={activeGuide} />}

        {section === "sabotagem" && <Sabotagem view={view} guide={activeGuide} onChanged={refresh} />}

        {section === "intel" && <Inteligencia guide={activeGuide} onChanged={refresh} />}

        </>}/>
        <AdBanner variant="partners" placement="game" />
        <VersionBadge />
      </main>

      {/* Lightbox: clique na arte amplia; clique em qualquer lugar (ou Esc/X) fecha */}
      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)}>
          <button className="lightbox-close" onClick={() => setZoom(null)} aria-label="Fechar">✕</button>
          <HangarZoom {...zoom} skin={planet.skin || "terra"}/>
          <div className="lightbox-cap">{zoom.alt}</div>
        </div>
      )}

    </div>
    </DisplayContext.Provider>
    </CoordNavContext.Provider>
  );
}

const ShipScene = lazy(() => import("../components/ShipScene"));
function HangarZoom({ src, alt, launch, skin }: { src: string; alt: string; launch?:boolean; skin:string }) {
  const model = shipModels.get(alt);
  const photo = <img src={src} alt={alt} onClick={e => e.stopPropagation()} />;
  if (!model) return photo;
  return (
    <Suspense fallback={photo}>
      <ShipScene initialLaunch={launch} skin={skin} key={model} model={model} fallback={photo} />
    </Suspense>
  );
}
