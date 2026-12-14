import type { Fleet } from "@prisma/client";
import { prisma } from "../db.js";
import { baseFuel } from "./travel.js";
import { parseUnits } from "./unitmap.js";

// O cancelamento e o crédito são inseparáveis. Só uma chamada pode cancelar a partida.
export async function refundDeparture(fleet: Fleet) {
  const fuel = fleet.fuelPaid ?? baseFuel(parseUnits(fleet.units));
  return prisma.$transaction(async tx => {
    const result = await tx.fleet.updateMany({
      where: { id: fleet.id, status: fleet.status, departTick: fleet.departTick, arriveTick: fleet.arriveTick },
      data: { status: "idle", departTick: 0, arriveTick: 0, launchTick: 0, travelTicks: 0, fuelPaid: null,
        capMetalium: 0, capCarbonum: 0, capPlutonium: 0 },
    });
    if (!result.count) return null;
    await tx.planet.update({ where: { id: fleet.ownerPlanetId }, data: { plutonium: { increment: fuel } } });
    return fuel;
  });
}
