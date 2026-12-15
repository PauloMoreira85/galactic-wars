// Manual de 2010, seção Pontuação:
// https://web.archive.org/web/20100310203952/http://www.galacticwars.com.br:80/manual.php#pontuacao
import { unitByName } from "./catalog.js";
import { orderedShip } from "./unitTable.js";
import { BETA1_FINAL_TICK } from "./beta2.js";
import { MAX_FLEET_SLOTS, nextFleetSlotCost, RUR_PREFILL } from "./constants.js";
import { type UnitMap } from "./unitmap.js";
import { parseAgents } from "./agents.js";

// Durante o encerramento, o ranking e o pódio ainda valem os preços do Beta 1.
// O limite configurado volta a 2400 na abertura, inclusive ao passar pelo tick 1525.
const beta1Encerrado = !RUR_PREFILL && Number(process.env.ROUND_TICKS) === BETA1_FINAL_TICK;

// As vagas são permanentes no round. O custo de cada uma é o mesmo da compra,
// independentemente da quantidade de frotas em viagem ou com naves.
const slotScores = [0];
for (let i = 0; i < MAX_FLEET_SLOTS; i++) {
  const cost = nextFleetSlotCost(i)!;
  slotScores.push(slotScores[i] + Math.floor((cost.metalium + cost.carbonum) / 10));
}

export function nextFleetSlotScore(p: ScorablePlanet) {
  const cost = nextFleetSlotCost(p.fleetSlots);
  if (!cost || beta1Encerrado) return null;
  const points = slotScores[p.fleetSlots + 1] - slotScores[p.fleetSlots];
  const stock = p.metalium + p.carbonum + p.plutonium;
  const remaining = stock - cost.metalium - cost.carbonum - cost.plutonium;
  return { points, change: points + Math.floor(remaining / 100) - Math.floor(stock / 100) };
}

// Valor das NAVES (usado tb p/ força de frota): 1 ponto / 10 de (M+C) e
// 0,75 / 10 de Plutonium gastos. (As naves da tabela custam 0 de plutonium.)
export function scoreOfUnits(units: UnitMap): number {
  let s = 0;
  for (const n of Object.keys(units)) {
    const u = beta1Encerrado ? orderedShip(n, null) : unitByName(n);
    if (u) s += units[n] * ((u.m + u.c) * 0.1 + u.p * 0.075);
  }
  return Math.floor(s);
}

// Campos do planeta necessários p/ a pontuação canônica.
export interface ScorablePlanet {
  metalium: number; carbonum: number; plutonium: number;
  roidMetalium: number; roidCarbonum: number; roidPlutonium: number;
  agents: string; tech: string; fleetSlots: number;
}

export const POINTS_PER_ROID = 250;

// Pontuação CANÔNICA do planeta (ranking / alcance de ataque):
//  - naves: scoreOfUnits
//  - vagas de frota: 10% de Metalium + Carbonum pagos, exceto no Beta 1 encerrado
//  - estoque guardado: 1 ponto / 100 (M+C+P)
//  - asteroides iniciados: 250 cada
//  - agentes de inteligência: 50 cada
//  - evoluções (pesquisas+construções concluídas): nº² × 200
export function scoreBreakdown(p: ScorablePlanet, units: UnitMap) {
  const ships = scoreOfUnits(units);
  const stock = p.metalium + p.carbonum + p.plutonium;
  const roids = p.roidMetalium + p.roidCarbonum + p.roidPlutonium;
  let agents = 0;
  try { agents = Object.values(parseAgents(p.agents)).reduce((a, b) => a + (b || 0), 0); } catch {}
  let evolutions = 0;
  try { const t = JSON.parse(p.tech || "{}"); for (const k in t) evolutions += Number(t[k]) || 0; } catch {}
  const points = {
    ships,
    fleetSlots: beta1Encerrado ? 0 : slotScores[p.fleetSlots] ?? 0,
    stored: Math.floor(stock / 100),
    roids: roids * POINTS_PER_ROID,
    agents: agents * 50,
    research: evolutions * evolutions * 200,
  };
  const total = Math.floor(Object.values(points).reduce((sum, value) => sum + value, 0));
  return { total, points, fleetSlotsScored: !beta1Encerrado,
    counts: { stock, roids, agents, evolutions, fleetSlots: p.fleetSlots } };
}

export function planetScore(p: ScorablePlanet, units: UnitMap): number {
  return scoreBreakdown(p, units).total;
}
