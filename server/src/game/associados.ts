import type { GameState, Prisma } from "@prisma/client";
import { prisma, withWrite } from "../db.js";
import { BETA2_START } from "./beta2.js";
import { onMap } from "./standings.js";
import { PLANET_SKINS, isSkinKey, DEFAULT_SKIN } from "./skins.js";
import { NEWBIE_PROTECTION_TICKS, RUR_BOTS_PER_GALAXY, RUR_PREFILL } from "./constants.js";
import { config } from "../config.js";
import { accountLogin, identifierInUse, reservedName } from "../identity.js";

export const MAX_NAME_CHANGES = 3;
export const SHIELD_TICKS = NEWBIE_PROTECTION_TICKS; // escudo manual dura 72 ticks (igual à proteção de novato)

// Escudo manual de uso único por planeta a cada round.
export async function activateShield(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { planet: true } });
  if (!user?.planet) throw new Error("Planeta nao encontrado");
  const p = user.planet;
  if (p.shieldUsed) throw new Error("Você já usou o escudo neste round.");
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  // Se ainda está sob proteção de novato, o escudo só começa quando ela acabar
  // (não desperdiça ticks por cima da proteção que já existe).
  const novatoUntil = p.createdTick + NEWBIE_PROTECTION_TICKS;
  const start = Math.max(tick, novatoUntil);
  const until = start + SHIELD_TICKS;
  await prisma.planet.update({ where: { id: p.id }, data: { shieldUntilTick: until, shieldUsed: true } });
  return { shieldUntilTick: until, start, ticksLeft: until - tick };
}

// Desativa o ESCUDO manual ANTES da hora — pra poder atacar/interagir sem esperar
// os 72 ticks. ATENÇÃO: o escudo é de uso único; desligar NÃO devolve o recurso
// (shieldUsed continua true). Só zera a proteção ativa.
export async function deactivateShield(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { planet: true } });
  if (!user?.planet) throw new Error("Planeta nao encontrado");
  const p = user.planet;
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  if (tick >= (p.shieldUntilTick ?? 0)) throw new Error("Seu escudo não está ativo.");
  // Proteção de NOVATO não é desligável aqui (é automática dos primeiros ticks).
  const novatoUntil = p.createdTick + NEWBIE_PROTECTION_TICKS;
  if (tick < novatoUntil) throw new Error("Você ainda está sob proteção de novato (automática) — ela não pode ser desligada.");
  await prisma.planet.update({ where: { id: p.id }, data: { shieldUntilTick: tick } });
  return { ok: true };
}

// Um crédito por conta e início de round oficial. A adesão pode sobreviver ao
// reset, mas só quem entrar no novo round com planeta no mapa recebe o crédito.
// Chamado dentro da fila de escrita, nunca pelo reset ou pelo motor de ticks.
export async function recordMemberRound(tx: Prisma.TransactionClient, userId: string, state: GameState | null) {
  const start = state?.roundStartAt;
  if (RUR_PREFILL || RUR_BOTS_PER_GALAXY > 0 || !state || !start ||
      start.getTime() < BETA2_START || start.getTime() > Date.now() ||
      state.tickNumber < 1 || state.tickNumber >= config.roundTicks) return;
  const eligible = await tx.user.findFirst({
    where: {
      id: userId, associado: true, raceRound: start,
      planet: { is: { ...onMap, isBot: false, pendingDeleteTick: 0 } },
      memberRounds: { none: { roundStartAt: start } },
    },
    select: { id: true },
  });
  if (eligible) await tx.memberRound.create({ data: { userId, roundStartAt: start } });
}

// No início do jogo, qualquer um pode virar Associado (grátis).
export async function becomeAssociado(userId: string) {
  return withWrite(() => prisma.$transaction(async tx => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { associado: true } });
    if (!user) throw new Error("Usuario nao encontrado");
    if (!user.associado) await tx.user.update({ where: { id: userId }, data: { associado: true } });
    await recordMemberRound(tx, userId, await tx.gameState.findUnique({ where: { id: 1 } }));
    return { associado: true };
  }));
}

