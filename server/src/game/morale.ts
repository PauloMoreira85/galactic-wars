import type { Planet } from "@prisma/client";
import { prisma } from "../db.js";

// ===== Moral =====
// 0–100, começa em 100 (cheia). Afeta a produção: ×(0.7 + 0.003×moral).
// A cada cinco ticks, a moral converge para 70 fora das férias.
export const MORALE_START = 100;
export const MORALE_MIN = 0;
export const MORALE_MAX = 100;
export const MORALE_DECAY_EVERY = 5; // ticks por -1 de decaimento

export function clampMorale(m: number): number {
  return Math.max(MORALE_MIN, Math.min(MORALE_MAX, m));
}

// Multiplicador de produção pela moral (0.7 na moral 0 → 1.0 na moral 100).
export function moraleMult(morale: number): number {
  return 0.7 + 0.003 * clampMorale(morale);
}


type State = Pick<Planet, "morale" | "moraleHistory" | "onVacation">;
type Change = { tick: number; delta: number; reason: string };
export function history(p: State): Change[] {
  return JSON.parse(p.moraleHistory);
}

export function moraleChange(p: State, delta: number, reason: string, tick: number) {
  const morale = clampMorale(p.morale + delta);
  if (p.onVacation || morale === p.morale) return {};
  const log = [...history(p), { tick, delta: morale - p.morale, reason }].slice(-12);
  return { morale, moraleHistory: JSON.stringify(log) };
}

export async function addMorale(id: string, delta: number, reason: string, tick?: number) {
  const at = tick ?? (await prisma.gameState.findUnique({where:{id:1}}))?.tickNumber ?? 0;
  return prisma.$transaction(async tx => {
    const p = await tx.planet.findUnique({ where: { id } });
    if (!p || p.onVacation) return 0;
    const change = moraleChange(p, delta, reason, at);
    if (change.morale == null) return 0;
    await tx.planet.update({ where: { id }, data: change });
    return change.morale - p.morale;
  });
}

// Um único UPDATE por ciclo, inclusive no RUR com muitos planetas.
export async function decayAndClampMorale(tick: number) {
  await prisma.$executeRaw`
    UPDATE Planet SET
      moraleHistory = json_insert(
        CASE WHEN json_array_length(moraleHistory) >= 12 THEN json_remove(moraleHistory, '$[0]') ELSE moraleHistory END,
        '$[#]', json_object('tick', ${tick}, 'delta', CASE WHEN morale > 70 THEN -1 ELSE 1 END,
          'reason', CASE WHEN morale > 70 THEN 'Desgaste natural' ELSE 'Recuperação natural' END)),
      morale = morale + CASE WHEN morale > 70 THEN -1 ELSE 1 END
    WHERE onVacation = 0 AND morale != 70`;
}

export async function recoverOperations() {
  await prisma.$executeRaw`
    UPDATE Planet SET stealth = MIN(100, stealth + 2), alertBonus = MAX(0, alertBonus - 3)
    WHERE onVacation = 0 AND (stealth < 100 OR alertBonus > 0)`;
}
