// Doação: +4M de cada recurso (metalium, carbonum, plutonium) pro Moita e o Tigrecri
// (os 2 que entraram na divisão). Busca por USERNAME, funciona onde quer que estejam.
// Dry-run por padrão; grava com confirmar=sim.
//
//   docker compose exec app node server/dist/doar-fracos.js
//   docker compose exec app node server/dist/doar-fracos.js confirmar=sim
import { prisma, withWrite } from "./db.js";
import { parseUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";

const DOACAO = 4_000_000; // 4M (4kk) de CADA recurso

// Quem recebe — por USERNAME (comandante).
const RECEBEM = ["Moita", "Tigrecri"];

function hasFlag(name: string): boolean { return process.argv.slice(2).includes(name + "=sim"); }

async function findPlanet(nome: string) {
  let u = await prisma.user.findFirst({ where: { username: { equals: nome } }, select: { id: true, username: true } });
  if (!u) u = await prisma.user.findFirst({ where: { username: { contains: nome } }, select: { id: true, username: true } });
  if (!u) return null;
  const p = await prisma.planet.findFirst({ where: { userId: u.id } });
  if (!p) return null;
  return { p, user: u.username };
}

async function main() {
  const confirmar = hasFlag("confirmar");
  const alvos: { p: any; user: string; nome: string }[] = [];
  const faltando: string[] = [];
  for (const nome of RECEBEM) {
    const f = await findPlanet(nome);
    if (!f) { faltando.push(nome); continue; }
    alvos.push({ p: f.p, user: f.user, nome: f.p.name });
  }

  console.log(`\n=== DOAÇÃO +${DOACAO.toLocaleString()} de CADA recurso ===`);
  console.log(`Recebem (${alvos.length}):`);
  for (const a of alvos) {
    const score = planetScore(a.p, parseUnits(a.p.units));
    const roids = a.p.roidMetalium + a.p.roidCarbonum + a.p.roidPlutonium;
    console.log(`  ${a.p.galaxy}:${a.p.system}:${a.p.slot} — "${a.nome}" (${a.user}) · ${score.toLocaleString()} pts · ${roids} roids`);
  }
  if (faltando.length) console.log(`\n⚠ NÃO ENCONTRADOS: ${faltando.join(", ")}`);

  if (!confirmar) { console.log(`\n(dry-run) Nada doado.${faltando.length ? " Resolva os não-encontrados." : ""} Rode com "confirmar=sim" pra aplicar.`); return; }
  if (faltando.length) { console.log(`\nAbortado: resolva os não-encontrados antes.`); return; }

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
