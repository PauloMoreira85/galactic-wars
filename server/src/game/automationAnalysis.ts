import type { AutomationEvent } from "@prisma/client";
import type { EventKind } from "./automationLog.js";

type Sample = Pick<AutomationEvent, "at" | "kind" | "tick" | "recent" | "push">;
const labels: Record<EventKind, string> = {
  incoming: "Ataque no radar", infiltration: "Alerta de sabotagem",
  researchDone: "Pesquisa concluída", buildingDone: "Construção concluída",
  recall: "Recuo de frota", load: "Composição de frota", transfer: "Transferência de naves",
  attack: "Envio de ataque", defend: "Envio de defesa", shield: "Ativação de escudo",
  roids: "Ativação de roids", ships: "Produção de naves", agents: "Treino de agentes",
  sabotage: "Envio de sabotagem", spy: "Espionagem", cancel: "Cancelamento de ordem",
  abort: "Cancelamento de sabotagem", research: "Nova pesquisa", building: "Nova construção",
};
const label = (e: Sample) => labels[e.kind as EventKind];
const time = (e: Sample) => e.at.getTime();
const hour = (ms: number) => Math.floor(ms / 3_600_000) - 3; // Brasília
const day = (ms: number) => Math.floor(hour(ms) / 24);
const daysOf = (times: number[]) => new Set(times.map(day)).size;
const defensive = new Set(["recall", "load", "transfer", "shield"]);
const FAST_MS = 5000;
const WINDOW_MS = 300_000;
type Pair = {alert: Sample; action?: Sample; recent: boolean; delay?: number};
type Reason = {title: string; detail: string; points: number; times: number[]};

function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a,b) => a-b);
  const mid = Math.floor(values.length/2);
  return Math.round((values[mid] + values[Math.floor((values.length-1)/2)])/2);
}

