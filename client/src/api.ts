// Cliente HTTP fininho para a API do jogo.

const TOKEN_KEY = "gw_token";

export interface AutomationRow {
  id: string; commander: string; planet: string; coords: string;
  status: "review" | "watch" | "sample" | "normal";
  score: number; days: number; orders: number; alerts: number; matches: number;
  medianMs: number | null; last: number | null;
  reasons: {title: string; detail: string; points: number; times: number[]}[];
  timeline: {
    at: number; tick: number; alert: string; recent: boolean; push: boolean;
    order: string | null; delay: number | null;
  }[];
}
export interface AutomationReport {
  now: number; days: number; truncated: boolean; firstAt: number | null; rows: AutomationRow[];
}

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(t: string) {
  try { localStorage.setItem(TOKEN_KEY, t); }
  catch { throw new Error("Não foi possível salvar a sessão. Libere o armazenamento deste site no navegador e tente entrar novamente."); }
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // TIMEOUT obrigatório: sem isso, um fetch que fica pendurado (servidor reiniciando no
  // deploy, proxy segurando a conexão, resposta que nunca termina) deixava a promise
  // pendente pra SEMPRE — e o jogo travava em "Carregando o universo..." sem cair no
  // catch (bug do RUR). Com AbortController vira erro em 20s e a UI mostra "tentar de novo".
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...options, headers, signal: ctrl.signal });
  } catch (e: any) {
    if (e?.name === "AbortError") throw new Error("O servidor demorou demais pra responder. Tente de novo.");
    throw new Error("Falha de conexão com o servidor. Verifique a internet e tente de novo.");
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Erro ${res.status}`);
  return data as T;
}

export type Resource = "metalium" | "carbonum" | "plutonium";

// Modos do jogo (instâncias separadas). Detecta o RUR pelo subdomínio.
export const MAIN_URL = "https://galacticwar.com.br";
export const RUR_URL = "https://rur.galacticwar.com.br";
// Campanha Solo (single-player, estática): chamariz pra treinar sozinho.
export const CAMPANHA_URL = "https://campanha.galacticwar.com.br";
export interface MarketingRow {
  channel:string; visits:number; clicks:number; starts:number; profiles:number; planets:number; players:number;
  cents:number|null; returns:{day:number;eligible:number;returned:number}[];
}
export type MarketingReport={round:string;now:string;rows:MarketingRow[]};
// Link de convite do Discord da comunidade. Deixe "" pra esconder os botões.
// Quando criar o servidor, cole aqui o link (ex.: "https://discord.gg/abc123").
export const DISCORD_URL = "";
export const IS_RUR = typeof window !== "undefined" && window.location.hostname.startsWith("rur.");
// Intervalo de auto-refresh das telas. No RUR o tick é de 5s, então precisa ser
// quase em tempo real; no jogo principal (tick 60s) 10s basta.
export const REFRESH_MS = IS_RUR ? 1500 : 10000;

export interface RaceInfo {
  key: string;
  name: string;
  tagline: string;
  lore: string;
  img?: string;
  strengths?: string[];
  weaknesses?: string[];
  charImg?: string;
  ships?: { name: string; classe: string; roider: boolean }[];
}

// Nave real da tabela oficial.
export interface UnitItem {
  name: string;
  race: string;          // Humana/Daharan/Rakshasa/c-Mech/Insecta
  img: string;           // /art/ships/<slug>.png
  classe: string;        // Ca/Co/Fr/De/Cr/Na/Ro
  classeLabel: string;   // Caça/Corveta/...
  tipo: string;          // Normal/PEM/Invisivel/Assimiladora/Inseto/Roider
  roider: boolean;
  alvos: string[];       // classes que ela acerta
  stats: { ini: number; agi: number; varm: number; qarm: number; pfog: number; fusel: number; rp: number; tec: number; comb: number };
  travelTec: number; // TEC efetivo dentro da galáxia (com propulsão)
  cost: Record<Resource, number>;
  ticks: number;
  count: number;        // quantas estão na BASE (usado pela Frotas pra transferir)
  total: number;        // total que você tem: base + todas as frotas
  unlocked: boolean;
  captured?: boolean; // nave de outra raça (assimilada) — só pra carregar em frota
}

export interface QueueItem {
  id: string;
  kind: "ship" | "tech" | "agent";
  techKind: "research" | "building" | null;
  shipClass: string | null;
  key: string | null;
  label: string;
  quantity: number;
  ticksRemaining: number;
  refund?: { metalium: number; carbonum: number; plutonium: number };
}

export type TechCategory = "mineracao" | "tec" | "espionagem" | "sabotagem" | "naves";

export interface TechItem {
  key: string;
  name: string;
  category: TechCategory;
  unlocksSabotages?: string[];
  kind: "research" | "building";
  desc: string;
  level: number;
  max: number;
  maxed: boolean;
  cost: Record<Resource, number> | null;
  ticks: number | null;
  reqsMet: boolean;
  requires: { name: string; level: number }[];
  affordable: boolean;
  canStart: boolean;
}

export interface HallChampion {
  position: number; commander: string; planet: string; coords: string;
  race: string | null; roids: number; score: number;
}
export interface HallGroup { position:number; name:string; code:string; members:number; score:number }
export interface HallRound {
  round: number; endedAt: string; top: HallChampion[];
  alliances?: HallGroup[]; galaxies?: HallGroup[];
}

export interface ScoreBreakdown {
  total: number;
  points: { ships: number; fleetSlots: number; stored: number; roids: number; agents: number; research: number };
  counts: { stock: number; roids: number; agents: number; evolutions: number; fleetSlots: number };
  fleetSlotsScored: boolean;
}

export interface CampaignOverview {
  days:number; now:string; total:number; existing:number; eligible:number; returned:number; inactive:number;
  steps:Array<{min:number;reached:number;inactive:number}>;
  rurClick:number; mainClick:number; rur:number; normal:number; viaRur:number;
}

export interface RurReport {
  initialScore:number; initialRoids:number; firstAttackTick:number|null; targets:number; captured:number;
}

export type MentorFocus="geral"|"economia"|"frotas"|"aliancas";
export type MentorCommand=
  | {action:"offer";focus:MentorFocus} | {action:"pause"}
  | {action:"ask";mentorId:string} | {action:"accept"|"end";id:string};
export type MentoringView={
  capacity:number; onVacation:boolean; offer:{open:boolean;focus:MentorFocus}|null;
  mentors:{id:string;commander:string;focus:MentorFocus}[];
  links:{id:string;teaching:boolean;accepted:boolean;restricted:boolean;commander:string;planet:string;coords:string|null}[];
};
export type RetentionView={
  total:number;since:string|null;windows:{day:number;eligible:number;returned:number}[];
};

export type AccountColors = {accent:number;tone:number;navigation:number};
export type AccountAppearance = {colors:AccountColors|null;revision:number};
export interface PlanetView {
  appearance?: AccountAppearance;
  privateInvites?: PrivateView["invites"];
  orientation?:{elapsed:number;until:number;requests:number};
  rur?: {
    firstAttackTick:number|null; docked:number; loaded:boolean;
    arrivalTick:number|null; launchTick:number|null;
  };
  commander: string;
  memberRounds?: number;
  commanderAvatar: string | null;
  commanderTitle: string;
  onlineMs: number; // tempo total online no GW
  race: RaceInfo & {
    traits: Record<string, unknown>;
    table: string; // rótulo da raça na tabela de naves ("Humana", "c-Mech"...)
  };
  planet: {
    id: string;
    name: string;
    coords: string;
    skin: string; // aparência do planeta escolhida em Associados (/art/planets/<skin>.jpg)
    resources: Record<Resource, number>;
    roids: Record<Resource, number> & { total: number };
    productionPerTick: Record<Resource, number>;
    productionTax: Record<Resource, number>;
    nextRoidCost: Record<Resource, number>; // custo do próximo roid de cada recurso, pago no PRÓPRIO recurso
    miningBonus: Record<Resource, number>;  // bônus FLAT de produção das minas
    travelReduction: number;                // ticks reduzidos no tempo de viagem
    score: number;
    scoreBreakdown?: ScoreBreakdown;
    rank: number | null;
    cargo: string | null;
    fleetSlots: number;
    fleetsActive: number;
    nextFleetSlotCost: Record<Resource, number> | null;
    nextFleetSlotScore?: { points: number; change: number } | null;
    autoExiles: number;
    onVacation: boolean;
    morale: number;
    moralePct: number;
    readiness: number; stealth: number; alertBonus: number;
    moraleHistory: {tick: number; delta: number; reason: string}[];
    protection: { active: boolean; ticksLeft: number };
  };
  agents: {
    counts: Record<string, number>;
    protection: { ce: number; needed: number; shielded: boolean; roids: number; roidsPerCE: number };
  };
  mustChooseRace: boolean;
  onlineCount: number;
  newsUnread: number;
  progressResetAt?: string | null;
  admin: boolean;
  galaxyFund: { metalium: number; carbonum: number; plutonium: number; taxRate: number; marketFee: number; marketLocked: boolean; iAmCG?: boolean; iAmME?: boolean; iAmMG?: boolean; iAmMD?: boolean };
  tech: TechItem[];
  effects: { espionage: number };
  sabotageEffects: { kind: string; pct: number; label: string; ticksRemaining: number }[];
  units: UnitItem[];
  queue: QueueItem[];
  game: {
    tickNumber: number;
    lastTickAt: string | null;
    tickIntervalSeconds: number;
    roundTicks: number;
    roundEnded: boolean;
    preparing?: boolean;
    roundStartAt: string | null;
    nextRoundStartAt: string | null;
  };
}

export interface GovMember { id: string; name: string; commander: string; coords: string; votes: number; banVotes?: number;
  donation?: { recv: number; cap: number; canReceive: number; resetIn: number } }
export interface GovView {
  galaxy: number;
  galaxyCoord?: string;
  myPlanetId?: string;
  galaxyName: string | null; flag: string | null;
  cg: string | null; cgId: string | null;
  me: string | null; meId: string | null;
  mg: string | null; mgId: string | null;
  md: string | null; mdId: string | null;
  taxRate: number;
  taxPerResource: { metalium: number; carbonum: number; plutonium: number };
  taxMode: "single" | "perResource";
  marketFee: number;
  marketLocked: boolean;
  fund: Record<Resource, number>;
  treaties: {
    other: number; otherCoord?: string; status: string; proposedByMe: boolean;
    startTick?: number | null; endTick?: number | null;
    startISO: string | null; endISO: string | null; indefinite: boolean;
    phase: "pending" | "scheduled" | "active" | "ended";
  }[];
  iAmCG: boolean; iAmME: boolean; iAmMG: boolean; iAmMD: boolean;
  myVote: string | null;
  myBanVote?: string | null; banNeeded?: number; banEnabled?: boolean; banMinMembers?: number;
  members: GovMember[];
  donations?: { from: string; to: string; metalium: number; carbonum: number; plutonium: number; tick: number }[];
}

export interface AllianceMemberView { planetId: string; role: string; name: string; commander: string; coords: string }
export interface AllianceView {
  recruitment?:string|null;
  openings?:{id:string;name:string;tag:string;message:string;vacancies:number}[];
  inAlliance: boolean;
  myRequests?: { requestId: string; allianceId: string; name: string; tag: string; message?:string|null }[]; // pedidos pendentes DELE (sem aliança)
  id?: string; name?: string; tag?: string; maxMembers?: number;
  myRole?: string; canInvite?: boolean; isLeader?: boolean; canManage?: boolean;
  orders?: string | null; ordersBy?: string | null; ordersAt?: string | null;
  members?: AllianceMemberView[];
  pending?: { requestId: string; planetId: string; name: string; commander: string; message?:string|null }[]; // pedidos recebidos (TL/HC veem)
}
export interface AttackBoardView {
  locked: boolean;
  canManage: boolean;
  myPlanetId: string;
  targets: {
    id: string; coord: string; targetName: string | null; note: string | null; createdBy: string;
    intelHash: string | null;
    ownerPlanetId: string | null; shared: boolean; iAmOwner: boolean; mineClaimed: boolean;
    claimers: { planetId: string; name: string; coords: string; isOwner: boolean }[];
  }[];
}
export interface AllianceIntelItem {
  id: string; spyHash: string; targetCoords: string; targetName: string; agent: string; sharedBy: string; tick: number; at: string;
}
export const ROLE_LABEL: Record<string, string> = {
  lider: "TL (Tag Leader)", alto_comando: "Alto Comando", dc: "DC (Defense Commander)", ac: "AC (Attack Commander)", scanner: "Scanner", porta_voz: "Porta-Voz", recruta: "Recruta",
};
export const ALLIANCE_ROLES = ["lider", "alto_comando", "dc", "ac", "scanner", "porta_voz", "recruta"];

export type PairFilter = "all" | "blocked" | "review" | "allowed";
type PairAccount = {id:string; commander:string; coords:string|null; lastSeen:string};
type NetworkAccess = {firstSeen:string;lastSeen:string;hits:number};
export type AccountPair = {
  pair:[PairAccount,PairAccount]; signals:string[]; networkCount:number; networks:{a:NetworkAccess;b:NetworkAccess}[];
  status:Exclude<PairFilter,"all">; exception:string|null;
  history:{at:string;reviewer:string;allowed:boolean;reason:string}[];
};
export type AdminContact = {
  username:string; fullName:string|null; email:string; whatsapp:string|null; createdAt:string; lastSeen:string;
  race:string; raceName:string|null; planet:string|null; coords:string|null; registered:boolean;
  registeredAt:string|null; activity:"online"|"today"|"away";
};
export type AdminRoundData = {
  title:string; now:number; startsAt:number|null; tick:number; ended:boolean;
  beta:import("../../server/src/game/beta2").BetaRegistration|null;
  enrolled:number; online:number; active:number; slots:number; privateSlots?:number; available:number|null; mixed?:boolean;
  races:{key:string;name:string;players:number}[];
  systems:{coord:string;private:boolean;autonomous?:boolean;reservedFor?:"ia"|"private";players:number;occupied:number}[];
};

export type UniversePost = { post:number; title:string; author:string; at:number };
export type UniverseNotice = UniversePost & { reason:"reply"|"mention"|"quote" };
export type UniverseFeed = {
  enabled:boolean; linked:boolean; profile?:string|null;
  topics?:UniversePost[]; notices?:UniverseNotice[];
};
export const api = {
  universeForum: (alerts:boolean) => request<UniverseFeed>(alerts ? "/universe?alerts=1" : "/universe", {cache:"no-store"}),
  universeTicket: (intent:"link"|"register"|"open", post:number) =>
    request<{ticket:string}>("/universe/ticket",{method:"POST",body:JSON.stringify({intent,post})}),
  universeRead: (post:number) => request("/universe/read",{method:"POST",body:JSON.stringify({post})}),
  universeUnlink: () => request("/universe/link",{method:"DELETE"}),
  meta: () => request<{ tickIntervalSeconds: number; roundTicks: number; roundDurationMinutes: number; startTimes: string[]; dailySchedule?: boolean }>("/meta"),

  races: () => request<{ races: RaceInfo[] }>("/auth/races"),
  registration: () => request<{
    registration: ReturnType<typeof import("../../server/src/game/beta2").beta2Registration>;
  }>("/auth/registration", {cache:"no-store"}),

  hall: () => request<{ rounds: HallRound[] }>("/auth/hall"),
  roundResults: () => request<{
    rur?:RurReport|null;
    total:number;
    personal:Pick<HallChampion,"position"|"planet"|"score"|"roids"> | null;
    top:HallChampion[]; alliances:HallGroup[]; galaxies:HallGroup[];
  }>("/game/round-results"),

  register: (body: {
    marketing?: {id:string;channel:string;stage:string;clicked:boolean};
    email: string;
    username: string;
    password: string;
    planetName?: string;
    preposition?: string;
    race: string;
    whatsapp: string;
    fullName: string;
  }) => request<{ token: string; username: string }>("/auth/register", {
    method: "POST",
    body: JSON.stringify(body),
  }),

  login: (body: { login: string; password: string }) =>
    request<{ token: string; username: string; enrollmentEmail?: string; enrollmentLogin?: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  forgotPassword: (login: string) =>
    request<{ ok: true }>("/auth/forgot", { method: "POST", body: JSON.stringify({ login }) }),
  resetPassword: (token: string, password: string) =>
    request<{ ok: true }>("/auth/reset", { method: "POST", body: JSON.stringify({ token, password }) }),

  me: (visit=false) => request<PlanetView>(visit?"/game/me?visit=1":"/game/me"),
  saveColors: (colors:AccountColors,initial=false) =>
    request<AccountAppearance>("/game/account/colors",{method:"POST",body:JSON.stringify({colors,initial})}),
  mentoring: (command?:MentorCommand)=>request<MentoringView>("/game/community/mentoring",
    command?{method:"POST",body:JSON.stringify(command)}:{cache:"no-store"}),
  retention: ()=>request<RetentionView>("/game/community/retention",{cache:"no-store"}),
  recruit: (allianceId:string,message:string|null)=>request<AllianceView>("/game/community/recruitment",
    {method:"POST",body:JSON.stringify({allianceId,message})}),

  buildRoid: (resource: Resource, count = 1) =>
    request<PlanetView>("/game/roids/build", {
      method: "POST",
      body: JSON.stringify({ resource, count }),
    }),

  upgrade: (key: string) =>
    request<PlanetView>("/game/upgrade", { method: "POST", body: JSON.stringify({ key }) }),

  buildUnit: (name: string, quantity: number) =>
    request<PlanetView>("/game/units/build", {
      method: "POST",
      body: JSON.stringify({ name, quantity }),
    }),

  galaxy: (galaxy: number, system: number) =>
    request<{
      autonomous?: boolean;
      privateSystem?: boolean;
      reservedFor?: "ia" | "private";
      sectors?: number;
      galaxy: number;
      system: number;
      name: string | null;
      flag: string | null;
      score: number;
      rank: number | null;
      morale: number | null;
      agents: { P: boolean; M: boolean; T: boolean; D: boolean };
      slots: {
        slot: number;
        occupied: boolean;
        isBot?: boolean;
        reservedBot?: boolean;
        planetId?: string;
        name?: string;
        preposition?: string;
        commander?: string;
        memberRounds?: number;
        skin?: string;
        race?: string | null;
        raceTag?: string | null;
        allianceTag?: string | null;
        roids?: number;
        score?: number;
        rank?: number;
        online?: boolean | null;
        idleMs?: number | null;
        protected?: boolean;
        role?: "cg" | "me" | "mg" | "md" | null;
      }[];
    }>(`/game/galaxy/${galaxy}/${system}`),

  travel: (galaxy: number, system: number, slot: number) =>
    request<{ penalty: 0 | 2 | 4 }>(`/game/travel/${galaxy}/${system}/${slot}`),

  spy: (galaxy: number, system: number, slot: number, agent: "P" | "M" | "T" | "D") =>
    request<{ intel?: any; failed?: boolean; error?: string; hash?: string }>("/game/spy", { method: "POST", body: JSON.stringify({ galaxy, system, slot, agent }) }),

  agents: () =>
    request<{
      race: string;
      catalog: { key: string; name: string; desc: string; level: number; offensive: boolean; cost: Record<Resource, number>; ticks: number; unlocked: boolean; count: number }[];
      protection: { ce: number; needed: number; shielded: boolean; roids: number; roidsPerCE: number };
      resources: Record<Resource, number>;
      training: { id: string; key: string; quantity: number; ticksRemaining: number }[];
    }>("/game/agents"),
  buildAgent: (key: string, quantity: number) =>
    request<PlanetView>("/game/agents/build", { method: "POST", body: JSON.stringify({ key, quantity }) }),
  spyLookup: (hash: string) =>
    request<{ hash: string; targetName: string; targetCoords: string; agent: string; tick: number; intel: any }>(`/game/spy/lookup/${encodeURIComponent(hash)}`),

  sabotage: () => request<{
    stealth: number; morale: number; readiness: number;
    all: { base: number; stealthCost: number; key: string; name: string; building: string; desc: string; ticks: number; plut: number }[];
    available: string[];
    pending: { id: string; key: string; name: string; coords: string; commander: string | null; tec: number; refund: number }[];
    history: { id: string; key: string; name: string; target: string; coords: string; commander: string | null; success: boolean; detail: string; tick: number }[];
    busyKeys?: string[]; // tipos com sabotagem em andamento (não dá pra lançar outra do mesmo tipo)
    tick: number; cooldownLeft: number; cooldownUntilTick: number;
  }>("/game/sabotage"),
  sabotageRun: (galaxy: number, system: number, slot: number, key: string) =>
    request<{ success?: boolean; message?: string }>("/game/sabotage", { method: "POST", body: JSON.stringify({ galaxy, system, slot, key }) }),
  sabotageCancel: (orderId: string, tick: number) =>
    request<{ ok: boolean; refund: number; message: string }>("/game/sabotage/cancel", { method: "POST", body: JSON.stringify({ orderId, tick }) }),

  govName: (name: string) =>
    request<GovView>("/game/galaxy/name", { method: "POST", body: JSON.stringify({ name }) }),

  govFlag: (image: string) =>
    request<GovView>("/game/galaxy/flag", { method: "POST", body: JSON.stringify({ image }) }),

  news: () => request<{ news: { tick: number; message: string }[] }>("/game/news"),
  newsSeen: () => request<{ ok: boolean }>("/game/news/seen", { method: "POST" }).catch(() => {}),
  markSeen: (what: "tools" | "galaxy" | "alliance") => request<{ ok: boolean }>(`/game/seen/${what}`, { method: "POST" }).catch(() => {}),

  forum: () => request<{ forums: { key: string; cat: string; name: string; desc: string; topics: number; messages: number; last: { authorName: string; memberRounds?: number; at: string } | null }[] }>("/game/forum"),
  forumTopics: (key: string) => request<{ topics: { id: string; title: string; author: string; memberRounds?: number; createdAt: string; bumpedAt: string; replies: number }[] }>(`/game/forum/topics/${key}`),
  forumCreateTopic: (key: string, title: string, body: string) =>
    request<{ id: string }>(`/game/forum/topics/${key}`, { method: "POST", body: JSON.stringify({ title, body }) }),
  forumTopic: (id: string) => request<{ id: string; forum: string; title: string; canDelete: boolean; posts: { author: string; memberRounds?: number; body: string; at: string }[] }>(`/game/forum/topic/${id}`),
  forumReply: (id: string, body: string) =>
    request<{ ok: true }>(`/game/forum/topic/${id}/reply`, { method: "POST", body: JSON.stringify({ body }) }),
  forumDeleteTopic: (id: string) =>
    request<{ ok: true }>(`/game/forum/topic/${id}`, { method: "DELETE" }),

  pm: () => request<{
    unread: number;
    inbox: { id: string; from: string; subject: string; body: string; read: boolean; at: string }[];
    sent: { id: string; to: string; subject: string; body: string; anonymous: boolean; at: string }[];
  }>("/game/pm"),
  pmSend: (to: string, subject: string, body: string, anonymous: boolean) =>
    request<any>("/game/pm", { method: "POST", body: JSON.stringify({ to, subject, body, anonymous }) }),
  pmRead: (id: string) => request<{ ok: true }>(`/game/pm/${id}/read`, { method: "POST" }),
  pmUnread: () => request<{ unread: number }>("/game/pm/unread"),
  // Modo chat
  pmConversations: () => request<{ conversations: { otherId: string; name: string; coords: string | null; last: string; lastAt: string; unread: number; lastMine: boolean }[] }>("/game/pm/conversations"),
  pmConversation: (otherId: string) => request<{ messages: { id: string; mine: boolean; fromName: string; subject: string; body: string; at: string }[] }>(`/game/pm/conversation/${otherId}`),

  chat: (room: string) => request<{ label: string; messages: { id: string; author: string; body: string; at: string }[] }>(`/game/chat/${room}`),
  chatOlder: (room: string, beforeId: string) => request<{ label: string; messages: { id: string; author: string; body: string; at: string }[] }>(`/game/chat/${room}?before=${encodeURIComponent(beforeId)}`),
  chatSend: (room: string, body: string) => request<{ label: string; messages: { id: string; author: string; body: string; at: string }[] }>(`/game/chat/${room}`, { method: "POST", body: JSON.stringify({ body }) }),
  chatUnread: () => request<{ unread: number; byRoom: Record<string, number> }>("/game/chat/unread"),
  missions: () => request<{ missions: { key: string; title: string; desc: string; done: boolean; rewardPending?: boolean; reward: { m?: number; c?: number; p?: number; roidM?: number; roidC?: number; roidP?: number } }[] }>("/game/missions"),
  pushKey: () => request<{ key: string; enabled: boolean }>("/game/push/key"),
  pushSubscribe: (subscription: any) => request<{ ok: boolean }>("/game/push/subscribe", { method: "POST", body: JSON.stringify({ subscription }) }),
  pushUnsubscribe: (endpoint: string) => request<{ ok: boolean }>("/game/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) }),
  notifPrefs: () => request<{ on: Record<string, boolean> }>("/game/notif-prefs"),
  saveNotifPrefs: (on: Record<string, boolean>) => request<{ ok: boolean }>("/game/notif-prefs", { method: "POST", body: JSON.stringify({ on }) }),
  chatSeen: () => request<{ ok: boolean }>("/game/chat/seen", { method: "POST" }).catch(() => {}),

  alliance: () => request<AllianceView>("/game/alliance"),
  allianceFleets: () => request<{
    role: string;
    memberFleets: { owner: string; ownerCoords: string; name: string; mission: string; status: string; target: string; ships: number; ticksLeft: number }[];
    attacks: { attacker: string; attackerCoords: string; target: string; ships: number; status: string; ticksLeft: number }[];
    traffic: { target: string; targetName: string | null; origin: string; originName: string | null; owner: string; fleetName: string; attack: boolean; ships: number; status: string; ticks: number }[];
  }>("/game/alliance/fleets"),
  allianceCreate: (name: string, tag: string) =>
    request<AllianceView>("/game/alliance/create", { method: "POST", body: JSON.stringify({ name, tag }) }),
  allianceRename: (name: string, tag?: string) =>
    request<AllianceView>("/game/alliance/rename", { method: "POST", body: JSON.stringify({ name, tag }) }),
  allianceRequest: (tag: string,listingId?:string,message?:string) =>
    request<AllianceView>("/game/alliance/request", { method: "POST", body: JSON.stringify({ tag,listingId,message }) }),
  allianceRequestCancel: (requestId: string) =>
    request<AllianceView>("/game/alliance/request/cancel", { method: "POST", body: JSON.stringify({ requestId }) }),
  allianceRequestAccept: (planetId: string,requestId: string) =>
    request<AllianceView>("/game/alliance/request/accept", { method: "POST", body: JSON.stringify({ planetId,requestId }) }),
  allianceRequestReject: (planetId: string,requestId: string) =>
    request<AllianceView>("/game/alliance/request/reject", { method: "POST", body: JSON.stringify({ planetId,requestId }) }),
  allianceLeave: (allianceId:string,dissolve:boolean) =>
    request<AllianceView>("/game/alliance/leave", { method:"POST", body:JSON.stringify({allianceId,dissolve}) }),
  allianceKick: (planetId: string) =>
    request<AllianceView>("/game/alliance/kick", { method: "POST", body: JSON.stringify({ planetId }) }),
  allianceOrders: (text: string) =>
    request<AllianceView>("/game/alliance/orders", { method: "POST", body: JSON.stringify({ text }) }),
  attackBoard: () => request<AttackBoardView>("/game/alliance/attack"),
  attackLock: (locked: boolean) => request<AttackBoardView>("/game/alliance/attack/lock", { method: "POST", body: JSON.stringify({ locked }) }),
  attackAdd: (coord: string, note: string) => request<AttackBoardView>("/game/alliance/attack/add", { method: "POST", body: JSON.stringify({ coord, note }) }),
  attackRemove: (targetId: string) => request<AttackBoardView>("/game/alliance/attack/remove", { method: "POST", body: JSON.stringify({ targetId }) }),
  attackClaim: (targetId: string) => request<AttackBoardView>("/game/alliance/attack/claim", { method: "POST", body: JSON.stringify({ targetId }) }),
  attackUnclaim: (targetId: string) => request<AttackBoardView>("/game/alliance/attack/unclaim", { method: "POST", body: JSON.stringify({ targetId }) }),
  attackShare: (targetId: string, shared: boolean) => request<AttackBoardView>("/game/alliance/attack/share", { method: "POST", body: JSON.stringify({ targetId, shared }) }),
  allianceIntel: () => request<{ intel: AllianceIntelItem[] }>("/game/alliance/intel"),
  allianceIntelShare: (hash: string) => request<{ intel: AllianceIntelItem[] }>("/game/alliance/intel/share", { method: "POST", body: JSON.stringify({ hash }) }),
  allianceIntelUnshare: (id: string) => request<{ intel: AllianceIntelItem[] }>("/game/alliance/intel/unshare", { method: "POST", body: JSON.stringify({ id }) }),
  allianceRole: (planetId: string, role: string) =>
    request<AllianceView>("/game/alliance/role", { method: "POST", body: JSON.stringify({ planetId, role }) }),

  fleets: () =>
    request<{
      fleets: {
        id: string;
        name: string;
        mission: string;
        status: "idle" | "outbound" | "engaged" | "returning" | "scheduled" | "garrison";
        idle: boolean;
        scheduled: boolean;
        launchIn: number;
        origin: string;
        target: string;
        units: Record<string, number>;
        totalShips: number;
        ticksRemaining: number;
        travelTicks?: number;
        captured: Record<Resource, number>;
        canRecall: boolean;
        recall?: { revision: string; ticks: number; returnTick: number; refund: number } | null;
        travel: { galaxia: number; setor: number; universo: number; fuel: number; costs: Record<0|2|4,number> };
      }[];
    }>("/game/fleets"),

  createFleet: () =>
    request<PlanetView>("/game/fleets/create", { method: "POST" }),
  loadFleet: (id: string, units: Record<string, number>) =>
    request<PlanetView>(`/game/fleets/${id}/load`, { method: "POST", body: JSON.stringify({ units }) }),
  // Transfere naves direto entre frotas (ou base <-> frota). from/to = id da frota ou "base".
  transferFleet: (from: string, to: string, units: Record<string, number>) =>
    request<PlanetView>("/game/fleets/transfer", { method: "POST", body: JSON.stringify({ from, to, units }) }),
  renameFleet: (id: string, name: string) =>
    request<{ ok: true }>(`/game/fleets/${id}/rename`, { method: "POST", body: JSON.stringify({ name }) }),
  dispatchFleet: (id: string, body: { galaxy: number; system: number; slot: number; mission: "attack" | "transport"; ticks?: number; fake?: boolean; launchDelay?: number }) =>
    request<{ ok: true }>(`/game/fleets/${id}/dispatch`, { method: "POST", body: JSON.stringify(body) }),

  recallFleet: (id: string, revision?: string) =>
    request<{ ok: true }>(`/game/fleets/${id}/recall`, { method: "POST", body: JSON.stringify({revision}) }),

  autoExile: () =>
    request<PlanetView>("/game/auto-exile", { method: "POST" }),
  vacation: (on: boolean) =>
    request<PlanetView>("/game/vacation", { method: "POST", body: JSON.stringify({ on }) }),
  changePassword: (current: string, next: string) =>
    request<{ ok: true }>("/game/change-password", { method: "POST", body: JSON.stringify({ current, next }) }),
  deleteAccount: (confirm: string) =>
    request<{ ok: true; deleted: boolean }>("/game/account/delete", { method: "POST", body: JSON.stringify({ confirm }) }),
  account: () =>
    request<{ email: string; username: string; whatsapp: string | null; pixKey: string | null; avatar: string | null }>("/game/account"),
  updateProfile: (body: { whatsapp?: string; pixKey?: string; avatar?: string }) =>
    request<{ email: string; username: string; whatsapp: string | null; pixKey: string | null; avatar: string | null }>("/game/account/profile", { method: "POST", body: JSON.stringify(body) }),
  changeEmail: (password: string, email: string) =>
    request<{ ok: true; email: string }>("/game/account/email", { method: "POST", body: JSON.stringify({ password, email }) }),
  changeRace: (race: string, preparation?: {roundStartAt:string; shipOrderIds:string[]}) =>
    request<PlanetView>("/game/account/race", { method: "POST", body: JSON.stringify({ race, preparation }) }),
  resetPlanet: (planetId: string, roundStartAt: string | null) =>
    request<PlanetView>("/game/account/reset-planet", { method: "POST", body: JSON.stringify({ confirm: true, planetId, roundStartAt }) }),
  cancelOrder: (id: string) =>
    request<PlanetView>(`/game/queue/${id}/cancel`, { method: "POST" }),
  marketTrade: (from: Resource, to: Resource, amount: number) =>
    request<PlanetView>("/game/market/trade", { method: "POST", body: JSON.stringify({ from, to, amount }) }),
  marketFundTrade: (from: Resource, to: Resource, amount: number) =>
    request<PlanetView>("/game/market/fund-trade", { method: "POST", body: JSON.stringify({ from, to, amount }) }),

  traffic: () =>
    request<{
      galaxy: number;
      incomingAttacks: number;
      incomingToMe: number;
      fleets: {
        origin: string; originName: string | null; owner: string; fleetName: string; target: string; targetName: string | null;
        mission: string; status: string; ships: number; ticks: number; toMe: boolean; own: boolean;
      }[];
      movements: {
        planet: string; owner: string; coords: string;
        fleets: { name: string; mission: string; status: string; target: string; targetName: string | null; ships: number; ticks: number; captured: Record<Resource, number> }[];
      }[];
    }>("/game/traffic"),

  combats: () =>
    request<{
      combats: {
        id: string;
        tick: number;
        role: "attacker" | "defender" | "defense-sent" | "defense-received";
        opponent: string;
        opponentCommander: string | null;
        opponentCoords: string;
        myLost: number;
        oppLost: number;
        captured: Record<Resource, number>;
      }[];
    }>("/game/combats"),

  combat: (id: string) =>
    request<{
      id: string;
      tick: number;
      attackerName: string;
      defenderName: string;
      attackerCommander: string | null;
      defenderCommander: string | null;
      attackerCoords: string;
      defenderCoords: string;
      iAmAttacker: boolean;
      detail: {
        defense?: boolean; // registro de defesa (frota guarneceu, sem combate)
        allyDefense?: boolean; // aliado que defendeu um planeta COM combate
        defendedName?: string; defendedCoords?: string; // planeta que o aliado defendeu
        attackerRace?: string;
        defenderRace?: string;
        ticks: number;
        captured?: Record<Resource, number>; // SUA parcela (atacante que lê)
        capturedByRes?: Record<Resource, number>; // TOTAL que saiu do alvo (todos os atacantes)
        targetRoidsByRes?: Record<Resource, number>; // roids do alvo (por recurso) antes do saque
        raid?: { capacity: number; ratePct: number; targetRoids?: number; captured: number; capturedTotal?: number; rows: { name: string; active: number; cargo: number; capacity: number }[] };
        attacker: { name: string; before: number; lost: number; pem: number; assim: number; survivors: number }[];
        defender: { name: string; before: number; lost: number; pem: number; assim: number; survivors: number }[];
        yourSide?: { name: string; before: number; lost: number; pem: number; assim: number; survivors: number }[]; // SÓ as naves do leitor (não o lado inteiro com aliados)
        attackers?: { name: string; coords?: string; ships: number }[];
        defenders?: { name: string; coords?: string; ships: number; you?: boolean }[];
        aUnused?: { name: string; count: number }[];
        dUnused?: { name: string; count: number }[];
        aScoreLost?: number; // pontos perdidos pelo lado atacante neste combate
        dScoreLost?: number; // pontos perdidos pelo lado defensor neste combate
        assimByDefense?: { name: string; count: number }[];
        assimByAttacker?: { name: string; count: number }[];
        assimByYouDefender?: { name: string; count: number }[]; // sua parcela (defesa com aliados)
        log?: { side: "a" | "d"; ini: number; ship: string; count: number; target: string; shots: number; action: "pem" | "destroy" | "assim"; amount: number; chance: number; assimCost?: number }[];
      };
    }>(`/game/combats/${id}`),

  gov: () => request<GovView>("/game/galaxy/gov"),
  govVote: (candidatePlanetId: string) =>
    request<GovView>("/game/galaxy/vote", { method: "POST", body: JSON.stringify({ candidatePlanetId }) }),
  govBanVote: (targetPlanetId: string) =>
    request<GovView>("/game/galaxy/ban-vote", { method: "POST", body: JSON.stringify({ targetPlanetId }) }),
  govBanUnvote: () =>
    request<GovView>("/game/galaxy/ban-unvote", { method: "POST" }),
  govAppoint: (role: "me" | "mg" | "md", planetId: string) =>
    request<GovView>("/game/galaxy/appoint", { method: "POST", body: JSON.stringify({ role, planetId }) }),
  treatyAction: (action: "propose" | "accept" | "cancel", otherGalaxy: number, opts?: { startISO?: string | null; endISO?: string | null }) =>
    request<GovView>(`/game/galaxy/treaty/${action}`, { method: "POST", body: JSON.stringify({ otherGalaxy, ...opts }) }),
  govTax: (rate: number) =>
    request<GovView>("/game/galaxy/tax", { method: "POST", body: JSON.stringify({ rate }) }),
  govTaxPerResource: (rates: { metalium: number; carbonum: number; plutonium: number }) =>
    request<GovView>("/game/galaxy/tax-per-resource", { method: "POST", body: JSON.stringify(rates) }),
  govMarketFee: (rate: number) =>
    request<GovView>("/game/galaxy/market-fee", { method: "POST", body: JSON.stringify({ rate }) }),
  govMarketLock: (locked: boolean) =>
    request<GovView>("/game/galaxy/market-lock", { method: "POST", body: JSON.stringify({ locked }) }),
  govDonate: (toPlanetId: string, metalium: number, carbonum: number, plutonium: number) =>
    request<GovView>("/game/galaxy/donate", { method: "POST", body: JSON.stringify({ toPlanetId, metalium, carbonum, plutonium }) }),
  govContribute: (metalium: number, carbonum: number, plutonium: number) =>
    request<GovView>("/game/galaxy/contribute", { method: "POST", body: JSON.stringify({ metalium, carbonum, plutonium }) }),
  mgFleets: () =>
    request<{ planets: MgPlanet[] }>("/game/galaxy/mg-fleets"),
  warInfo: () =>
    request<{ canSeeShips: boolean; planets: WarInfoPlanet[] }>("/game/galaxy/war-info"),
  economyInfo: () =>
    request<EcoInfo>("/game/galaxy/economy-info"),

  ranking: () =>
    request<{
      tick: number;
      myScoreBreakdown?: ScoreBreakdown;
      attackLimit?: { minimum: number; percent: number } | null;
      ranking: { username: string; memberRounds?: number; planet: string; coords: string; roids: number; score: number; you?: boolean; inRange?: boolean; attackBlock?: string | null; sameGalaxy?: boolean; ally?: boolean; iAttack?: boolean; attacksMe?: boolean; attacksMyGalaxy?: boolean }[];
    }>("/game/ranking"),
  allianceRanking: () =>
    request<{ ranking: { id: string; name: string; tag: string; score: number; members: number; avg: number }[] }>("/game/ranking/alliances"),
  raceDistribution: () =>
    request<{ total: number; dist: { key: string; name: string; count: number; pct: number }[] }>("/game/ranking/races"),
  trafficAt: (galaxy: number, system: number) =>
    request<{ fleets: { origin: string; target: string; mission: string; status: string; ships: number; ticks: number; own: boolean }[] }>(`/game/traffic-at/${galaxy}/${system}`),
  universe: () =>
    request<{
      setores: number; paralelos: number; myCoord: string;
      galaxies: { setor: number; paralelo: number; coord: string; name: string | null; planets: number; hasAlly: boolean; isMine: boolean; distanceTicks: number }[];
    }>("/game/universe"),

  toolUnits: () =>
    request<{ year: number; units: {
      name: string; race: string; classe: string; roider: boolean; tipo: string; img: string; alvos: string[];
      ini: number; agi: number; varm: number; qarm: number; pfog: number; fusel: number; rp: number;
      m: number; c: number; p: number; ticks: number; comb: number; tec: number;
    }[] }>("/game/tools/units"),
  galaxyRanking: () =>
    request<{ ranking: { galaxy: number; coord: string; name: string | null; score: number; roids: number; planets: number; morale: number | null }[] }>("/game/tools/galaxy-ranking"),
  toolTechtree: () =>
    request<{ techs: { key: string; name: string; category: string; kind: string; desc: string; max: number; cost: number; ticks: number; requires: { name: string; level: number }[] }[] }>("/game/tools/techtree"),
  combatSim: (attacker: Record<string, number>, defender: Record<string, number>, ticks = 3,
    target: { targetRoids?: number; targetScore?: number; supportScore?: number } = {}) =>
    request<{
      ticks: { tick: number; aBefore: number; dBefore: number; aAfter: number; dAfter: number; raidCapacity: number; ratePct: number;
        attackScore: number; defenseScore: number; before: number; captured: number;
        aScoreBefore: number; dScoreBefore: number; aScoreAfter: number; dScoreAfter: number;
        aScoreLost: number; dScoreLost: number; aPemShips: number; dPemShips: number;
        attacker: { name: string; before: number; lost: number; pem: number; assim: number; survivors: number }[];
        defender: { name: string; before: number; lost: number; pem: number; assim: number; survivors: number }[];
      }[];
      winner: "atacante" | "defesa" | "ambos_destruidos" | "indefinido";
      finalAttacker: Record<string, number>; finalDefender: Record<string, number>;
      aScoreStart: number; dScoreStart: number; aScoreEnd: number; dScoreEnd: number;
      aScoreLostTotal: number; dScoreLostTotal: number;
      aUnused: { name: string; count: number }[]; dUnused: { name: string; count: number }[];
      aUnusedTotal: number; dUnusedTotal: number;
    }>("/game/tools/combat-sim", { method: "POST", body: JSON.stringify({ attacker, defender, ticks, ...target }) }),
  roidcapCalc: (atkScore: number, defScore?: number, roids?: number, mountedScore?: number) =>
    request<{ ratePct: number; defScore: number; saque: number | null; roids: number | null }>("/game/tools/roidcap",
      { method: "POST", body: JSON.stringify({ atkScore, defScore, roids, mountedScore }) }),
  toolSabotages: () =>
    request<{ morale: number; stealth: number; sabotages: { base: number; stealthCost: number; key: string; name: string; plut: number; ticks: number }[] }>("/game/tools/sabotage"),
  sabotageSim: (body: { key: string; morale: number; stealth: number; targetMorale: number; targetRace: string; targetReadiness: number }) =>
    request<{ key: string; name: string; plut: number; ticks: number; success: number; racial: number }>("/game/tools/sabotage-sim", { method: "POST", body: JSON.stringify(body) }),
  toolPlanets: () =>
    request<{ planets: { name: string; commander: string; coords: string; galaxy: number; roids: number; score: number; protected: boolean }[]; totalUsers: number }>("/game/tools/planets"),
  spyReports: () =>
    request<{ reports: { id: string; hash: string; targetName: string; targetCoords: string; agent: string; tick: number; intel: any }[] }>("/game/spy-reports"),

  associado: () =>
    request<AssociadoView>("/game/associado"),
  associadoJoin: () =>
    request<AssociadoView>("/game/associado/join", { method: "POST" }),
  associadoRename: (name: string) =>
    request<AssociadoView>("/game/associado/rename", { method: "POST", body: JSON.stringify({ name }) }),
  associadoRenamePlanet: (name: string) =>
    request<AssociadoView>("/game/associado/rename-planet", { method: "POST", body: JSON.stringify({ name }) }),
  associadoSkin: (skin: string) =>
    request<AssociadoView>("/game/associado/skin", { method: "POST", body: JSON.stringify({ skin }) }),
  associadoShield: () =>
    request<AssociadoView>("/game/associado/shield", { method: "POST" }),
  associadoShieldOff: () =>
    request<AssociadoView>("/game/associado/shield/off", { method: "POST" }),

  privateView: () =>
    request<PrivateView>("/game/private"),
  privateCreate: (name: string) =>
    request<PrivateView>("/game/private/create", { method: "POST", body: JSON.stringify({ name }) }),
  privateRecreate: () =>
    request<PrivateView>("/game/private/recreate", { method: "POST" }),
  privateInvite: (username: string) =>
    request<PrivateView>("/game/private/invite", { method: "POST", body: JSON.stringify({ username }) }),
  privateJoin: (galaxy: number) =>
    request<PrivateView>("/game/private/join", { method: "POST", body: JSON.stringify({ galaxy }) }),
  privateDecline: (galaxy: number) =>
    request<PrivateView>("/game/private/decline", { method: "POST", body: JSON.stringify({ galaxy }) }),

  // ===== Anúncios =====
  ads: (placement?: AdPlacement) => request<{ ads: Ad[] }>(`/ads${placement ? `?placement=${placement}` : ""}`),
  adClick: (id: string) => request<{ ok: boolean }>(`/ads/${id}/click`, { method: "POST" }).catch(() => {}),
  // Admin
  adminAds: () => request<{ ads: AdminAd[] }>("/ads/admin/all"),
  adminCampaign: (days:7|30)=>request<CampaignOverview>("/campaign/admin/overview?days="+days,{cache:"no-store"}),
  campaignEntry: (visit:string)=>request<{ok?:boolean;time?:number;mac?:string}>("/campaign/entry",{
    method:"POST",body:JSON.stringify({visit}),
  }),
  adminRound: () => request<AdminRoundData>("/ads/admin/round",{cache:"no-store"}),
  adminAutomation: (days: 7 | 14) => request<AutomationReport>("/ads/admin/automation?days="+days,{cache:"no-store"}),
  marketing: () => request<MarketingReport>("/marketing/report",{cache:"no-store"}),
  marketingSpend: (body:{channel:string;round:string;cents:number|null;previous:number|null}) =>
    request<{ok:true}>("/marketing/spend",{method:"POST",body:JSON.stringify(body)}),
  adminPairs: (filter:PairFilter,search:string,page:number) =>
    request<{rows:AccountPair[];counts:Record<PairFilter,number>;page:number;pages:number}>(
      "/ads/admin/pairs?"+new URLSearchParams({filter,search,page:String(page)}),{cache:"no-store"}),
  reviewPair: (body:{aId:string;bId:string;exception:string|null;allow:boolean;reason:string}) =>
    request<{ok:true}>("/ads/admin/pairs",{method:"POST",body:JSON.stringify(body)}),
  adminContacts: () => request<AdminRoundData & {contacts:AdminContact[]}>("/ads/admin/contacts",{cache:"no-store"}),
  // Enquetes
  polls: () => request<{ polls: { id: string; question: string; options: string[]; counts: number[]; total: number; myVote: number | null }[] }>("/game/polls"),
  votePoll: (id: string, option: number) => request<{ ok: boolean }>(`/game/polls/${id}/vote`, { method: "POST", body: JSON.stringify({ option }) }),
  adminCreatePoll: (body: { question: string; options: string[]; notify?: boolean }) => request<{ ok: boolean; id: string }>("/game/admin/polls", { method: "POST", body: JSON.stringify(body) }),
  adminClosePoll: (id: string) => request<{ ok: boolean }>(`/game/admin/polls/${id}/close`, { method: "POST" }),
  adminBroadcast: (message: string) => request<{ ok: boolean; sent: number }>("/game/admin/broadcast", { method: "POST", body: JSON.stringify({ message }) }),
  adminAdCreate: (body: AdInput) => request<{ ad: AdminAd }>("/ads/admin", { method: "POST", body: JSON.stringify(body) }),
  adminAdUpdate: (id: string, body: Partial<AdInput>) => request<{ ad: AdminAd }>(`/ads/admin/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  adminAdDelete: (id: string) => request<{ ok: boolean }>(`/ads/admin/${id}`, { method: "DELETE" }),
};

