// Doação direta de recursos pra UM planeta (por coord). Soma ao estoque dele.
// Dry-run por padrão; grava com confirmar=sim.
//
//   docker compose exec app node server/dist/doar.js coord=4:1:3 valor=6000000
//   docker compose exec app node server/dist/doar.js coord=4:1:3 valor=6000000 confirmar=sim
//   (valor = de CADA recurso: metalium, carbonum, plutonium)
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
  const coord = arg("coord");
  const valor = Math.max(0, Math.floor(Number(arg("valor") || 0)));
  if (!coord || valor <= 0) { console.log("Uso: coord=4:1:3 valor=6000000 [confirmar=sim]"); return; }
  const [g, s, slot] = coord.split(":").map(Number);

  const p = await prisma.planet.findFirst({
    where: { galaxy: g, system: s, slot },
    include: { user: { select: { username: true } } },
  });
  if (!p) { console.log(`Nenhum planeta em ${coord}.`); return; }

  const score = planetScore(p, parseUnits(p.units));
  console.log(`\n=== DOAR +${valor.toLocaleString()} de CADA recurso ===`);
  console.log(`  ${coord} — "${p.name}" (${p.user.username}) · ${score.toLocaleString()} pts`);
  console.log(`  Estoque atual: ${p.metalium.toLocaleString()} M · ${p.carbonum.toLocaleString()} C · ${p.plutonium.toLocaleString()} P`);
  console.log(`  Depois:        ${(p.metalium + valor).toLocaleString()} M · ${(p.carbonum + valor).toLocaleString()} C · ${(p.plutonium + valor).toLocaleString()} P`);

  if (!has("confirmar")) { console.log(`\n(dry-run) Nada doado. Rode com "confirmar=sim" pra aplicar.`); return; }

  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  await withWrite(async () => {
    await prisma.planet.update({ where: { id: p.id }, data: {
      metalium: { increment: valor }, carbonum: { increment: valor }, plutonium: { increment: valor },
    } });
    await addNews(p.id, tick, `🎁 Você recebeu uma doação de recursos: ${valor.toLocaleString("pt-BR")} M · ${valor.toLocaleString("pt-BR")} C · ${valor.toLocaleString("pt-BR")} P.`);
  });
  console.log(`\n✅ Doado +${valor.toLocaleString()} de cada recurso pra "${p.name}" (${coord}). Notícia enviada.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
