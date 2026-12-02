// Read-only: ajuda a decidir QUEM mover pra uma coord vaga. Mostra:
//   1) se a coord alvo está livre e quem está na galáxia dela agora;
//   2) os planetas de uma lista de jogadores (por USERNAME) com coord atual,
//      pontos, roids e último login — pra escolher um candidato ativo.
//
//   docker compose exec app node server/dist/ocupacao-lado.js coord=4:1:3 \
//     jogadores=Jah,MuOST,Ramb2016,lordberwanger,lythorf,JJIM,Soraggi,Kxsto,Codigo,Hunter,Reda,hokage
import { prisma } from "./db.js";
import { parseUnits } from "./game/unitmap.js";
import { planetScore } from "./game/score.js";
import { linkedUserIds } from "./game/ipguard.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

async function main() {
  const coord = arg("coord");
  const jogadores = arg("jogadores").split(",").map((s) => s.trim()).filter(Boolean);
  const now = Date.now();
  const dias = (d: Date) => Math.floor((now - new Date(d).getTime()) / (24 * 60 * 60 * 1000));

  if (coord) {
    const [g, s, slot] = coord.split(":").map(Number);
    const alvo = await prisma.planet.findFirst({ where: { galaxy: g, system: s, slot } });
    console.log(`\n=== COORD ${coord} ===`);
    console.log(alvo ? `  OCUPADA por "${alvo.name}".` : `  ✅ LIVRE.`);
    const naGalaxia = await prisma.planet.findMany({
      where: { galaxy: g, system: s },
      include: { user: { select: { username: true, lastSeen: true } } },
      orderBy: { slot: "asc" },
    });
    console.log(`  Galáxia ${g}:${s} — ${naGalaxia.length} planeta(s):`);
    for (const p of naGalaxia) {
      const sc = planetScore(p, parseUnits(p.units));
      console.log(`    ${g}:${s}:${p.slot} — "${p.name}" (${p.user.username}) · ${sc.toLocaleString()} pts · login há ${dias(p.user.lastSeen)}d`);
    }
  }

  if (jogadores.length) {
    console.log(`\n=== CANDIDATOS (${jogadores.length}) ===`);
    const cand: { line: string; score: number }[] = [];
    for (const nome of jogadores) {
      let u = await prisma.user.findFirst({ where: { username: { equals: nome } }, select: { id: true, username: true, lastSeen: true } });
      if (!u) u = await prisma.user.findFirst({ where: { username: { contains: nome } }, select: { id: true, username: true, lastSeen: true } });
      if (!u) { cand.push({ line: `  ⚠ ${nome} — não encontrado`, score: -1 }); continue; }
      const p = await prisma.planet.findFirst({ where: { userId: u.id } });
      if (!p) { cand.push({ line: `  ⚠ ${u.username} — sem planeta`, score: -1 }); continue; }
      const sc = planetScore(p, parseUnits(p.units));
      const roids = p.roidMetalium + p.roidCarbonum + p.roidPlutonium;
      const multi = (await linkedUserIds(u.id)).length > 0 ? " · ⚠MULTI" : "";
      cand.push({
        score: sc,
        line: `  ${p.galaxy}:${p.system}:${p.slot} — "${p.name}" (${u.username}) · ${sc.toLocaleString()} pts · ${roids} roids · login há ${dias(u.lastSeen)}d${multi}`,
      });
    }
    cand.sort((a, b) => a.score - b.score); // mais fraco primeiro
    for (const c of cand) console.log(c.line);
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
