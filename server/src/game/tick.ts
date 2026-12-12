import { prisma, withWrite } from "../db.js";
import { config } from "../config.js";
import { ROID_PRODUCTION_PER_TICK, RESOURCE_CAP } from "./constants.js";
import { processBuildOrders, parseTech } from "./fleet.js";
import { miningBonus } from "./tech.js";
import { processFleets, launchScheduledFleets } from "./galaxy.js";
import { processTax } from "./governance.js";
import { processEffects, resolveSabotages } from "./sabotage.js";
import { addNews } from "./news.js";
import { moraleMult, decayAndClampMorale, MORALE_DECAY_EVERY } from "./morale.js";
import { softResetRound } from "./round.js";
import { runBotsTick, runBotCombat } from "./bots.js";
import { finalizePendingDeletes } from "./deleteplanet.js";
import { NEWBIE_PROTECTION_TICKS } from "./constants.js";
import { pushToUser } from "./push.js";

// Push "sua proteção de novato acabou" — 1x, no tick em que ela expira.
// Roda no MOTOR (não por request), então nunca duplica. Best-effort.
async function notifyProtectionEnd(fromTick: number, toTick: number) {
  // Expira em createdTick + 72. Queremos quem cruzou essa linha neste intervalo.
  const planets = await prisma.planet.findMany({ select: { userId: true, createdTick: true } });
  for (const p of planets) {
    const end = p.createdTick + NEWBIE_PROTECTION_TICKS;
    if (end > fromTick && end <= toTick) {
      pushToUser(p.userId, {
        title: "🛡️ Proteção encerrada",
        body: "Sua proteção de novato acabou — agora dá pra atacar e você pode ser atacado. Reforce a defesa!",
        tag: "protection", url: "/",
      }).catch(() => {});
    }
  }
}

let timer: NodeJS.Timeout | null = null;
let running = false;

const DAY_MS = 24 * 3600 * 1000;

// ===== Horário de Brasília (UTC-3, sem horário de verão) =====
// Deslocamento em ms: somar ao "agora" UTC dá um Date cujos campos UTC são a
// hora de parede de Brasília.
function tzMs() { return config.roundTzOffsetHours * 3600 * 1000; }
// Timestamp UTC (ms) da meia-noite de HOJE em Brasília.
function brasiliaMidnight(nowMs: number): number {
  const d = new Date(nowMs + tzMs());
  const asUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0);
  return asUtc - tzMs();
}
// Todos os horários de início candidatos (ontem, hoje, amanhã), em ms UTC.
function candidateStarts(nowMs: number): number[] {
  const mid = brasiliaMidnight(nowMs);
  const out: number[] = [];
  for (const off of [-1, 0, 1]) {
    for (const m of config.roundStartTimes) out.push(mid + off * DAY_MS + m * 60 * 1000);
  }
  return out.sort((a, b) => a - b);
}
// Início "armado": o maior horário de início cuja janela de reset já abriu
// (now >= início − lead). É o round que os dados devem representar AGORA.
function armedStart(nowMs: number): number {
  const leadMs = config.roundResetLeadMinutes * 60 * 1000;
  const starts = candidateStarts(nowMs);
  let armed = starts[0];
  for (const s of starts) {
    if (nowMs >= s - leadMs) armed = s;
    else break; // ordenado: o primeiro que não passa encerra a busca
  }
  return armed;
}

// Próximo horário de início DEPOIS de um dado início (pro contador "próximo round"
// no cliente). Respeita a agenda (1 ou N rounds/dia) em vez de assumir +24h.
export function nextScheduledStart(afterMs: number): number {
  const mid = brasiliaMidnight(afterMs);
  const cands: number[] = [];
  for (const off of [0, 1, 2]) {
    for (const m of config.roundStartTimes) cands.push(mid + off * DAY_MS + m * 60 * 1000);
  }
  cands.sort((a, b) => a - b);
  for (const c of cands) if (c > afterMs) return c;
  return cands[cands.length - 1];
}

// Garante que a linha singleton de GameState existe.
async function ensureGameState() {
  const existing = await prisma.gameState.findUnique({ where: { id: 1 } });
  if (!existing) {
    await prisma.gameState.create({ data: { id: 1, tickNumber: 0 } });
  }
  return prisma.gameState.findUnique({ where: { id: 1 } });
}

