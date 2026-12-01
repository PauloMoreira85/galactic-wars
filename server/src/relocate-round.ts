// Realocação do rebalanceamento: move cada jogador ativo pra sua galáxia/slot.
// Em vez de coords fixas, o script ESCOLHE 4 galáxias VAZIAS que respeitam a regra:
//   - Lado A nas 2 galáxias de um setor (2 paralelos) → aliados A a +2t;
//   - Lado B nas 2 galáxias de OUTRO setor, nos MESMOS paralelos → aliados B a +2t
//     e cada frente do mesmo paralelo a +2t (a diagonal fica +4t).
// Assim ninguém cai onde já tem planeta e não mistura com quem está fora da divisão.
//
// Busca cada jogador pelo USERNAME (comandante). Dry-run por padrão (só mostra);
// grava só com confirmar=sim. Estaciona todos em coord temporária (setor 900) antes
// de mover pras finais, pra não colidir com a constraint única (galaxy,system,slot).
//
// Rodar no droplet (dentro de ~/galactic-wars), DEPOIS de subir SLOTS_PER_SYSTEM=7:
//   docker compose exec app node server/dist/relocate-round.js              → dry-run
//   docker compose exec app node server/dist/relocate-round.js confirmar=sim → aplica
import { prisma, withWrite } from "./db.js";
import { NUM_SETORES, NUM_PARALELOS, galaxyId } from "./game/geo.js";
import { fixFleetsAfterMove } from "./game/relocation.js";

// Os 4 grupos de jogadores EM ORDEM (slot 1 = 1º da lista). Nomes = USERNAME.
// A1/A2 = Lado A · B1/B2 = Lado B. As COORDS são escolhidas automaticamente.
type Grupo = { label: string; lado: "A" | "B"; jogadores: string[] };
// Rebalanceado SEM o Turs (inativo). Lados em ~0,6% de diferença. Califa no lado
// do Felipe (B). Ordem = pontuação decrescente (slot 1 = maior).
const GRUPOS: Grupo[] = [
  { label: "A1", lado: "A", jogadores: ["Jah", "MuOST", "Ramb2016", "lordberwanger", "lythorf", "JJIM"] },
  { label: "A2", lado: "A", jogadores: ["Soraggi", "Kxsto", "Codigo", "Hunter", "Reda", "hokage"] },
  { label: "B1", lado: "B", jogadores: ["Felipe", "DarkSol", "Kiloph", "Endless", "Zima", "Enders", "RafaPorto"] },
  { label: "B2", lado: "B", jogadores: ["BGNWEB", "Califa", "Morgan", "BlackPhillip", "Lion", "Starlord"] },
];

// Escolhe 2 setores (A e B) e 2 paralelos (p1,p2) tais que as 4 galáxias
// (setorA:p1, setorA:p2, setorB:p1, setorB:p2) estejam TODAS vazias.
async function escolherGalaxiasVazias(): Promise<{ coord: [number, number]; label: string; jogadores: string[] }[] | null> {
  const planets = await prisma.planet.findMany({ select: { galaxy: true, system: true } });
  const ocupada = new Set(planets.map((p) => `${p.galaxy}:${p.system}`));
  const vazia = (s: number, p: number) => !ocupada.has(`${s}:${p}`);
  // Pra cada par de setores (A,B) e par de paralelos (p1,p2), testa se as 4 estão livres.
  for (let sA = 1; sA <= NUM_SETORES; sA++) {
    for (let sB = 1; sB <= NUM_SETORES; sB++) {
      if (sB === sA) continue;
      for (let p1 = 1; p1 <= NUM_PARALELOS; p1++) {
        for (let p2 = p1 + 1; p2 <= NUM_PARALELOS; p2++) {
          if (vazia(sA, p1) && vazia(sA, p2) && vazia(sB, p1) && vazia(sB, p2)) {
            return [
              { coord: [sA, p1], label: "A1", jogadores: GRUPOS[0].jogadores },
              { coord: [sA, p2], label: "A2", jogadores: GRUPOS[1].jogadores },
              { coord: [sB, p1], label: "B1", jogadores: GRUPOS[2].jogadores },
              { coord: [sB, p2], label: "B2", jogadores: GRUPOS[3].jogadores },
            ];
          }
        }
      }
    }
  }
  return null;
}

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

// Reparte um total em n partes iguais (maior-resto: as primeiras r partes ganham +1).
function partesIguais(total: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n), resto = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

