// ===== Bots do RUR =====
// Planetas controlados pela máquina que PREENCHEM o mundo do round rápido (RUR),
// pra o jogador novo não chegar num universo vazio (e desistir de cara). São
// marcados com Planet.isBot=true; uma fração é "ativa leve" (Planet.botActive) e
// cresce ao longo do round. Bots NUNCA atacam jogadores reais (só dão alvo e, no
// máximo, se mexem entre si) e não entram em ranking de premiação / Hall da Fama.
//
// Tudo é gated por env (ver constants.ts): só roda quando RUR_BOTS_PER_GALAXY>0.
import { prisma } from "../db.js";
import { GALAXIES, SLOTS_PER_SYSTEM, RUR_BOTS_PER_GALAXY, RUR_BOT_TOTAL, RUR_BOT_ACTIVE_RATIO, RUR_BOT_ACT_EVERY, ATTACK_RANGE_MIN_PCT, NEWBIE_PROTECTION_TICKS } from "./constants.js";
import { galaxyDecompose, galaxyId } from "./geo.js";
import { RACE_KEYS } from "./races.js";
import { prefillTechPenultimate } from "./tech.js";
import { unitsOfRace } from "./catalog.js";
import { stringifyUnits, parseUnits } from "./unitmap.js";
import { planetScore } from "./score.js";
import { galaxyPenalty } from "./travel.js";
import { createFleet, setFleetComposition, dispatchFleet } from "./galaxy.js";

// Nomes temáticos pros planetas-bot (só cosmético — some no fim do round).
const BOT_NAMES = [
  "Nebulosa", "Vértice", "Órion", "Pulsar", "Quasar", "Zênite", "Ápex", "Hélios",
  "Cronos", "Ébano", "Fênix", "Ígneo", "Lúmen", "Nadir", "Ônix", "Perseu",
  "Sírius", "Tróia", "Umbra", "Vega", "Xênon", "Ares", "Boreal", "Cinza",
];

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function rand(min: number, max: number): number { return Math.floor(min + Math.random() * (max - min + 1)); }

// ===== Perfis de bot =====
// turtle  = defensivo: frota de naves RESISTENTES (alta fuselagem), cresce devagar
//           em naves mas acumula roids de defesa. Alvo duro de quebrar.
// raider  = ofensivo: frota de naves de ATAQUE (alto poder de fogo, classes altas),
//           maior e cresce rápido em naves. Parece um valentão.
// farmer  = fazendeiro: frota pequena, mas MUITO roid (alvo gordo de recursos).
export type BotProfile = "turtle" | "raider" | "farmer";
// Distribuição dos perfis entre os bots (soma ~1). Mais raiders (mundo "vivo").
function pickProfile(): BotProfile {
  const r = Math.random();
  if (r < 0.4) return "raider";
  if (r < 0.7) return "turtle";
  return "farmer";
}

// Naves "não-roider" da raça, separadas por tendência: ofensivas (maior poder de
// fogo) e defensivas (maior fuselagem). Usadas pra montar a frota conforme o perfil.
function shipsByTendency(race: (typeof RACE_KEYS)[number]) {
  const all = unitsOfRace(race).filter((u) => !u.roider && u.classe !== "Ro");
  const offensive = [...all].sort((a, b) => b.pfog - a.pfog); // mais ataque primeiro
  const defensive = [...all].sort((a, b) => b.fusel - a.fusel); // mais resistência primeiro
  return { offensive, defensive };
}

