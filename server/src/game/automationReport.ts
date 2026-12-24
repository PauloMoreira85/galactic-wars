import { prisma } from "../db.js";
import { analyzeAutomation } from "./automationAnalysis.js";
import { DAY_MS, HISTORY_DAYS } from "./automationLog.js";
import { isClassic } from "./mapLayout.js";
import { onMap } from "./standings.js";

const MAX_EVENTS = 50_000;

// O processamento só acontece na consulta administrativa, fora do motor de ticks.
export async function automationReport(days: number, now = Date.now()) {
  if (!isClassic || !Number.isInteger(days) || days < 1 || days > HISTORY_DAYS) {
    throw new Error("Consulta indisponível para esse universo ou período.");
  }
  const players = {...onMap, isBot: false, pendingDeleteTick: 0};
  const [planets, events] = await prisma.$transaction([
    prisma.planet.findMany({
      where: players,
      select: {id: true, name: true, galaxy: true, system: true, slot: true, user: {select: {username: true}}},
    }),
    prisma.automationEvent.findMany({
      where: {planet: players, at: {gte: new Date(now - days*DAY_MS), lte: new Date(now)}},
      select: {planetId: true, kind: true, at: true, tick: true, recent: true, push: true},
      orderBy: [{at: "desc"}, {id: "desc"}], take: MAX_EVENTS + 1,
    }),
  ]);
  const truncated = events.length > MAX_EVENTS;
  if (truncated) events.pop();
  const history = new Map<string, typeof events>();
  for (const event of events.reverse()) {
    if (!history.has(event.planetId)) history.set(event.planetId, []);
    history.get(event.planetId)!.push(event);
  }
  const rows = planets.map(p => {
    const analysis = analyzeAutomation(history.get(p.id) ?? []);
    return {
      id: p.id, commander: p.user.username, planet: p.name, coords: [p.galaxy,p.system,p.slot].join(":"),
      ...analysis,
      status: analysis.score >= 40 ? "review" : analysis.score > 0 ? "watch" :
        analysis.days < 3 ? "sample" : "normal",
    };
  }).sort((a,b) => b.score-a.score || b.orders-a.orders || a.commander.localeCompare(b.commander,"pt-BR"));
  return {now, days, truncated, firstAt: events[0]?.at.getTime() ?? null, rows};
}
