import type { GalaxyState, Planet, Prisma } from "@prisma/client";
import { prisma, TX_OPTS } from "../db.js";
import { MARKET_FEE, RESOURCES, RESOURCE_CAP, ROID_PRODUCTION_PER_TICK, type ResourceKey } from "./constants.js";
import { parseTech } from "./fleet.js";
import { galaxyId } from "./geo.js";
import { clampMorale } from "./morale.js";
import { miningBonus } from "./tech.js";

type Rates = Pick<GalaxyState,"taxRate" | "taxMetalium" | "taxCarbonum" | "taxPlutonium">;

// Enquanto o estoque inicial puder ser restaurado, ele não pode sair do planeta
// para um fundo compartilhado. O Mercado Negro não movimenta esse fundo.
export async function fundTick(db: Pick<Prisma.TransactionClient, "gameState">) {
  const state = await db.gameState.findUnique({where:{id:1},select:{tickNumber:true}});
  if (!state || state.tickNumber < 1) throw new Error("Doações e trocas com o fundo ficam disponíveis no tick 1.");
  return state.tickNumber;
}
type Producer = Pick<Planet,"roidMetalium" | "roidCarbonum" | "roidPlutonium" | "tech" | "morale" | "onVacation">;
const empty = () => ({metalium:0, carbonum:0, plutonium:0});

export function taxRates(state?: Rates | null) {
  if (!state) return empty();
  const rate = (value:number) => value < 0 ? state.taxRate : value;
  return {metalium:rate(state.taxMetalium), carbonum:rate(state.taxCarbonum), plutonium:rate(state.taxPlutonium)};
}

// Arredonda por recurso e por tick. O imposto sai da produção antes do limite do estoque.
export function production(p:Producer, state?:Rates | null) {
  const gross = empty(), tax = empty(), net = empty();
  const bonus = miningBonus(parseTech(p.tech));
  if (!p.onVacation) {
    const roids = {metalium:p.roidMetalium, carbonum:p.roidCarbonum, plutonium:p.roidPlutonium};
    const rates = taxRates(state);
    const perThousand = 700 + 3 * clampMorale(p.morale);
    for (const key of RESOURCES) {
      gross[key] = Math.floor((roids[key] * ROID_PRODUCTION_PER_TICK + bonus[key]) * perThousand / 1000);
      tax[key] = Math.floor(gross[key] * rates[key] / 100);
      net[key] = gross[key] - tax[key];
    }
  }
  return {gross,tax,net,bonus};
}

export async function processProduction(ticks:number) {
  if (ticks <= 0) return;
  await prisma.$transaction(async tx => {
    const states = new Map((await tx.galaxyState.findMany({select:{
      galaxy:true, taxRate:true, taxMetalium:true, taxCarbonum:true, taxPlutonium:true
    }})).map(st=>[st.galaxy,st]));
    const funds = new Map<number,ReturnType<typeof empty>>();
    const planets = await tx.planet.findMany({where:{onVacation:false},select:{
      id:true, galaxy:true, system:true, tech:true, morale:true, onVacation:true,
      metalium:true, carbonum:true, plutonium:true, roidMetalium:true, roidCarbonum:true, roidPlutonium:true
    }});
    for (const p of planets) {
      const id = galaxyId(p.galaxy,p.system);
      const {net,tax} = production(p,states.get(id));
      const total = funds.get(id) ?? empty();
      const stock = empty();
      for (const key of RESOURCES) {
        stock[key] = Math.min(RESOURCE_CAP,p[key]+net[key]*ticks);
        total[key] += tax[key]*ticks;
      }
      funds.set(id,total);
      await tx.planet.update({where:{id:p.id}, data:stock, select:{id:true}});
    }
    for (const [galaxy,total] of funds) {
      if (!RESOURCES.some(key=>total[key])) continue;
      await tx.galaxyState.update({where:{galaxy},data:{
        fundMetalium:{increment:total.metalium}, fundCarbonum:{increment:total.carbonum},
        fundPlutonium:{increment:total.plutonium}
      }});
    }
  },TX_OPTS);
}

const FUND_FIELD = {metalium:"fundMetalium",carbonum:"fundCarbonum",plutonium:"fundPlutonium"} as const;

export async function tradeResources(userId:string, from:ResourceKey, to:ResourceKey, amount:number, useFund:boolean) {
  if (from === to) throw new Error("Escolha recursos diferentes");
  if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("Quantidade inválida");
  return prisma.$transaction(async tx => {
    if (useFund) await fundTick(tx);
    const planet = await tx.planet.findUnique({where:{userId}});
    if (!planet) throw new Error("Planeta não encontrado");
    if (planet[from] < amount) throw new Error("Recurso insuficiente para a troca");
    const galaxy = galaxyId(planet.galaxy,planet.system);
    const fund = useFund ? await tx.galaxyState.findUnique({where:{galaxy}}) : null;
    if (fund?.marketLocked) throw new Error("O Ministro da Economia fechou o mercado do sistema. Use o Mercado Negro.");
    const fee = fund?.marketFee ?? MARKET_FEE * 100;
    const received = Math.floor(amount * (100-fee) / 100);
    if (received <= 0) throw new Error("Quantidade muito baixa para a taxa atual");
    if (planet[to]+received > RESOURCE_CAP) throw new Error("A troca excede o limite de estoque. Reduza a quantidade.");
    if (useFund) {
      const available = fund?.[FUND_FIELD[to]] ?? 0;
      if (available < received) throw new Error(`O fundo tem apenas ${available} de ${to} para a troca.`);
      await tx.galaxyState.update({where:{galaxy},data:{
        [FUND_FIELD[from]]:{increment:amount}, [FUND_FIELD[to]]:{decrement:received}
      }});
    }
    await tx.planet.update({where:{id:planet.id},data:{
      [from]:{decrement:amount}, [to]:{increment:received}
    }});
  },TX_OPTS);
}
