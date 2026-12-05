import { prisma } from "../db.js";
import { STARTING, SLOTS_PER_SYSTEM, GALAXIES, RUR_PREFILL, RUR_START_RESOURCES, RUR_BOTS_PER_GALAXY } from "./constants.js";
import { galaxyDecompose, galaxyId, NUM_SETORES } from "./geo.js";
import { snapshotHallOfFame } from "./hall.js";
import { prefillTechPenultimate } from "./tech.js";
import { seedBots } from "./bots.js";

// SOFT RESET (compartilhado): novo round MANTENDO contas e planetas (mesmas
// coordenadas), zerando TODO o progresso (recursos, roids, naves, tecnologias,
// agentes, frotas, alianças, governos, mensagens...). NÃO apaga contas, fórum
// nem Hall da Fama. Registra o top-3 no Hall antes de zerar.
//
// `roundStartAt`: marca o início (08:00) do novo round no GameState. O motor de
// ticks deriva o tick a partir daí. Se omitido, usa "agora" (uso manual via CLI).
export async function softResetRound(roundStartAt?: Date) {
  // Hall da Fama DESLIGADO durante o BETA (estamos em testes). Reative quando lançar.
  // await snapshotHallOfFame();

  // Apaga tabelas de round (mas NÃO users/planets/forum/HallOfFame/AccountIp).
  await prisma.news.deleteMany();
  await prisma.spyReport.deleteMany();
  await prisma.planetEffect.deleteMany();
  await prisma.sabotageCooldown.deleteMany();
  await prisma.sabotageOrder.deleteMany();
  await prisma.donationCooldown.deleteMany();
  await prisma.galaxyVote.deleteMany();
  await prisma.galaxyInvite.deleteMany();
  await prisma.galaxyTreaty.deleteMany();
  await prisma.galaxyState.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.privateMessage.deleteMany();
  await prisma.battleReport.deleteMany();
  await prisma.allianceInvite.deleteMany();
  await prisma.allianceMember.deleteMany();
  await prisma.alliance.deleteMany();
  await prisma.fleet.deleteMany();
  await prisma.buildOrder.deleteMany();

  // Bots do round anterior (RUR): apaga antes de re-semear (cascade apaga o Planet).
  await prisma.user.deleteMany({ where: { planet: { isBot: true } } });

  // RUR: no reset o jogador começa com a árvore quase pronta (penúltimo nível) e um
  // empurrão de recursos, pra fechar as últimas techs rápido no round curto.
  const prefillTech = RUR_PREFILL ? JSON.stringify(prefillTechPenultimate()) : JSON.stringify({});
  // RUR: recursos iniciais ABSOLUTOS (2 milhões de cada por padrão). Fora do RUR,
  // os valores normais do STARTING.
  const startMet = RUR_PREFILL ? RUR_START_RESOURCES : STARTING.metalium;
  const startCar = RUR_PREFILL ? RUR_START_RESOURCES : STARTING.carbonum;
  const startPlu = RUR_PREFILL ? RUR_START_RESOURCES : STARTING.plutonium;

  // Zera cada planeta REAL para o estado inicial (mantém id, dono, nome e coordenadas).
  const reset = await prisma.planet.updateMany({
    where: { isBot: false },
    data: {
      metalium: startMet, carbonum: startCar, plutonium: startPlu,
      roidMetalium: STARTING.roidMetalium, roidCarbonum: STARTING.roidCarbonum, roidPlutonium: STARTING.roidPlutonium,
      shipCaca: 0, shipCorveta: 0, shipFragata: 0, shipDestroyer: 0, shipCruzador: 0, shipNavemae: 0,
      roider1: 0, roider2: 0,
      units: "{}", agents: "{}", researchTier: 0,
      tech: prefillTech,
      prodMul: 100, travelMul: 100, morale: 100, fleetSlots: 0, createdTick: 0, autoExiles: 3,
    },
  });

  // Re-acomoda os planetas REAIS no universo compacto (setor:paralelo:slot).
  const all = await prisma.planet.findMany({ where: { isBot: false }, orderBy: { createdAt: "asc" }, select: { id: true } });
  // 1º passo: estaciona TODOS em coords temporárias ÚNICAS (setor 900, fora do
  // universo). Sem isso, reatribuir direto colide com a constraint única
  // (galaxy,system,slot), pois as coordenadas antigas ainda existem.
  //
  // Importante: cada planeta vai pra um SETOR temporário próprio (1000 + i). O
  // jogo real só usa setores 1..30, e resets abortados antigos deixavam resíduos
  // em 900/x — então 1000+i (um setor distinto por planeta) nunca é ocupado por
  // ninguém. Nenhum update colide com a posição atual de outro: elimina o P2002
  // que travava o reset e congelava o round inteiro em "encerrado".
  for (let i = 0; i < all.length; i++) {
    await prisma.planet.update({ where: { id: all[i].id }, data: { galaxy: 1000 + i, system: 1, slot: 1 } });
  }
  const bots = RUR_BOTS_PER_GALAXY;
  if (bots > 0) {
    // RUR com bots: os jogadores reais FICAM NO LIMBO (setor 1000+i, invisível no
    // mapa 1..30) — não ocupam galáxia nenhuma até LOGAR e escolher a raça do
    // round (quando allocateRurSlot dá a eles o slot 1 de uma galáxia). Assim o
    // universo não fica cheio de player inativo com 6 roids: só quem entra aparece.
    // (Nada a fazer aqui: o passo 1 acima já deixou todos em 1000+i.)
  } else {
    // 2º passo (padrão): coordenadas finais compactas (nenhuma colide — setor 1..30).
    const open = Math.min(GALAXIES, Math.max(2, Math.ceil(all.length / SLOTS_PER_SYSTEM)));
    for (let i = 0; i < all.length; i++) {
      const galId = (i % open) + 1;
      const slot = Math.floor(i / open) + 1;
      const { setor, paralelo } = galaxyDecompose(galId);
      await prisma.planet.update({ where: { id: all[i].id }, data: { galaxy: setor, system: paralelo, slot } });
    }
  }

  // RUR: semeia os bots que preenchem as galáxias (slots 2+), deixando vaga pro player.
  if (bots > 0) await seedBots();

  // Reinicia o relógio do round (tick #0) e arma o início do novo round.
  const start = roundStartAt ?? new Date();
  await prisma.gameState.upsert({
    where: { id: 1 },
    update: { tickNumber: 0, lastTickAt: start, roundStartAt: start },
    create: { id: 1, tickNumber: 0, lastTickAt: start, roundStartAt: start },
  });

  return reset.count;
}

// RUR: aloca a coordenada do jogador no momento em que ele LOGA e escolhe a raça.
// Dá o SLOT 1 de uma galáxia que ainda não tem outro player real (preferindo as
// que já têm bots, pra nascer perto de inimigos). Se todas as galáxias já têm um
// real no slot 1, cai no primeiro slot livre de qualquer galáxia (divide galáxia).
// Retorna null se o universo estiver realmente cheio (não deveria acontecer).
export async function allocateRurSlot(): Promise<{ galaxy: number; system: number; slot: number } | null> {
  // Planetas já posicionados no universo real (1..GALAXIES). Limbo (1000+) fica de fora.
  const placed = await prisma.planet.findMany({
    where: { galaxy: { gte: 1, lte: NUM_SETORES } },
    select: { galaxy: true, system: true, slot: true, isBot: true },
  });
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
    const { setor, paralelo } = galaxyDecompose(galId);
    for (let slot = 1; slot <= SLOTS_PER_SYSTEM; slot++) {
      if (!taken.has(`${setor}:${paralelo}:${slot}`)) return { galaxy: setor, system: paralelo, slot };
    }
  }
  return null; // universo cheio
}
