import { config } from "../config.js";
import { RUR_BOTS_PER_GALAXY, RUR_PREFILL } from "./constants.js";
import { galaxyId, NUM_PARALELOS, NUM_SETORES, PUBLIC_GALAXIES } from "./geo.js";

export const isClassic = !config.dailySchedule && !RUR_PREFILL && RUR_BOTS_PER_GALAXY === 0;

// Anexar setores preserva todos os IDs, inclusive os usados por votos, fóruns e pactos.
// Cadastro comum e auto-exílio continuam na faixa pública original (1 a 30).
export const MAP_SECTORS = NUM_SETORES + (isClassic ? 2 : 0);
export const MAP_SYSTEMS = MAP_SECTORS * NUM_PARALELOS;
export const AI_SYSTEMS = isClassic ? [galaxyId(6,1), galaxyId(6,2), galaxyId(7,1), galaxyId(7,2)] : [];

export function reservedFor(id: number): "ia" | "private" | undefined {
  if (id <= PUBLIC_GALAXIES || id > MAP_SYSTEMS) return undefined;
  return AI_SYSTEMS.includes(id) ? "ia" : "private";
}
