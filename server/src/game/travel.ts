// Sistema de viagem (TEC) — canônico.
// TEC base por classe no mesmo sistema. A frota viaja na velocidade da nave mais lenta.
//
// O TEC MÍNIMO (com toda a tecnologia de deslocamento pesquisada) tem de bater com
// a tabela de unidades (unitTable.ts), por classe:
//   Caça=2 · Corveta=3 · Fragata=4 · Destroyer=4 · Cruzador=5 · Nave-mãe=5.
// A árvore de Deslocamento tem 4 construções e a redução vale a MAIOR (−1/−2/−3/−4,
// não soma), então a redução máxima real é −4. Logo a BASE (sem propulsão) = tabela + 4:
//   Ca 6-4=2 · Co 7-4=3 · Fr 8-4=4 · De 8-4=4 · Cr 9-4=5 · Na 9-4=5.
// Quem NÃO pesquisou deslocamento fica mais lento que o mínimo da tabela.
// Roider segue a classe real da nave (Fr/Co/Cr…), então a entrada Ro é só fallback.

import { unitTableYear, type ClasseCode } from "./unitTable.js";
import { unitByName } from "./catalog.js";
import type { UnitMap } from "./unitmap.js";
import { galaxyDecompose } from "./geo.js";

const BASE_TEC: Record<ClasseCode, number> = { Ca: 6, Co: 7, Fr: 8, De: 8, Cr: 9, Na: 9, Ro: 8 };
const MAX_PROPULSAO_REDUCTION = 4;

export function effectiveTec(classe: ClasseCode, propulsaoLevel: number, minimum?: number): number {
  const red = Math.min(MAX_PROPULSAO_REDUCTION, Math.max(0, propulsaoLevel));
  // Em 2010 a Rainha possui TEC próprio, diferente das demais naves-mãe.
  const base = unitTableYear === 2010 && minimum != null ? minimum + MAX_PROPULSAO_REDUCTION : BASE_TEC[classe];
  return Math.max(1, base - red);
}

// Mesmo sistema +0, mesmo braço ou anel +2, mudança de ambos +4.
export function galaxyPenalty(a: number, b: number): 0 | 2 | 4 {
  if (a === b) return 0;
  const from = galaxyDecompose(a), to = galaxyDecompose(b);
  return from.setor === to.setor || from.paralelo === to.paralelo ? 2 : 4;
}

export function baseFuel(units: UnitMap): number {
  return Object.entries(units).reduce((sum,[name,count]) =>
    sum + count * (unitByName(name)?.comb ?? 0), 0);
}

// Plutonium é inteiro. Aplicar a proporção uma única vez sobre a frota inteira.
export function fuelByDistance(units: UnitMap) {
  const full = baseFuel(units);
  return { 0: Math.ceil(full / 2), 2: Math.ceil(full * 3 / 4), 4: full };
}

// TEC da frota = da nave mais lenta (maior TEC efetivo).
export function fleetTec(units: UnitMap, propulsaoLevel: number): number {
  let max = 0;
  for (const name of Object.keys(units)) {
    if (units[name] <= 0) continue;
    const u = unitByName(name);
    if (!u) continue;
    max = Math.max(max, effectiveTec(u.classe, propulsaoLevel, u.tec));
  }
  return max || 1;
}

// Tempo total de viagem (ticks) = TEC da frota + penalidade de distância.
export function travelTime(originGalaxy: number, targetGalaxy: number, units: UnitMap, propulsaoLevel: number): number {
  return Math.max(1, fleetTec(units, propulsaoLevel) + galaxyPenalty(originGalaxy, targetGalaxy));
}
