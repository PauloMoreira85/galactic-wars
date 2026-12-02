// Move UM planeta (por coord de origem) pra uma GALÁXIA destino (setor:paralelo),
// no primeiro slot livre. Corrige as frotas em trânsito (dele e as que o miram).
// Dry-run por padrão; grava com confirmar=sim.
//
//   docker compose exec app node server/dist/mover-planeta.js de=3:3:5 para=4:1
//   docker compose exec app node server/dist/mover-planeta.js de=3:3:5 para=4:1 confirmar=sim
import { prisma } from "./db.js";
import { galaxyId, galaxyWhere } from "./game/geo.js";
import { fixFleetsAfterMove } from "./game/relocation.js";
import { parseUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";

const SLOTS = Number(process.env.SLOTS_PER_SYSTEM ?? 7);

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}
function has(name: string): boolean { return process.argv.slice(2).includes(name + "=sim"); }

async function main() {
  const de = arg("de");    // "g:s:slot"
  const para = arg("para"); // "setor:paralelo"
  if (!de || !para) { console.log("Uso: de=3:3:5 para=4:1 [confirmar=sim]"); return; }
  const [og, os, oslot] = de.split(":").map(Number);
  const [dSetor, dParalelo] = para.split(":").map(Number);
  const destGalId = galaxyId(dSetor, dParalelo);

  const planet = await prisma.planet.findFirst({
    where: { galaxy: og, system: os, slot: oslot },
    include: { user: { select: { username: true, lastSeen: true } } },
  });
  if (!planet) { console.log(`Nenhum planeta em ${de}.`); return; }

  const curGalId = galaxyId(planet.galaxy, planet.system);
  if (curGalId === destGalId) { console.log(`"${planet.name}" já está na galáxia ${para}.`); return; }

  // Slot livre no destino.
  const where = galaxyWhere(destGalId);
  const taken = new Set((await prisma.planet.findMany({ where, select: { slot: true } })).map((p) => p.slot));
  let free: number | null = null;
  for (let sl = 1; sl <= SLOTS; sl++) if (!taken.has(sl)) { free = sl; break; }

  const score = planetScore(planet, parseUnits(planet.units));
  const roids = planet.roidMetalium + planet.roidCarbonum + planet.roidPlutonium;
  const dias = Math.floor((Date.now() - new Date(planet.user.lastSeen).getTime()) / (24 * 60 * 60 * 1000));
  console.log(`\n=== MOVER "${planet.name}" (${planet.user.username}) ===`);
  console.log(`  De:   ${planet.galaxy}:${planet.system}:${planet.slot}`);
  console.log(`  Para: ${dSetor}:${dParalelo}:${free ?? "—"}`);
  console.log(`  ${score.toLocaleString()} pts · ${roids} roids · login há ${dias}d`);
  if (free == null) { console.log(`\n⚠ Galáxia ${para} está CHEIA (${taken.size}/${SLOTS}). Abortado.`); return; }

  if (!has("confirmar")) { console.log(`\n(dry-run) Nada movido. Rode com "confirmar=sim" pra aplicar.`); return; }

  const setor = where.galaxy;
  // Limpa cargos/votos do planeta na galáxia antiga (igual relocate).
  const st = await prisma.galaxyState.findUnique({ where: { galaxy: curGalId } });
  if (st) {
    const data: any = {};
    if (st.cgPlanetId === planet.id) data.cgPlanetId = null;
    if (st.mePlanetId === planet.id) data.mePlanetId = null;
    if (st.mgPlanetId === planet.id) data.mgPlanetId = null;
    if (st.mdPlanetId === planet.id) data.mdPlanetId = null;
    if (Object.keys(data).length) await prisma.galaxyState.update({ where: { galaxy: curGalId }, data });
  }
  await prisma.galaxyVote.deleteMany({ where: { OR: [{ voterPlanetId: planet.id }, { candidatePlanetId: planet.id }] } });
  await prisma.galaxyBanVote.deleteMany({ where: { OR: [{ voterPlanetId: planet.id }, { targetPlanetId: planet.id }] } });

  await prisma.planet.update({ where: { id: planet.id }, data: { galaxy: setor, system: where.system, slot: free } });
  await fixFleetsAfterMove(
    planet.id,
    { galaxy: planet.galaxy, system: planet.system, slot: planet.slot },
    { galaxy: setor, system: where.system, slot: free },
  );
  console.log(`\n✅ "${planet.name}" movido para ${setor}:${where.system}:${free}. Frotas em trânsito ajustadas.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
