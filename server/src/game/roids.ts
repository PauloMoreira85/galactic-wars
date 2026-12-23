import { moraleChange } from "./morale.js";
import { prisma, TX_OPTS, withWrite } from "../db.js";
import { ResourceKey, nextRoidCost } from "./constants.js";

export function totalRoids(p: {
  roidMetalium: number;
  roidCarbonum: number;
  roidPlutonium: number;
}) {
  return p.roidMetalium + p.roidCarbonum + p.roidPlutonium;
}

export const ROID_FIELD: Record<ResourceKey, "roidMetalium" | "roidCarbonum" | "roidPlutonium"> = {
  metalium: "roidMetalium",
  carbonum: "roidCarbonum",
  plutonium: "roidPlutonium",
};

export function roidMorale(planet:Parameters<typeof moraleChange>[0] & {roidMoraleTick:number;roidMoraleGain:number},
  built:number,tick:number) {
  const used = planet.roidMoraleTick === tick ? planet.roidMoraleGain : 0;
  const gain = Math.min(built, 5 - used);
  return {roidMoraleTick:tick, roidMoraleGain:used+gain, ...moraleChange(planet,gain,"Roids iniciados",tick)};
}

// Produz `count` roids focados em `resource`, pagando o custo ESCALONADO (cada roid
// fica mais caro). Inicia quantos der com o recurso disponível, até `count`. Lança
// Error só se não der pra iniciar NENHUM. Retorna o planeta atualizado.
export async function buildRoid(planetId: string, resource: ResourceKey, count = 1) {
  const want = Math.max(1, Math.min(1000, Math.floor(count))); // teto de segurança
  return withWrite(() => prisma.$transaction(async (tx) => {
    const planet = await tx.planet.findUnique({ where: { id: planetId } });
    if (!planet) throw new Error("Planeta nao encontrado");
    if (planet.onVacation) throw new Error("O planeta está de férias.");

    const field = ROID_FIELD[resource];
    let have = { metalium: planet.metalium, carbonum: planet.carbonum, plutonium: planet.plutonium };
    let roidsNow = planet[field];
    let built = 0;
    let spent = { metalium: 0, carbonum: 0, plutonium: 0 };
    // Soma o custo progressivo de cada roid até acabar o recurso ou atingir `want`.
    for (let i = 0; i < want; i++) {
      const cost = nextRoidCost(resource, roidsNow);
      if (have.metalium < cost.metalium || have.carbonum < cost.carbonum || have.plutonium < cost.plutonium) break;
      have.metalium -= cost.metalium; have.carbonum -= cost.carbonum; have.plutonium -= cost.plutonium;
      spent.metalium += cost.metalium; spent.carbonum += cost.carbonum; spent.plutonium += cost.plutonium;
      roidsNow++; built++;
    }
    if (built === 0) throw new Error("Recursos insuficientes para iniciar a mineração do roid");

    const tick = (await tx.gameState.findUnique({where:{id:1}}))?.tickNumber ?? 0;
    return tx.planet.update({
      where: { id: planetId },
      data: {
        metalium: { decrement: spent.metalium },
        carbonum: { decrement: spent.carbonum },
        plutonium: { decrement: spent.plutonium },
        [field]: { increment: built },
        ...roidMorale(planet,built,tick),
      },
    });
  }, TX_OPTS));
}