// Entrada em ordem cronológica. Correlação temporal não demonstra intenção.
// Uma onda de avisos de perigo conta uma vez, sempre desde o primeiro aviso.
// Cada ordem pode responder a no máximo um aviso da categoria correspondente.
export function analyzeAutomation(events: Sample[]) {
  const actions: Sample[] = [], pairs: Pair[] = [];
  const pending = new Map<string, Pair>();
  const hours = new Map<number, Set<number>>();
  const denseDays: number[] = [];
  for (const e of events) {
    if (!Object.hasOwn(labels, e.kind)) continue;
    const ms = time(e);
    const threat = e.kind === "incoming" || e.kind === "infiltration";
    const queue = e.kind === "researchDone" ? "research" : e.kind === "buildingDone" ? "building" : null;
    if (threat || queue) {
      const key = queue ?? "threat";
      const prev = pending.get(key);
      if (prev && ms - time(prev.alert) < 60_000) continue;
      const last = actions.at(-1);
      const pair = {alert: e, recent: e.recent || !!(last && ms-time(last) <= 120_000)};
      pairs.push(pair);
      pending.set(key, pair);
      continue;
    }
    actions.push(e);
    const d = day(ms);
    if (!hours.has(d)) hours.set(d, new Set());
    const active = hours.get(d)!;
    if (active.size === 17 && !active.has(hour(ms))) denseDays.push(ms);
    active.add(hour(ms));
    const pair = pending.get(defensive.has(e.kind) ? "threat" : e.kind);
    if (pair && !pair.action) {
      const delay = ms - time(pair.alert);
      if (delay > 0 && delay <= WINDOW_MS) {
        pair.action = e;
        pair.delay = delay;
      }
    }
  }

  const reasons: Reason[] = [];
  function reactionSignal(queue: boolean) {
    const group = pairs.filter(p => p.alert.kind.endsWith("Done") === queue);
    const fast = group.filter(p => p.delay != null && p.delay <= FAST_MS);
    const times = fast.map(p => time(p.alert));
    const days = daysOf(times);
    if (fast.length < 5 || days < 3 || fast.length < group.length * 0.6) return;
    const context = fast.filter(p => p.recent || p.alert.push).length;
    const reduced = context >= fast.length/2;
    reasons.push({
      title: queue ? "Reinício rápido da mesma fila" : "Ordens rápidas após alertas",
      detail: fast.length+" de "+group.length+" avisos seguidos por uma ordem em até 5 s, em "+days+
        " dias. Em "+context+" casos havia atividade recente ou push possível."+
        (reduced ? " Peso reduzido por esse contexto." : ""),
      points: queue ? (reduced ? 10 : 20) : (reduced ? 25 : 45), times,
    });
  }
  reactionSignal(false);
  reactionSignal(true);

  // Exigir séries consecutivas com o mesmo intervalo, e não apenas ações
  // dentro de uma faixa ampla de tempo. Uma série longa não vale várias séries.
  const regular: number[] = [];
  let lastRegularSeconds = 0;
  const sequences = new Map<string, {name: string; times: number[]}>();
  let period = 0, run = 0;
  for (let i=1; i<actions.length; i++) {
    const prev = actions[i-1], cur = actions[i];
    const gap = time(cur)-time(prev);
    if (gap < 10_000 || gap > 600_000) run = 0;
    else if (!run || Math.abs(gap-period) > 1000) { run = 1; period = gap; }
    else if (++run === 5) {
      regular.push(time(cur));
      lastRegularSeconds = Math.round(period/1000);
    }

    if (i < 2 || gap < 2000 || gap > 90_000) continue;
    const first = actions[i-2];
    const firstGap = time(prev)-time(first);
    if (firstGap < 2000 || firstGap > 90_000 || new Set([first.kind,prev.kind,cur.kind]).size !== 3) continue;
    const key = [first.kind,prev.kind,cur.kind,Math.round(firstGap/1000),Math.round(gap/1000)].join("/");
    const sample = sequences.get(key) ?? {
      name: label(first)+" → "+Math.round(firstGap/1000)+" s → "+label(prev)+" → "+Math.round(gap/1000)+" s → "+label(cur),
      times: [],
    };
    sample.times.push(time(cur));
    sequences.set(key, sample);
  }
  if (daysOf(regular) >= 3) reasons.push({
    title: "Intervalos regulares", points: 35, times: regular,
    detail: regular.length+" séries de 5 ou mais intervalos seguidos (±1 s) em "+daysOf(regular)+
      " dias. Intervalo mais recente de cerca de "+lastRegularSeconds+" s.",
  });
  const pattern = [...sequences.values()].filter(s => s.times.length >= 5 && daysOf(s.times) >= 3)
    .sort((a,b) => b.times.length-a.times.length)[0];
  if (pattern) reasons.push({
    title: "Sequência repetida", points: 25, times: pattern.times,
    detail: pattern.name+". Mesmos intervalos em segundos, "+pattern.times.length+" vezes em "+daysOf(pattern.times)+" dias.",
  });
  // Não pontuar madrugada, volume isolado ou a distância entre dois acessos.
  if (reasons.length && denseDays.length >= 3) reasons.push({
    title: "Atividade distribuída pelo dia", points: 10,
    detail: "Ordens em 18 ou mais horas distintas em "+denseDays.length+" dias.",
    times: denseDays,
  });

  const score = Math.min(100, reasons.reduce((sum,r) => sum+r.points,0));
  const delays = pairs.flatMap(p => p.delay == null ? [] : [p.delay]);
  return {
    score, days: hours.size, orders: actions.length, alerts: pairs.length, matches: delays.length,
    medianMs: median(delays), last: actions.length ? time(actions[actions.length-1]) : null,
    reasons: reasons.map(r => ({...r, times: r.times.slice(-5).reverse()})),
    timeline: pairs.slice(-20).reverse().map(p => ({
      at: time(p.alert), tick: p.alert.tick, alert: label(p.alert), recent: p.recent, push: p.alert.push,
      order: p.action ? label(p.action) : null, delay: p.delay ?? null,
    })),
  };
}
