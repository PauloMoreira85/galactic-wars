import { shipClassOf } from "../shipClass";
import { shipModels } from "../shipModels";
import type { RouteProps } from "./Route3D";

// Escala visual relativa. Mantém os caças legíveis mesmo junto de naves-mãe.
const size: Record<string, number> = { Ca:.34, Co:.43, Fr:.54, De:.66, Cr:.81, Na:1 };
export function hullScale(name:string){return size[shipClassOf(name)] ?? .6;}

export function flightFormation({units, models, count}: RouteProps) {
  const limit = Math.min(5, count ?? 3);
  if (limit <= 0) return [];
  const candidates = (units ? Object.keys(units) : [...new Set(models)])
    .filter(name => size[shipClassOf(name)] && (!units || units[name] > 0))
    .map(name => ({name, scale:size[shipClassOf(name)], total:units?.[name] ?? limit, shown:0}))
    .sort((a,b) => b.scale-a.scale || b.total-a.total ||
      Number(shipModels.has(b.name))-Number(shipModels.has(a.name)));

  const formation: {name?:string; scale:number}[] = [];
  if (!candidates.length) return units && !Object.values(units).some(n=>n>0) ? [] : [{name:undefined, scale:1}];
  // A maior classe lidera. Distribui os outros lugares proporcionalmente ao efetivo.
  while (formation.length < limit) {
    let chosen = candidates[0];
    if (formation.length) {
      const available = candidates.filter(c => c.shown < c.total);
      if (!available.length) break;
      // Mostra cada modelo presente antes de repetir as escoltas.
      chosen = available.find(c=>!c.shown) ?? available.reduce((a,b) => {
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

// Coordenadas locais da esquadrilha. A líder aponta para +Z.
// O relógio é o da cena, para que pausa e busca reproduzam a mesma pose.
export function wingPose(index:number, progress:number) {
  const row=Math.ceil(index/2), side=index%2 ? -1 : 1;
  const t=Math.min(1,Math.max(0,(progress-.021*index)/.16));
  const open=t*t*(3-2*t);
  const approach=Math.min(1,Math.max(0,Math.max(.42-progress,progress-.55)/.12));
  const orbit=approach*approach*(3-2*approach);
  return {
    lateral:side*row*(.32+(.39-.29*orbit)*open),
    lift:row*(.16+.06*side+.13*orbit)+.15*Math.sin(Math.PI*t),
    trail:row*(1.08-.42*open+.21*orbit*open)+.14*(index%2)*(1-open),
    roll:row ? side*.48*Math.sin(Math.PI*t) : 0,
    thrust:open
  };
}
