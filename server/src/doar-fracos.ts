// Doação de ajuda aos planetas mais fracos: +N de cada recurso (metalium, carbonum,
// plutonium) pra quem tem POUCOS pontos E POUCOS roids. Exclui nomes em EXCLUIR.
// Dry-run por padrão (lista quem receberia); grava com confirmar=sim.
//
// Rodar no droplet (dentro de ~/galactic-wars):
//   docker compose exec app node server/dist/doar-fracos.js
//   docker compose exec app node server/dist/doar-fracos.js maxpts=500000 maxroids=200
//   docker compose exec app node server/dist/doar-fracos.js confirmar=sim
import { prisma, withWrite } from "./db.js";
import { parseUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";

const DOACAO = 2_000_000; // 2M de CADA recurso

// Quem NÃO recebe (por nome do planeta ou username), em minúsculo. Tirados por terem
// MUITOS roids (fracos em pontos, mas fortes em roids) ou por pedido direto.
const EXCLUIR = [
  "black phillip", "qliphoth",      // Black Phillip (pedido)
  "lythorf", "bandits",             // Lythorf (722 roids)
  "reda", "valinor",                // Reda (714 roids)
];

function arg(name: string, def: number): number {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? Number(a.split("=")[1]) : def;
}
function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name + "=sim");
}

async function main() {
  const maxPts = arg("maxpts", 500_000);   // "poucos pontos" = abaixo disso
  const maxRoids = arg("maxroids", 200);    // "poucos roids" = abaixo disso
  const confirmar = hasFlag("confirmar");

  const planets = await prisma.planet.findMany({
    include: { user: { select: { username: true } } },
  });

  const alvos = planets.map((p) => {
    const roids = p.roidMetalium + p.roidCarbonum + p.roidPlutonium;
    const score = planetScore(p, parseUnits(p.units));
    return { p, nome: p.name, user: p.user.username, score, roids };
  }).filter((x) => {
    const excl = EXCLUIR.includes(x.nome.toLowerCase()) || EXCLUIR.includes(x.user.toLowerCase());
    return !excl && x.score < maxPts && x.roids < maxRoids;
  }).sort((a, b) => a.score - b.score);

  console.log(`\n=== DOAÇÃO +${DOACAO.toLocaleString()} de CADA recurso ===`);
  console.log(`Critério: pontos < ${maxPts.toLocaleString()} E roids < ${maxRoids}. Excluídos: ${EXCLUIR.join(", ")}`);
  console.log(`\nRecebem (${alvos.length}):`);
  for (const a of alvos) {
    console.log(`  "${a.nome}" (${a.user}) — ${a.score.toLocaleString()} pts · ${a.roids} roids  @ ${a.p.galaxy}:${a.p.system}:${a.p.slot}`);
  }

  if (!confirmar) {
    console.log(`\n(dry-run) Nada doado. Ajuste maxpts/maxroids se quiser, e rode com "confirmar=sim" pra aplicar.`);
    return;
  }

  await withWrite(async () => {
    for (const a of alvos) {
      await prisma.planet.update({ where: { id: a.p.id }, data: {
        metalium: { increment: DOACAO }, carbonum: { increment: DOACAO }, plutonium: { increment: DOACAO },
      } });
    }
  });
  console.log(`\n✅ Doado +${DOACAO.toLocaleString()} de cada recurso pra ${alvos.length} planeta(s).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
