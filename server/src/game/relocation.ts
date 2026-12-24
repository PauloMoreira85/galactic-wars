import type { Planet, Prisma } from "@prisma/client";
import { prisma, TX_OPTS, withWrite } from "../db.js";
import { GALAXIES, MAX_AUTO_EXILES } from "./constants.js";
import { ensureClassicBots, humanSlots, mixedSystems } from "./classicSystems.js";
import { galaxyId, galaxyWhere, type Coords } from "./geo.js";
import { reservedFor } from "./mapLayout.js";

// Acha o primeiro slot livre numa galáxia (= par setor:sistema, pelo id).
async function findFreeSlot(tx: Prisma.TransactionClient, galId: number, limit: number): Promise<{ system: number; slot: number } | null> {
  const where = galaxyWhere(galId); // { galaxy: setor, system: sistema }
  const taken = new Set(
    (await tx.planet.findMany({ where, select: { slot: true } })).map((p) => p.slot)
  );
  for (let slot = 1; slot <= limit; slot++) {
    if (!taken.has(slot)) return { system: where.system, slot };
  }
  return null;
}

// Limpa cargos/votos do planeta na galáxia que ele está deixando.
export async function leaveGalaxy(tx: Prisma.TransactionClient, planetId: string, oldGalaxy: number) {
  const st = await tx.galaxyState.findUnique({ where: { galaxy: oldGalaxy } });
  if (st) {
    const data: any = {};
    if (st.cgPlanetId === planetId) data.cgPlanetId = null;
    if (st.mePlanetId === planetId) data.mePlanetId = null;
    if (st.mgPlanetId === planetId) data.mgPlanetId = null;
    if (st.mdPlanetId === planetId) data.mdPlanetId = null;
    if (Object.keys(data).length) await tx.galaxyState.update({ where: { galaxy: oldGalaxy }, data });
  }
  // Remove o voto do planeta e votos feitos NELE (CG e banimento).
  await tx.galaxyVote.deleteMany({ where: { OR: [{ voterPlanetId: planetId }, { candidatePlanetId: planetId }] } });
  await tx.galaxyBanVote.deleteMany({ where: { OR: [{ voterPlanetId: planetId }, { targetPlanetId: planetId }] } });
}

// A fila de escrita impede que o motor processe o mesmo cerco em duas coordenadas.
export async function fixFleetsAfterMove(planetId: string, from: Coords, to: Coords, tx: Prisma.TransactionClient = prisma) {
  await tx.fleet.updateMany({
    where: { ownerPlanetId: planetId },
    data: { originGalaxy: to.galaxy, originSystem: to.system, originSlot: to.slot },
  });
  const oldTarget = { targetGalaxy: from.galaxy, targetSystem: from.system, targetSlot: from.slot };
  const newTarget = { targetGalaxy: to.galaxy, targetSystem: to.system, targetSlot: to.slot };
  await tx.fleet.updateMany({
    where: { ...oldTarget, status: { in: ["scheduled", "outbound", "engaged", "returning", "garrison"] } },
    data: newTarget,
  });
  await tx.sabotageOrder.updateMany({ where: oldTarget, data: newTarget });
}

async function move(tx: Prisma.TransactionClient, p: Planet, to: Coords, voluntary: boolean) {
  const state = await tx.gameState.findUnique({where:{id:1}});
  if (mixedSystems(state) && p.isBot) throw new Error("Bots têm posição fixa no sistema.");
  if (p.pendingDeleteTick) throw new Error("O planeta está aguardando exclusão.");
  await leaveGalaxy(tx, p.id, galaxyId(p.galaxy, p.system));
  await tx.planet.update({
    where: { id: p.id },
    data: { ...to, ...(voluntary ? { autoExiles: { decrement: 1 } } : {}) },
  });
  await fixFleetsAfterMove(p.id, p, to, tx);
  if (mixedSystems(state)) await ensureClassicBots(tx,galaxyId(to.galaxy,to.system),state.tickNumber);
  if (voluntary) {
    const tick = (await tx.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
    await tx.news.create({ data: { planetId: p.id, tick, message:
      `🪂 Auto-exílio: seu planeta foi realocado para ${to.galaxy}:${to.system}:${to.slot}` } });
  }
}

export async function relocateInTransaction(tx: Prisma.TransactionClient, planetId: string, galId: number) {
  const p = await tx.planet.findUnique({ where: { id: planetId } });
  if (!p) throw new Error("Planeta não encontrado");
  if (galaxyId(p.galaxy, p.system) === galId) throw new Error("Você já está nesse sistema");
  const state = await tx.gameState.findUnique({where:{id:1}});
  const system = await tx.galaxyState.findUnique({where:{galaxy:galId},select:{isPrivate:true}});
  if (reservedFor(galId) && !system?.isPrivate) throw new Error("Sistema reservado. Escolha outro destino.");
  const limit = humanSlots(mixedSystems(state), system?.isPrivate);
  const free = await findFreeSlot(tx, galId, limit);
  if (!free) throw new Error("Esse sistema está cheio");
  const to = { galaxy: galaxyWhere(galId).galaxy, ...free };
  await move(tx, p, to, false);
  return to;
}

export function relocate(planetId: string, galId: number) {
  return withWrite(() => prisma.$transaction(tx => relocateInTransaction(tx, planetId, galId), TX_OPTS));
}

function randomPublic(planetId: string, voluntary: boolean) {
  return withWrite(() => prisma.$transaction(async tx => {
    const p = await tx.planet.findUnique({ where: { id: planetId } });
    if (!p) return null;
    if (voluntary && p.autoExiles <= 0) throw new Error("Você não tem mais auto-exílios");
    const excluded = new Set((await tx.galaxyState.findMany({
      where: { isPrivate: true }, select: { galaxy: true },
    })).map(s => s.galaxy));
    excluded.add(galaxyId(p.galaxy, p.system));
    const candidates = [];
    for (let id = 1; id <= GALAXIES; id++) if (!excluded.has(id)) candidates.push(id);
    const limit = humanSlots(mixedSystems(await tx.gameState.findUnique({where:{id:1}})));
    while (candidates.length) {
      const [id] = candidates.splice(Math.floor(Math.random() * candidates.length), 1);
      const free = await findFreeSlot(tx, id, limit);
      if (!free) continue;
      const to = { galaxy: galaxyWhere(id).galaxy, ...free };
      await move(tx, p, to, voluntary);
      return { to, remaining: p.autoExiles - Number(voluntary) };
    }
    return null;
  }, TX_OPTS));
}

export async function autoExile(planetId: string) {
  const result = await randomPublic(planetId, true);
  if (!result) throw new Error("Não há sistema público com espaço livre");
  return { ...result.to, autoExilesLeft: result.remaining };
}

export async function exileToRandomPublic(planetId: string) {
  return (await randomPublic(planetId, false))?.to ?? null;
}

export { MAX_AUTO_EXILES };
