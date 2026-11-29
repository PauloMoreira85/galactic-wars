// Dump de BALANCEAMENTO: lista todos os planetas ativos com as métricas que
// importam pra calibrar o round. Read-only. Rodar no droplet:
//   node server/dist/dump-balance.js            → tabela por pontuação
//   node server/dist/dump-balance.js csv        → CSV (colar em planilha)
//   node server/dist/dump-balance.js horas=24   → só quem logou nas últimas 24h
import { prisma } from "./db.js";
import { parseUnits, totalUnits } from "./game/unitmap.js";
import { parseAgents } from "./game/agents.js";
import { planetScore, scoreOfUnits } from "./game/score.js";

function arg(name: string, def: string) {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=")[1] : def;
}
const asCsv = process.argv.slice(2).includes("csv");
const horas = Number(arg("horas", "0")); // 0 = todos

async function main() {
  const gs = await prisma.gameState.findUnique({ where: { id: 1 } });
  const nowTick = gs?.tickNumber ?? 0;
  const cutoff = horas > 0 ? new Date(Date.now() - horas * 3600_000) : null;

  const planets = await prisma.planet.findMany({
    include: { user: { select: { username: true, race: true, lastSeen: true, createdAt: true } } },
  });
  // Frotas de cada dono (naves em voo/garrison contam pra força e pontuação).
  const fleets = await prisma.fleet.findMany({ select: { ownerPlanetId: true, units: true } });
  const fleetUnitsBy: Record<string, Record<string, number>> = {};
  const fleetCountBy: Record<string, number> = {};
  for (const f of fleets) {
    const u = parseUnits(f.units);
    const acc = (fleetUnitsBy[f.ownerPlanetId] ??= {});
    for (const k in u) acc[k] = (acc[k] ?? 0) + u[k];
    if (totalUnits(u) > 0) fleetCountBy[f.ownerPlanetId] = (fleetCountBy[f.ownerPlanetId] ?? 0) + 1;
  }
  // Aliança por planeta.
  const members = await prisma.allianceMember.findMany({ include: { alliance: { select: { tag: true } } } });
  const allyBy: Record<string, string> = {};
  for (const m of members) allyBy[m.planetId] = m.alliance?.tag ?? "";

  const rows = planets
    .map((p) => {
      const base = parseUnits(p.units);
      const flt = fleetUnitsBy[p.id] ?? {};
      const all: Record<string, number> = { ...base };
      for (const k in flt) all[k] = (all[k] ?? 0) + flt[k];
      const ships = totalUnits(all);
      const score = planetScore(p, all);
      const roids = p.roidMetalium + p.roidCarbonum + p.roidPlutonium;
      const stock = p.metalium + p.carbonum + p.plutonium;
      const ag = parseAgents(p.agents);
      const agTot = Object.values(ag).reduce((a, b) => a + (b || 0), 0);
      const idleD = (Date.now() - new Date(p.user.lastSeen).getTime()) / 86400_000;
      const prot = nowTick < p.createdTick + 72 || nowTick < (p.shieldUntilTick ?? 0);
      return {
        user: p.user.username, planet: p.name, coord: `${p.galaxy}:${p.system}:${p.slot}`,
        race: p.user.race, ally: allyBy[p.id] ?? "", score,
        roids, rM: p.roidMetalium, rC: p.roidCarbonum, rP: p.roidPlutonium,
        stock, mil: scoreOfUnits(all), ships, fleets: fleetCountBy[p.id] ?? 0,
        agents: agTot, ae: ag["AE"] ?? 0, ce: ag["CE"] ?? 0,
        prot, idleD, created: p.user.createdAt,
      };
    })
    .filter((r) => !cutoff || new Date(planets.find((p) => p.name === r.planet)!.user.lastSeen) >= cutoff)
    .sort((a, b) => b.score - a.score);

  console.log(`# tick ${nowTick} | ${rows.length} planetas${horas ? ` (ativos ${horas}h)` : ""}`);
  if (asCsv) {
    console.log("rank,user,planet,coord,race,ally,score,roids,rM,rC,rP,stock,mil,ships,fleets,agents,AE,CE,prot,idleDias");
    rows.forEach((r, i) =>
      console.log(`${i + 1},${r.user},${r.planet},${r.coord},${r.race},${r.ally},${r.score},${r.roids},${r.rM},${r.rC},${r.rP},${r.stock},${r.mil},${r.ships},${r.fleets},${r.agents},${r.ae},${r.ce},${r.prot ? 1 : 0},${r.idleD.toFixed(1)}`),
    );
  } else {
    const pad = (s: any, n: number) => String(s).padEnd(n).slice(0, n);
    const padR = (s: any, n: number) => String(s).padStart(n);
    console.log(
      pad("#", 4) + pad("USER", 16) + pad("COORD", 9) + pad("RAÇA", 10) + pad("ALI", 7) +
      padR("PONTOS", 11) + padR("ROIDS", 7) + padR("ESTOQUE", 12) + padR("MILITAR", 11) + padR("NAVES", 8) + padR("FRT", 4) + padR("AG", 4) + "  P  IDLE",
    );
    rows.forEach((r, i) =>
      console.log(
        pad(i + 1, 4) + pad(r.user, 16) + pad(r.coord, 9) + pad(r.race, 10) + pad(r.ally, 7) +
        padR(r.score.toLocaleString("pt-BR"), 11) + padR(r.roids, 7) + padR(r.stock.toLocaleString("pt-BR"), 12) +
        padR(r.mil.toLocaleString("pt-BR"), 11) + padR(r.ships, 8) + padR(r.fleets, 4) + padR(r.agents, 4) +
        "  " + (r.prot ? "🛡" : " ") + " " + padR(r.idleD < 100 ? r.idleD.toFixed(1) + "d" : "—", 6),
      ),
    );
    // Resumo por raça.
    const byRace: Record<string, { n: number; score: number; roids: number }> = {};
    for (const r of rows) {
      const b = (byRace[r.race] ??= { n: 0, score: 0, roids: 0 });
      b.n++; b.score += r.score; b.roids += r.roids;
    }
    console.log("\n# por raça:");
    for (const [race, b] of Object.entries(byRace).sort((a, c) => c[1].score - a[1].score))
      console.log(`  ${race.padEnd(10)} ${String(b.n).padStart(3)} jogadores | pontos totais ${b.score.toLocaleString("pt-BR").padStart(12)} | média ${Math.round(b.score / b.n).toLocaleString("pt-BR").padStart(10)} | roids ${b.roids}`);
  }
  await prisma.$disconnect();
}
main();