export interface MgFleet { name: string; mission: string; status: string; target: string; ticks: number; units: Record<string, number>; total: number }
export interface MgPlanet { planet: string; commander: string; race: string; coords: string; base: Record<string, number>; baseTotal: number; fleets: MgFleet[] }
export interface WarMove { fleetName: string; from: string; fromPlanet: string; fromCommander: string; ships: number | null; status: string; tec: number; engaged: boolean }
export interface WarProd { ship: string; quantity: number; ticks: number }
export interface WarCombat { tick: number; attacker: string; attackerCoords: string; winner: string }
export interface WarInfoPlanet { planet: string; commander: string; coords: string; slot: number; attacks: WarMove[]; defenses: WarMove[]; production: WarProd[]; combats: WarCombat[] }

export interface EcoPlanet {
  planet: string; commander: string; coords: string; slot: number;
  resources: Record<Resource, number>;
  roids: Record<Resource, number>; roidTotal: number;
  production: Record<Resource, number>;
}
export interface EcoInfo { planets: EcoPlanet[]; totals: { metalium: number; carbonum: number; plutonium: number; roids: number } }

export type AdPlacement = "landing" | "cadastro" | "game" | "round" | "todas";
export interface Ad { id: string; title: string; imageUrl: string; linkUrl: string; caption: string | null }
export interface AdminAd extends Ad { placement: AdPlacement; active: boolean; sortOrder: number; clicks: number; createdAt: string }
export interface AdInput { title: string; imageUrl: string; linkUrl: string; caption?: string | null; placement?: AdPlacement; active?: boolean; sortOrder?: number }

export interface PrivateView {
  creationLocked?: boolean;
  capacity?: number;
  legacyBots?: number;
  owned: { galaxy: number; name: string | null; members: { name: string; commander: string; coords: string }[] } | null;
  canRecreate?: boolean; // privada do dono está na regra antiga e pode ser recriada no universo novo
  invites: { galaxy: number; name: string; coords?:string }[];
}

export interface AssociadoView {
  associado: boolean;
  memberRounds?: number;
  username: string;
  planetName: string;
  nameChanges: number;
  nameChangesLeft: number;
  maxNameChanges: number;
  skins?: { key: string; name: string }[];
  skin?: string;
  shield?: { ticks: number; used: boolean; active: boolean; startsIn: number; ticksLeft: number };
}
