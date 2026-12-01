// Recua os ATAQUES em trânsito que envolvem as 4 galáxias da divisão (origem OU
// destino em 3:1, 3:2, 4:1, 4:2). Usa o recallFleet oficial do jogo (devolve pra base,
// cancela agendadas com reembolso). NÃO mexe nas defesas (só mission="attack").
// Dry-run por padrão; grava com confirmar=sim.
//
// Rodar no droplet (dentro de ~/galactic-wars):
//   docker compose exec app node server/dist/recuar-ataques.js
//   docker compose exec app node server/dist/recuar-ataques.js confirmar=sim
import { prisma } from "./db.js";
import { recallFleet } from "./game/combat.js";

// As 4 galáxias da divisão (setor:paralelo).
const GALAXIAS: [number, number][] = [[3, 1], [3, 2], [4, 1], [4, 2]];
const naDivisao = (g: number, s: number) => GALAXIAS.some(([gg, ss]) => gg === g && ss === s);

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name + "=sim");
}

async function main() {
  const confirmar = hasFlag("confirmar");
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;

  // Ataques em trânsito (ainda não voltando). Guarnição (garrison) NÃO entra — já chegou.
  const atks = await prisma.fleet.findMany({
    where: { mission: "attack", status: { in: ["scheduled", "outbound", "engaged"] } },
  });
  // Só os que ENVOLVEM a divisão (origem OU destino numa das 4 galáxias).
  const alvo = atks.filter((f) =>
    naDivisao(f.originGalaxy, f.originSystem) || naDivisao(f.targetGalaxy, f.targetSystem)
  );

  // Nomes dos donos pro relatório.
  const ids = [...new Set(alvo.map((f) => f.ownerPlanetId))];
  const donos = await prisma.planet.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, user: { select: { username: true } } } });
  const nome = new Map(donos.map((p) => [p.id, `${p.name} (${p.user.username})`]));

  console.log(`\n=== RECUAR ATAQUES (divisão: ${GALAXIAS.map(([g, s]) => `${g}:${s}`).join(", ")}) ===`);
  console.log(`Ataques em trânsito que envolvem a divisão: ${alvo.length}`);
  for (const f of alvo) {
    console.log(`  ${nome.get(f.ownerPlanetId) ?? f.ownerPlanetId} — "${f.name}" [${f.status}]  ${f.originGalaxy}:${f.originSystem}:${f.originSlot} → ${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`);
  }

  if (!confirmar) {
    console.log(`\n(dry-run) Nada recuado. Rode com "confirmar=sim" pra recuar todos (devolve pra base).`);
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
