// Confere se algum planeta da DIVISÃO (balanceamento) é conta de teste do FC.
// As contas IA do FC ficam nas galáxias: 6:2, 7:2, 8:2, 9:2, 10:1, 10:2.
// Read-only. Rodar no droplet:
//   node server/dist/check-contas-fc.js            → lista tudo, destaca as do FC
//   node server/dist/check-contas-fc.js horas=48   → só quem logou nas últimas 48h
import { prisma } from "./db.js";
import { parseUnits, totalUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";

// Galáxias (setor:paralelo) onde o FC mantém as 30 contas de teste.
const FC_GALAXIES = new Set(["6:2", "7:2", "8:2", "9:2", "10:1", "10:2"]);

function arg(name: string, def: string) {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=")[1] : def;
}
const horas = Number(arg("horas", "0")); // 0 = todos

async function main() {
  const cutoff = horas > 0 ? new Date(Date.now() - horas * 3600_000) : null;
  const planets = await prisma.planet.findMany({
    include: { user: { select: { username: true, race: true, lastSeen: true, fullName: true, whatsapp: true } } },
  });
  const fleets = await prisma.fleet.findMany({ select: { ownerPlanetId: true, units: true } });
  const fleetUnitsBy: Record<string, Record<string, number>> = {};
  for (const f of fleets) {
    const u = parseUnits(f.units);
    const acc = (fleetUnitsBy[f.ownerPlanetId] ??= {});
    for (const k in u) acc[k] = (acc[k] ?? 0) + u[k];
  }

  const rows = planets.map((p) => {
    const all: Record<string, number> = { ...parseUnits(p.units) };
    const flt = fleetUnitsBy[p.id] ?? {};
    for (const k in flt) all[k] = (all[k] ?? 0) + flt[k];
    const coord = `${p.galaxy}:${p.system}:${p.slot}`;
    const gal = `${p.galaxy}:${p.system}`;
    return {
      coord, gal,
      planet: p.name,
      user: p.user.username,
      score: planetScore(p, all),
      ships: totalUnits(all),
      lastSeen: p.user.lastSeen,
      isFC: FC_GALAXIES.has(gal),
    };
  }).filter((r) => !cutoff || r.lastSeen >= cutoff);

  rows.sort((a, b) => b.score - a.score);

  const fc = rows.filter((r) => r.isFC).sort((a, b) => a.coord.localeCompare(b.coord, undefined, { numeric: true }));
  const resto = rows.filter((r) => !r.isFC);

  const pad = (s: any, n: number) => String(s).padEnd(n).slice(0, n);
  console.log("\n================ CONTAS IA DO FC (galáxias 6:2 7:2 8:2 9:2 10:1 10:2) ================");
  console.log(pad("COORD", 9) + pad("PLANETA", 20) + pad("LÍDER", 20) + pad("PONTOS", 12) + "NAVES");
  for (const r of fc) {
    console.log(pad(r.coord, 9) + pad(r.planet, 20) + pad(r.user, 20) + pad(r.score.toLocaleString("pt-BR"), 12) + r.ships.toLocaleString("pt-BR"));
  }
  console.log(`\nTotal nessas galáxias: ${fc.length} planeta(s).`);

  console.log("\n================ DEMAIS JOGADORES (fora das galáxias do FC) ================");
  console.log(pad("COORD", 9) + pad("PLANETA", 20) + pad("LÍDER", 20) + pad("PONTOS", 12) + "NAVES");
  for (const r of resto.sort((a, b) => b.score - a.score)) {
    console.log(pad(r.coord, 9) + pad(r.planet, 20) + pad(r.user, 20) + pad(r.score.toLocaleString("pt-BR"), 12) + r.ships.toLocaleString("pt-BR"));
  }
  console.log(`\nTotal fora das galáxias do FC: ${resto.length} planeta(s).`);
  console.log(`\nREGRA: tudo que está nas galáxias do FC NÃO entra na divisão (são contas de teste).`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
