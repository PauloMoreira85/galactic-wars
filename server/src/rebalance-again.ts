// Re-remanejamento da divisão (27 jogadores: inclui Moita, Tigrecri e Reda junto do
// Lythorf). Move cada um pra sua NOVA coord nas 4 galáxias (3:1, 3:2, 4:1, 4:2).
// NÃO mexe em fundos nem escolhe galáxias — reposiciona dentro das 4 já usadas.
// Estaciona todos em temp (setor 900) antes de posicionar, pra não colidir. Ajusta
// as frotas em trânsito de cada um (origem/destino acompanham).
// Dry-run por padrão; grava com confirmar=sim.
//
//   docker compose exec app node server/dist/rebalance-again.js
//   docker compose exec app node server/dist/rebalance-again.js confirmar=sim
import { prisma, withWrite } from "./db.js";
import { fixFleetsAfterMove } from "./game/relocation.js";

// Cada galáxia com seus jogadores EM ORDEM (slot 1 = 1º). Nomes = USERNAME.
const PLANO: { coord: [number, number]; label: string; jogadores: string[] }[] = [
  { coord: [3, 1], label: "A1", jogadores: ["Soraggi", "Jah", "lordberwanger", "lythorf", "Reda", "Hunter"] },
  { coord: [3, 2], label: "A2", jogadores: ["Kxsto", "MuOST", "Ramb2016", "Codigo", "hokage", "JJIM", "Starlord"] },
  { coord: [4, 1], label: "B1", jogadores: ["Felipe", "BlackPhillip", "Zima", "Lion", "Enders", "Kiloph", "Endless"] },
  { coord: [4, 2], label: "B2", jogadores: ["BGNWEB", "Califa", "DarkSol", "Morgan", "RafaPorto", "Tigrecri", "Moita"] },
];

// Apelidos → username real (ajuste se o dry-run não achar).
const ALIAS: Record<string, string> = {
  Morgan: "Morgan", BlackPhillip: "Black Phillip", RafaPorto: "Rafa Porto",
  Moita: "Moita", Tigrecri: "Tigrecri",
};

function hasFlag(name: string): boolean { return process.argv.slice(2).includes(name + "=sim"); }

async function findPlanet(nome: string) {
  const alvo = ALIAS[nome] ?? nome;
  let u = await prisma.user.findFirst({ where: { username: { equals: alvo } }, select: { id: true, username: true } });
  if (!u) u = await prisma.user.findFirst({ where: { username: { contains: alvo } }, select: { id: true, username: true } });
  if (!u) {
    const p = await prisma.planet.findFirst({ where: { name: { contains: alvo } }, include: { user: { select: { username: true } } } });
    if (p) return { planetId: p.id, username: p.user.username, name: p.name, g: p.galaxy, s: p.system, slot: p.slot };
    return null;
  }
  const p = await prisma.planet.findFirst({ where: { userId: u.id }, select: { id: true, name: true, galaxy: true, system: true, slot: true } });
  if (!p) return null;
  return { planetId: p.id, username: u.username, name: p.name, g: p.galaxy, s: p.system, slot: p.slot };
}

async function main() {
  const confirmar = hasFlag("confirmar");
  const moves: { nome: string; planetId: string; username: string; name: string; from: string; g: number; s: number; slot: number }[] = [];
  const faltando: string[] = [];
  for (const gal of PLANO) {
    for (let i = 0; i < gal.jogadores.length; i++) {
      const nome = gal.jogadores[i];
      const f = await findPlanet(nome);
      if (!f) { faltando.push(nome); continue; }
      moves.push({ nome, planetId: f.planetId, username: f.username, name: f.name, from: `${f.g}:${f.s}:${f.slot}`, g: gal.coord[0], s: gal.coord[1], slot: i + 1 });
    }
  }

  console.log(`\n=== RE-REMANEJAMENTO (${moves.length} jogadores) ===`);
  for (const gal of PLANO) {
    console.log(`\n${gal.label} — ${gal.coord[0]}:${gal.coord[1]}:`);
    for (const m of moves.filter((x) => x.g === gal.coord[0] && x.s === gal.coord[1]).sort((a, b) => a.slot - b.slot)) {
      console.log(`  slot ${m.slot}: ${m.nome}${m.nome !== m.username ? ` (${m.username})` : ""} — "${m.name}"  ${m.from} → ${m.g}:${m.s}:${m.slot}`);
    }
  }
  if (faltando.length) { console.log(`\n⚠ NÃO ENCONTRADOS: ${faltando.join(", ")} — ajuste ALIAS.`); }
  const dests = new Map<string, string[]>();
  for (const m of moves) { const k = `${m.g}:${m.s}:${m.slot}`; dests.set(k, [...(dests.get(k) ?? []), m.nome]); }
  const dups = [...dests.entries()].filter(([, v]) => v.length > 1);
  if (dups.length) { console.log(`\n❌ CONFLITO: ${dups.map(([k, v]) => `${k} ← ${v.join(", ")}`).join(" · ")}`); return; }

  if (!confirmar) { console.log(`\n(dry-run) Nada gravado.${faltando.length ? " Resolva os não-encontrados." : ""} Rode com "confirmar=sim".`); return; }
  if (faltando.length) { console.log(`\nAbortado: resolva os não-encontrados antes.`); return; }

  // Estaciona em temp, depois posiciona final.
  await withWrite(async () => {
    for (let i = 0; i < moves.length; i++) await prisma.planet.update({ where: { id: moves[i].planetId }, data: { galaxy: 900, system: 1, slot: i + 1 } });
  });
  await withWrite(async () => {
    for (const m of moves) await prisma.planet.update({ where: { id: m.planetId }, data: { galaxy: m.g, system: m.s, slot: m.slot } });
  });
  for (const m of moves) {
    const [fg, fs, fsl] = m.from.split(":").map(Number);
    await fixFleetsAfterMove(m.planetId, { galaxy: fg, system: fs, slot: fsl }, { galaxy: m.g, system: m.s, slot: m.slot });
  }
  console.log(`\n✅ Re-remanejados ${moves.length} jogadores (frotas ajustadas).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
