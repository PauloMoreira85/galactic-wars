import type { Prisma } from "@prisma/client";
import { prisma, TX_OPTS } from "../db.js";
import { galaxyDecompose } from "./geo.js";
import { allianceTotals, fleetFields, onMap, scorePlanets, systemTotals, teamFields } from "./standings.js";

// O Museu registra somente jogadores. IDs internos não fazem parte dos pódios.
export async function roundResults(tx: Prisma.TransactionClient, userId?:string) {
  const planets = await tx.planet.findMany({
    where: { ...onMap, isBot: false },
    include: { user: { select: { username: true, race: true } } },
  });
  const fleets = await tx.fleet.findMany({select: fleetFields});
  const ranked = scorePlanets(planets, fleets);
  const states = await tx.galaxyState.findMany({ select: { galaxy: true, name: true } });
  const names = new Map(states.map(g => [g.galaxy, g.name]));
  const teams = await tx.alliance.findMany({ select: teamFields });
  const index = ranked.findIndex(r => r.planet.userId === userId);
  const mine = ranked[index];
  return {
    total: ranked.length,
    personal: mine ? { position: index + 1, planet: mine.planet.name, score: mine.score, roids: mine.roids } : null,
    top: ranked.slice(0,3).map(({planet: p, score, roids}, i) => ({
      position: i+1, commander: p.user.username, planet: p.name, coords: [p.galaxy,p.system,p.slot].join(":"),
      race: p.user.race, roids, score,
    })),
    alliances: allianceTotals(ranked, teams).slice(0,3).map(({name,tag,members,score}, i) =>
      ({ position: i+1, name, code: tag, members, score })),
    galaxies: systemTotals(ranked).slice(0,3).map(({galaxy,planets,score}, i) => {
      const { setor, paralelo } = galaxyDecompose(galaxy);
      const code = setor + ":" + paralelo;
      return { position: i+1, name: names.get(galaxy) || "Sistema " + code, code, members: planets, score };
    }),
  };
}

export async function snapshotHallOfFame() {
  await prisma.$transaction(recordPodium, TX_OPTS);
}

export async function recordPodium(tx: Prisma.TransactionClient) {
  const state=await tx.gameState.findUnique({where:{id:1}});
  if (!state?.tickNumber) return;
  const snapshotKey=state.lastTickAt.toISOString()+"/"+state.tickNumber;
  if (await tx.hallPodium.findUnique({where:{snapshotKey}})) return;

  const {top,alliances,galaxies}=await roundResults(tx);
  if (!top.length) return;
  const last=await tx.hallOfFame.aggregate({_max:{round:true}});
  const round=(last._max.round??0)+1;
  await tx.hallPodium.create({data:{round,snapshotKey,alliances,galaxies}});
  await tx.hallOfFame.createMany({data:top.map(r=>({round,...r}))});
}
