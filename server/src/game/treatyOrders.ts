import type { GalaxyTreaty, Prisma } from "@prisma/client";
import { radarVisibleCount } from "./catalog.js";
import { defenderIds } from "./combat.js";
import { parseTech } from "./fleet.js";
import { recallTiming, refundDepartureIn } from "./fleetRefund.js";
import { galaxyId, galaxyWhere } from "./geo.js";
import { addNews } from "./news.js";
import { sabotageRefund } from "./sabotage.js";
import { travelReductionTicks } from "./tech.js";
import { pair, treatyInForce } from "./treaties.js";
import { parseUnits } from "./unitmap.js";

// Na assinatura imediata basta o par assinado. Na virada, verificar todos os
// vigentes também cobre ordens antigas e planetas que mudaram de sistema.
export async function enforceTreaties(tx: Prisma.TransactionClient, tick: number, signed?: GalaxyTreaty[]) {
  const treaties = signed ?? await tx.galaxyTreaty.findMany({ where: { status: "active" } });
  const active = treaties.filter(t => treatyInForce(t, tick));
  if (!active.length) return;
  const pairs = new Set(active.map(t => pair(t.galaxyA, t.galaxyB).join(":")));
  const systems = new Set(active.flatMap(t => [t.galaxyA, t.galaxyB]));
  const planets = await tx.planet.findMany({
    where: { OR: Array.from(systems, galaxyWhere) },
    select: { id: true, galaxy: true, system: true, slot: true, tech: true },
  });
  const owners = new Map(planets.map(p => [p.id, p]));
  const ids = [...owners.keys()];
  function covered(ownerId: string, order: { targetGalaxy: number; targetSystem: number }) {
    const p = owners.get(ownerId);
    if (!p) return false;
    const a = galaxyId(p.galaxy, p.system);
    const b = galaxyId(order.targetGalaxy, order.targetSystem);
    return pairs.has(pair(a, b).join(":"));
  }

  const attacks = await tx.fleet.findMany({ where: {
    ownerPlanetId: { in: ids }, mission: "attack", status: { in: ["scheduled", "outbound", "engaged"] },
  } });
  const notified = new Set<string>();
  for (const f of attacks) {
    if (!covered(f.ownerPlanetId, f)) continue;
    const owner = owners.get(f.ownerPlanetId)!;
    const coord = `${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`;
    const { immediate, back } = recallTiming(f, tick, travelReductionTicks(parseTech(owner.tech)));
    if (immediate) {
      const fuel = await refundDepartureIn(tx, f);
      if (fuel === null) continue;
      await addNews(owner.id, tick, `Pacto de não agressão. Ataque de ${f.name} a ${coord} cancelado. Combustível devolvido (${fuel} P).`, tx);
    } else {
      // Só muda a viagem. Naves sobreviventes, espólio e relatórios ficam intactos.
      await tx.fleet.update({ where: { id: f.id }, data: {
        status: "returning", battleState: null, departTick: tick, arriveTick: tick + back,
      } });
      await addNews(owner.id, tick, `Pacto de não agressão. ${f.name} recuou de ${coord} e volta à base no tick #${tick + back}.`, tx);
    }

    // Não denunciar agendamentos nem revelar uma frota oculta ao radar.
    const source = `${owner.galaxy}:${owner.system}`;
    const route = `${source}>${coord}`;
    if (f.status === "scheduled" || f.fake || radarVisibleCount(parseUnits(f.units)) === 0 || notified.has(route)) continue;
    const target = planets.find(p => p.galaxy === f.targetGalaxy && p.system === f.targetSystem && p.slot === f.targetSlot);
    if (!target) continue;
    notified.add(route);
    const notice = `O sistema ${source} suspendeu o ataque a ${coord} por causa do pacto de não agressão.`;
    await addNews(target.id, tick, notice, tx);
    for (const id of await defenderIds(tx, target, tick, target.id)) await addNews(id, tick, notice, tx);
  }

  const orders = await tx.sabotageOrder.findMany({ where: { saboteurPlanetId: { in: ids } } });
  for (const o of orders) {
    if (!covered(o.saboteurPlanetId, o)) continue;
    const refund = sabotageRefund(o, tick);
    await tx.sabotageOrder.delete({ where: { id: o.id } });
    if (refund) await tx.planet.update({ where: { id: o.saboteurPlanetId }, data: { plutonium: { increment: refund } } });
    const coord = `${o.targetGalaxy}:${o.targetSystem}:${o.targetSlot}`;
    await addNews(o.saboteurPlanetId, tick,
      `Pacto de não agressão. Sabotagem em ${coord} cancelada. ${refund ? `Reembolso de ${refund} P.` : "Sem saldo a devolver."}`, tx);
  }
}
