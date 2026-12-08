import { prisma } from "./db.js";
import { parseTech } from "./game/fleet.js";
import { travelReductionTicks } from "./game/tech.js";
import { effectiveTec } from "./game/travel.js";

// Diagnóstico do deslocamento: mostra, por planeta, a tech de deslocamento
// pesquisada e o TEC efetivo por classe. Uso (no container):
//   node server/dist/diag-travel.js            # amostra geral
//   node server/dist/diag-travel.js 4:1:1      # um planeta por coordenada
const DESL = ["geradorSubvacuo", "reguladorPortais", "estabilizadorVortex", "reatorHiperespaco"];

async function main() {
  const arg = process.argv[2];
  let where: any = {};
  if (arg) {
    const m = arg.match(/^(\d+):(\d+):(\d+)$/);
    if (m) where = { galaxy: Number(m[1]), system: Number(m[2]), slot: Number(m[3]) };
  }
  const planets = await prisma.planet.findMany({
    where: { ...where, isBot: false },
    select: { name: true, galaxy: true, system: true, slot: true, tech: true, user: { select: { username: true } } },
    take: arg ? 5 : 20,
  });
  for (const p of planets) {
    const lv = parseTech(p.tech);
    const desl = DESL.filter((k) => (lv[k] ?? 0) >= 1);
    const red = travelReductionTicks(lv);
    const tecCa = effectiveTec("Ca", red), tecFr = effectiveTec("Fr", red), tecNa = effectiveTec("Na", red);
    console.log(
      `${p.galaxy}:${p.system}:${p.slot}  ${p.name} (${p.user.username})\n` +
      `   deslocamento pesquisado: ${desl.length ? desl.join(", ") : "NENHUM"}\n` +
      `   redução = -${red}  |  TEC efetivo: Ca ${tecCa} · Fr ${tecFr} · Na ${tecNa}\n`
    );
  }
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error("❌", e); await prisma.$disconnect(); process.exit(1); });
