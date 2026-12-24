import type { Prisma } from "@prisma/client";
import { prisma, TX_OPTS, withWrite } from "../db.js";
import { STARTING, SLOTS_PER_SYSTEM, GALAXIES, RUR_PREFILL, RUR_START_RESOURCES, RUR_BOTS_PER_GALAXY } from "./constants.js";
import { galaxyDecompose, galaxyId, NUM_SETORES } from "./geo.js";
import { recordPodium } from "./hall.js";
import { clearPlanetVotes } from "./governance.js";
import { prefillTechPenultimate } from "./tech.js";
import { seedBots } from "./bots.js";
import { ensureClassicBots, humanSlots, mixedSystems } from "./classicSystems.js";
import { config } from "../config.js";
import { isAdminAccount } from "../identity.js";
import { randomUUID } from "node:crypto";
import { isClassic } from "./mapLayout.js";

// Mesma configuração no reset, no cadastro e na escolha de raça.
export function startingPlanet() {
  return {
    ...STARTING,
    ...(RUR_PREFILL ? { metalium: RUR_START_RESOURCES, carbonum: RUR_START_RESOURCES, plutonium: RUR_START_RESOURCES } : {}),
    tech: JSON.stringify(RUR_PREFILL ? prefillTechPenultimate() : {}),
    shipCaca: 0, shipCorveta: 0, shipFragata: 0, shipDestroyer: 0, shipCruzador: 0, shipNavemae: 0,
    roider1: 0, roider2: 0, units: "{}", agents: "{}", researchTier: 0,
    prodMul: 100, travelMul: 100, fleetSlots: 0,
  };
}

function initialProgress() {
  return {
    ...startingPlanet(), createdTick: 0, morale: 100, stealth: 100, alertBonus: 0,
    moraleHistory: "[]", roidMoraleTick: -1, roidMoraleGain: 0,
    missionsDone: "[]", onVacation: false, shieldUsed: false, shieldUntilTick: 0,
    newsSeenAt: null, toolsSeenAt: null, galaxySeenAt: null, allianceSeenAt: null, progressResetAt: null,
  };
}

// A fila é a mesma do motor de ticks. Confira o round e o dono dentro da
// transação, inclusive se a confirmação veio de uma aba antiga.
export async function resetOwnPlanet(userId: string, planetId: string, roundStartAt: string | null) {
  return withWrite(() => prisma.$transaction(async tx => {
    const state = await tx.gameState.findUnique({ where: { id: 1 } });
    if (!state || state.tickNumber !== 0 || (state.roundStartAt?.toISOString() ?? null) !== roundStartAt) {
      return { status: 409, message: "Só é possível resetar o planeta no tick 0 deste round. Atualize a página." };
    }
    const planet = await tx.planet.findUnique({ where: { userId }, select: {
      id: true, isBot: true, pendingDeleteTick: true,
    } });
    if (!planet || planet.id !== planetId || planet.isBot) {
      return { status: 404, message: "Planeta não encontrado." };
    }
    if (planet.pendingDeleteTick) return { status: 409, message: "Exclusão em andamento." };
    await tx.news.deleteMany({ where: { planetId } });
    await clearPlanetVotes(tx, planetId);
    await tx.buildOrder.deleteMany({ where: { planetId } });
    await tx.fleet.deleteMany({ where: { ownerPlanetId: planetId } });
    await tx.planetEffect.deleteMany({ where: { planetId } });
    await tx.sabotageOrder.deleteMany({ where: { saboteurPlanetId: planetId } });
    await tx.sabotageCooldown.deleteMany({ where: { planetId } });
    await tx.sabotageLog.deleteMany({ where: { saboteurPlanetId: planetId } });
    await tx.donationCooldown.deleteMany({ where: { planetId } });
    // Conversas, aliança e relatórios compartilhados pertencem também a outros
    // jogadores. O marco separa o histórico antigo do progresso deste planeta.
    await tx.planet.update({ where: { id: planetId }, data: { ...initialProgress(), progressResetAt: new Date() } });
    return null;
  }, TX_OPTS));
}

// O pódio, a redistribuição e o novo relógio são confirmados juntos.
export async function softResetRound(roundStartAt?: Date) {
  return prisma.$transaction(async tx => {
    const start = roundStartAt ?? new Date();
    const current = await tx.gameState.findUnique({ where: { id: 1 } });
    if (roundStartAt && current?.roundStartAt?.getTime() === start.getTime()) return 0;
    await recordPodium(tx);
    return resetPlanets(tx, start);
  }, TX_OPTS);
}

