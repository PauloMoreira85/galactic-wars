import type { Request, Response } from "express";
import { prisma, withWrite } from "../db.js";
import { isClassic } from "./mapLayout.js";
import { PUSH_ENABLED } from "./push.js";
import { TECH_BY_KEY } from "./tech.js";

export const DAY_MS = 86_400_000;
export const HISTORY_DAYS = 14;
const triggers = {
  incoming: "ataque", infiltration: "noticia", researchDone: "build", buildingDone: "build",
} as const;
type Trigger = keyof typeof triggers;
const commands = {
  "/fleets/:id/recall": "recall", "/fleets/:id/load": "load", "/fleets/transfer": "transfer",
  "/associado/shield": "shield", "/roids/build": "roids", "/units/build": "ships",
  "/agents/build": "agents", "/sabotage": "sabotage", "/spy": "spy",
  "/queue/:id/cancel": "cancel", "/sabotage/cancel": "abort",
} as const;
type Command = (typeof commands)[keyof typeof commands] | "attack" | "defend" | "building" | "research";
export type EventKind = Trigger | Command;

function command(req: Request): Command | undefined {
  const route = req.route?.path;
  if (route === "/upgrade") return TECH_BY_KEY[req.body?.key]?.kind;
  if (route === "/fleets/:id/dispatch") {
    if (req.body?.launchDelay) return;
    return req.body?.mission === "transport" ? "defend" : "attack";
  }
  return commands[route as keyof typeof commands];
}

// Uma indisponibilidade da coleta não deve interferir em ordens, notícias ou ticks.
// Nunca aguardar estes trabalhos dentro da fila do motor.
let lastWarning = 0;
function background(job: () => Promise<unknown>) {
  void withWrite(job).catch(() => {
    if (Date.now() - lastWarning > 60_000) {
      lastWarning = Date.now();
      console.warn("[monitor] Falha ao registrar atividade. Confira a migração e o banco do Clássico.");
    }
  });
}

export function observeOrder(req: Request, res: Response, planetId: string, tick: number, at: Date) {
  if (!isClassic || tick <= 0 || req.method !== "POST") return;
  // Usa o momento da chegada, antes de autenticar e esperar o SQLite. A rota
  // resolvida e o resultado só estão disponíveis depois de executar a ordem.
  res.once("finish", () => {
    if (res.statusCode < 200 || res.statusCode >= 300 || res.locals.cancelledSchedule) return;
    const kind = command(req);
    if (kind) background(() => prisma.automationEvent.create({data: {planetId, tick, kind, at}}));
  });
}

// Disparar somente quando o aviso for disponibilizado ao próprio jogador.
// Uma inscrição push indica possibilidade de notificação, nunca comprova entrega.
export function observeAlert(planetId: string, tick: number, kind: Trigger) {
  if (!isClassic || tick <= 0) return;
  const at = new Date();
  background(async () => {
    const planet = await prisma.planet.findUnique({
      where: {id: planetId},
      select: {isBot: true, userId: true, user: {select: {lastSeen: true, notifOff: true}}},
    });
    if (!planet || planet.isBot) return;
    const recent = at.getTime() - planet.user.lastSeen.getTime() <= 120_000;
    let disabled: unknown = [];
    try { disabled = JSON.parse(planet.user.notifOff ?? "[]"); } catch { /* padrão do push */ }
    const push = PUSH_ENABLED && !(Array.isArray(disabled) && disabled.includes(triggers[kind])) &&
      !!await prisma.pushSubscription.findFirst({where: {userId: planet.userId}, select: {id: true}});
    await prisma.automationEvent.create({data: {planetId, tick, kind, at, recent, push}});
  });
}

export function expireAutomationEvents() {
  if (isClassic) background(() => prisma.automationEvent.deleteMany({
    where: {at: {lt: new Date(Date.now() - HISTORY_DAYS * DAY_MS)}},
  }));
}
