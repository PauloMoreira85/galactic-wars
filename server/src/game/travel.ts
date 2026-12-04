// Sistema de viagem (TEC) — canônico.
// TEC base por classe (dentro da galáxia, SEM propulsão); Propulsão reduz até -4.
// Distância: mesmo setor OU paralelo = +2; resto = +4. Frota viaja na nave mais lenta.
//
// O TEC MÍNIMO (com toda a tecnologia de deslocamento pesquisada) tem de bater com
// a tabela de unidades (unitTable.ts), por classe:
//   Caça=2 · Corveta=3 · Fragata=4 · Destroyer=4 · Cruzador=5 · Nave-mãe=5.
// A árvore de Deslocamento tem SÓ 2 construções que reduzem viagem (−1 cada),
// então a redução máxima real é −2. Logo a BASE (sem propulsão) = tabela + 2:
//   Ca 4-2=2 · Co 5-2=3 · Fr 6-2=4 · De 6-2=4 · Cr 7-2=5 · Na 7-2=5.
// Roider segue a classe real da nave (Fr/Co/Cr…), então a entrada Ro é só fallback.

import type { ClasseCode } from "./unitTable.js";
import { unitByName } from "./catalog.js";
import type { UnitMap } from "./unitmap.js";
import { galaxyDecompose } from "./geo.js";

const BASE_TEC: Record<ClasseCode, number> = { Ca: 4, Co: 5, Fr: 6, De: 6, Cr: 7, Na: 7, Ro: 6 };
const MAX_PROPULSAO_REDUCTION = 2;

export function effectiveTec(classe: ClasseCode, propulsaoLevel: number): number {
  const red = Math.min(MAX_PROPULSAO_REDUCTION, Math.max(0, propulsaoLevel));
  return Math.max(1, BASE_TEC[classe] - red);
}

// Penalidade de distância entre duas galáxias (recebe os IDS de galaxyId()):
// mesma galáxia = 0 · mesmo setor OU mesmo paralelo (mesma linha/coluna da grade) = +2
// · resto do universo = +4.
export function galaxyPenalty(a: number, b: number): number {
  if (a === b) return 0; // mesma galáxia
  const A = galaxyDecompose(a), B = galaxyDecompose(b);
  if (A.setor === B.setor || A.paralelo === B.paralelo) return 2; // mesmo setor ou paralelo
  return 4;
}

// TEC da frota = da nave mais lenta (maior TEC efetivo).
export function fleetTec(units: UnitMap, propulsaoLevel: number): number {
  let max = 0;
  for (const name of Object.keys(units)) {
    if (units[name] <= 0) continue;
    const u = unitByName(name);
    if (!u) continue;
    max = Math.max(max, effectiveTec(u.classe, propulsaoLevel));
  }
  return max || 1;
}

// Tempo total de viagem (ticks) = TEC da frota + penalidade de distância.
export function travelTime(originGalaxy: number, targetGalaxy: number, units: UnitMap, propulsaoLevel: number): number {
  return Math.max(1, fleetTec(units, propulsaoLevel) + galaxyPenalty(originGalaxy, targetGalaxy));
}
