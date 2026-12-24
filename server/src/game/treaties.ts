import { prisma } from "../db.js";

export function pair(a: number, b: number): [number, number] { return a < b ? [a, b] : [b, a]; }

export function treatyInForce(t: { status: string; startTick: number | null; endTick: number | null }, tick: number) {
  return t.status === "active" && (t.startTick == null || tick >= t.startTick) && (t.endTick == null || tick < t.endTick);
}

// Existe tratado ATIVO E VIGENTE (dentro da janela) entre as galáxias? (bloqueia ataque)
export async function hasActiveTreaty(gA: number, gB: number): Promise<boolean> {
  if (gA === gB) return false;
  const [a, b] = pair(gA, gB);
  const t = await prisma.galaxyTreaty.findUnique({ where: { galaxyA_galaxyB: { galaxyA: a, galaxyB: b } } });
  if (!t || t.status !== "active") return false;
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  return treatyInForce(t, tick);
}