// Processa `n` ticks de uma vez. Produção por recurso = roids×PROD + bônus FLAT
// das construções de mineração. Produção é linear, então multiplicamos por n.
async function processTicks(n: number) {
  if (n <= 0) return;
  const planets = await prisma.planet.findMany();
  // Uma ÚNICA transação com todos os updates: o motor pega o lock de escrita 1x
  // (não 1x por planeta). Isso reduz drasticamente a disputa pelo lock com as
  // ações do jogador (build/pesquisa), que antes esperavam até o busy_timeout (5s).
  const updates = planets.filter((p) => !p.onVacation).map((p) => {
    // Planeta de férias fica CONGELADO: não produz recursos nem minera.
    const b = miningBonus(parseTech(p.tech));
    const mm = moraleMult(p.morale); // produção × moral (0.7–1.3)
    return prisma.planet.update({
      where: { id: p.id },
      data: {
        metalium: Math.min(RESOURCE_CAP, p.metalium + Math.floor((p.roidMetalium * ROID_PRODUCTION_PER_TICK + b.metalium) * mm) * n),
        carbonum: Math.min(RESOURCE_CAP, p.carbonum + Math.floor((p.roidCarbonum * ROID_PRODUCTION_PER_TICK + b.carbonum) * mm) * n),
        plutonium: Math.min(RESOURCE_CAP, p.plutonium + Math.floor((p.roidPlutonium * ROID_PRODUCTION_PER_TICK + b.plutonium) * mm) * n),
      },
    });
  });
  if (updates.length) await prisma.$transaction(updates);
}

// Aplica os ticks de `fromTick` até `toTick` (produção em lote + combate 1 a 1).
async function applyTicks(fromTick: number, toTick: number) {
  const due = toTick - fromTick;
  if (due <= 0) return;
  // Timing por fase: se algo passar de 1s, loga pra acharmos o gargalo.
  const t0 = Date.now();
  await processTicks(due);
  const t1 = Date.now();
  await processTax(due);
  const t2 = Date.now();
  await processEffects(due, toTick);
  const t3 = Date.now();
  await processBuildOrders(toTick);
  const t4 = Date.now();
  for (let t = fromTick + 1; t <= toTick; t++) {
    // Forjar Ordem resolve ANTES do combate: a frota recuada não defende/ataca neste tick
    // (era o esperado — o alvo não deve lutar o tick em que leva a ordem falsa).
    await resolveSabotages(t, "recall");
    await processFleets(t);
    // Demais sabotagens (produção, roubo, moral, etc.) resolvem DEPOIS do combate, como antes.
    await resolveSabotages(t, "rest");
    await finalizePendingDeletes(t); // remove planetas "abandonados" sem mais combate
    await runBotsTick(t); // RUR: bots ativos crescem (no-op fora do RUR)
    if (t % MORALE_DECAY_EVERY === 0) await decayAndClampMorale(); // moral decai -1 a cada 5 ticks
    // Frotas agendadas (delay) partem no FIM do tick (pedido do FC): depois de processar
    // viagens/combate deste tick. Assim a agendada do tick das 20h "sai às 20:58", não às
    // 20:00 — ela não participa do combate/viagem DESTE tick, começa a valer no próximo.
    // Agendamento, delay, chegada: tudo inalterado; muda só a ORDEM dentro do tick.
    await launchScheduledFleets(t);
  }
  await notifyProtectionEnd(fromTick, toTick); // push "proteção acabou" (1x, best-effort)
  const t5 = Date.now();
  if (t5 - t0 >= 1000) {
    console.log(`[tick-perf] total=${t5 - t0}ms prod=${t1 - t0} tax=${t2 - t1} effects=${t3 - t2} build=${t4 - t3} fleets=${t5 - t4} (due=${due})`);
  }
}

