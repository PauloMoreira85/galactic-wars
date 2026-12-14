import { prisma, TX_OPTS, withWrite } from "../db.js";
import { galaxyId, type Coords } from "./geo.js";
import { finalize } from "./combat.js";
import { refundDeparture } from "./fleetRefund.js";

type Location = Coords & { id: string; userId: string };
const targetOf = (p: Coords) => ({ targetGalaxy: p.galaxy, targetSystem: p.system, targetSlot: p.slot });

// O tick mantém a batalha e os reforços. A viagem de volta já não participa do combate.
async function hasMissions(p: Location) {
  return !!await prisma.fleet.findFirst({
    where: {
      status: { in: ["scheduled", "outbound", "engaged", "garrison"] },
      OR: [{ ownerPlanetId: p.id }, { ...targetOf(p), mission: "attack" }],
    },
    select: { id: true },
  });
}

async function purgePlanet(p: Location, tick: number) {
  const { id: pid, userId, galaxy, system, slot } = p;
  // Só os reforços deste slot. Os que já partiram fazem a viagem de volta normal.
  const support = await prisma.fleet.findMany({ where: {
    ...targetOf(p), mission: "transport", ownerPlanetId: { not: pid },
    status: { in: ["scheduled", "outbound", "garrison", "engaged"] },
  } });
  for (const f of support) {
    if (f.status === "scheduled") await refundDeparture(f);
    else await finalize(f.id, tick, true);
  }

  await prisma.$transaction(async tx => {
    const gal = galaxyId(galaxy, system);

    // 1) Cargos e votos na galáxia (sem FK): libera CG/ME/MG/MD se era ele; apaga votos.
    const st = await tx.galaxyState.findUnique({ where: { galaxy: gal } });
    if (st) {
      const data: any = {};
      if (st.cgPlanetId === pid) data.cgPlanetId = null;
      if (st.mePlanetId === pid) data.mePlanetId = null;
      if (st.mgPlanetId === pid) data.mgPlanetId = null;
      if (st.mdPlanetId === pid) data.mdPlanetId = null;
      if (st.ownerPlanetId === pid) data.ownerPlanetId = null; // dono de galáxia privada
      if (Object.keys(data).length) await tx.galaxyState.update({ where: { galaxy: gal }, data });
    }
    await tx.galaxyVote.deleteMany({ where: { OR: [{ voterPlanetId: pid }, { candidatePlanetId: pid }] } });

    await tx.galaxyBanVote.deleteMany({ where: { OR: [{ voterPlanetId: pid }, { targetPlanetId: pid }] } });

    // 2) Aliança: sai (membro) e remove convites recebidos/relacionados.
    await tx.allianceMember.deleteMany({ where: { planetId: pid } });
    await tx.allianceInvite.deleteMany({ where: { planetId: pid } });

    // 3) Quadro de ataque da aliança: alvos criados por ele e claims dele.
    await tx.attackClaim.deleteMany({ where: { planetId: pid } });
    await tx.attackTarget.deleteMany({ where: { ownerPlanetId: pid } });

    // 4) Sabotagens e espionagens (ordens por coord-alvo, cooldowns, histórico, relatórios).
    const coord = `${galaxy}:${system}:${slot}`;
    await tx.sabotageOrder.deleteMany({ where: { OR: [{ saboteurPlanetId: pid }, { targetGalaxy: galaxy, targetSystem: system, targetSlot: slot }] } });
    await tx.sabotageLog.deleteMany({ where: { saboteurPlanetId: pid } });
    await tx.sabotageCooldown.deleteMany({ where: { planetId: pid } });
    const reports = { OR: [{ spyPlanetId: pid }, { targetPlanetId: pid }, { targetPlanetId: null, targetCoords: coord }] };
    const scans = await tx.spyReport.findMany({ where: reports, select: { hash: true } });
    if (scans.length) await tx.allianceIntel.deleteMany({ where: { spyHash: { in: scans.map(r => r.hash) } } });
    await tx.spyReport.deleteMany({ where: reports });

    // 5) Convites de galáxia privada e cooldown de doação.
    await tx.galaxyInvite.deleteMany({ where: { planetId: pid } });
    await tx.donationCooldown.deleteMany({ where: { planetId: pid } });
    // Os relatórios pertencem também ao outro participante e guardam os nomes da batalha.
    await tx.planetEffect.deleteMany({ where: { planetId: pid } });
    await tx.news.deleteMany({ where: { planetId: pid } });
    await tx.user.delete({ where: { id: userId } });
  }, TX_OPTS);
}

const location = { id: true, userId: true, galaxy: true, system: true, slot: true } as const;

export function deleteOwnPlanet(userId: string) {
  return withWrite(async () => {
    const p = await prisma.planet.findUnique({ where: { userId }, select: location });
    if (!p) {
      await prisma.user.delete({ where: { id: userId } });
      return { deleted: true };
    }
    const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
    if (await hasMissions(p)) {
      await prisma.planet.update({ where: { id: p.id }, data: { pendingDeleteTick: Math.max(1, tick) } });
      return { deleted: false };
    }
    await purgePlanet(p, tick);
    return { deleted: true };
  });
}

// Chamado pelo motor, já dentro de withWrite, após a resolução de cada tick.
export async function finalizePendingDeletes(tick: number) {
  const pending = await prisma.planet.findMany({ where: { pendingDeleteTick: { gt: 0 } }, select: location });
  for (const p of pending) {
    if (!await hasMissions(p)) await purgePlanet(p, tick);
  }
}