// Frota inicial do bot conforme o PERFIL. Mantém o bot um alvo decente sem virar
// um monstro intransponível pro novato.
function profileFleet(race: (typeof RACE_KEYS)[number], profile: BotProfile): Record<string, number> {
  const { offensive, defensive } = shipsByTendency(race);
  const units: Record<string, number> = {};
  const add = (list: typeof offensive, n: number, lo: number, hi: number) => {
    for (const s of list.slice(0, n)) units[s.nome] = (units[s.nome] ?? 0) + rand(lo, hi);
  };
  if (profile === "raider") add(offensive, 3, 60, 200);        // frota ofensiva maior
  else if (profile === "turtle") add(defensive, 3, 40, 140);   // frota resistente média
  else add(offensive.slice(0, 1), 1, 10, 40);                  // farmer: frota mínima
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
      const profile = pickProfile();
      const tag = `${galId}-${slot}`;
      // Fazendeiro nasce com MUITOS roids (alvo gordo); defensivo tem roids medianos;
      // ofensivo menos roid e mais naves. Recursos acompanham.
      const roids = profile === "farmer"
        ? { m: rand(25, 45), c: rand(20, 35), p: rand(10, 20) }
        : profile === "turtle"
          ? { m: rand(12, 28), c: rand(10, 22), p: rand(5, 14) }
          : { m: rand(8, 18), c: rand(6, 14), p: rand(3, 10) };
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
                roidMetalium: roids.m, roidCarbonum: roids.c, roidPlutonium: roids.p,
                units: stringifyUnits(profileFleet(race, profile)),
                tech,
                // createdTick bem no passado: o bot NÃO fica sob proteção de novato
                // (já pode ser atacado/espionado/sabotado desde o tick 0).
                createdTick: -10_000,
                isBot: true, botActive: active, botProfile: profile,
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

// IA leve dos bots ATIVOS: a cada RUR_BOT_ACT_EVERY ticks o bot cresce um pouco
// (mais roids/naves) e, conforme o perfil, AGE: raiders atacam, turtles defendem
// vizinhos. Barato: só os bots ativos, e só uma fração age por ciclo.
export async function runBotsTick(tick: number): Promise<void> {
  if (RUR_BOTS_PER_GALAXY <= 0) return;
  if (tick % Math.max(1, RUR_BOT_ACT_EVERY) !== 0) return;
  const bots = await prisma.planet.findMany({ where: { isBot: true, botActive: true } });
  if (bots.length === 0) return;
  const race = (r: string) => (RACE_KEYS as string[]).includes(r) ? (r as (typeof RACE_KEYS)[number]) : "humanos";
  for (const b of bots) {
    const u = await prisma.user.findUnique({ where: { id: b.userId }, select: { race: true } });
    const r = race(u?.race ?? "humanos");
    const profile: BotProfile = (b.botProfile as BotProfile) || "turtle";
    const cur: Record<string, number> = (() => { try { return JSON.parse(b.units || "{}"); } catch { return {}; } })();

    // Cada perfil CRESCE de um jeito:
    // - raider: mais naves ofensivas, rápido; pouco roid.
    // - turtle: naves resistentes, devagar; roids de defesa (M/C) até teto maior.
    // - farmer: quase nada de nave; MUITO roid (vira alvo gordo).
    const grow = profileFleet(r, profile);
    const factor = profile === "raider" ? 2 : profile === "turtle" ? 4 : 10; // divisor do incremento de naves
    for (const [n, q] of Object.entries(grow)) cur[n] = (cur[n] || 0) + Math.max(1, Math.ceil(q / factor));

    // Roids: fazendeiro cresce bem mais e tem teto alto; defensivo médio; raider baixo.
    const roidStep = profile === "farmer" ? 3 : profile === "turtle" ? 2 : 1;
    const capM = profile === "farmer" ? 150 : profile === "turtle" ? 90 : 50;
    const capC = profile === "farmer" ? 120 : profile === "turtle" ? 70 : 40;
    const capP = profile === "farmer" ? 70 : profile === "turtle" ? 40 : 25;

    await prisma.planet.update({
      where: { id: b.id },
      data: {
        units: stringifyUnits(cur),
        roidMetalium: { increment: b.roidMetalium < capM ? roidStep : 0 },
        roidCarbonum: { increment: b.roidCarbonum < capC ? roidStep : 0 },
        roidPlutonium: { increment: b.roidPlutonium < capP ? (profile === "farmer" ? 1 : 0) : 0 },
      },
    }).catch(() => {});
  }

  // NÃO chama o combate aqui: createFleet/dispatchFleet usam withWrite, e este
  // runBotsTick roda DENTRO do withWrite do motor (aninhar trava a fila). O combate
  // roda fora, via runBotCombat(), chamado pelo tick depois de liberar o lock.
}

// Fração dos raiders ATIVOS que tenta atacar por ciclo (moderado). O resto só cresce.
const RAIDER_ATTACK_RATE = 0.4;
// Parte do hangar que o bot envia num ataque (deixa o resto defendendo a base).
const ATTACK_FLEET_FRACTION = 0.6;

// IA de combate dos bots (reusa o MESMO fluxo de um player: createFleet →
// setFleetComposition → dispatchFleet, respeitando proteção, alcance, tratados,
// limite de 5 frotas e custo de recursos). Falhas (sem recurso, alvo protegido)
// são silenciosas: o bot simplesmente não age nesse ciclo.
//
// IMPORTANTE: chamada pelo motor de tick FORA do withWrite (createFleet/dispatchFleet
// têm seu próprio withWrite — aninhar travaria a fila de escrita).
export async function runBotCombat(tick: number): Promise<void> {
  if (RUR_BOTS_PER_GALAXY <= 0) return;
  if (tick % Math.max(1, RUR_BOT_ACT_EVERY) !== 0) return;
  if (tick < NEWBIE_PROTECTION_TICKS) return; // sem ataque no comecinho do round
  const bots = await prisma.planet.findMany({ where: { isBot: true, botActive: true } });
  if (bots.length === 0) return;
  // Universo real (setor 1..): candidatos a alvo e a defender. Ignora limbo (1000+).
  const all = await prisma.planet.findMany({
    where: { galaxy: { lte: GALAXIES } },
    include: { user: { select: { race: true } } },
  });
  const fleets = await prisma.fleet.findMany({ select: { ownerPlanetId: true, units: true, targetGalaxy: true, targetSystem: true, targetSlot: true, mission: true, status: true } });
  // Naves de cada planeta (hangar + frotas) pra pontuação de alcance.
  const fleetUnitsBy: Record<string, Record<string, number>> = {};
  for (const f of fleets) { const fu = parseUnits(f.units); const m = (fleetUnitsBy[f.ownerPlanetId] ??= {}); for (const n of Object.keys(fu)) m[n] = (m[n] || 0) + fu[n]; }
  // Pontuação = naves do hangar + todas as frotas (igual ao ranking/alcance).
  const scoreOf = (p: typeof all[number]) => {
    const u: Record<string, number> = { ...parseUnits(p.units) };
    const fl = fleetUnitsBy[p.id] ?? {}; for (const n of Object.keys(fl)) u[n] = (u[n] || 0) + fl[n];
    return planetScore(p, u);
  };
  const byId = new Map(all.map((p) => [p.id, p]));

  // Teto de ações de combate por ciclo (mantém o custo por tick baixo e previsível).
  const MAX_ACTIONS_PER_CYCLE = 5;
  let actions = 0;
  // Embaralha a ordem dos bots pra não ser sempre os mesmos que agem quando bate o teto.
  const shuffled = [...bots].sort(() => Math.random() - 0.5);

  for (const b of shuffled) {
    if (actions >= MAX_ACTIONS_PER_CYCLE) break;
    const profile = (b.botProfile as BotProfile) || "turtle";
    const me = byId.get(b.id);
    if (!me) continue;

    // ===== RAIDER: ataca =====
    if (profile === "raider" && Math.random() < RAIDER_ATTACK_RATE) {
      const myScore = scoreOf(me);
      // Alvos válidos: outra galáxia (não aliados), pontuação >= min% da minha, não em
      // férias. Proteção do alvo é checada pelo dispatchFleet (deixa ele recusar).
      const candidates = all.filter((p) => {
        if (p.id === me.id) return false;
        if (p.galaxy === me.galaxy && p.system === me.system) return false; // mesma galáxia = aliado
        if (p.onVacation) return false;
        if (myScore > 0 && scoreOf(p) < (myScore * ATTACK_RANGE_MIN_PCT) / 100) return false; // fora do alcance de pontuação
        return true;
      });
      if (candidates.length === 0) continue;
      // Prefere alvo mais próximo (penalidade de viagem menor) e mais fraco.
      candidates.sort((a, c) =>
        galaxyPenalty(galaxyId(me.galaxy, me.system), galaxyId(a.galaxy, a.system)) - galaxyPenalty(galaxyId(me.galaxy, me.system), galaxyId(c.galaxy, c.system))
        || scoreOf(a) - scoreOf(c));
      const target = candidates[Math.floor(Math.random() * Math.min(3, candidates.length))]; // 1 dos 3 melhores
      await botAttack(b, target).catch(() => {});
      actions++;
    }

    // ===== TURTLE: defende um bot vizinho sob ataque =====
    if (profile === "turtle") {
      // Bot da MESMA galáxia sob ataque (frota inimiga outbound/engaged mirando ele).
      const neighbors = all.filter((p) => p.isBot && p.id !== me.id && p.galaxy === me.galaxy && p.system === me.system);
      for (const nb of neighbors) {
        const underAttack = fleets.some((f) =>
          f.mission === "attack" && (f.status === "outbound" || f.status === "engaged") &&
          f.targetGalaxy === nb.galaxy && f.targetSystem === nb.system && f.targetSlot === nb.slot &&
          byId.get(f.ownerPlanetId)?.galaxy !== me.galaxy); // atacante de fora
        if (underAttack) { await botDefend(b, nb).catch(() => {}); actions++; break; }
      }
    }
  }
}

// Bot cria uma frota, carrega parte do hangar e ATACA o alvo (fluxo de player).
async function botAttack(bot: { id: string; units: string }, target: { galaxy: number; system: number; slot: number }): Promise<void> {
  const hangar = parseUnits(bot.units);
  if (Object.keys(hangar).length === 0) return; // sem naves na base
  const fleetUnits: Record<string, number> = {};
  for (const [n, q] of Object.entries(hangar)) { const send = Math.floor(q * ATTACK_FLEET_FRACTION); if (send > 0) fleetUnits[n] = send; }
  if (Object.keys(fleetUnits).length === 0) return;
  const fleet = await createFleet(bot.id); // cobra recursos + respeita limite de 5
  await setFleetComposition(bot.id, fleet.id, fleetUnits);
  await dispatchFleet(bot.id, fleet.id, target, "attack", 3); // engaja 3 ticks
}

// Bot cria uma frota e DEFENDE (transport/guarnição) o vizinho sob ataque.
async function botDefend(bot: { id: string; units: string }, ally: { galaxy: number; system: number; slot: number }): Promise<void> {
  const hangar = parseUnits(bot.units);
  if (Object.keys(hangar).length === 0) return;
  const fleetUnits: Record<string, number> = {};
  for (const [n, q] of Object.entries(hangar)) { const send = Math.floor(q * 0.5); if (send > 0) fleetUnits[n] = send; }
  if (Object.keys(fleetUnits).length === 0) return;
  const fleet = await createFleet(bot.id);
  await setFleetComposition(bot.id, fleet.id, fleetUnits);
  await dispatchFleet(bot.id, fleet.id, ally, "transport", 6); // guarnece até 6 ticks
}
