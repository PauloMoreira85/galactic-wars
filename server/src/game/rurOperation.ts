import type { Fleet, Planet, Prisma } from "@prisma/client";
import { parseUnits, totalUnits } from "./unitmap.js";
import { startingPlanet } from "./round.js";
import { planetScore } from "./score.js";

type Owner = Pick<Planet, "id" | "progressResetAt">;

// "engaged" é um relatório por atacante, alvo e tick de combate. Uma
// guarnição e o espelho de defesa aliada também têm attackerPlanetId.
function attacks(planet:Owner) {
  return {
    attackerPlanetId:planet.id, winner:"engaged",
    createdAt:planet.progressResetAt ? {gt:planet.progressResetAt} : undefined,
  };
}

export async function rurOperation(db:Prisma.TransactionClient, planet:Owner, fleets:Fleet[]) {
  const first=await db.battleReport.findFirst({
    where:attacks(planet),orderBy:{tick:"asc"},select:{tick:true},
  });
  const docked=fleets.filter(f=>f.status==="idle");
  const real=fleets.filter(f=>f.mission==="attack" && !f.fake);
  const outbound=real.filter(f=>f.status==="outbound").sort((a,b)=>a.arriveTick-b.arriveTick)[0];
  const scheduled=real.filter(f=>f.status==="scheduled").sort((a,b)=>a.launchTick-b.launchTick)[0];
  return {
    firstAttackTick:first?.tick ?? null,
    docked:docked.length,
    loaded:docked.some(f=>totalUnits(parseUnits(f.units))>0),
    arrivalTick:outbound?.arriveTick ?? null,
    launchTick:scheduled?.launchTick ?? null,
  };
}

// Só para o dono, na mesma transação que calculou o resultado do RUR.
// O mapa e os relatórios são recriados a cada partida.
export async function rurReport(tx:Prisma.TransactionClient,userId:string) {
  const planet=await tx.planet.findUnique({
    where:{userId},select:{id:true,progressResetAt:true},
  });
  if (!planet) return null;
  const targets=await tx.battleReport.groupBy({
    by:["defenderPlanetId"],where:attacks(planet),
    _min:{tick:true},_sum:{capturedMetalium:true,capturedCarbonum:true,capturedPlutonium:true},
  });
  const initial=startingPlanet();
  const ticks=targets.map(t=>t._min.tick).filter((n):n is number=>n!==null);
  return {
    initialScore:planetScore(initial,{}),
    initialRoids:initial.roidMetalium+initial.roidCarbonum+initial.roidPlutonium,
    firstAttackTick:ticks.length ? Math.min(...ticks) : null,
    targets:targets.length,
    captured:targets.reduce((n,{_sum:s})=>n+(s.capturedMetalium??0)+(s.capturedCarbonum??0)+(s.capturedPlutonium??0),0),
  };
}
