import type { Prisma } from "@prisma/client";
import { prisma, TX_OPTS, withWrite } from "../db.js";
import { GALAXIES } from "./constants.js";
import { isClassic, PRIVATE_SLOTS } from "./classicSystems.js";
import { relocateInTransaction } from "./relocation.js";
import { galaxyDecompose, galaxyId, galaxyWhere, PUBLIC_GALAXIES } from "./geo.js";
import { MAP_SYSTEMS, reservedFor } from "./mapLayout.js";
import { onMap } from "./standings.js";

type DB = Prisma.TransactionClient;

// O relógio do servidor pode chegar às 22h antes de o motor gravar o tick 1.
async function creationLocked(db: DB) {
  if (!isClassic) return false;
  const state = await db.gameState.findUnique({where:{id:1},select:{tickNumber:true}});
  return !state || state.tickNumber < 1;
}

async function sortearGalaxiaVazia(tx: DB) {
  const states = await tx.galaxyState.findMany({select:{galaxy:true}});
  const taken = new Set(states.map(s=>s.galaxy));
  const planets = await tx.planet.findMany({where:onMap,select:{galaxy:true,system:true}});
  for (const p of planets) taken.add(galaxyId(p.galaxy,p.system));
  // As oito reservas privadas têm prioridade. As quatro de IA ficam protegidas
  // inclusive entre o deploy e a ativação manual.
  const novas = Array.from({length:MAP_SYSTEMS-PUBLIC_GALAXIES},(_,i)=>PUBLIC_GALAXIES+i+1)
    .filter(id=>reservedFor(id)==="private" && !taken.has(id));
  const livres = novas.length ? novas : Array.from({length:PUBLIC_GALAXIES},(_,i)=>i+1).filter(id=>!taken.has(id));
  return livres.length ? livres[Math.floor(Math.random()*livres.length)] : null;
}

// Reserva e mudança de endereço são atômicas, na mesma fila dos cadastros.
function createInRound<T>(action: (tx: DB) => Promise<T>) {
  return withWrite(() => prisma.$transaction(async tx => {
    if (await creationLocked(tx)) throw new Error("Você pode criar um sistema privado a partir do tick 1.");
    return action(tx);
  }, TX_OPTS));
}

export function createPrivateGalaxy(planetId: string, name: string) {
  return createInRound(async tx => {
    const already = await tx.galaxyState.findFirst({where:{ownerPlanetId:planetId}});
    if (already) throw new Error("Você já tem uma galáxia privada");
    const galaxy = await sortearGalaxiaVazia(tx);
    if (galaxy == null) throw new Error("Sem galáxia vazia no universo para criar uma privada agora");
    await tx.galaxyState.create({
      data: { galaxy, isPrivate: true, ownerPlanetId: planetId, name: name.trim().slice(0, 40) || "Galáxia Privada" },
    });
    await relocateInTransaction(tx, planetId, galaxy);
    return { galaxy };
  });
}

// Apenas o dono pode recriar uma privada antiga fora do mapa.
export function recreatePrivateGalaxy(planetId: string) {
  return createInRound(async tx => {
    const old = await tx.galaxyState.findFirst({ where: { ownerPlanetId: planetId, isPrivate: true } });
    if (!old) throw new Error("Você não tem uma galáxia privada para recriar");
    if (old.galaxy <= MAP_SYSTEMS) throw new Error("Sua galáxia privada já está na regra nova");

    const novoId = await sortearGalaxiaVazia(tx);
    if (novoId == null) throw new Error("Sem galáxia vazia no universo agora — tente de novo mais tarde");

    // Quem continua na galáxia antiga (todos menos o criador que vai sair).
    const w = galaxyWhere(old.galaxy);
    const restantes = await tx.planet.findMany({
      where: { galaxy: w.galaxy, system: w.system, id: { not: planetId } },
      select: { id: true },
    });

    // Passa a posse da galáxia antiga pro próximo membro; se ninguém ficar, dissolve.
    if (restantes.length > 0) {
      const novoDono = restantes[0].id;
      const data: Prisma.GalaxyStateUpdateInput = { ownerPlanetId: novoDono };
      if (old.cgPlanetId === planetId) data.cgPlanetId = null;
      if (old.mePlanetId === planetId) data.mePlanetId = null;
      if (old.mgPlanetId === planetId) data.mgPlanetId = null;
      if (old.mdPlanetId === planetId) data.mdPlanetId = null;
      await tx.galaxyState.update({ where: { galaxy: old.galaxy }, data });
    } else {
      await tx.galaxyInvite.deleteMany({ where: { galaxy: old.galaxy } });
      await tx.galaxyState.delete({ where: { galaxy: old.galaxy } });
    }

    // Cria a nova privada só pro criador (sorteada) e realoca ELE pra lá.
    await tx.galaxyState.create({
      data: { galaxy: novoId, isPrivate: true, ownerPlanetId: planetId, name: old.name ?? "Galáxia Privada" },
    });
    await relocateInTransaction(tx, planetId, novoId);
    return { galaxy: novoId };
  });
}

