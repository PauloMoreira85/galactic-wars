// ===== Balanceamento do jogo =====
// Mexa aqui para ajustar a economia. Tudo centralizado de proposito.

export type ResourceKey = "metalium" | "carbonum" | "plutonium";

export const RESOURCES: ResourceKey[] = ["metalium", "carbonum", "plutonium"];

// Quanto cada roid produz do seu recurso por tick.
export const ROID_PRODUCTION_PER_TICK = 250;

// Custo de INICIAR um roid (canon original): pago SEMPRE em METALIUM (não importa
// o recurso do roid), proporcional a quantos roids DAQUELE recurso você já tem.
// custo (metalium) = ROID_COST_PER × (roids daquele recurso + 1).
export const ROID_COST_PER = 1000;

// Mercado Negro: troca um recurso por outro com taxa FIXA (você recebe 1 - taxa).
export const MARKET_FEE = 0.25; // 25%

// Limite de estoque por recurso: 30 milhões. O que passar disso é perdido.
export const RESOURCE_CAP = 30_000_000;

// Recursos iniciais de um planeta novo.
export const STARTING = {
  metalium: 10000,
  carbonum: 10000,
  plutonium: 10000,
  // Roids iniciais (pra nao comecar do zero absoluto)
  roidMetalium: 3,
  roidCarbonum: 2,
  roidPlutonium: 1,
};

// Slots (planetas) por galáxia (= por par setor:sistema). Galáxias pequenas =
// melhor competitividade. Configurável por env (RUR usa 3).
export const SLOTS_PER_SYSTEM = Number(process.env.SLOTS_PER_SYSTEM ?? 5);

// Número de galáxias PÚBLICAS no universo = setores (5) × sistemas (6) = 30.
// Cada galáxia é o par (setor, sistema); os ids 1..30 vêm de galaxyId().
export const GALAXIES = 30;

// ===== RUR (round rápido) — preenchimento do mundo pra reter o jogador novo =====
// Tudo gated por env: só liga no deploy do RUR, zero efeito no round principal.
// RUR_PREFILL: liga tech no penúltimo nível + empurrão de recursos no reset.
export const RUR_PREFILL = process.env.RUR_PREFILL === "true";
// Bots por galáxia (0 = sem bots). Com SLOTS_PER_SYSTEM=3, 2 deixa 1 vaga pro player.
export const RUR_BOTS_PER_GALAXY = Number(process.env.RUR_BOTS_PER_GALAXY ?? 0);
// Teto TOTAL de bots no RUR (0 = sem teto, enche todas as galáxias). Default 40:
// o mundo parece vivo sem lotar o universo. Preenche as primeiras galáxias.
export const RUR_BOT_TOTAL = Number(process.env.RUR_BOT_TOTAL ?? 40);
// Fração (0..1) dos bots que são "ativos leves" (agem no tick). Resto é passivo (alvo).
export const RUR_BOT_ACTIVE_RATIO = Number(process.env.RUR_BOT_ACTIVE_RATIO ?? 0.3);
// A cada quantos ticks um bot ativo age (1 ação). Maior = menos custo/menos agressivo.
export const RUR_BOT_ACT_EVERY = Number(process.env.RUR_BOT_ACT_EVERY ?? 10);
// Multiplicador dos recursos iniciais do jogador no RUR (empurrão pra fechar as
// últimas techs rápido). 1 = igual ao normal. (Legado — hoje o RUR usa um valor
// ABSOLUTO, RUR_START_RESOURCES, em vez de multiplicar o STARTING.)
export const RUR_START_MULT = Number(process.env.RUR_START_MULT ?? 1);
// Recursos iniciais ABSOLUTOS de cada recurso no RUR (metalium/carbonum/plutonium).
// Default 2 milhões: o jogador entra com caixa cheio pra jogar a parte boa do
// round curto. Sobrescrevível por RUR_START_RESOURCES.
export const RUR_START_RESOURCES = Number(process.env.RUR_START_RESOURCES ?? 2_000_000);

// Auto-exílios por planeta.
export const MAX_AUTO_EXILES = 3;

// Proteção de novato: o planeta não pode ser atacado nos primeiros N ticks.
// Vale também no início do jogo: ninguém ataca enquanto tick < N.
export const NEWBIE_PROTECTION_TICKS = 72;

// Um planeta está SOB PROTEÇÃO quando está na proteção inicial de novato OU com
// escudo manual (recurso de Associado). Sob proteção o planeta não interage em
// guerra/inteligência: não ataca, não é atacado, não defende, não é defendido,
// não sabota, não é sabotado, não espiona e não é espionado.
export function isProtected(
  planet: { createdTick: number; shieldUntilTick?: number | null },
  nowTick: number,
): boolean {
  return nowTick < planet.createdTick + NEWBIE_PROTECTION_TICKS || nowTick < (planet.shieldUntilTick ?? 0);
}

// Range de ataque: o alvo precisa ter pelo menos esta % da SUA pontuação
// (impede farmar planetas muito menores). Sem teto: pode atacar maiores.
export const ATTACK_RANGE_MIN_PCT = 50;

// Vagas de frota: compra permanente, custo ×5 a cada vaga (metalium = carbonum).
// 1a 5k, 2a 25k, 3a 125k, 4a 625k, 5a 3.125k. Maximo de 5 vagas.
export const MAX_FLEET_SLOTS = 5;
export const FLEET_SLOT_BASE = 5000;

// Custo da PROXIMA vaga de frota dado quantas o planeta ja tem (0..4).
// Retorna null se ja estiver no maximo.
export function nextFleetSlotCost(currentSlots: number) {
  if (currentSlots >= MAX_FLEET_SLOTS) return null;
  const amount = FLEET_SLOT_BASE * Math.pow(5, currentSlots);
  return { metalium: amount, carbonum: amount, plutonium: 0 };
}

// Custo do PRÓXIMO roid de `resource`, dado quantos roids DESSE recurso o planeta
// já tem. Pago no PRÓPRIO recurso do roid (canon original): roid de Plutonium gasta
// Plutonium, etc. ROID_COST_PER × (roids daquele recurso + 1).
export function nextRoidCost(resource: ResourceKey, countOfResource: number) {
  const cost = { metalium: 0, carbonum: 0, plutonium: 0 };
  cost[resource] = ROID_COST_PER * (Math.max(0, countOfResource) + 1);
  return cost;
}