// ===== Modo CICLO AUTOMÁTICO (padrão) =====
// Cada horário de roundStartTimes inicia um round de roundTicks; antes de cada
// início (lead) zera (soft) o anterior. Suporta 1 ou N rounds por dia.
async function advanceScheduled() {
  const state = await ensureGameState();
  if (!state) return;
  const now = Date.now();
  const intervalMs = config.tickIntervalSeconds * 1000;
  const armed = armedStart(now);

  // Bootstrap: alinha ao round atual SEM zerar (preserva dados ao migrar/deployar).
  if (state.roundStartAt == null) {
    await prisma.gameState.update({ where: { id: 1 }, data: { roundStartAt: new Date(armed) } });
    return; // próxima checada já processa os ticks
  }

  const roundStart = new Date(state.roundStartAt).getTime();

  // RESET: a janela de reset de um novo início abriu (armed mudou) → zera (soft)
  // e arma o novo início. Idempotente (só dispara quando o carregado difere).
  if (roundStart !== armed) {
    await softResetRound(new Date(armed));
    console.log(`[tick] reset agendado — novo round armado para ${new Date(armed).toISOString()}`);
    return;
  }

  // Tick-alvo derivado do relógio: 0 antes do início; capado em roundTicks no fim.
  const targetTick = now >= roundStart
    ? Math.min(config.roundTicks, Math.floor((now - roundStart) / intervalMs))
    : 0;
  if (targetTick <= state.tickNumber) return; // aguardando início ou round congelado

  await applyTicks(state.tickNumber, targetTick);
  await prisma.gameState.update({
    where: { id: 1 },
    data: { tickNumber: targetTick, lastTickAt: new Date(roundStart + targetTick * intervalMs) },
  });
  console.log(`[tick] +${targetTick - state.tickNumber} tick(s) -> tick #${targetTick}/${config.roundTicks}`);
}

// ===== Modo LIVRE (DAILY_SCHEDULE=false) — comportamento antigo, reset manual =====
async function advanceFree() {
  const state = await ensureGameState();
  if (!state) return;
  const intervalMs = config.tickIntervalSeconds * 1000;
  const now = Date.now();
  const nowBoundary = Math.floor(now / intervalMs) * intervalMs;
  const lastBoundary = Math.floor(new Date(state.lastTickAt).getTime() / intervalMs) * intervalMs;
  let due = Math.floor((nowBoundary - lastBoundary) / intervalMs);
  if (due <= 0) {
    if (new Date(state.lastTickAt).getTime() !== lastBoundary) {
      await prisma.gameState.update({ where: { id: 1 }, data: { lastTickAt: new Date(lastBoundary) } });
    }
    return;
  }
  const remaining = config.roundTicks - state.tickNumber;
  if (remaining <= 0) {
    await prisma.gameState.update({ where: { id: 1 }, data: { lastTickAt: new Date(nowBoundary) } });
    return;
  }
  if (due > remaining) due = remaining;
  const newTickNumber = state.tickNumber + due;
  await applyTicks(state.tickNumber, newTickNumber);
  await prisma.gameState.update({
    where: { id: 1 },
    data: { tickNumber: newTickNumber, lastTickAt: new Date(lastBoundary + due * intervalMs) },
  });
  console.log(`[tick] +${due} tick(s) -> tick #${newTickNumber}`);
}

// Avanca o relogio conforme o modo configurado.
async function advance() {
  if (running) return;
  running = true;
  try {
    // Na MESMA fila de escrita das ações do jogador: o tick e os cliques nunca
    // disputam o lock do SQLite (sem espera de busy_timeout).
    await withWrite(() => (config.dailySchedule ? advanceScheduled() : advanceFree()));
    // Combate dos bots: FORA do withWrite acima (createFleet/dispatchFleet fazem o
    // próprio withWrite — aninhar travaria a fila). Best-effort, nunca derruba o tick.
    const st = await prisma.gameState.findUnique({ where: { id: 1 } });
    if (st) await runBotCombat(st.tickNumber).catch((e) => console.error("[bots] combate:", e));
  } finally {
    running = false;
  }
}

export async function startTickEngine() {
  await ensureGameState();
  await advance(); // catch-up de ticks perdidos enquanto estava offline
  // Checa com frequência pra processar logo na virada do relógio (tick alinhado).
  const checkMs = Math.min(config.tickIntervalSeconds * 1000, 5_000);
  timer = setInterval(() => {
    advance().catch((e) => console.error("[tick] erro:", e));
  }, checkMs);
  console.log(
    `[tick] motor iniciado (modo ${config.dailySchedule ? "ciclo diário" : "livre"}, intervalo ${config.tickIntervalSeconds}s, checando a cada ${checkMs / 1000}s)`
  );
}

export function stopTickEngine() {
  if (timer) clearInterval(timer);
}