// Dono convida um jogador (por nome de líder) para a galáxia privada.
export function invitePrivate(ownerPlanetId: string, username: string) {
  return withWrite(() => prisma.$transaction(async tx => {
    const st = await tx.galaxyState.findFirst({ where: { ownerPlanetId, isPrivate: true } });
    if (!st) throw new Error("Você não tem um sistema privado.");
    // O LOWER do SQLite só cobre ASCII. Compare apenas o nome público no mapa.
    const key = (name:string) => name.trim().normalize("NFC").toLocaleLowerCase("pt-BR");
    const wanted = key(username);
    if (!wanted) throw new Error("Informe o nome do comandante.");
    const planets = await tx.planet.findMany({
      select:{id:true, galaxy:true, system:true, isBot:true, user:{select:{username:true}}},
    });
    const matches = planets.filter(p => key(p.user.username) === wanted);
    const p = matches.length === 1 ? matches[0] : matches.find(p => p.user.username === username.trim());
    if (!p && matches.length) throw new Error("Há nomes parecidos. Use a grafia exata do comandante.");
    if (!p) throw new Error("Jogador não encontrado");
    if (isClassic && p.isBot) throw new Error("Só jogadores podem entrar em sistemas privados.");
    if (galaxyId(p.galaxy, p.system) === st.galaxy) throw new Error("Esse jogador já está na sua galáxia");
    const data = { galaxy: st.galaxy, planetId: p.id };
    if (!await tx.galaxyInvite.findUnique({where:{galaxy_planetId:data}})) {
      await tx.galaxyInvite.create({data});
      const tick = (await tx.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
      await tx.news.create({ data: { planetId:p.id, tick, message: `🔒 Você foi convidado para o sistema privado "${st.name}". Responda pelo aviso no topo do jogo.` } });
    }
    return { ok: true };
  }, TX_OPTS));
}

export async function pendingPrivateInvites(planetId: string) {
  const invites = await prisma.galaxyInvite.findMany({where:{planetId},select:{galaxy:true}});
  if (!invites.length) return [];
  const systems = await prisma.galaxyState.findMany({
    where:{galaxy:{in:invites.map(i=>i.galaxy)},isPrivate:true},
    select:{galaxy:true,name:true}, orderBy:{galaxy:"asc"},
  });
  return systems.map(({galaxy,name}) => {
    const {setor,paralelo} = galaxyDecompose(galaxy);
    return {galaxy,name:name || "Sistema privado",coords:`${setor}:${paralelo}`};
  });
}

// Convidado entra na galáxia privada (realoca pra lá).
export async function joinPrivate(planetId: string, galaxy: number) {
  return withWrite(() => prisma.$transaction(async tx => {
    const where = { galaxy_planetId: { galaxy, planetId } };
    const inv = await tx.galaxyInvite.findUnique({ where });
    const system = await tx.galaxyState.findUnique({where:{galaxy}, select:{isPrivate:true}});
    if (!inv || !system?.isPrivate) throw new Error("Você não foi convidado para essa galáxia");
    const to = await relocateInTransaction(tx, planetId, galaxy);
    await tx.galaxyInvite.delete({where});
    return to;
  }, TX_OPTS));
}

// Convidado RECUSA o convite (remove sem entrar).
export async function declinePrivate(planetId: string, galaxy: number) {
  await prisma.galaxyInvite.deleteMany({ where: { planetId, galaxy } });
}

// Visão de galáxia privada para um planeta: a que ele possui + convites recebidos.
export async function privateView(planetId: string) {
  const owned = await prisma.galaxyState.findFirst({ where: { ownerPlanetId: planetId, isPrivate: true } });
  let bots = 0;
  let members: { name: string; commander: string; coords: string }[] = [];
  if (owned) {
    const ps = await prisma.planet.findMany({ where: galaxyWhere(owned.galaxy), include: { user: { select: { username: true } } } });
    if (isClassic) bots = ps.filter(p=>p.isBot).length;
    members = ps.filter(p=>!isClassic || !p.isBot).map((p) => ({ name: p.name, commander: p.user.username, coords: `${p.galaxy}:${p.system}:${p.slot}` }));
  }
  return {
    creationLocked: await creationLocked(prisma),
    capacity: isClassic ? PRIVATE_SLOTS - bots : undefined,
    legacyBots: bots,
    owned: owned ? { galaxy: owned.galaxy, name: owned.name, members } : null,
    canRecreate: !!owned && owned.galaxy > MAP_SYSTEMS,
    invites: await pendingPrivateInvites(planetId),
  };
}

export { GALAXIES };
