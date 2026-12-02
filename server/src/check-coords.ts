// Checagem (read-only) de quem ocupa um range de coords: nome, dono, pontos, roids,
// último login e se é MULTI (compartilha IP com outra conta). Pra ver se são ativos
// ou contas de teste/IA.
//
// Rodar no droplet (dentro de ~/galactic-wars):
//   docker compose exec app node server/dist/check-coords.js coords=1:2:1,1:2:2,1:2:3,1:2:4,1:2:5
//   docker compose exec app node server/dist/check-coords.js galaxy=1:2     (todos os slots de 1:2)
import { prisma } from "./db.js";
import { parseUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";
import { linkedUserIds } from "./game/ipguard.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

async function main() {
  const coordsArg = arg("coords");
  const galArg = arg("galaxy"); // "g:s" → lista todos os slots dessa galáxia
  let planets;
  if (galArg) {
    const [g, s] = galArg.split(":").map(Number);
    planets = await prisma.planet.findMany({ where: { galaxy: g, system: s }, include: { user: { select: { id: true, username: true, lastSeen: true } } } });
  } else if (coordsArg) {
    const coords = coordsArg.split(",").map((c) => c.split(":").map(Number));
    planets = await prisma.planet.findMany({
      where: { OR: coords.map(([g, s, slot]) => ({ galaxy: g, system: s, slot })) },
      include: { user: { select: { id: true, username: true, lastSeen: true } } },
    });
  } else {
    console.log("Uso: coords=1:2:1,1:2:2,... OU galaxy=1:2");
    return;
  }

  console.log(`\n=== CHECAGEM (${planets.length} planeta(s)) ===`);
  const now = Date.now();
  // Com 1 planeta só, mostra DE QUEM ele é multi (nomes + coords das contas ligadas).
  const detalhar = planets.length === 1;
  for (const p of planets.sort((a, b) => a.slot - b.slot)) {
    const score = planetScore(p, parseUnits(p.units));
    const roids = p.roidMetalium + p.roidCarbonum + p.roidPlutonium;
    const diasLogin = Math.floor((now - new Date(p.user.lastSeen).getTime()) / (24 * 60 * 60 * 1000));
    const linked = await linkedUserIds(p.user.id);
    const multi = linked.length > 0 ? ` · ⚠MULTI(${linked.length})` : " · IP único (não é multi)";
    console.log(`  ${p.galaxy}:${p.system}:${p.slot} — "${p.name}" (${p.user.username}) · ${score.toLocaleString()} pts · ${roids} roids · login há ${diasLogin}d${multi}`);
    if (detalhar && linked.length > 0) {
      // Busca os planetas das contas ligadas pra mostrar quem são.
      const outros = await prisma.planet.findMany({ where: { userId: { in: linked } }, include: { user: { select: { username: true } } } });
      console.log(`     Compartilha IP com:`);
      for (const o of outros) console.log(`       • "${o.name}" (${o.user.username}) @ ${o.galaxy}:${o.system}:${o.slot}`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
