// Reparo retroativo do bug "tráfego preso": pra um jogador que JÁ trocou de galáxia
// antes do fix, conserta as frotas em trânsito — origem dele e destino de quem o mira
// passam da coord ANTIGA pra atual. Dry-run por padrão; grava com confirmar=sim.
//
// Rodar no droplet (dentro de ~/galactic-wars):
//   docker compose exec app node server/dist/fix-fleets-moved.js jogador=lythorf de=8:1:5
//   docker compose exec app node server/dist/fix-fleets-moved.js jogador=lythorf de=8:1:5 confirmar=sim
import { prisma } from "./db.js";
import { fixFleetsAfterMove } from "./game/relocation.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

async function main() {
  const nome = arg("jogador");
  const de = arg("de"); // coord antiga "g:s:slot"
  const confirmar = arg("confirmar") === "sim";
  if (!nome || !de) { console.log("Uso: jogador=<username> de=<g:s:slot> [confirmar=sim]"); return; }
  const [og, os, oslot] = de.split(":").map(Number);
  if (!og || !os || !oslot) { console.log("coord 'de' inválida (use g:s:slot, ex 8:1:5)"); return; }

  // Acha o planeta pelo username (ou nome do planeta).
  let u = await prisma.user.findFirst({ where: { username: { contains: nome } }, select: { id: true, username: true } });
  const p = u
    ? await prisma.planet.findFirst({ where: { userId: u.id }, select: { id: true, name: true, galaxy: true, system: true, slot: true } })
    : await prisma.planet.findFirst({ where: { name: { contains: nome } }, select: { id: true, name: true, galaxy: true, system: true, slot: true } });
  if (!p) { console.log(`Jogador/planeta "${nome}" não encontrado.`); return; }

  const atual = `${p.galaxy}:${p.system}:${p.slot}`;
  console.log(`Planeta: "${p.name}" — está em ${atual} · coord antiga informada: ${de}`);

  // Conta o que vai ser ajustado.
  const minhas = await prisma.fleet.count({ where: { ownerPlanetId: p.id } });
  const miram = await prisma.fleet.count({
    where: { targetGalaxy: og, targetSystem: os, targetSlot: oslot, status: { in: ["scheduled", "outbound", "engaged", "garrison", "returning"] } },
  });
  console.log(`  Frotas dele (origem → ${atual}): ${minhas}`);
  console.log(`  Frotas que miram ${de} (destino → ${atual}): ${miram}`);

  if (!confirmar) { console.log(`\n(dry-run) Nada gravado. Rode com "confirmar=sim" pra aplicar.`); return; }

  await fixFleetsAfterMove(p.id, { galaxy: og, system: os, slot: oslot }, { galaxy: p.galaxy, system: p.system, slot: p.slot });
  console.log(`\n✅ Frotas ajustadas. O tráfego do "${p.name}" volta a aparecer em ${atual}.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
