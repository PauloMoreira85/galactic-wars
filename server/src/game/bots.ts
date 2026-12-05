// ===== Bots do RUR =====
// Planetas controlados pela máquina que PREENCHEM o mundo do round rápido (RUR),
// pra o jogador novo não chegar num universo vazio (e desistir de cara). São
// marcados com Planet.isBot=true; uma fração é "ativa leve" (Planet.botActive) e
// cresce ao longo do round. Bots NUNCA atacam jogadores reais (só dão alvo e, no
// máximo, se mexem entre si) e não entram em ranking de premiação / Hall da Fama.
//
// Tudo é gated por env (ver constants.ts): só roda quando RUR_BOTS_PER_GALAXY>0.
import { prisma } from "../db.js";
import { GALAXIES, SLOTS_PER_SYSTEM, RUR_BOTS_PER_GALAXY, RUR_BOT_TOTAL, RUR_BOT_ACTIVE_RATIO, RUR_BOT_ACT_EVERY } from "./constants.js";
import { galaxyDecompose } from "./geo.js";
import { RACE_KEYS } from "./races.js";
import { prefillTechPenultimate } from "./tech.js";
import { unitsOfRace } from "./catalog.js";
import { stringifyUnits } from "./unitmap.js";

// Nomes temáticos pros planetas-bot (só cosmético — some no fim do round).
const BOT_NAMES = [
  "Nebulosa", "Vértice", "Órion", "Pulsar", "Quasar", "Zênite", "Ápex", "Hélios",
  "Cronos", "Ébano", "Fênix", "Ígneo", "Lúmen", "Nadir", "Ônix", "Perseu",
  "Sírius", "Tróia", "Umbra", "Vega", "Xênon", "Ares", "Boreal", "Cinza",
];

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function rand(min: number, max: number): number { return Math.floor(min + Math.random() * (max - min + 1)); }

// Frota inicial PEQUENA pro bot — umas naves das classes baixas da raça dele, pra
// ele ser um alvo decente sem ser um monstro intransponível pro novato.
function starterFleet(race: (typeof RACE_KEYS)[number]): Record<string, number> {
  const ships = unitsOfRace(race).filter((u) => u.classe === "Ca" || u.classe === "Co" || u.classe === "Fr");
  const units: Record<string, number> = {};
  for (const s of ships.slice(0, 3)) units[s.nome] = rand(20, 120);
  return units;
}

// Cria os bots que preenchem as galáxias. Assume que os jogadores reais já estão
// no SLOT 1 de cada galáxia (round.ts), então os bots vão nos slots 2..(1+bots),
// respeitando o teto SLOTS_PER_SYSTEM. Deixa o slot do jogador livre.
export async function seedBots(): Promise<number> {
  const perGalaxy = Math.min(RUR_BOTS_PER_GALAXY, Math.max(0, SLOTS_PER_SYSTEM - 1));
  if (perGalaxy <= 0) return 0;
  const tech = JSON.stringify(prefillTechPenultimate());
  let created = 0;
  for (let galId = 1; galId <= GALAXIES; galId++) {
    if (RUR_BOT_TOTAL > 0 && created >= RUR_BOT_TOTAL) break; // teto total de bots
    const { setor, paralelo } = galaxyDecompose(galId);
    for (let s = 0; s < perGalaxy; s++) {
      if (RUR_BOT_TOTAL > 0 && created >= RUR_BOT_TOTAL) break;
      const slot = s + 2; // slot 1 é do jogador real
      const race = pick(RACE_KEYS);
      const active = Math.random() < RUR_BOT_ACTIVE_RATIO;
      const tag = `${galId}-${slot}`;
      // User fake (email/username únicos). Senha impossível de logar (bot não entra).
      try {
        await prisma.user.create({
          data: {
            email: `bot-${tag}@rur.local`,
            username: `${pick(BOT_NAMES)}-${tag}`,
            password: "!bot-no-login!", // hash inválido: ninguém loga nesse user
            race,
            planet: {
              create: {
                name: `${pick(BOT_NAMES)} ${rand(1, 99)}`,
                galaxy: setor, system: paralelo, slot,
                metalium: rand(50_000, 300_000), carbonum: rand(40_000, 200_000), plutonium: rand(20_000, 120_000),
                roidMetalium: rand(8, 25), roidCarbonum: rand(6, 20), roidPlutonium: rand(3, 12),
                units: stringifyUnits(starterFleet(race)),
                tech,
                // createdTick bem no passado: o bot NÃO fica sob proteção de novato
                // (já pode ser atacado/espionado/sabotado desde o tick 0).
                createdTick: -10_000,
                isBot: true, botActive: active,
              },
            },
          },
        });
        created++;
      } catch { /* colisão de coord/username rara — ignora esse slot */ }
    }
  }
  console.log(`[bots] ${created} bot(s) semeado(s) no RUR (${perGalaxy}/galáxia).`);
  return created;
}

// IA leve dos bots ATIVOS: a cada RUR_BOT_ACT_EVERY ticks, o bot cresce um pouco
// (mais roids e mais naves), pra o mundo parecer vivo. NÃO ataca jogadores reais.
// Barato: um único updateMany-like em loop curto, só nos bots ativos.
export async function runBotsTick(tick: number): Promise<void> {
  if (RUR_BOTS_PER_GALAXY <= 0) return;
  if (tick % Math.max(1, RUR_BOT_ACT_EVERY) !== 0) return;
  const bots = await prisma.planet.findMany({ where: { isBot: true, botActive: true } });
  if (bots.length === 0) return;
  const race = (r: string) => (RACE_KEYS as string[]).includes(r) ? (r as (typeof RACE_KEYS)[number]) : "humanos";
  for (const b of bots) {
    const u = await prisma.user.findUnique({ where: { id: b.userId }, select: { race: true } });
    const extra = starterFleet(race(u?.race ?? "humanos"));
    const cur: Record<string, number> = (() => { try { return JSON.parse(b.units || "{}"); } catch { return {}; } })();
    for (const [n, q] of Object.entries(extra)) cur[n] = (cur[n] || 0) + Math.ceil(q / 4);
    await prisma.planet.update({
      where: { id: b.id },
      data: {
        units: stringifyUnits(cur),
        // Cresce 1 roid de vez em quando (até um teto modesto).
        roidMetalium: { increment: b.roidMetalium < 60 ? 1 : 0 },
        roidCarbonum: { increment: b.roidCarbonum < 50 ? 1 : 0 },
      },
    }).catch(() => {});
  }
}
