import type { Fleet, Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { baseFuel, travelTime } from "./travel.js";
import { galaxyId } from "./geo.js";
import { parseUnits } from "./unitmap.js";

// A prévia, o recuo manual e o pacto usam o mesmo tempo de volta.
export function recallTiming(f: Fleet, tick: number, prop: number) {
  const enRoute = f.status === "outbound" && tick < f.arriveTick;
  const immediate = f.status === "scheduled" || (enRoute && tick <= f.departTick);
  const back = immediate ? 0 : enRoute ? tick - f.departTick :
    f.travelTicks || travelTime(galaxyId(f.targetGalaxy, f.targetSystem), galaxyId(f.originGalaxy, f.originSystem), parseUnits(f.units), prop);
  return { immediate, back };
}

// A mesma transação pode incluir a assinatura do pacto ou a revisão da partida.
export async function refundDepartureIn(tx: Prisma.TransactionClient, fleet: Fleet) {
  const fuel = fleet.fuelPaid ?? baseFuel(parseUnits(fleet.units));
  const result = await tx.fleet.updateMany({
    where: { id: fleet.id, status: fleet.status, departTick: fleet.departTick, arriveTick: fleet.arriveTick },
    data: { status: "idle", departTick: 0, arriveTick: 0, launchTick: 0, travelTicks: 0, fuelPaid: null,
      capMetalium: 0, capCarbonum: 0, capPlutonium: 0 },
  });
  if (!result.count) return null;
  await tx.planet.update({ where: { id: fleet.ownerPlanetId }, data: { plutonium: { increment: fuel } } });
  return fuel;
}

export function refundDeparture(fleet: Fleet) {
  return prisma.$transaction(tx => refundDepartureIn(tx, fleet));
}
