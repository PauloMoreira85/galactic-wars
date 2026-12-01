// Devolve ao Enders os 11 roids perdidos pelo bug de arredondamento no crédito de
// saque (corrigido no commit "atacante ganha EXATAMENTE os roids que o defensor perde").
// Distribui +11 PROPORCIONAL aos roids que ele já tem (maior-resto, sem perder nada).
//
// Rodar no droplet (dentro de ~/galactic-wars):
//   node server/dist/credit-roids-enders.js                 → só MOSTRA (dry-run)
//   node server/dist/credit-roids-enders.js confirmar=sim   → aplica o crédito
//
// Opcional, se houver mais de um "Enders": passe a coord pra desambiguar:
//   node server/dist/credit-roids-enders.js coord=4:4:2 confirmar=sim
import { prisma, withWrite } from "./db.js";

const ADD = 11;                    // roids a devolver
const NAME = "enders";             // busca por nome do comandante (case-insensitive)

function arg(name: string, def = ""): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : def;
}

async function main() {
  const coordWanted = arg("coord");           // ex.: "4:4:2" (opcional)
  const confirmar = arg("confirmar") === "sim";

  // Acha os planetas cujo COMANDANTE se chama "Enders".
  const users = await prisma.user.findMany({
    where: { username: { contains: NAME } },
    select: { id: true, username: true },
  });
  const matched = users.filter((u) => u.username.toLowerCase() === NAME || u.username.toLowerCase().includes(NAME));
  if (matched.length === 0) { console.log(`Nenhum comandante com "${NAME}" no nome.`); return; }

  const planets = await prisma.planet.findMany({
    where: { userId: { in: matched.map((u) => u.id) } },
    include: { user: { select: { username: true } } },
  });

  const fmtCoord = (p: any) => `${p.galaxy}:${p.system}:${p.slot}`;
  let candidates = planets;
  if (coordWanted) candidates = planets.filter((p) => fmtCoord(p) === coordWanted);

  console.log(`\nPlanetas do(s) "${NAME}" encontrados:`);
  for (const p of planets) {
    console.log(`  • ${p.user.username} — "${p.name}" (${fmtCoord(p)}) · roids M/C/P = ${p.roidMetalium}/${p.roidCarbonum}/${p.roidPlutonium} (total ${p.roidMetalium + p.roidCarbonum + p.roidPlutonium})`);
  }

  if (candidates.length === 0) { console.log(`\nNenhum bate com coord=${coordWanted}.`); return; }
  if (candidates.length > 1) {
    console.log(`\n⚠ ${candidates.length} planetas batem. Rode de novo com coord=<g:s:slot> pra escolher qual creditar.`);
    return;
  }

  const p = candidates[0];
  const cur = { metalium: p.roidMetalium, carbonum: p.roidCarbonum, plutonium: p.roidPlutonium };
  const tot = cur.metalium + cur.carbonum + cur.plutonium;

  // Distribui ADD proporcional ao que ele TEM (maior-resto). Se estiver com 0 roids,
  // joga tudo em metalium.
  const keys = ["metalium", "carbonum", "plutonium"] as const;
  const add: Record<string, number> = { metalium: 0, carbonum: 0, plutonium: 0 };
  if (tot > 0) {
    let assigned = 0;
    const parts = keys.map((k) => { const exact = ADD * (cur[k] / tot); const fl = Math.floor(exact); add[k] = fl; assigned += fl; return { k, frac: exact - fl }; });
    let left = ADD - assigned;
    parts.sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < parts.length && left > 0; i++) { add[parts[i].k]++; left--; }
  } else {
    add.metalium = ADD;
  }

  console.log(`\nAlvo: ${p.user.username} — "${p.name}" (${fmtCoord(p)})`);
  console.log(`  antes:  ${cur.metalium}/${cur.carbonum}/${cur.plutonium}  (total ${tot})`);
  console.log(`  +crédito: ${add.metalium}/${add.carbonum}/${add.plutonium}  (total ${ADD})`);
  console.log(`  depois: ${cur.metalium + add.metalium}/${cur.carbonum + add.carbonum}/${cur.plutonium + add.plutonium}  (total ${tot + ADD})`);

  if (!confirmar) { console.log(`\n(dry-run) Nada gravado. Rode com "confirmar=sim" pra aplicar.`); return; }

  await withWrite(() => prisma.planet.update({
    where: { id: p.id },
    data: {
      roidMetalium: { increment: add.metalium },
      roidCarbonum: { increment: add.carbonum },
      roidPlutonium: { increment: add.plutonium },
    },
  }));
  console.log(`\n✅ Creditado. ${p.user.username} agora tem ${tot + ADD} roids.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
