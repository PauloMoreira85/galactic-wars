import { prisma } from "./db.js";

// Diagnóstico de relatórios de combate duplicados. Uso (no container):
//   node server/dist/diag-reports.js 4:1:1          # reports recentes de um planeta
//   node server/dist/diag-reports.js 4:1:1 1360     # só de um tick
async function main() {
  const coord = process.argv[2];
  const tickArg = process.argv[3] ? Number(process.argv[3]) : null;
  if (!coord) { console.log("uso: diag-reports <coord> [tick]"); return; }
  const m = coord.match(/^(\d+):(\d+):(\d+)$/);
  if (!m) { console.log("coord invalida"); return; }
  const p = await prisma.planet.findUnique({
    where: { galaxy_system_slot: { galaxy: Number(m[1]), system: Number(m[2]), slot: Number(m[3]) } },
    select: { id: true, name: true },
  });
  if (!p) { console.log("planeta nao encontrado"); return; }
  const reports = await prisma.battleReport.findMany({
    where: {
      OR: [{ attackerPlanetId: p.id }, { defenderPlanetId: p.id }],
      ...(tickArg != null ? { tick: tickArg } : {}),
    },
    orderBy: { tick: "desc" },
    take: 40,
    select: {
      id: true, tick: true, winner: true,
      attackerPlanetId: true, defenderPlanetId: true,
      attackerName: true, defenderName: true,
      attackerCoords: true, defenderCoords: true,
      capturedMetalium: true, capturedCarbonum: true, capturedPlutonium: true,
    },
  });
  console.log(`Planeta ${coord} ${p.name} (id=${p.id}) — ${reports.length} report(s):\n`);
  // Agrupa por (tick, atacante, defensor, winner) pra ver duplicatas.
  const seen = new Map<string, number>();
  for (const r of reports) {
    const role = r.defenderPlanetId === p.id ? "defesa" : "ataque";
    const key = `${r.tick}|${r.attackerPlanetId}->${r.defenderPlanetId}|${r.winner}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    console.log(
      `#${r.tick} [${role}/${r.winner}] ${r.attackerName}(${r.attackerCoords}) -> ${r.defenderName}(${r.defenderCoords})` +
      ` cap=${r.capturedMetalium}/${r.capturedCarbonum}/${r.capturedPlutonium}  reportId=${r.id}` +
      `  atkPid=${r.attackerPlanetId} defPid=${r.defenderPlanetId}`
    );
  }
  console.log("\n=== chaves repetidas (tick|atk->def|winner) ===");
  let anyDup = false;
  for (const [k, n] of seen) if (n > 1) { console.log(`   ${n}x  ${k}`); anyDup = true; }
  if (!anyDup) console.log("   nenhuma duplicata exata por (tick, atacante, defensor, winner).");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error("❌", e); await prisma.$disconnect(); process.exit(1); });
