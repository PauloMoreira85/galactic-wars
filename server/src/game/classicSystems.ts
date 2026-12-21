import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { config } from "../config.js";
import { RUR_BOTS_PER_GALAXY, RUR_PREFILL, SLOTS_PER_SYSTEM, STARTING } from "./constants.js";
import { galaxyWhere } from "./geo.js";
import { RACE_KEYS } from "./races.js";

export const HUMAN_SLOTS = 3;
export const BOT_SLOTS = [4, 5] as const;
export const isClassic = !config.dailySchedule && !RUR_PREFILL && RUR_BOTS_PER_GALAXY === 0;
export function mixedSystems(state?: { classicBots: boolean } | null): state is {classicBots:true} {
  return isClassic && !!state?.classicBots;
}
export const humanSlots = (mixed: boolean) => mixed ? HUMAN_SLOTS : SLOTS_PER_SYSTEM;
export const totalSlots = (mixed: boolean) => mixed ? HUMAN_SLOTS + BOT_SLOTS.length : SLOTS_PER_SYSTEM;

// Em um sistema misto, os bots comuns ficam sempre nos slots 4 e 5.
export function autonomousSlot(p: {isBot:boolean;slot:number}) {
  return p.isBot && p.slot>=1 && p.slot<=HUMAN_SLOTS;
}

export async function createClassicBot(tx:Prisma.TransactionClient, systemId:number, slot:number,
  tick:number, name:string, profile:string, race:string) {
  const uid=randomUUID();
  await tx.user.create({data:{
    username: "IA " + name + " " + uid.slice(0,4),
    email: uid+"@bots.invalid", password:"!bot-no-login!", lastSeen:new Date(0), race,
    planet:{create:{
      ...galaxyWhere(systemId),slot,...STARTING,createdTick:tick,name:name+" [IA]",
      isBot:true,botActive:true,botProfile:profile,
    }},
  }});
}

// Os planetas automáticos nascem junto com o primeiro humano, na mesma transação.
// A abertura de um sistema novo durante o round também respeita a proteção individual.
export async function ensureClassicBots(tx: Prisma.TransactionClient, systemId: number, tick: number) {
  const coords = galaxyWhere(systemId);
  const occupants = await tx.planet.findMany({where:coords, select:{isBot:true,slot:true}});
  if (!occupants.some(p => !p.isBot)) return;
  if (occupants.some(p => p.slot < 1 || p.slot > totalSlots(true) || p.isBot !== (p.slot > HUMAN_SLOTS))) {
    throw new Error("Ocupação incompatível com o formato de três jogadores e dois bots.");
  }
  for (const slot of BOT_SLOTS) {
    if (occupants.some(p => p.slot === slot)) continue;
    const attack = slot === BOT_SLOTS[0];
    const name = (attack ? "Vórtice" : "Bastião") + " " + systemId;
    await createClassicBot(tx,systemId,slot,tick,name,attack?"raider":"turtle",
      RACE_KEYS[Math.floor(Math.random()*RACE_KEYS.length)]);
  }
}