// Associado pode trocar o nome de comandante até 3 vezes.
export async function changeName(userId: string, newName: string) {
  const name = newName.trim();
  if (name.length < 1 || name.length > 30) throw new Error("Nome deve ter de 1 a 30 caracteres");
  return withWrite(async () => {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("Usuario nao encontrado");
    if (!user.associado) throw new Error("Apenas Associados podem trocar de nome");
    if (user.nameChanges >= MAX_NAME_CHANGES) throw new Error(`Você já usou suas ${MAX_NAME_CHANGES} trocas de nome`);
    if (name === user.username) throw new Error("Esse já é o seu nome");
    const main = !RUR_PREFILL && !RUR_BOTS_PER_GALAXY;
    if (main && reservedName(name, user)) throw new Error("Nome de comandante reservado.");
    if (await identifierInUse(name, userId)) throw new Error("Esse nome já está em uso");
    const {nameChanges} = await prisma.user.update({ where: { id: userId }, data: {
      loginName: main ? accountLogin(user) : undefined, username: name, nameChanges: { increment: 1 },
    }});
    return { username: name, nameChanges, remaining: MAX_NAME_CHANGES - nameChanges };
  });
}

// Associado pode trocar o nome do PLANETA. Compartilha o MESMO pool de 3 trocas do
// nome de comandante (cada troca — de comandante OU de planeta — consome 1).
export async function changePlanetName(userId: string, newName: string) {
  const name = newName.trim();
  if (name.length < 1 || name.length > 30) throw new Error("Nome deve ter de 1 a 30 caracteres");
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { planet: true } });
  if (!user) throw new Error("Usuario nao encontrado");
  if (!user.associado) throw new Error("Apenas Associados podem trocar de nome");
  if (!user.planet) throw new Error("Planeta nao encontrado");
  if (user.nameChanges >= MAX_NAME_CHANGES) throw new Error(`Você já usou suas ${MAX_NAME_CHANGES} trocas de nome`);
  if (name === user.planet.name) throw new Error("Esse já é o nome do seu planeta");
  await prisma.planet.update({ where: { id: user.planet.id }, data: { name } });
  await prisma.user.update({ where: { id: userId }, data: { nameChanges: { increment: 1 } } });
  return { planetName: name, nameChanges: user.nameChanges + 1, remaining: MAX_NAME_CHANGES - (user.nameChanges + 1) };
}

// Trocar a aparência (skin) do planeta — recurso de ASSOCIADO. Cosmético e neutro
// quanto à raça (não revela a raça no mapa); sem limite de trocas. Quem não é
// associado fica com a skin padrão ("terra").
export async function changeSkin(userId: string, skin: string) {
  if (!isSkinKey(skin)) throw new Error("Skin inválida");
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { planet: true } });
  if (!user) throw new Error("Usuario nao encontrado");
  if (!user.associado) throw new Error("Apenas Associados podem escolher a aparência do planeta");
  if (!user.planet) throw new Error("Planeta nao encontrado");
  await prisma.planet.update({ where: { id: user.planet.id }, data: { skin } });
  return { skin };
}

export async function associadoView(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: {
    planet: true, _count: { select: { memberRounds: true } },
  } });
  if (!user) throw new Error("Usuario nao encontrado");
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  const p = user.planet;
  const startsIn = p && tick < p.shieldUntilTick ? Math.max(0, p.createdTick + NEWBIE_PROTECTION_TICKS - tick) : 0;
  const shieldActive = !!p && startsIn === 0 && tick < p.shieldUntilTick;
  return {
    associado: user.associado,
    memberRounds: user._count.memberRounds,
    username: user.username,
    planetName: p?.name ?? "",
    nameChanges: user.nameChanges,
    nameChangesLeft: user.associado ? Math.max(0, MAX_NAME_CHANGES - user.nameChanges) : 0,
    maxNameChanges: MAX_NAME_CHANGES,
    // Skins: catálogo pra escolher + a atual do planeta. Só associado pode trocar.
    skins: PLANET_SKINS,
    skin: p && isSkinKey(p.skin) ? p.skin : DEFAULT_SKIN,
    // Escudo manual (72 ticks, 1 uso): usado?, ativo agora?, ticks restantes.
    shield: {
      ticks: SHIELD_TICKS,
      used: !!p?.shieldUsed,
      active: shieldActive, startsIn,
      ticksLeft: shieldActive ? (p!.shieldUntilTick - tick) : 0,
    },
  };
}
