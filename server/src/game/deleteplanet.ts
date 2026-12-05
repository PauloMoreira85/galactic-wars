import { prisma } from "../db.js";
import { galaxyId } from "./geo.js";
import { finalize } from "./combat.js";

// Há ataque DE OUTRO jogador neste planeta (já chegou/engajado/guarnição) ou indo
// até ele (agendado/em trânsito)? Enquanto houver, a exclusão fica adiada pra que
// o combate resolva normalmente (e o atacante mantenha o relatório).
async function hasIncomingCombat(galaxy: number, system: number, slot: number, pid: string): Promise<boolean> {
  const n = await prisma.fleet.count({
    where: {
      ownerPlanetId: { not: pid },
      mission: "attack",
      targetGalaxy: galaxy, targetSystem: system, targetSlot: slot,
      status: { in: ["scheduled", "outbound", "engaged", "garrison"] },
    },
  });
  return n > 0;
}

// Coloca as frotas DO JOGADOR que estão fora (em missão/voltando/agendadas) em
// retorno com o tempo de viagem NORMAL — nada de voltar instantâneo. Usa o finalize
// do combate (mesma regra de recall) pra cada uma.
async function returnOwnFleets(pid: string, tick: number): Promise<void> {
  const fleets = await prisma.fleet.findMany({
    where: { ownerPlanetId: pid, status: { in: ["scheduled", "outbound", "engaged", "garrison", "returning"] } },
    select: { id: true, status: true },
  });
  for (const f of fleets) {
    if (f.status === "returning") continue; // já está voltando
    await finalize(f.id, tick).catch(() => {});
  }
}

// Remove TODO o resto que referencia o planeta por id SEM FK cascade (cargos,
// aliança, alvos, sabotagens, espionagens, convites) e então apaga o User — o
// cascade do schema remove Planet + Fleet + BuildOrder + News.
// IMPORTANTE: NÃO apaga os battleReport em que ele é ATACANTE (o outro mantém o
// relatório); só os em que ele é defensor somem junto com o planeta dele.
async function purgePlanet(userId: string, pid: string, galaxy: number, system: number, slot: number): Promise<void> {
  const gal = galaxyId(galaxy, system);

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
  const coord = `${galaxy}:${system}:${slot}`;
  await prisma.sabotageOrder.deleteMany({ where: { OR: [{ saboteurPlanetId: pid }, { targetGalaxy: galaxy, targetSystem: system, targetSlot: slot }] } }).catch(() => {});
  await prisma.sabotageLog.deleteMany({ where: { saboteurPlanetId: pid } }).catch(() => {});
  await prisma.sabotageCooldown.deleteMany({ where: { planetId: pid } }).catch(() => {});
  await prisma.spyReport.deleteMany({ where: { OR: [{ spyPlanetId: pid }, { targetCoords: coord }] } }).catch(() => {});

  // 5) Convites de galáxia privada e cooldown de doação.
  await prisma.galaxyInvite.deleteMany({ where: { planetId: pid } }).catch(() => {});
  await prisma.donationCooldown.deleteMany({ where: { planetId: pid } }).catch(() => {});

  // 6) Relatórios de combate em que ele é DEFENSOR (somem com o planeta). Os de
  //    ATAQUE ficam intactos — o adversário continua vendo o relatório do combate
  //    dele (o relatório guarda nome/coord do atacante, não depende do planeta vivo).
  await prisma.battleReport.deleteMany({ where: { defenderPlanetId: pid } }).catch(() => {});

  // 7) Notícias do planeta (News.planetId não tem FK cascade — apaga na mão).
  await prisma.news.deleteMany({ where: { planetId: pid } }).catch(() => {});

  // 8) Frotas de OUTROS que ainda mirem/guarneçam aqui (não deveria sobrar combate
  //    quando chega aqui, mas por segurança: finalizam no dono delas).
  await prisma.fleet.updateMany({
    where: {
      ownerPlanetId: { not: pid },
      targetGalaxy: galaxy, targetSystem: system,
      status: { in: ["scheduled", "outbound", "engaged", "garrison"] },
    },
    data: { status: "idle", departTick: 0, arriveTick: 0, launchTick: 0, battleState: null, battleStartTick: null, battleTicksDone: 0 },
  }).catch(() => {});

  // 9) Por fim, apaga o User — cascade remove Planet, Fleet (dele), BuildOrder, News.
  await prisma.user.delete({ where: { id: userId } }).catch(() => {});
}

// Exclusão DEFINITIVA do próprio planeta/conta dentro do round (não há desfazer).
// Se houver ataque NO planeta ou INDO até ele, a remoção é ADIADA: o planeta vira
// "abandonado" (pendingDeleteTick), os combates resolvem normalmente, as frotas
// dele voltam com o tick normal de retorno, e o tick remove de vez quando nada mais
// ataca. Sem ataque nenhum, apaga tudo na hora.
export async function deleteOwnPlanet(userId: string): Promise<void> {
  const planet = await prisma.planet.findUnique({ where: { userId }, select: { id: true, galaxy: true, system: true, slot: true } });
  if (!planet) {
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    return;
  }
  const pid = planet.id;
  const state = await prisma.gameState.findUnique({ where: { id: 1 } });
  const tick = state?.tickNumber ?? 0;

  const underAttack = await hasIncomingCombat(planet.galaxy, planet.system, planet.slot, pid);
  if (underAttack) {
    // Manda as frotas dele pra casa com o tempo normal e marca a exclusão pendente.
    await returnOwnFleets(pid, tick);
    await prisma.planet.update({ where: { id: pid }, data: { pendingDeleteTick: Math.max(1, tick) } }).catch(() => {});
    return;
  }

  // Sem ataque: remove de vez agora.
  await returnOwnFleets(pid, tick); // frotas dele (se alguma estava fora) voltam/encerram
  await purgePlanet(userId, pid, planet.galaxy, planet.system, planet.slot);
}

// Chamado pelo tick: finaliza a exclusão dos planetas "abandonados" assim que não
// houver mais nenhum ataque nele nem indo até ele (os combates já resolveram).
export async function finalizePendingDeletes(tick: number): Promise<void> {
  const pend = await prisma.planet.findMany({
    where: { pendingDeleteTick: { gt: 0 } },
    select: { id: true, userId: true, galaxy: true, system: true, slot: true },
  });
  for (const p of pend) {
    const still = await hasIncomingCombat(p.galaxy, p.system, p.slot, p.id);
    if (still) continue; // ainda tem combate — espera o próximo tick
    await purgePlanet(p.userId, p.id, p.galaxy, p.system, p.slot);
  }
}