// Antes de remanejar: para cada galáxia de ORIGEM (dos planetas que vão se mover),
// divide o FUNDO (cofre do ME) IGUALMENTE entre TODOS os planetas daquela galáxia e
// zera o fundo. Devolve as linhas pro relatório (dry-run mostra, confirm aplica).
async function dividirFundos(origens: Set<number>, aplicar: boolean): Promise<string[]> {
  const linhas: string[] = [];
  for (const galId of origens) {
    const gs = await prisma.galaxyState.findUnique({ where: { galaxy: galId } });
    const fm = gs?.fundMetalium ?? 0, fc = gs?.fundCarbonum ?? 0, fp = gs?.fundPlutonium ?? 0;
    if (fm + fc + fp <= 0) continue;
    const { setor, paralelo } = { setor: Math.floor((galId - 1) / NUM_PARALELOS) + 1, paralelo: ((galId - 1) % NUM_PARALELOS) + 1 };
    const membros = await prisma.planet.findMany({ where: { galaxy: setor, system: paralelo }, select: { id: true, name: true } });
    if (membros.length === 0) continue;
    const pm = partesIguais(fm, membros.length), pc = partesIguais(fc, membros.length), pp = partesIguais(fp, membros.length);
    linhas.push(`  Galáxia ${setor}:${paralelo} — fundo ${fm}M/${fc}C/${fp}P ÷ ${membros.length} planeta(s) = ~${pm[0]}M/${pc[0]}C/${pp[0]}P cada`);
    if (aplicar) {
      await withWrite(async () => {
        for (let i = 0; i < membros.length; i++) {
          await prisma.planet.update({ where: { id: membros[i].id }, data: {
            metalium: { increment: pm[i] }, carbonum: { increment: pc[i] }, plutonium: { increment: pp[i] },
          } });
        }
        await prisma.galaxyState.update({ where: { galaxy: galId }, data: { fundMetalium: 0, fundCarbonum: 0, fundPlutonium: 0 } });
      });
    }
  }
  if (linhas.length === 0) linhas.push("  (nenhuma galáxia de origem tem fundo a dividir)");
  return linhas;
}

async function main() {
  const confirmar = arg("confirmar") === "sim";

  // Escolhe as 4 galáxias VAZIAS (coords automáticas).
  const PLANO = await escolherGalaxiasVazias();
  if (!PLANO) {
    console.log("❌ Não achei 4 galáxias vazias que formem 2 setores × 2 paralelos livres.");
    console.log("   (Talvez o universo esteja cheio demais — libere galáxias ou use coords manuais.)");
    return;
  }
  console.log(`Galáxias escolhidas (vazias): ${PLANO.map((g) => `${g.label}=${g.coord[0]}:${g.coord[1]}`).join("  ")}`);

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

  // Fundo (cofre do ME) das galáxias de origem: dividido IGUALMENTE entre todos os
  // planetas de cada galáxia ANTES de remanejar (senão o fundo some ao desfazer a glx).
  const origens = new Set(moves.map((m) => { const [g, s] = m.from.split(":").map(Number); return galaxyId(g, s); }));
  console.log(`\n=== FUNDO DAS GALÁXIAS (dividido entre todos antes de remanejar) ===`);
  const fundoLinhas = await dividirFundos(origens, false); // dry-run só mostra
  for (const l of fundoLinhas) console.log(l);

  if (!confirmar) {
    console.log(`\n(dry-run) Nada gravado.${faltando.length ? " Resolva os não-encontrados antes." : ""} Rode com "confirmar=sim" pra aplicar.`);
    return;
  }
  if (faltando.length) { console.log(`\nAbortado: resolva os não-encontrados antes de aplicar.`); return; }

  // 0) PRIMEIRO divide os fundos das galáxias de origem entre todos (de verdade).
  await dividirFundos(origens, true);
  console.log(`✅ Fundos das galáxias de origem divididos entre os membros.`);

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
  // 3) frotas em trânsito acompanham a mudança (origem DELE → coord nova; frotas que
  //    miravam a coord ANTIGA dele → passam a mirar a nova). Evita o "tráfego preso".
  for (const m of moves) {
    const [fg, fs, fsl] = m.from.split(":").map(Number);
    await fixFleetsAfterMove(m.planetId, { galaxy: fg, system: fs, slot: fsl }, { galaxy: m.g, system: m.s, slot: m.slot });
  }
  console.log(`\n✅ Realocados ${moves.length} jogadores nas galáxias vazias escolhidas. Divisão montada (frotas em trânsito ajustadas).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
