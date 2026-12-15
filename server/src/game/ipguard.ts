import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import type { Coords } from "./geo.js";
import { prisma, withWrite } from "../db.js";

// Mensagem padrão quando uma interação é barrada por multi-conta (mesmo IP).
export const MULTI_BLOCK_MSG =
  "Interação bloqueada pela regra de uma conta por jogador. Se for engano, fale com a administração.";

export class InteractionBlocked extends Error {
  constructor() { super(MULTI_BLOCK_MSG); }
}

// Permite interação entre contas do mesmo IP (desliga a trava anti multi-conta).
// Usado no RUR (round rápido/descartável, sem premiação) via env ALLOW_MULTI_ACCOUNT=true.
export const MULTI_ACCOUNT_ALLOWED = (process.env.ALLOW_MULTI_ACCOUNT ?? "") === "true";

// IP real do cliente. Atrás do Caddy, req.ip já vem do X-Forwarded-For
// (exige app.set("trust proxy", true) no index). Normaliza IPv4 mapeado (::ffff:).
export function clientIp(req: Request): string {
  let ip = (req.ip || req.socket?.remoteAddress || "").trim();
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  return ip;
}

// Registra/atualiza um IP de uma conta (login, registro).
export async function recordIp(userId: string, ip: string): Promise<void> {
  if (!ip) return;
  try {
    await withWrite(() => prisma.accountIp.upsert({
      where: { userId_ip: { userId, ip } },
      update: { lastSeen: new Date(), hits: { increment: 1 } },
      create: { userId, ip },
    }));
  } catch {
    recentlyTracked.delete(`${userId}|${ip}`);
    console.error("[ipguard] falha ao registrar IP");
  }
}

// Atualiza a recência em sessões longas sem gravar a cada consulta da tela.
const recentlyTracked = new Map<string, number>();
const sampleInterval = 15 * 60_000;
export function trackIp(userId: string, ip: string): Promise<void> | undefined {
  if (!ip) return;
  const k = `${userId}|${ip}`;
  const now = Date.now();
  if ((recentlyTracked.get(k) ?? 0) > now) return;
  if (recentlyTracked.size >= 1024) {
    for (const [key, until] of recentlyTracked) if (until <= now) recentlyTracked.delete(key);
  }
  recentlyTracked.set(k, now + sampleInterval);
  return recordIp(userId, ip);
}

// Par ordenado (menor id primeiro) para casar com AllowedPair nos dois sentidos.
export function pairKey(a: string, b: string) {
  return a < b ? { aId: a, bId: b } : { aId: b, bId: a };
}

// Contas que compartilham ao menos um IP com `userId` (exceto ela mesma),
// já descontando os pares liberados manualmente pelo admin.
export async function linkedUserIds(userId: string, db: Prisma.TransactionClient = prisma): Promise<string[]> {
  if (MULTI_ACCOUNT_ALLOWED) return []; // RUR: trava desligada — ninguém é "linkado"
  const mine = await db.accountIp.findMany({ where: { userId }, select: { ip: true } });
  const ips = mine.map((r) => r.ip);
  if (!ips.length) return [];
  const others = await db.accountIp.findMany({
    where: { ip: { in: ips }, userId: { not: userId } },
    select: { userId: true },
  });
  const ids = [...new Set(others.map((r) => r.userId))];
  if (!ids.length) return [];
  const allowed = await db.allowedPair.findMany({
    where: { OR: [{aId:userId}, {bId:userId}] },
  });
  const cleared = new Set(allowed.map((p) => (p.aId === userId ? p.bId : p.aId)));
  return ids.filter((id) => !cleared.has(id));
}

// As duas contas compartilham IP e NÃO foram liberadas pelo admin?
export async function isLinked(userIdA: string, userIdB: string): Promise<boolean> {
  if (!userIdA || !userIdB || userIdA === userIdB) return false;
  const linked = await linkedUserIds(userIdA);
  return linked.includes(userIdB);
}

// Lança erro se a interação entre as duas contas está bloqueada (multi-conta).
export async function assertCanInteract(userIdA: string, userIdB: string): Promise<void> {
  if (await isLinked(userIdA, userIdB)) throw new InteractionBlocked();
}

export async function checkPlanetPair(a: string, b: string) {
  if (MULTI_ACCOUNT_ALLOWED || a === b) return;
  const owners = await prisma.planet.findMany({where:{id:{in:[a,b]}},select:{userId:true}});
  if (owners.length !== 2) throw new Error("Planeta não encontrado.");
  await assertCanInteract(owners[0].userId,owners[1].userId);
}

// No agendamento, reserva o alvo. Na virada prevalece a primeira partida
// efetiva, inclusive se duas contas ficaram vinculadas depois da reserva.
export async function fleetConflict(db: Prisma.TransactionClient, userId: string,
  target: Coords, targetUserId: string | undefined, launching = false) {
  const linked = await linkedUserIds(userId, db);
  if (!linked.length) return false;
  if (targetUserId && linked.includes(targetUserId)) return true;
  const statuses = ["outbound", "engaged", "garrison"];
  if (!launching) statuses.push("scheduled");
  return !!await db.fleet.findFirst({
    where: {owner:{userId:{in:linked}}, status:{in:statuses},
      targetGalaxy:target.galaxy, targetSystem:target.system, targetSlot:target.slot},
    select:{id:true},
  });
}
