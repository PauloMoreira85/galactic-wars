// Diagnóstico do motor de ticks: mostra o estado do round (GameState), o horário de
// início armado, quanto falta pro round começar e quantos ticks DEVERIAM ter rodado.
// Só leitura. Útil pra entender "tick parado em 0 / não evolui".
//
//   docker compose exec app node server/dist/diag-tick.js
import { prisma } from "./db.js";
import { config } from "./config.js";

const DAY_MS = 24 * 3600 * 1000;
function tzMs() { return config.roundTzOffsetHours * 3600 * 1000; }
function brasiliaMidnight(nowMs: number): number {
  const d = new Date(nowMs + tzMs());
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0) - tzMs();
}
function candidateStarts(nowMs: number): number[] {
  const mid = brasiliaMidnight(nowMs); const out: number[] = [];
  for (const off of [-1, 0, 1]) for (const m of config.roundStartTimes) out.push(mid + off * DAY_MS + m * 60000);
  return out.sort((a, b) => a - b);
}
function armedStart(nowMs: number): number {
  const leadMs = config.roundResetLeadMinutes * 60000;
  const starts = candidateStarts(nowMs); let armed = starts[0];
  for (const s of starts) { if (nowMs >= s - leadMs) armed = s; else break; }
  return armed;
}
const br = (ms: number) => new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

async function main() {
  const now = Date.now();
  const st = await prisma.gameState.findUnique({ where: { id: 1 } });
  const intervalMs = config.tickIntervalSeconds * 1000;
  const armed = armedStart(now);

  console.log(`\n=== DIAG TICK ===`);
  console.log(`  Agora (BR):        ${br(now)}`);
  console.log(`  dailySchedule:     ${config.dailySchedule}`);
  console.log(`  roundStartTimes:   ${config.roundStartTimes.map((m) => `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`).join(", ")}`);
  console.log(`  tickInterval:      ${config.tickIntervalSeconds}s · roundTicks: ${config.roundTicks} · resetLead: ${config.roundResetLeadMinutes}min`);
  if (!st) { console.log(`\n  ⚠ GameState NÃO existe (motor nunca inicializou!).`); return; }
  console.log(`\n  GameState.tickNumber:  ${st.tickNumber}`);
  console.log(`  GameState.roundStartAt: ${st.roundStartAt ? br(new Date(st.roundStartAt).getTime()) : "(null — bootstrap pendente)"}`);
  console.log(`  GameState.lastTickAt:   ${st.lastTickAt ? br(new Date(st.lastTickAt).getTime()) : "(null)"}`);
  console.log(`\n  Início ARMADO (deveria ser): ${br(armed)}`);

  if (st.roundStartAt) {
    const rs = new Date(st.roundStartAt).getTime();
    if (rs !== armed) {
      console.log(`  ⚠ roundStartAt (${br(rs)}) != armado (${br(armed)}) → RESET deveria disparar na próxima checada.`);
    }
    if (now < rs) {
      const falta = Math.ceil((rs - now) / 60000);
      console.log(`\n  ⏳ O round ainda NÃO começou: faltam ~${falta} min (começa ${br(rs)}). Tick 0 é ESPERADO até lá.`);
    } else {
      const target = Math.min(config.roundTicks, Math.floor((now - rs) / intervalMs));
      console.log(`\n  🎯 Tick-alvo pelo relógio: ${target}/${config.roundTicks}`);
      if (target > st.tickNumber) console.log(`  ⚠ MOTOR ATRASADO: deveria estar no #${target}, está no #${st.tickNumber}. (motor parado? erro no loop?)`);
      else if (target >= config.roundTicks) console.log(`  ✓ Round TERMINADO (congelado no fim).`);
      else console.log(`  ✓ Em dia.`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
