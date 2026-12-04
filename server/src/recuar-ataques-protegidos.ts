// Recua SÓ os ataques em trânsito cujo ALVO está atualmente SOB PROTEÇÃO
// (escudo manual ou proteção de novato). Resolve o caso do bug: frota agendada
// ANTES do alvo ativar o escudo, que chegaria e atacaria mesmo protegido.
// Usa o recallFleet oficial (devolve pra base, reembolsa agendadas). Só mission=attack.
// Dry-run por padrão; grava com confirmar=sim.
//
// Rodar no droplet (dentro de ~/galactic-wars):
//   docker compose exec app node server/dist/recuar-ataques-protegidos.js
//   docker compose exec app node server/dist/recuar-ataques-protegidos.js confirmar=sim
import { prisma } from "./db.js";
import { recallFleet } from "./game/combat.js";
import { isProtected } from "./game/constants.js";

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name + "=sim");
}

async function main() {
  const confirmar = hasFlag("confirmar");
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;

  // Ataques em trânsito (ainda não voltando). Guarnição (garrison) não entra.
  const atks = await prisma.fleet.findMany({
    where: { mission: "attack", status: { in: ["scheduled", "outbound", "engaged"] } },
  });

  // Mantém só os ataques cujo ALVO existe e está PROTEGIDO agora.
  const alvo: typeof atks = [];
  for (const f of atks) {
    const tgt = await prisma.planet.findUnique({
      where: { galaxy_system_slot: { galaxy: f.targetGalaxy, system: f.targetSystem, slot: f.targetSlot } },
      select: { createdTick: true, shieldUntilTick: true, name: true },
    });
    if (tgt && isProtected(tgt, tick)) alvo.push(f);
  }

  const ids = [...new Set(alvo.map((f) => f.ownerPlanetId))];
  const donos = await prisma.planet.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, user: { select: { username: true } } } });
  const nome = new Map(donos.map((p) => [p.id, `${p.name} (${p.user.username})`]));

  console.log(`\n=== RECUAR ATAQUES CONTRA ALVO PROTEGIDO (tick ${tick}) ===`);
  console.log(`Ataques em trânsito contra planeta sob proteção: ${alvo.length}`);
  for (const f of alvo) {
    console.log(`  ${nome.get(f.ownerPlanetId) ?? f.ownerPlanetId} — "${f.name}" [${f.status}]  ${f.originGalaxy}:${f.originSystem}:${f.originSlot} → ${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`);
  }

  if (!confirmar) {
    console.log(`\n(dry-run) Nada recuado. Rode com "confirmar=sim" pra recuar (devolve pra base).`);
    return;
  }

  let ok = 0, fail = 0;
  for (const f of alvo) {
    try { await recallFleet(f.id, f.ownerPlanetId, tick); ok++; }
    catch (e: any) { fail++; console.log(`  falhou ${f.name}: ${e.message ?? e}`); }
  }
  console.log(`\n✅ Recuados ${ok} ataque(s)${fail ? ` · ${fail} falharam` : ""}. As frotas estão voltando pra base.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
