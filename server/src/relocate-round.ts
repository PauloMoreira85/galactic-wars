// Realocação do rebalanceamento: move cada jogador ativo pra sua galáxia/slot.
// Coords: A1=1:1  A2=1:2  (Lado A, setor 1)  ·  B1=2:1  B2=2:2  (Lado B, setor 2).
// TODAS a +2t entre si no mesmo setor (aliados) ou mesmo paralelo (frente inimiga).
//
// Busca cada jogador pelo USERNAME (comandante). Dry-run por padrão (só mostra);
// grava só com confirmar=sim. Estaciona todos em coord temporária (setor 900) antes
// de mover pras finais, pra não colidir com a constraint única (galaxy,system,slot).
//
// Rodar no droplet (dentro de ~/galactic-wars), DEPOIS de subir SLOTS_PER_SYSTEM=7:
//   docker compose exec app node server/dist/relocate-round.js              → dry-run
//   docker compose exec app node server/dist/relocate-round.js confirmar=sim → aplica
import { prisma, withWrite } from "./db.js";

// Cada galáxia com seus jogadores EM ORDEM (slot 1 = 1º da lista). Os nomes são
// USERNAMES (comandante). A ordem segue a pontuação (maior → menor) do plano.
const PLANO: { coord: [number, number]; label: string; jogadores: string[] }[] = [
  { coord: [1, 1], label: "A1", jogadores: ["Soraggi", "Turs", "MuOST", "lythorf", "hokage", "JJIM"] },
  { coord: [1, 2], label: "A2", jogadores: ["Kxsto", "Jah", "lordberwanger", "Codigo", "Hunter", "Reda", "Kiloph"] },
  { coord: [2, 1], label: "B1", jogadores: ["BGNWEB", "Califa", "BlackPhillip", "Endless", "Zima", "Enders", "RafaPorto"] },
  { coord: [2, 2], label: "B2", jogadores: ["Felipe", "Ramb2016", "DarkSol", "Morgan", "Lion", "Starlord"] },
];

// Apelidos → username real no banco (ajuste aqui se algum nome não bater no dry-run).
const ALIAS: Record<string, string> = {
  Morgan: "Morgan",            // acha "Morgan Aliguiere" por contains
  BlackPhillip: "Black Phillip",
  RafaPorto: "Rafa Porto",
};

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

async function findPlanet(nome: string) {
  const alvo = ALIAS[nome] ?? nome;
  // 1) username exato (case-insensitive)
  let u = await prisma.user.findFirst({ where: { username: { equals: alvo } }, select: { id: true, username: true } });
  if (!u) u = await prisma.user.findFirst({ where: { username: { contains: alvo } }, select: { id: true, username: true } });
  if (!u) {
    // 2) fallback: nome do PLANETA
    const p = await prisma.planet.findFirst({ where: { name: { contains: alvo } }, include: { user: { select: { username: true } } } });
    if (p) return { planetId: p.id, username: p.user.username, name: p.name, g: p.galaxy, s: p.system, slot: p.slot };
    return null;
  }
  const p = await prisma.planet.findFirst({ where: { userId: u.id }, select: { id: true, name: true, galaxy: true, system: true, slot: true } });
  if (!p) return null;
  return { planetId: p.id, username: u.username, name: p.name, g: p.galaxy, s: p.system, slot: p.slot };
}

async function main() {
  const confirmar = arg("confirmar") === "sim";

  // Resolve todos os jogadores do plano.
  const moves: { nome: string; planetId: string; username: string; name: string; from: string; to: string; g: number; s: number; slot: number }[] = [];
  const faltando: string[] = [];
  for (const gal of PLANO) {
    for (let i = 0; i < gal.jogadores.length; i++) {
      const nome = gal.jogadores[i];
      const found = await findPlanet(nome);
      if (!found) { faltando.push(nome); continue; }
      const slot = i + 1;
      moves.push({
        nome, planetId: found.planetId, username: found.username, name: found.name,
        from: `${found.g}:${found.s}:${found.slot}`, to: `${gal.coord[0]}:${gal.coord[1]}:${slot}`,
        g: gal.coord[0], s: gal.coord[1], slot,
      });
    }
  }

  console.log(`\n=== REALOCAÇÃO (${moves.length} jogadores) ===`);
  for (const gal of PLANO) {
    console.log(`\n${gal.label} — galáxia ${gal.coord[0]}:${gal.coord[1]}:`);
    for (const m of moves.filter((x) => x.g === gal.coord[0] && x.s === gal.coord[1]).sort((a, b) => a.slot - b.slot)) {
      console.log(`  slot ${m.slot}: ${m.nome}${m.nome !== m.username ? ` (${m.username})` : ""} — "${m.name}"  ${m.from} → ${m.to}`);
    }
  }
  if (faltando.length) {
    console.log(`\n⚠ NÃO ENCONTRADOS (${faltando.length}): ${faltando.join(", ")}`);
    console.log(`  Edite o mapa ALIAS no script com o username real e rode de novo.`);
  }

  // Checa duplicatas de destino.
  const dests = new Map<string, string[]>();
  for (const m of moves) { const k = m.to; dests.set(k, [...(dests.get(k) ?? []), m.nome]); }
  const dups = [...dests.entries()].filter(([, v]) => v.length > 1);
  if (dups.length) { console.log(`\n❌ CONFLITO de destino: ${dups.map(([k, v]) => `${k} ← ${v.join(", ")}`).join(" · ")}`); return; }

  if (!confirmar) {
    console.log(`\n(dry-run) Nada gravado.${faltando.length ? " Resolva os não-encontrados antes." : ""} Rode com "confirmar=sim" pra aplicar.`);
    return;
  }
  if (faltando.length) { console.log(`\nAbortado: resolva os não-encontrados antes de aplicar.`); return; }

  // 1) estaciona todos em coord temporária única (setor 900) pra liberar as coords.
  await withWrite(async () => {
    for (let i = 0; i < moves.length; i++) {
      await prisma.planet.update({ where: { id: moves[i].planetId }, data: { galaxy: 900, system: 1, slot: i + 1 } });
    }
  });
  // 2) move cada um pra coord final.
  await withWrite(async () => {
    for (const m of moves) {
      await prisma.planet.update({ where: { id: m.planetId }, data: { galaxy: m.g, system: m.s, slot: m.slot } });
    }
  });
  console.log(`\n✅ Realocados ${moves.length} jogadores. As galáxias 1:1, 1:2, 2:1, 2:2 estão montadas.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
