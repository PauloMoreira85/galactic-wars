// Doação de ajuda: +2M de cada recurso (metalium, carbonum, plutonium) pros planetas
// FRACOS da divisão que apareceram nos prints (galáxias B1=4:1 e B2=4:2), menos os
// excluídos (Black Phillip, Lythorf, Reda). Lista de nomes EXPLÍCITA, sem chute.
// Dry-run por padrão; grava com confirmar=sim.
//
// Rodar no droplet (dentro de ~/galactic-wars):
//   docker compose exec app node server/dist/doar-fracos.js
//   docker compose exec app node server/dist/doar-fracos.js confirmar=sim
import { prisma, withWrite } from "./db.js";
import { parseUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";

const DOACAO = 2_000_000; // 2M de CADA recurso

// Quem RECEBE — por COORDENADA (g:s:slot). Mais seguro que nome (evita conta errada).
const RECEBEM_COORDS = [
  "4:2:3",  // Morgan (Claude Planet)
  "4:2:5",  // Lion (Floresta)
  "4:2:6",  // Starlord (Alecrim)
  "4:1:3",  // Kiloph (Coruscant)
  "4:1:4",  // Endless (Andromeda)
  "4:1:5",  // Zima (SanoZima)
  "4:1:6",  // Enders (Outro Planeta)
  "4:1:7",  // Rafa Porto (Planeta Cooge)
  "3:1:6",  // JJIM (Zoeira)
  "3:2:4",  // Hunter (Kain)
  "3:2:6",  // hokage (teste)
  "4:2:2",  // Califa (Bagdá)
];

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name + "=sim");
}

async function main() {
  const confirmar = hasFlag("confirmar");

  const alvos: { p: any; user: string; nome: string }[] = [];
  const faltando: string[] = [];
  for (const coord of RECEBEM_COORDS) {
    const [g, s, slot] = coord.split(":").map(Number);
    const p = await prisma.planet.findUnique({
      where: { galaxy_system_slot: { galaxy: g, system: s, slot } },
      include: { user: { select: { username: true } } },
    });
    if (!p) { faltando.push(coord); continue; }
    alvos.push({ p, user: p.user.username, nome: p.name });
  }

  console.log(`\n=== DOAÇÃO +${DOACAO.toLocaleString()} de CADA recurso ===`);
  console.log(`Recebem (${alvos.length}):`);
  for (const a of alvos) {
    const score = planetScore(a.p, parseUnits(a.p.units));
    const roids = a.p.roidMetalium + a.p.roidCarbonum + a.p.roidPlutonium;
    console.log(`  ${a.p.galaxy}:${a.p.system}:${a.p.slot} — "${a.nome}" (${a.user}) · ${score.toLocaleString()} pts · ${roids} roids`);
  }
  if (faltando.length) console.log(`\n⚠ NÃO ENCONTRADOS: ${faltando.join(", ")} — ajuste a lista RECEBEM.`);

  if (!confirmar) {
    console.log(`\n(dry-run) Nada doado.${faltando.length ? " Resolva os não-encontrados antes." : ""} Rode com "confirmar=sim" pra aplicar.`);
    return;
  }
  if (faltando.length) { console.log(`\nAbortado: resolva os não-encontrados antes de aplicar.`); return; }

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
