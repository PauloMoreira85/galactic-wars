import { prisma } from "../db.js";
import { GALAXIES, SLOTS_PER_SYSTEM, MAX_AUTO_EXILES } from "./constants.js";
import { galaxyId, galaxyWhere } from "./geo.js";

// Acha o primeiro slot livre numa galáxia (= par setor:sistema, pelo id).
async function findFreeSlot(galId: number): Promise<{ system: number; slot: number } | null> {
  const where = galaxyWhere(galId); // { galaxy: setor, system: sistema }
  const taken = new Set(
    (await prisma.planet.findMany({ where, select: { slot: true } })).map((p) => p.slot)
  );
  for (let slot = 1; slot <= SLOTS_PER_SYSTEM; slot++) {
    if (!taken.has(slot)) return { system: where.system, slot };
  }
  return null;
}

// Limpa cargos/votos do planeta na galáxia que ele está deixando.
async function leaveGalaxy(planetId: string, oldGalaxy: number) {
  const st = await prisma.galaxyState.findUnique({ where: { galaxy: oldGalaxy } });
  if (st) {
    const data: any = {};
    if (st.cgPlanetId === planetId) data.cgPlanetId = null;
    if (st.mePlanetId === planetId) data.mePlanetId = null;
    if (st.mgPlanetId === planetId) data.mgPlanetId = null;
    if (st.mdPlanetId === planetId) data.mdPlanetId = null;
    if (Object.keys(data).length) await prisma.galaxyState.update({ where: { galaxy: oldGalaxy }, data });
  }
  // Remove o voto do planeta e votos feitos NELE (CG e banimento).
  await prisma.galaxyVote.deleteMany({ where: { OR: [{ voterPlanetId: planetId }, { candidatePlanetId: planetId }] } });
  await prisma.galaxyBanVote.deleteMany({ where: { OR: [{ voterPlanetId: planetId }, { targetPlanetId: planetId }] } });
}

// Move o planeta para uma galáxia específica (pelo id; base de galáxia privada).
export async function relocate(planetId: string, galId: number): Promise<{ galaxy: number; system: number; slot: number }> {
  const planet = await prisma.planet.findUnique({ where: { id: planetId } });
  if (!planet) throw new Error("Planeta nao encontrado");
  const curGalId = galaxyId(planet.galaxy, planet.system);
  if (curGalId === galId) throw new Error("Você já está nessa galáxia");
  const free = await findFreeSlot(galId);
  if (!free) throw new Error("Essa galáxia está cheia");
  await leaveGalaxy(planetId, curGalId);
  const setor = galaxyWhere(galId).galaxy;
  await prisma.planet.update({ where: { id: planetId }, data: { galaxy: setor, system: free.system, slot: free.slot } });
  await fixFleetsAfterMove(planetId, { galaxy: planet.galaxy, system: planet.system, slot: planet.slot }, { galaxy: setor, system: free.system, slot: free.slot });
  return { galaxy: setor, system: free.system, slot: free.slot };
}

// Quando um planeta MUDA DE COORDENADA, as frotas em trânsito precisam acompanhar,
// senão viajam pra coord antiga (bug do Lythorf: tráfego "preso" no slot antigo).
//  • Frotas DELE (origem = coord antiga): origem vira a coord NOVA (voltam pra casa certa).
//  • Frotas que MIRAM ele (destino = coord antiga): destino vira a coord NOVA (seguem o alvo).
export async function fixFleetsAfterMove(
  planetId: string,
  from: { galaxy: number; system: number; slot: number },
  to: { galaxy: number; system: number; slot: number },
) {
  // 1) Frotas do próprio planeta: atualiza a ORIGEM.
  await prisma.fleet.updateMany({
    where: { ownerPlanetId: planetId },
    data: { originGalaxy: to.galaxy, originSystem: to.system, originSlot: to.slot },
  });
  // 2) Frotas (de qualquer um) que MIRAM a coord antiga dele e ainda estão A CAMINHO:
  //    atualiza o DESTINO pra nova coord (seguem o alvo). NÃO inclui "engaged": uma frota
  //    em COMBATE está travada naquele cerco pela coordenada; mover o alvo no meio do
  //    combate fazia o resolveSiege reprocessar o cerco na coord nova e gerar relatórios
  //    de batalha DUPLICADOS (1 por frota/defensor, no mesmo tick). O combate em curso
  //    termina na coord antiga e as frotas voltam pra casa normalmente.
  await prisma.fleet.updateMany({
    where: {
      targetGalaxy: from.galaxy, targetSystem: from.system, targetSlot: from.slot,
      status: { in: ["scheduled", "outbound", "returning", "garrison"] },
    },
    data: { targetGalaxy: to.galaxy, targetSystem: to.system, targetSlot: to.slot },
  });
}

