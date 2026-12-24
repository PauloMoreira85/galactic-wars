// Gera um relatório de atividade para revisão humana. Sem bloqueios automáticos.
//
// Clássico usa o mesmo relatório do painel. Critérios legados apenas no RUR:
//   • madrugada: muitas ações entre 00h–06h BRT, em vários dias (humano dorme).
//   • janela diária larga: ativo quase 24h (span médio das horas ativas por dia).
//   • cadência regular: muitos intervalos curtos e iguais entre ações (polling).
//   • volume alto: muito mais ações que a média (scripts agem sem parar).
//
// Rodar no droplet:
//   docker compose exec app node server/dist/detectar-bots.js            (últimos 7 dias)
//   docker compose exec app node server/dist/detectar-bots.js dias=14
//   docker compose exec app node server/dist/detectar-bots.js purgar=30  (só ActivityLog legado)
import { prisma } from "./db.js";
import { isClassic } from "./game/mapLayout.js";
import { automationReport } from "./game/automationReport.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

const BRT_OFFSET_MS = -3 * 60 * 60 * 1000; // UTC-3

async function main() {
  const purgar = Number(arg("purgar") || 0);
  if (purgar > 0) {
    const cut = new Date(Date.now() - purgar * 24 * 60 * 60 * 1000);
    const r = await prisma.activityLog.deleteMany({ where: { createdAt: { lt: cut } } });
    console.log(`🧹 Apagados ${r.count} logs anteriores a ${purgar} dias.`);
    return;
  }

  const dias = Number(arg("dias") || 7);
  if (isClassic) {
    const report = await automationReport(dias);
    console.log("Clássico · prioridade de revisão (0–100), sem punição automática. Últimos %d dias.", dias);
    if (report.truncated) console.log("Amostra parcial. Considerados os eventos mais recentes.");
    console.table(report.rows.map(r => ({
      comandante: r.commander, planeta: r.planet, coordenadas: r.coords, pontos: r.score,
      ordens: r.orders, dias: r.days, medianaMs: r.medianMs, sinais: r.reasons.map(s => s.title).join(", "),
    })));
    return;
  }
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  const logs = await prisma.activityLog.findMany({
    where: { createdAt: { gte: desde } },
    select: { userId: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  if (logs.length === 0) { console.log(`Sem atividade registrada nos últimos ${dias} dias. (O log começa a encher após o deploy.)`); return; }

  // Agrupa por usuário.
  const byUser = new Map<string, Date[]>();
  for (const l of logs) {
    const arr = byUser.get(l.userId) ?? [];
    arr.push(l.createdAt);
    byUser.set(l.userId, arr);
  }

  const users = await prisma.user.findMany({
    where: { id: { in: [...byUser.keys()] } },
    select: { id: true, username: true, planet: { select: { name: true, galaxy: true, system: true, slot: true } } },
  });
  const uMap = new Map(users.map((u) => [u.id, u]));

  type Row = { user: string; coord: string; planeta: string; acoes: number; madrugada: number; madrugadaPct: number; diasMadrugada: number; spanMedio: number; cadencia: number; score: number };
  const rows: Row[] = [];

  for (const [uid, dates] of byUser) {
    const u = uMap.get(uid);
    if (!u) continue;
    const total = dates.length;

    // Hora BRT de cada ação + dia BRT (YYYY-MM-DD).
    const horas: number[] = [];
    const porDia = new Map<string, number[]>(); // dia → horas ativas
    let madrugada = 0;
    const diasComMadrugada = new Set<string>();
    for (const d of dates) {
      const brt = new Date(d.getTime() + BRT_OFFSET_MS);
      const h = brt.getUTCHours();
      const dia = brt.toISOString().slice(0, 10);
      horas.push(h);
      const arr = porDia.get(dia) ?? [];
      arr.push(h); porDia.set(dia, arr);
      if (h >= 0 && h < 6) { madrugada++; diasComMadrugada.add(dia); }
    }
    const madrugadaPct = Math.round((madrugada / total) * 100);

    // Span médio de horas ativas por dia (quão perto de 24h o cara fica ativo).
    let somaSpan = 0, nDias = 0;
    for (const [, hs] of porDia) {
      if (hs.length < 2) continue;
      const set = [...new Set(hs)].sort((a, b) => a - b);
      somaSpan += set[set.length - 1] - set[0];
      nDias++;
    }
    const spanMedio = nDias ? Math.round(somaSpan / nDias) : 0;

    // Cadência: fração de intervalos "curtos e regulares" (10–120s) — típico de polling.
    let regulares = 0, intervalos = 0;
    for (let i = 1; i < dates.length; i++) {
      const dt = (dates[i].getTime() - dates[i - 1].getTime()) / 1000;
      if (dt > 0 && dt < 600) { intervalos++; if (dt >= 10 && dt <= 120) regulares++; }
    }
    const cadencia = intervalos ? Math.round((regulares / intervalos) * 100) : 0;

    // Score de suspeita (0–100), heurístico:
    //   madrugada em ≥3 dias e ≥15% das ações → forte; span ≥18h → forte; cadência ≥60% → médio.
    let score = 0;
    if (diasComMadrugada.size >= 3 && madrugadaPct >= 15) score += 45;
    else if (diasComMadrugada.size >= 2 && madrugadaPct >= 10) score += 20;
    if (spanMedio >= 18) score += 30; else if (spanMedio >= 15) score += 15;
    if (cadencia >= 60) score += 25; else if (cadencia >= 40) score += 10;
    score = Math.min(100, score);

    const p = u.planet;
    rows.push({
      user: u.username,
      coord: p ? `${p.galaxy}:${p.system}:${p.slot}` : "—",
      planeta: p?.name ?? "—",
      acoes: total, madrugada, madrugadaPct, diasMadrugada: diasComMadrugada.size,
      spanMedio, cadencia, score,
    });
  }

  rows.sort((a, b) => b.score - a.score);
  console.log(`\n=== DETECÇÃO DE BOT — últimos ${dias} dias (${logs.length} ações, ${rows.length} contas) ===`);
  console.log(`(score alto = padrão suspeito; NÃO é prova. Revise antes de agir.)\n`);
  console.log(`SCORE  AÇÕES  MADRUGADA     SPAN/dia  CADÊNCIA  CONTA`);
  for (const r of rows) {
    const flag = r.score >= 70 ? "🔴" : r.score >= 40 ? "🟡" : "  ";
    const mad = `${r.madrugada} (${r.madrugadaPct}%, ${r.diasMadrugada}d)`.padEnd(13);
    console.log(`${flag}${String(r.score).padStart(3)}  ${String(r.acoes).padStart(5)}  ${mad}  ${String(r.spanMedio).padStart(3)}h     ${String(r.cadencia).padStart(3)}%     ${r.user} (${r.coord} "${r.planeta}")`);
  }
  console.log(`\nLegenda: MADRUGADA = ações 00h–06h BRT (nº, % do total, nº de dias) · SPAN = horas ativas/dia · CADÊNCIA = % de intervalos 10–120s (polling).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
