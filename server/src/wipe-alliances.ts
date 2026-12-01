// Zera TODAS as alianças (após a redistribuição do round): apaga alianças, membros,
// convites, quadros de ataque, alvos, claims e intel compartilhado. Todo mundo fica
// sem aliança — cada galáxia nova forma a sua do zero.
//
// Dry-run por padrão (só conta); apaga com confirmar=sim.
// Rodar no droplet (dentro de ~/galactic-wars):
//   docker compose exec app node server/dist/wipe-alliances.js
//   docker compose exec app node server/dist/wipe-alliances.js confirmar=sim
import { prisma, withWrite } from "./db.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

async function main() {
  const confirmar = arg("confirmar") === "sim";

  // Conta o que será apagado.
  const [alianc, membros, convites, boards, alvos, claims, intel] = await Promise.all([
    prisma.alliance.count(),
    prisma.allianceMember.count(),
    prisma.allianceInvite.count(),
    prisma.attackBoard.count(),
    prisma.attackTarget.count(),
    prisma.attackClaim.count(),
    prisma.allianceIntel.count(),
  ]);

  console.log(`\n=== VAI APAGAR ===`);
  console.log(`  Alianças:            ${alianc}`);
  console.log(`  Membros:             ${membros}`);
  console.log(`  Convites:            ${convites}`);
  console.log(`  Quadros de ataque:   ${boards}`);
  console.log(`  Alvos (quadro):      ${alvos}`);
  console.log(`  Claims (alvos):      ${claims}`);
  console.log(`  Intel compartilhado: ${intel}`);

  if (!confirmar) {
    console.log(`\n(dry-run) Nada apagado. Rode com "confirmar=sim" pra zerar TODAS as alianças.`);
    return;
  }

  await withWrite(async () => {
    // Primeiro os que dependem de allianceId SEM cascade (senão viram órfãos).
    await prisma.attackClaim.deleteMany({});
    await prisma.attackTarget.deleteMany({});
    await prisma.attackBoard.deleteMany({});
    await prisma.allianceIntel.deleteMany({});
    // Membros e convites têm cascade, mas apago explícito pra garantir ordem.
    await prisma.allianceMember.deleteMany({});
    await prisma.allianceInvite.deleteMany({});
    // Por fim as alianças.
    await prisma.alliance.deleteMany({});
  });

  console.log(`\n✅ Zerado. Todas as alianças foram apagadas — todo mundo sem aliança.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