async function clearRoundData(tx: Prisma.TransactionClient) {
  if (isClassic) await tx.automationEvent.deleteMany();
  // Apaga tabelas de round (mas NÃO users/planets/forum/HallOfFame/AccountIp).
  await tx.news.deleteMany();
  await tx.spyReport.deleteMany();
  await tx.planetEffect.deleteMany();
  await tx.sabotageLog.deleteMany();
  await tx.sabotageCooldown.deleteMany();
  await tx.sabotageOrder.deleteMany();
  await tx.donationLog.deleteMany();
  await tx.galaxyBanVote.deleteMany();
  await tx.donationCooldown.deleteMany();
  await tx.galaxyVote.deleteMany();
  await tx.galaxyInvite.deleteMany();
  await tx.galaxyTreaty.deleteMany();
  await tx.galaxyState.deleteMany();
  await tx.chatMessage.deleteMany();
  await tx.privateMessage.deleteMany();
  await tx.battleReport.deleteMany();
  await tx.attackClaim.deleteMany();
  await tx.attackTarget.deleteMany();
  await tx.attackBoard.deleteMany();
  await tx.allianceIntel.deleteMany();
  await tx.mentorOffer.deleteMany(); // também remove os vínculos pelo FK
  await tx.roundVisit.deleteMany();
  await tx.allianceInvite.deleteMany();
  await tx.allianceMember.deleteMany();
  await tx.alliance.deleteMany();
  await tx.fleet.deleteMany();
  await tx.buildOrder.deleteMany();
}

// Recadastro manual no universo principal. Nunca chamado no boot ou no RUR.
export async function clearForRegistration(tx: Prisma.TransactionClient, lastTick: number, start: Date) {
  if (config.dailySchedule || RUR_PREFILL || RUR_BOTS_PER_GALAXY > 0) throw new Error("Operação indisponível no RUR.");
  if (!Number.isSafeInteger(lastTick) || lastTick <= 0 || !(start.getTime() > Date.now())) {
    throw new Error("Revise o tick de encerramento e o início do próximo round.");
  }
  const state = await tx.gameState.findUniqueOrThrow({where:{id:1}});
  if (state.tickNumber !== lastTick || state.tickNumber < config.roundTicks) throw new Error("O round mudou. Nenhum cadastro foi zerado.");
  const users = await tx.user.findMany({select:{id:true,username:true,loginName:true,campaignSave:{select:{userId:true}}}});
  const special = users.filter(user=>user.campaignSave || isAdminAccount(user));
  const saves = await tx.campaignSave.count();
  await recordPodium(tx);
  await clearRoundData(tx);
  await tx.activityLog.deleteMany();
  await tx.pushSubscription.deleteMany();
  await tx.accountIp.deleteMany();
  await tx.allowedPair.deleteMany();
  await tx.pairReview.deleteMany();
  await tx.pollVote.deleteMany();
  await tx.poll.deleteMany();
  await tx.almirantePlayer.deleteMany();
  await tx.almiranteLog.deleteMany();
  await tx.planet.deleteMany();
  const removed = await tx.user.deleteMany({where:{id:{notIn:special.map(user=>user.id)}}});
  // As identidades preservadas não ficam inscritas. Um ID novo invalida os
  // tokens antigos. O vínculo CampaignSave.userId acompanha via ON UPDATE CASCADE.
  for (const old of special) {
    const id = randomUUID();
    await tx.user.update({where:{id:old.id},data:{
      id, raceRound:null, race:"humanos", associado:false, nameChanges:0, onlineMs:0n,
      resetToken:null, resetExpires:null, pixKey:null, avatar:null, notifOff:null,
      fullName:null, whatsapp:null,
    }});
    if (old.campaignSave && !await tx.campaignSave.findUnique({where:{userId:id},select:{userId:true}})) {
      throw new Error("Falha ao preservar a Campanha.");
    }
    await tx.forumTopic.updateMany({where:{authorId:old.id},data:{authorId:id}});
    await tx.forumPost.updateMany({where:{authorId:old.id},data:{authorId:id}});
  }
  if (await tx.campaignSave.count() !== saves || await tx.user.count() !== special.length) {
    throw new Error("Falha na conferência das contas preservadas.");
  }
  await tx.gameState.update({where:{id:1},data:{tickNumber:0,roundStartAt:start,lastTickAt:start}});
  return {removed:removed.count, retained:special.length, saves};
}

