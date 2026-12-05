import { prisma } from "../db.js";
import { STARTING, SLOTS_PER_SYSTEM, GALAXIES, RUR_PREFILL, RUR_START_RESOURCES, RUR_BOTS_PER_GALAXY } from "./constants.js";
import { galaxyDecompose } from "./geo.js";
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
    // RUR com bots: idealmente 1 jogador real por galáxia no SLOT 1; os slots
    // 2..(1+bots) ficam pros bots (seedBots preenche). Mas se houver MAIS reais
    // que galáxias, não dá pra manter 1 por galáxia — então geramos coordenadas
    // ÚNICAS (galaxia, slot) e atribuímos uma por real, sem nunca repetir a
    // tripla (galaxy,system,slot) — senão estoura a constraint única (P2002).
    // Preenche primeiro o slot 1 de todas as galáxias, depois slot 2, etc.
    for (let i = 0; i < all.length; i++) {
      const galId = (i % GALAXIES) + 1;
      const slot = Math.floor(i / GALAXIES) + 1; // 1,1,...,2,2,... conforme excede 30 reais
      const { setor, paralelo } = galaxyDecompose(galId);
      await prisma.planet.update({ where: { id: all[i].id }, data: { galaxy: setor, system: paralelo, slot } });
    }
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
