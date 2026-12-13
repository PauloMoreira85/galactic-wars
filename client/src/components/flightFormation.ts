import { shipClassOf } from "../shipClass";
import { shipModels } from "../shipModels";
import type { RouteProps } from "./Route3D";

// Escala visual relativa. Mantém os caças legíveis mesmo junto de naves-mãe.
const size: Record<string, number> = { Ca:.34, Co:.43, Fr:.54, De:.66, Cr:.81, Na:1 };

export function flightFormation({units, models, count}: RouteProps) {
  const limit = Math.min(5, count ?? 3);
  if (limit <= 0) return [];
  const candidates = (units ? Object.keys(units) : [...new Set(models)])
    .filter(name => size[shipClassOf(name)] && (!units || units[name] > 0))
    .map(name => ({name, scale:size[shipClassOf(name)], total:units?.[name] ?? limit, shown:0}))
    .sort((a,b) => b.scale-a.scale || b.total-a.total ||
      Number(shipModels.has(b.name))-Number(shipModels.has(a.name)));

  const formation: {name?:string; scale:number}[] = [];
  if (!candidates.length) return [{name:undefined, scale:1}];
  // A maior classe lidera. Distribui os outros lugares proporcionalmente ao efetivo.
  while (formation.length < limit) {
    let chosen = candidates[0];
    if (formation.length) {
      const available = candidates.filter(c => c.shown < c.total);
      if (!available.length) break;
      chosen = available.reduce((a,b) => {
        const delta = b.total/(b.shown+1) - a.total/(a.shown+1);
        return delta > 0 || (delta === 0 && b.shown < a.shown) ? b : a;
      });
    }
    chosen.shown++;
    formation.push({name:chosen.name, scale:chosen.scale});
  }
  // Enquadra grupos leves e reserva espaço quando há várias naves pesadas.
  const largestEscort = Math.max(0, ...formation.slice(1).map(ship => ship.scale));
  const zoom = Math.min(1.85, 1/formation[0].scale, largestEscort ? .62/largestEscort : Infinity);
  return formation.map(ship => ({...ship, scale:ship.scale*zoom}));
}
