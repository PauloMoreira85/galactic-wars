import type { Fleet, Planet } from "@prisma/client";
import { galaxyId, NUM_PARALELOS } from "./geo.js";
import { MAP_SECTORS } from "./mapLayout.js";
import { totalRoids } from "./roids.js";
import { scoreBreakdown, type ScorablePlanet } from "./score.js";
import { addUnits, parseUnits, type UnitMap } from "./unitmap.js";

export const onMap = {
  galaxy: { gte: 1, lte: MAP_SECTORS },
  system: { gte: 1, lte: NUM_PARALELOS },
};
export const scoreFields = {
  id: true, galaxy: true, system: true, slot: true, isBot: true,
  units: true, fleetSlots: true, metalium: true, carbonum: true, plutonium: true,
  roidMetalium: true, roidCarbonum: true, roidPlutonium: true, agents: true, tech: true,
} as const;
export const fleetFields = { ownerPlanetId: true, units: true } as const;
type Participant = ScorablePlanet & Pick<Planet, "id" | "galaxy" | "system" | "slot" | "units" | "isBot">;

// Todas as frotas continuam pontuando para o dono, mesmo fora do sistema.
export function scorePlanets<T extends Participant>(planets: T[], fleets: Pick<Fleet, "ownerPlanetId" | "units">[]) {
  const byOwner = new Map<string, UnitMap>();
  for (const f of fleets) {
    byOwner.set(f.ownerPlanetId, addUnits(byOwner.get(f.ownerPlanetId) ?? {}, parseUnits(f.units)));
  }
  return planets.map(p => {
    const breakdown = scoreBreakdown(p, addUnits(parseUnits(p.units), byOwner.get(p.id) ?? {}));
    return { planet: p, roids: totalRoids(p), systemId: galaxyId(p.galaxy, p.system),
      score: breakdown.total, breakdown };
  }).sort((a,b) => b.score - a.score || a.systemId - b.systemId || a.planet.slot - b.planet.slot);
}

type Scored = ReturnType<typeof scorePlanets>[number];

export function systemTotals(rows: Scored[]) {
  const systems = new Map<number, { galaxy: number; score: number; roids: number; planets: number }>();
  for (const { systemId, score, roids } of rows) {
    const group = systems.get(systemId) ?? { galaxy: systemId, score: 0, roids: 0, planets: 0 };
    group.score += score;
    group.roids += roids;
    group.planets++;
    systems.set(systemId, group);
  }
  return [...systems.values()].sort((a,b) => b.score - a.score || a.galaxy - b.galaxy);
}

type Team = { id: string; name: string; tag: string; members: { planetId: string }[] };
export function allianceTotals(rows: Scored[], teams: Team[]) {
  const players = new Map(rows.map(r => [r.planet.id, r]));
  return teams.map(({ id, name, tag, members: roster }) => {
    let score = 0, members = 0;
    for (const m of roster) {
      const player = players.get(m.planetId);
      if (!player) continue;
      members++;
      score += player.score;
    }
    return { id, name, tag, score, members, avg: members ? Math.round(score / members) : 0 };
  }).filter(a => a.members > 0).sort((a,b) =>
    b.score - a.score || a.tag.localeCompare(b.tag, "pt-BR", { sensitivity: "base" }) ||
    a.tag.localeCompare(b.tag, "pt-BR") || a.id.localeCompare(b.id));
}

export const teamFields = { id: true, name: true, tag: true, members: { select: { planetId: true } } } as const;
