// Destrava tecnologias de UM planeta (por coord), respeitando a cadeia sequencial
// de cada categoria (Mineração/Deslocamento/Inteligência/Sabotagem/Naves). Só leitura
// até confirmar=sim.
//
//   docker compose exec app node server/dist/dar-tech.js coord=3:2:6
//   docker compose exec app node server/dist/dar-tech.js coord=3:2:6 frac=0.6 confirmar=sim
//   docker compose exec app node server/dist/dar-tech.js coord=3:2:6 penultimo=sim confirmar=sim
//
//  frac       = fração de CADA trilha a deixar pronta (0..1). Default 0.5 (metade).
//               Preenche os N primeiros itens da cadeia (ceil(total × frac)).
//  penultimo  = destrava TUDO menos o último item de cada trilha (ignora frac).
//
// Funde com a tech ATUAL do planeta (nunca REMOVE o que já está feito).
import { prisma } from "./db.js";
import { TECHS, TECH_BY_KEY, prefillTechPenultimate, type TechCategory } from "./game/tech.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}
function has(name: string): boolean { return process.argv.slice(2).includes(name + "=sim"); }

async function main() {
  const coord = arg("coord");
  if (!coord) { console.log("Uso: coord=3:2:6 [frac=0.5] [penultimo=sim] [confirmar=sim]"); return; }
  const [g, s, slot] = coord.split(":").map(Number);
  const fracRaw = Number(arg("frac"));
  const frac = Number.isFinite(fracRaw) && fracRaw > 0 ? Math.min(1, fracRaw) : 0.5;
  const penultimo = has("penultimo");

  const p = await prisma.planet.findFirst({
    where: { galaxy: g, system: s, slot },
    include: { user: { select: { username: true } } },
  });
  if (!p) { console.log(`Nenhum planeta em ${coord}.`); return; }

  // Tech atual (não remove nada).
  let cur: Record<string, number> = {};
  try { cur = JSON.parse(p.tech || "{}"); } catch {}

  // Alvo: penúltimo de tudo, OU os primeiros ceil(total×frac) de cada trilha.
  let target: Record<string, number>;
  if (penultimo) {
    target = prefillTechPenultimate();
  } else {
    const byCat = new Map<TechCategory, typeof TECHS>();
    for (const t of TECHS) { const arr = byCat.get(t.category) ?? []; arr.push(t); byCat.set(t.category, arr); }
    target = {};
    for (const arr of byCat.values()) {
      const n = Math.ceil(arr.length * frac);
      for (let i = 0; i < n; i++) target[arr[i].key] = arr[i].max; // cadeia: os N primeiros
    }
  }

  // Resultado = união (mantém o que já tinha, adiciona o alvo).
  const result: Record<string, number> = { ...cur };
  const added: string[] = [];
  for (const k of Object.keys(target)) {
    const lv = Math.max(cur[k] ?? 0, target[k]);
    if (lv !== (cur[k] ?? 0)) added.push(TECH_BY_KEY[k]?.name ?? k);
    result[k] = lv;
  }

  // Contagem por categoria (quantas de cada trilha ficam prontas).
  const catCount = new Map<string, { done: number; total: number }>();
  for (const t of TECHS) {
    const c = catCount.get(t.category) ?? { done: 0, total: 0 };
    c.total++; if ((result[t.key] ?? 0) >= t.max) c.done++;
    catCount.set(t.category, c);
  }

  console.log(`\n=== DAR TECH — "${p.name}" (${p.user.username}) ${coord} ===`);
  console.log(penultimo ? `  Modo: penúltimo de tudo (deixa só o último de cada trilha)` : `  Modo: ${Math.round(frac * 100)}% de cada trilha`);
  for (const [cat, c] of catCount) console.log(`  ${cat.padEnd(12)} ${c.done}/${c.total} prontas`);
  console.log(`  Techs novas a destravar: ${added.length}`);
  if (added.length) console.log(`   • ${added.join("\n   • ")}`);

  if (!has("confirmar")) { console.log(`\n(dry-run) Nada alterado. Rode com "confirmar=sim" pra aplicar.`); return; }

  await prisma.planet.update({ where: { id: p.id }, data: { tech: JSON.stringify(result) } });
  console.log(`\n✅ ${added.length} tech(s) destravada(s) em "${p.name}" (${coord}).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
