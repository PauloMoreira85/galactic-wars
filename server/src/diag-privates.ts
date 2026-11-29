import { prisma } from "./db.js";
import { galaxyId, galaxyWhere } from "./game/geo.js";

// Diagnóstico: mostra todas as galáxias marcadas como privadas (GalaxyState) e,
// pra cada planeta sozinho numa galáxia, se ela é privada ou não. Ajuda a entender
// por que o regroup-loners estaria pegando (ou não) um planeta de galáxia privada.
//
// Uso: node server/dist/diag-privates.js

async function main() {
  const states = await prisma.galaxyState.findMany({ where: { isPrivate: true } });
  console.log(`=== GalaxyState com isPrivate=true (${states.length}) ===`);
  for (const s of states) {
    const w = galaxyWhere(s.galaxy);
    const dono = s.ownerPlanetId ? await prisma.planet.findUnique({ where: { id: s.ownerPlanetId }, select: { name: true, galaxy: true, system: true, slot: true, user: { select: { username: true } } } }) : null;
    console.log(`  galaxy(id)=${s.galaxy}  ->  setor:paralelo = ${w.galaxy}:${w.system}  nome="${s.name ?? "-"}"  dono=${dono?.user.username ?? "?"} em ${dono ? `${dono.galaxy}:${dono.system}:${dono.slot}` : "?"}`);
  }

  // Planetas sozinhos (galáxia pública 1-5 com 1 planeta) e se a galáxia é privada.
  const privateIds = new Set(states.map((s) => s.galaxy));
  const planets = await prisma.planet.findMany({ select: { id: true, galaxy: true, system: true, slot: true, user: { select: { username: true } } } });
  const count: Record<number, number> = {};
  for (const p of planets) { const id = galaxyId(p.galaxy, p.system); count[id] = (count[id] ?? 0) + 1; }
  console.log(`\n=== Planetas sozinhos na galáxia ===`);
  for (const p of planets) {
    const id = galaxyId(p.galaxy, p.system);
    if ((count[id] ?? 0) !== 1) continue;
    const priv = privateIds.has(id) ? "PRIVADA (seria ignorado)" : "pública (seria movido)";
    console.log(`  ${p.user.username}  em ${p.galaxy}:${p.system}:${p.slot}  (galaxyId=${id})  -> ${priv}`);
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
