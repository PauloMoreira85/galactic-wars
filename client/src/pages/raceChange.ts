import { IS_RUR, type PlanetView } from "../api";

// A confirmação vale só para as encomendas presentes nesta versão da tela.
export function raceChangePreview(view:PlanetView) {
  const {preparing, tickNumber, roundStartAt} = view.game;
  if (IS_RUR || !preparing || tickNumber !== 0 || !roundStartAt) return;
  const ships = view.queue.filter(order => order.kind === "ship");
  const byModel = new Map<string, number>();
  for (const order of ships) {
    const model = order.shipClass ?? "nave";
    byModel.set(model, (byModel.get(model) ?? 0) + order.quantity);
  }
  const models = [...byModel].map(([name, count]) => count.toLocaleString("pt-BR")+"× "+name);
  const resources = (["metalium", "carbonum", "plutonium"] as const).map(key => {
    const total = ships.reduce((sum, order) => sum + (order.refund?.[key] ?? 0), 0);
    return total ? total.toLocaleString("pt-BR")+" de "+key[0].toUpperCase()+key.slice(1) : "";
  }).filter(Boolean);
  return {
    preparation: { roundStartAt, shipOrderIds: ships.map(order => order.id) },
    warning: ships.length
      ? "A troca cancela as naves em produção ("+models.join(", ")+"). Reembolso integral de "+new Intl.ListFormat("pt-BR").format(resources)+"."
      : "",
  };
}