async function resetPlanets(tx: Prisma.TransactionClient, start: Date) {
  await clearRoundData(tx);

  // Bots do round anterior (RUR): apaga antes de re-semear (cascade apaga o Planet).
  await tx.user.deleteMany({ where: { planet: { isBot: true } } });

  const all = await tx.planet.findMany({
    where: { isBot: false }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, galaxy: true },
  });
  // Reserva posições acima das coordenadas antigas, inclusive de jogadores ainda fora do mapa.
  const offset = all.reduce((max, p) => Math.max(max, p.galaxy), 1000 + all.length) + 1;
  await tx.planet.updateMany({
    where: { isBot: false },
    data: {
      ...initialProgress(), galaxy: { increment: offset }, autoExiles: 3,
      chatSeenAt: null,
    },
  });
  await tx.user.updateMany({ where: { planet: { isBot: false } }, data: { raceRound: null } });
  const bots = RUR_BOTS_PER_GALAXY > 0;
  const mixed = mixedSystems(await tx.gameState.findUnique({where:{id:1}}));
  const limit = humanSlots(mixed);
  if (mixed && all.length > GALAXIES * limit) throw new Error("Há mais jogadores do que vagas no formato 3 + 2.");
  const open = Math.min(GALAXIES, Math.max(2, Math.ceil(all.length / limit)));
  for (let i = 0; i < all.length; i++) {
    const { setor, paralelo } = galaxyDecompose((i % open) + 1);
    const waiting = bots || i >= GALAXIES * limit;
    const coords = waiting ? { galaxy: 1000 + i, system: 1, slot: 1 }
      : { galaxy: setor, system: paralelo, slot: Math.floor(i / open) + 1 };
    await tx.planet.update({ where: { id: all[i].id }, data: coords, select: { id: true } });
  }
  if (bots) await seedBots(tx);
  if (mixed) for (let id = 1; id <= open; id++) await ensureClassicBots(tx,id,0);
  const clock = { tickNumber: 0, lastTickAt: start, roundStartAt: start };
  await tx.gameState.upsert({ where: { id: 1 }, update: clock, create: { id: 1, ...clock } });
  return all.length;
}

// RUR: aloca a coordenada do jogador no momento em que ele LOGA e escolhe a raça.
// Dá o SLOT 1 de uma galáxia que ainda não tem outro player real (preferindo as
// que já têm bots, pra nascer perto de inimigos). Se todas as galáxias já têm um
// real no slot 1, cai no primeiro slot livre de qualquer galáxia (divide galáxia).
// Retorna null se o universo estiver realmente cheio (não deveria acontecer).
export async function allocateRurSlot(tx: Prisma.TransactionClient = prisma): Promise<{ galaxy: number; system: number; slot: number } | null> {
  // Planetas já posicionados no universo real (1..GALAXIES). Limbo (1000+) fica de fora.
  const placed = await tx.planet.findMany({
    where: { galaxy: { gte: 1, lte: NUM_SETORES } },
    select: { galaxy: true, system: true, slot: true, isBot: true },
  });
  const privateSystems = new Set((await tx.galaxyState.findMany({
    where: { isPrivate: true }, select: { galaxy: true },
  })).map(g => g.galaxy));
  const taken = new Set<string>();
  const realInGal = new Set<number>(); // galId que já tem um PLAYER real
  const hasBot = new Set<number>();     // galId que tem bot (bom lugar pra nascer)
  for (const p of placed) {
    taken.add(`${p.galaxy}:${p.system}:${p.slot}`);
    const id = galaxyId(p.galaxy, p.system);
    if (!p.isBot && p.slot === 1) realInGal.add(id);
    if (p.isBot) hasBot.add(id);
  }

  // 1ª escolha: galáxia COM bot, SEM player real, slot 1 livre.
  // 2ª escolha: qualquer galáxia sem player real, slot 1 livre.
  const prefer: number[] = [];
  const rest: number[] = [];
  for (let galId = 1; galId <= GALAXIES; galId++) {
    if (privateSystems.has(galId)) continue;
    if (realInGal.has(galId)) continue;
    const { setor, paralelo } = galaxyDecompose(galId);
    if (taken.has(`${setor}:${paralelo}:1`)) continue; // slot 1 já ocupado (ex. bot) — pula
    (hasBot.has(galId) ? prefer : rest).push(galId);
  }
  const firstChoice = [...prefer, ...rest][0];
  if (firstChoice != null) {
    const { setor, paralelo } = galaxyDecompose(firstChoice);
    return { galaxy: setor, system: paralelo, slot: 1 };
  }

  // Fallback: todas as galáxias já têm real no slot 1 — divide galáxia, primeiro
  // slot livre (2..SLOTS_PER_SYSTEM) de qualquer galáxia.
  for (let galId = 1; galId <= GALAXIES; galId++) {
    if (privateSystems.has(galId)) continue;
    const { setor, paralelo } = galaxyDecompose(galId);
    for (let slot = 1; slot <= SLOTS_PER_SYSTEM; slot++) {
      if (!taken.has(`${setor}:${paralelo}:${slot}`)) return { galaxy: setor, system: paralelo, slot };
    }
  }
  return null; // universo cheio
}
