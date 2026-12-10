// Doação de recursos pra VÁRIOS planetas de uma galáxia (por setor:paralelo + slots).
// Soma `valor` de CADA recurso (metalium, carbonum, plutonium) ao estoque de cada um.
// Dry-run por padrão; grava só com confirmar=sim.
//
//   docker compose exec app node server/dist/doar-galaxia.js gal=4:2 slots=3,5,6,7 valor=6000000
//   docker compose exec app node server/dist/doar-galaxia.js gal=4:2 slots=3,5,6,7 valor=6000000 confirmar=sim
//
//   gal   = setor:paralelo (ex.: 4:2)
//   slots = lista separada por vírgula (ex.: 3,5,6,7)
//   valor = quantidade de CADA recurso somada ao estoque de cada planeta
import { prisma, withWrite } from "./db.js";
import { parseUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";
import { addNews } from "./game/news.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}
function has(name: string): boolean { return process.argv.slice(2).includes(name + "=sim"); }

async function main() {
  const gal = arg("gal");                    // "4:2" (setor:paralelo)
  const slotsRaw = arg("slots");             // "3,5,6,7"
  const valorNum = Number(arg("valor"));
  const valor = Math.max(0, Math.floor(valorNum));
  // NaN <= 0 é FALSE, então sem este Number.isFinite o script passava com valor=NaN
  // e o Prisma estourava "increment: NaN". Rejeita antes.
  if (!gal || !slotsRaw || !Number.isFinite(valorNum) || valor <= 0) {
    console.log("Uso: gal=4:2 slots=3,5,6,7 valor=6000000 [confirmar=sim]");
    console.log("(valor precisa ser um número inteiro > 0)");
    return;
  }
  const [g, s] = gal.split(":").map(Number);
  const slots = slotsRaw.split(",").map((x) => parseInt(x.trim(), 10)).filter((n) => Number.isFinite(n));
  if (!Number.isFinite(g) || !Number.isFinite(s) || slots.length === 0) {
    console.log("gal deve ser setor:paralelo (ex.: 4:2) e slots uma lista (ex.: 3,5,6,7).");
    return;
  }

  console.log(`\n=== DOAR +${valor.toLocaleString()} de CADA recurso ===`);
  const alvos: { id: string; coord: string; name: string; user: string; m: number; c: number; p: number }[] = [];
  const faltando: string[] = [];
  for (const slot of slots) {
    const coord = `${g}:${s}:${slot}`;
    const p = await prisma.planet.findFirst({
      where: { galaxy: g, system: s, slot },
      include: { user: { select: { username: true } } },
    });
    if (!p) { faltando.push(coord); continue; }
    const score = planetScore(p, parseUnits(p.units));
    console.log(`  ${coord} — "${p.name}" (${p.user.username}) · ${score.toLocaleString()} pts`);
    console.log(`     agora:  ${p.metalium.toLocaleString()} M · ${p.carbonum.toLocaleString()} C · ${p.plutonium.toLocaleString()} P`);
    console.log(`     depois: ${(p.metalium + valor).toLocaleString()} M · ${(p.carbonum + valor).toLocaleString()} C · ${(p.plutonium + valor).toLocaleString()} P`);
    alvos.push({ id: p.id, coord, name: p.name, user: p.user.username, m: p.metalium, c: p.carbonum, p: p.plutonium });
  }

  if (faltando.length) console.log(`\n⚠ SEM PLANETA: ${faltando.join(", ")}`);
  console.log(`\nRecebem: ${alvos.length} planeta(s).`);

  if (!has("confirmar")) {
    console.log(`\n(dry-run) Nada doado. Rode com "confirmar=sim" pra aplicar.`);
    return;
  }

  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  await withWrite(async () => {
    for (const a of alvos) {
      await prisma.planet.update({ where: { id: a.id }, data: {
        metalium: { increment: valor }, carbonum: { increment: valor }, plutonium: { increment: valor },
      } });
      await addNews(a.id, tick, `🎁 Você recebeu uma doação de recursos: ${valor.toLocaleString("pt-BR")} M · ${valor.toLocaleString("pt-BR")} C · ${valor.toLocaleString("pt-BR")} P.`);
    }
  });
  console.log(`\n✅ Doado +${valor.toLocaleString()} de cada recurso pra ${alvos.length} planeta(s). Notícias enviadas.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