// Auto-exílio: cai numa galáxia ALEATÓRIA não-privada (≠ atual). Máx 3 por planeta.
export async function autoExile(planetId: string) {
  const planet = await prisma.planet.findUnique({ where: { id: planetId } });
  if (!planet) throw new Error("Planeta nao encontrado");
  if (planet.autoExiles <= 0) throw new Error("Você não tem mais auto-exílios");

  const privates = new Set(
    (await prisma.galaxyState.findMany({ where: { isPrivate: true }, select: { galaxy: true } })).map((s) => s.galaxy)
  );
  const curGalId = galaxyId(planet.galaxy, planet.system);
  // candidatas: todas as galáxias públicas menos a atual e as privadas, embaralhadas
  const candidates = [];
  for (let id = 1; id <= GALAXIES; id++) if (id !== curGalId && !privates.has(id)) candidates.push(id);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (const id of candidates) {
    const free = await findFreeSlot(id);
    if (free) {
      const setor = galaxyWhere(id).galaxy;
      await leaveGalaxy(planetId, curGalId);
      await prisma.planet.update({
        where: { id: planetId },
        data: { galaxy: setor, system: free.system, slot: free.slot, autoExiles: { decrement: 1 }, morale: { increment: 10 } },
      });
      await fixFleetsAfterMove(planetId, { galaxy: planet.galaxy, system: planet.system, slot: planet.slot }, { galaxy: setor, system: free.system, slot: free.slot });
      const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
      await prisma.news.create({ data: { planetId, tick, message: `🪂 Auto-exílio: seu planeta foi realocado para ${setor}:${free.system}:${free.slot}` } });
      return { galaxy: setor, system: free.system, slot: free.slot, autoExilesLeft: planet.autoExiles - 1 };
    }
  }
  throw new Error("Não há galáxia pública com espaço livre");
}

// Exílio por BANIMENTO (votação da galáxia): move o planeta pra uma galáxia pública
// aleatória (≠ atual). NÃO gasta auto-exílio nem dá bônus de moral (é expulsão, não
// fuga voluntária). Retorna a nova coord, ou null se não houver galáxia com espaço.
export async function exileToRandomPublic(planetId: string): Promise<{ galaxy: number; system: number; slot: number } | null> {
  const planet = await prisma.planet.findUnique({ where: { id: planetId } });
  if (!planet) return null;
  const privates = new Set(
    (await prisma.galaxyState.findMany({ where: { isPrivate: true }, select: { galaxy: true } })).map((s) => s.galaxy)
  );
  const curGalId = galaxyId(planet.galaxy, planet.system);
  const candidates: number[] = [];
  for (let id = 1; id <= GALAXIES; id++) if (id !== curGalId && !privates.has(id)) candidates.push(id);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (const id of candidates) {
    const free = await findFreeSlot(id);
    if (free) {
      const setor = galaxyWhere(id).galaxy;
      await leaveGalaxy(planetId, curGalId);
      await prisma.planet.update({ where: { id: planetId }, data: { galaxy: setor, system: free.system, slot: free.slot } });
      await fixFleetsAfterMove(planetId, { galaxy: planet.galaxy, system: planet.system, slot: planet.slot }, { galaxy: setor, system: free.system, slot: free.slot });
      return { galaxy: setor, system: free.system, slot: free.slot };
    }
  }
  return null;
}

export { MAX_AUTO_EXILES };
