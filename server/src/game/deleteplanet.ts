import { prisma } from "../db.js";
import { galaxyId } from "./geo.js";

// Exclusão DEFINITIVA do próprio planeta/conta dentro do round (o jogador some pra
// sempre — não há desfazer). Limpa tudo que referencia o planeta por id SEM FK cascade
// (cargos da galáxia, aliança, alvos, sabotagens, espionagens, convites, etc.) e só
// então apaga o User — o cascade do schema remove Planet + Fleet + BuildOrder + News.
export async function deleteOwnPlanet(userId: string): Promise<void> {
  const planet = await prisma.planet.findUnique({ where: { userId }, select: { id: true, galaxy: true, system: true, slot: true } });
  if (!planet) {
    // Sem planeta: só apaga a conta (não deveria acontecer, mas é seguro).
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    return;
  }
  const pid = planet.id;
  const gal = galaxyId(planet.galaxy, planet.system);

  // 1) Cargos e votos na galáxia (sem FK): libera CG/ME/MG/MD se era ele; apaga votos.
  const st = await prisma.galaxyState.findUnique({ where: { galaxy: gal } });
  if (st) {
    const data: any = {};
    if (st.cgPlanetId === pid) data.cgPlanetId = null;
    if (st.mePlanetId === pid) data.mePlanetId = null;
    if (st.mgPlanetId === pid) data.mgPlanetId = null;
    if (st.mdPlanetId === pid) data.mdPlanetId = null;
    if (st.ownerPlanetId === pid) data.ownerPlanetId = null; // dono de galáxia privada
    if (Object.keys(data).length) await prisma.galaxyState.update({ where: { galaxy: gal }, data }).catch(() => {});
  }
  await prisma.galaxyVote.deleteMany({ where: { OR: [{ voterPlanetId: pid }, { candidatePlanetId: pid }] } }).catch(() => {});

  // 2) Aliança: sai (membro) e remove convites recebidos/relacionados.
  await prisma.allianceMember.deleteMany({ where: { planetId: pid } }).catch(() => {});
  await prisma.allianceInvite.deleteMany({ where: { planetId: pid } }).catch(() => {});

  // 3) Quadro de ataque da aliança: alvos criados por ele e claims dele.
  await prisma.attackClaim.deleteMany({ where: { planetId: pid } }).catch(() => {});
  await prisma.attackTarget.deleteMany({ where: { ownerPlanetId: pid } }).catch(() => {});

  // 4) Sabotagens e espionagens (ordens por coord-alvo, cooldowns, histórico, relatórios).
  const coord = `${planet.galaxy}:${planet.system}:${planet.slot}`;
  await prisma.sabotageOrder.deleteMany({ where: { OR: [{ saboteurPlanetId: pid }, { targetGalaxy: planet.galaxy, targetSystem: planet.system, targetSlot: planet.slot }] } }).catch(() => {});
  await prisma.sabotageLog.deleteMany({ where: { saboteurPlanetId: pid } }).catch(() => {});
  await prisma.sabotageCooldown.deleteMany({ where: { planetId: pid } }).catch(() => {});
  await prisma.spyReport.deleteMany({ where: { OR: [{ spyPlanetId: pid }, { targetCoords: coord }] } }).catch(() => {});

  // 5) Convites de galáxia privada e cooldown de doação.
  await prisma.galaxyInvite.deleteMany({ where: { planetId: pid } }).catch(() => {});
  await prisma.donationCooldown.deleteMany({ where: { planetId: pid } }).catch(() => {});

  // 6) Relatórios de combate que envolvem o planeta (histórico — some com ele).
  await prisma.battleReport.deleteMany({ where: { OR: [{ attackerPlanetId: pid }, { defenderPlanetId: pid }] } }).catch(() => {});

  // 6b) Notícias do planeta (News.planetId não tem FK cascade — apaga na mão).
  await prisma.news.deleteMany({ where: { planetId: pid } }).catch(() => {});

  // 7) Frotas inimigas MIRANDO este planeta ou guarnições DE OUTROS aqui: finalizam
  //    (viram idle no dono delas) — senão ficariam mirando um slot que sumiu.
  await prisma.fleet.updateMany({
    where: {
      ownerPlanetId: { not: pid },
      targetGalaxy: planet.galaxy, targetSystem: planet.system,
      status: { in: ["scheduled", "outbound", "engaged", "garrison"] },
    },
    data: { status: "idle", departTick: 0, arriveTick: 0, launchTick: 0, battleState: null, battleStartTick: null, battleTicksDone: 0 },
  }).catch(() => {});

  // 8) Por fim, apaga o User — cascade remove Planet, Fleet (dele), BuildOrder, News.
  await prisma.user.delete({ where: { id: userId } });
}
