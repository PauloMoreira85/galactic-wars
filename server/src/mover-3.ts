// Movimento mínimo (3 planetas): Reda → 3:1 (com Lythorf/JJIM), Moita → 3:2,
// Tigrecri → 4:2. Cada um vai pro 1º slot LIVRE da galáxia destino. Corrige as frotas
// em trânsito de cada um. Dry-run por padrão; grava com confirmar=sim.
//
//   docker compose exec app node server/dist/mover-3.js
//   docker compose exec app node server/dist/mover-3.js confirmar=sim
import { prisma, withWrite } from "./db.js";
import { fixFleetsAfterMove } from "./game/relocation.js";

const SLOTS_MAX = 7;

// Quem move e pra qual GALÁXIA (setor:paralelo). Slot = 1º livre no destino.
// ORDEM importa: Reda sai de 3:2 primeiro, liberando espaço lá pra Moita.
const MOVIMENTOS: { nome: string; destino: [number, number] }[] = [
  { nome: "Reda", destino: [3, 1] },      // galáxia do Lythorf
  { nome: "Moita", destino: [3, 2] },     // Lado A
  { nome: "Tigrecri", destino: [4, 2] },  // Lado B
];

function hasFlag(name: string): boolean { return process.argv.slice(2).includes(name + "=sim"); }

async function findPlanet(nome: string) {
  let u = await prisma.user.findFirst({ where: { username: { equals: nome } }, select: { id: true } });
  if (!u) u = await prisma.user.findFirst({ where: { username: { contains: nome } }, select: { id: true } });
  let p = u ? await prisma.planet.findFirst({ where: { userId: u.id }, include: { user: { select: { username: true } } } }) : null;
  if (!p) p = await prisma.planet.findFirst({ where: { name: { contains: nome } }, include: { user: { select: { username: true } } } });
  return p;
}

async function freeSlot(g: number, s: number, extraTaken: Set<string>): Promise<number | null> {
  const taken = new Set((await prisma.planet.findMany({ where: { galaxy: g, system: s }, select: { slot: true } })).map((p) => p.slot));
  for (let slot = 1; slot <= SLOTS_MAX; slot++) {
    if (!taken.has(slot) && !extraTaken.has(`${g}:${s}:${slot}`)) return slot;
  }
  return null;
}

async function main() {
  const confirmar = hasFlag("confirmar");
  const plan: { nome: string; planetId: string; user: string; name: string; from: string; g: number; s: number; slot: number }[] = [];
  const ocupadosAgora = new Set<string>(); // slots que este script já reservou neste run

  for (const mv of MOVIMENTOS) {
    const p = await findPlanet(mv.nome);
    if (!p) { console.log(`❌ "${mv.nome}" não encontrado.`); return; }
    const [g, s] = mv.destino;
    // Libera o slot de origem se a origem for a mesma galáxia destino (não é o caso aqui),
    // e considera que planetas movidos ANTES já saíram da origem.
    const slot = await freeSlot(g, s, ocupadosAgora);
    if (slot == null) { console.log(`❌ Galáxia ${g}:${s} sem slot livre pra ${mv.nome}.`); return; }
    ocupadosAgora.add(`${g}:${s}:${slot}`);
    // Remove a coord de origem do "ocupado" não é necessário (origem != destino aqui).
    plan.push({ nome: mv.nome, planetId: p.id, user: p.user.username, name: p.name, from: `${p.galaxy}:${p.system}:${p.slot}`, g, s, slot });
  }

  console.log(`\n=== MOVER 3 ===`);
  for (const m of plan) console.log(`  ${m.nome} (${m.user}) — "${m.name}"  ${m.from} → ${m.g}:${m.s}:${m.slot}`);

  if (!confirmar) { console.log(`\n(dry-run) Nada gravado. Rode com "confirmar=sim" pra aplicar.`); return; }

  // Move na ordem (Reda primeiro libera 3:2). Como destino != origem de todos, sem colisão.
  await withWrite(async () => {
    for (const m of plan) await prisma.planet.update({ where: { id: m.planetId }, data: { galaxy: m.g, system: m.s, slot: m.slot } });
  });
  for (const m of plan) {
    const [fg, fs, fsl] = m.from.split(":").map(Number);
    await fixFleetsAfterMove(m.planetId, { galaxy: fg, system: fs, slot: fsl }, { galaxy: m.g, system: m.s, slot: m.slot });
  }
  console.log(`\n✅ Movidos ${plan.length} planetas (frotas ajustadas).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
