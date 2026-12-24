import { moraleChange } from "./morale.js";
import type { Fleet } from "@prisma/client";
import { prisma, TX_OPTS, withWrite } from "../db.js";
import { pushToUser } from "./push.js";
import { startEngagement, resolveSiege, recallFleet } from "./combat.js";
import { parseUnits, stringifyUnits, totalUnits, type UnitMap } from "./unitmap.js";
import { type Coords, galaxyId, galaxyWhere } from "./geo.js";
import { isClassic, MAP_SECTORS, reservedFor } from "./mapLayout.js";
import { baseFuel, fuelByDistance, galaxyPenalty, travelTime } from "./travel.js";
import { refundDeparture } from "./fleetRefund.js";
import { fleetConflict, InteractionBlocked } from "./ipguard.js";
import { travelReductionTicks } from "./tech.js";
import { radarVisibleCount } from "./catalog.js";
import { attackRange } from "./attackRange.js";
import { fleetFields, onMap, scorePlanets, systemTotals } from "./standings.js";
import { allianceTagsForViewer, allianceMateIds } from "./alliance.js";
import { addNews } from "./news.js";
import { nextFleetSlotCost, isProtected } from "./constants.js";
import { mixedSystems, totalSlots, humanSlots, autonomousSlot } from "./classicSystems.js";

export type { Coords } from "./geo.js";
export type ShipCounts = UnitMap;

function propLevelOf(techJson: string): number {
  try { return travelReductionTicks(JSON.parse(techJson)); } catch { return 0; }
}

async function currentTick(): Promise<number> {
  const s = await prisma.gameState.findUnique({ where: { id: 1 } });
  return s?.tickNumber ?? 0;
}

// Cria uma frota PERSISTENTE vazia (parada na base). Custo ×5 a cada frota, máx 5.
export async function createFleet(planetId: string) {
  return withWrite(() => prisma.$transaction(async (tx) => {
    const planet = await tx.planet.findUnique({ where: { id: planetId } });
    if (!planet) throw new Error("Planeta nao encontrado");
    const cost = nextFleetSlotCost(planet.fleetSlots);
    if (!cost) throw new Error("Voce ja tem o maximo de frotas (5)");
    if (planet.metalium < cost.metalium || planet.carbonum < cost.carbonum) {
      throw new Error(`Recursos insuficientes: precisa de ${cost.metalium} metalium e ${cost.carbonum} carbonum`);
    }
    await tx.planet.update({
      where: { id: planetId },
      data: { metalium: { decrement: cost.metalium }, carbonum: { decrement: cost.carbonum }, fleetSlots: { increment: 1 }, ...moraleChange(planet, 10, "Nova frota", (await tx.gameState.findUnique({where:{id:1}}))?.tickNumber ?? 0) },
    });
    const fleet = await tx.fleet.create({
      data: {
        ownerPlanetId: planetId, name: `Frota ${planet.fleetSlots + 1}`, mission: "attack", status: "idle",
        originGalaxy: planet.galaxy, originSystem: planet.system, originSlot: planet.slot,
        targetGalaxy: planet.galaxy, targetSystem: planet.system, targetSlot: planet.slot,
        departTick: 0, arriveTick: 0, units: "{}",
      },
    });
    return fleet;
  }, TX_OPTS));
}

export async function renameFleet(planetId: string, fleetId: string, name: string) {
  const fleet = await prisma.fleet.findUnique({ where: { id: fleetId } });
  if (!fleet || fleet.ownerPlanetId !== planetId) throw new Error("Frota nao encontrada");
  await prisma.fleet.update({ where: { id: fleetId }, data: { name: name.slice(0, 30) || "Frota" } });
}

// Define a composição de uma frota IDLE (move naves entre a Base e a frota).
export async function setFleetComposition(planetId: string, fleetId: string, desired: UnitMap) {
  return withWrite(() => prisma.$transaction(async (tx) => {
    const planet = await tx.planet.findUnique({ where: { id: planetId } });
    if (!planet) throw new Error("Planeta nao encontrado");
    const fleet = await tx.fleet.findUnique({ where: { id: fleetId } });
    if (!fleet || fleet.ownerPlanetId !== planetId) throw new Error("Frota nao encontrada");
    if (fleet.status !== "idle") throw new Error("So da pra mexer nas naves de uma frota parada na base");

    const hangar = parseUnits(planet.units);
    const cur = parseUnits(fleet.units);
    const names = new Set([...Object.keys(hangar), ...Object.keys(cur), ...Object.keys(desired)]);
    const newHangar: UnitMap = {};
    const newFleet: UnitMap = {};
    for (const name of names) {
      const total = (hangar[name] || 0) + (cur[name] || 0); // disponível (base + já na frota)
      const want = Math.max(0, Math.floor(desired[name] ?? cur[name] ?? 0));
      if (want > total) throw new Error(`Naves insuficientes de ${name} (tem ${total})`);
      if (want > 0) newFleet[name] = want;
      if (total - want > 0) newHangar[name] = total - want;
    }
    await tx.planet.update({ where: { id: planetId }, data: { units: stringifyUnits(newHangar) } });
    await tx.fleet.update({ where: { id: fleetId }, data: { units: stringifyUnits(newFleet) } });
    return { ok: true };
  }, TX_OPTS));
}

// Transfere naves DIRETO entre duas frotas (ou base <-> frota) do mesmo planeta,
// sem precisar descarregar na base antes. `fromId`/`toId` = id da frota ou "base".
// `units` = quantidades a MOVER de `from` para `to`.
export async function transferUnits(planetId: string, fromId: string, toId: string, units: UnitMap) {
  if (fromId === toId) throw new Error("Origem e destino iguais");
  return withWrite(() => prisma.$transaction(async (tx) => {
    const planet = await tx.planet.findUnique({ where: { id: planetId } });
    if (!planet) throw new Error("Planeta nao encontrado");

    // Carrega a composição atual da origem e do destino (base = hangar do planeta).
    async function load(id: string): Promise<UnitMap> {
      if (id === "base") return parseUnits(planet!.units);
      const f = await tx.fleet.findUnique({ where: { id } });
      if (!f || f.ownerPlanetId !== planetId) throw new Error("Frota nao encontrada");
      if (f.status !== "idle") throw new Error("Só dá pra mexer em frotas paradas na base");
      return parseUnits(f.units);
    }
    const from = await load(fromId);
    const to = await load(toId);

    // Move cada tipo pedido (clampando ao que a origem tem).
    for (const name of Object.keys(units)) {
      const move = Math.max(0, Math.floor(units[name] || 0));
      if (move <= 0) continue;
      const have = from[name] || 0;
      if (move > have) throw new Error(`Naves insuficientes de ${name} (tem ${have})`);
      from[name] = have - move;
      if (from[name] <= 0) delete from[name];
      to[name] = (to[name] || 0) + move;
    }

    async function save(id: string, map: UnitMap) {
      if (id === "base") await tx.planet.update({ where: { id: planetId }, data: { units: stringifyUnits(map) } });
      else await tx.fleet.update({ where: { id }, data: { units: stringifyUnits(map) } });
    }
    await save(fromId, from);
    await save(toId, to);
    return { ok: true };
  }, TX_OPTS));
}

// Envia uma frota IDLE (já carregada) para um destino.
export const MAX_LAUNCH_DELAY = 6; // envio agendado: no máx. 6 ticks pra frente

export async function dispatchFleet(planetId: string, fleetId: string, target: Coords, mission: "attack" | "transport", ticks = 3, fake = false, launchDelay = 0, expectedTargetId?: string, expectedTick?:number) {
  // Ataque engaja no máx. 3 ticks; defesa (transport) pode guarnecer até 6 ticks.
  const maxTicks = mission === "transport" ? 6 : 3;
  const engageTicks = Math.max(1, Math.min(maxTicks, Math.floor(ticks)));
  // Envio agendado: 0 = sai agora; 1..6 = parte daqui a N ticks (fica "scheduled" na base).
  const delay = Math.max(0, Math.min(MAX_LAUNCH_DELAY, Math.floor(launchDelay)));
  const result = await withWrite(() => prisma.$transaction(async (tx) => {
    const planet = await tx.planet.findUnique({ where: { id: planetId } });
    if (!planet) throw new Error("Planeta nao encontrado");
    // Modo férias: planeta congelado não envia frotas (nem ataque nem defesa).
    if (planet.onVacation) throw new Error("Seu planeta está em modo férias — saia das férias pra enviar frotas.");
    const fleet = await tx.fleet.findUnique({ where: { id: fleetId } });
    if (!fleet || fleet.ownerPlanetId !== planetId) throw new Error("Frota nao encontrada");
    if (fleet.status !== "idle") throw new Error("Essa frota nao esta na base");
    const fleetUnits = parseUnits(fleet.units);
    if (totalUnits(fleetUnits) === 0) throw new Error("Carregue naves na frota antes de enviar");

    const tick = (await tx.gameState.findUnique({ where: { id: 1 }, select: { tickNumber: true } }))?.tickNumber ?? 0;
    const origin: Coords = { galaxy: planet.galaxy, system: planet.system, slot: planet.slot };
    const tgt = await tx.planet.findUnique({ where: { galaxy_system_slot: { galaxy: target.galaxy, system: target.system, slot: target.slot } } });
    if (expectedTargetId && tgt?.id!==expectedTargetId) throw new Error("O alvo mudou de posição.");
    if (expectedTick!==undefined && tick!==expectedTick) throw new Error("O tick mudou durante a decisão.");
    if (planet.isBot && expectedTargetId && mission==="transport" &&
        (origin.galaxy!==target.galaxy || origin.system!==target.system)) throw new Error("O reforço deve ficar no próprio sistema.");
    if (await fleetConflict(tx, planet.userId, target, tgt?.userId)) throw new InteractionBlocked();
    const targetLabel = (tgt?.name ? tgt.name + " " : "") + "(" + [target.galaxy,target.system,target.slot].join(":") + ")";
    if (mission === "attack") {
      if (!tgt) throw new Error("Não há planeta nesse slot para atacar.");
      if (tgt.id === planet.id) throw new Error("Você não pode enviar frota para o próprio planeta.");
      const fleets = await tx.fleet.findMany({ where: { ownerPlanetId: { in: [planet.id, tgt.id] } }, select: fleetFields });
      const scores = scorePlanets([planet, tgt], fleets);
      const mine = scores.find(row => row.planet.id === planet.id)!;
      const other = scores.find(row => row.planet.id === tgt.id)!;
      const range = await attackRange(tx, planet, mine.score, tick);
      const reason = range.block(tgt, other.score);
      if (reason) throw new Error("Ataque bloqueado. " + reason + ".");
    } else {
      const nowTick = tick;
      const lock = await tx.planetEffect.findFirst({ where: { planetId, kind: "fleetlock", expiresTick: { gt: nowTick } } });
      if (lock) throw new Error(`Seu planeta está isolado militarmente (sabotagem) — não pode enviar frotas por mais ${lock.expiresTick - nowTick} tick(s)`);
      if (tgt?.pendingDeleteTick) throw new Error("O planeta está aguardando exclusão.");
      if (tgt?.onVacation) throw new Error("Esse planeta está em modo férias — não pode ser defendido.");
      if (tgt?.id === planet.id) throw new Error("Você não pode enviar frota para o próprio planeta.");
      const conflict = await tx.fleet.count({ where: { ownerPlanetId: planetId, mission: "attack", status: { in: ["scheduled", "outbound", "engaged", "garrison"] }, targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot } });
      if (conflict > 0) throw new Error("Você já tem uma frota ATACANDO esse planeta — não dá pra defender e atacar o mesmo ao mesmo tempo");
      if (isProtected(planet, nowTick)) {
        throw new Error("Você está sob proteção — não pode defender aliados enquanto estiver protegido (desative o escudo primeiro).");
      }
      if (tgt && isProtected(tgt, nowTick)) {
        throw new Error("Alvo sob proteção — ele não precisa (nem pode receber) defesa enquanto estiver protegido.");
      }
      // Isolamento Militar (sabotagem): o alvo não pode RECEBER defesa — aliados não
      // conseguem mandar reforço pra lá enquanto o efeito dura. (O próprio alvo pode se
      // defender/atacar normalmente; só não entra reforço de fora.)
      if (tgt && tgt.id !== planetId) {
        const dlock = await tx.planetEffect.findFirst({ where: { planetId: tgt.id, kind: "defenselock", expiresTick: { gt: nowTick } } });
        if (dlock) throw new Error(`Esse planeta está isolado militarmente (sabotagem) — não recebe defesa por mais ${dlock.expiresTick - nowTick} tick(s).`);
      }
    }

    const from = galaxyId(origin.galaxy, origin.system);
    const to = galaxyId(target.galaxy, target.system);
    const fuel = fuelByDistance(fleetUnits)[galaxyPenalty(from,to)];
    if (planet.plutonium < fuel) throw new Error(`Plutonium (combustível) insuficiente: precisa de ${fuel}`);
    await tx.planet.update({ where: { id: planetId }, data: { plutonium: { decrement: fuel } } });

    const launchTick = tick + delay; // tick da PARTIDA real (= tick se delay 0)
    const tt = travelTime(from, to, fleetUnits, propLevelOf(planet.tech));
    await tx.fleet.update({
      where: { id: fleetId },
      data: {
        mission, status: delay > 0 ? "scheduled" : "outbound",
        originGalaxy: origin.galaxy, originSystem: origin.system, originSlot: origin.slot,
        targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
        departTick: launchTick, arriveTick: launchTick + tt, launchTick,
        fuelPaid: fuel, travelTicks: tt,
        capMetalium: 0, capCarbonum: 0, capPlutonium: 0,
        engageTicks, fake,
      },
    });
    const tipoMsg = mission === "attack" ? "ataque" : "defesa";
    // AGENDADA: só avisa o próprio dono; o alvo é avisado quando ela PARTIR (no tick),
    // pra não vazar a estratégia antes da hora.
    if (delay > 0) {
      await tx.news.create({ data: { planetId, tick, message: `🕓 ${fleet.name} (${tipoMsg}) agendada para ${targetLabel} — parte em ${delay}t · viagem ${tt}t (chega no tick #${launchTick + tt})` } });
      return { ok: true, arriveIn: tt, scheduled: delay, pushMsg: null as any };
    }
    // NÃO revela "falso/falsa" nas notícias: se o inimigo espionar com agente de
    // Transmissão, não pode descobrir que é uma finta (senão estraga a estratégia).
    await tx.news.create({ data: { planetId, tick, message: `${fleet.name} (${tipoMsg}) enviada para ${targetLabel} (chega em ${tt}t)` } });

    // Avisa o ALVO na hora do envio. Ataque = radar (Rakshasa mostra só roiders;
    // 100% invisível NÃO dispara aviso — surpresa total). Defesa = avisa o aliado.
    const tgtP = await tx.planet.findUnique({ where: { galaxy_system_slot: { galaxy: target.galaxy, system: target.system, slot: target.slot } }, select: { id: true, userId: true } });
    let pushMsg: { userId: string; title: string; body: string; tag: string } | null = null;
    if (tgtP && tgtP.id !== planetId) {
      const fromCoord = `${planet.galaxy}:${planet.system}:${planet.slot}`; // coord de quem envia (pra passar AT)
      if (mission === "attack") {
        const visible = radarVisibleCount(fleetUnits);
        if (visible > 0) {
          await tx.news.create({ data: { planetId: tgtP.id, tick, message: `🚨 ATAQUE! ${planet.name} (${fromCoord}) está te atacando com ${visible} nave(s) — chega em ${tt} tick(s)!` } });
          pushMsg = { userId: tgtP.userId, title: "🚨 ATAQUE a caminho!", body: `${planet.name} (${fromCoord}) está te atacando com ${visible} nave(s) — chega em ${tt} tick(s)!`, tag: "ataque" };
          // O comando consulta os ataques em allianceFleetsView. Notícias são pessoais.
        }
      } else {
        // Radar esconde invisíveis (Rakshasa): a contagem é só das visíveis; se a frota
        // é toda invisível (0 visíveis), não mostra número (senão vazaria).
        const vis = radarVisibleCount(fleetUnits);
        const qtd = vis > 0 ? `${vis} nave(s)` : "um reforço";
        await tx.news.create({ data: { planetId: tgtP.id, tick, message: `🛡️ Reforço a caminho: ${planet.name} (${fromCoord}) mandou ${qtd} pra te defender — chega em ${tt} tick(s).` } });
        pushMsg = { userId: tgtP.userId, title: "🛡️ Defesa a caminho!", body: `${planet.name} (${fromCoord}) mandou ${qtd} pra te defender — chega em ${tt} tick(s).`, tag: "defesa" };
      }
    }
    return { ok: true, arriveIn: tt, pushMsg };
  }, TX_OPTS));
  // Notificação push FORA da transação (best-effort, não bloqueia o envio).
  if (result.pushMsg) {
    pushToUser(result.pushMsg.userId, { title: result.pushMsg.title, body: result.pushMsg.body, tag: result.pushMsg.tag, url: "/" }).catch(() => {});
  }
  return result;
}

// Envio AGENDADO: toda frota "scheduled" cujo launchTick chegou PARTE agora (vira
// "outbound") e só então o alvo é avisado — a estratégia não vaza antes da partida.
// Chamado no início de cada tick, ANTES do processFleets.
export async function launchScheduledFleets(tick: number) {
  const due = await prisma.fleet.findMany({ where: { status: "scheduled", launchTick: { lte: tick } },
    orderBy:[{launchTick:"asc"},{id:"asc"}] });
  for (const fleet of due) {
    const planet = await prisma.planet.findUnique({ where: { id: fleet.ownerPlanetId }, select: { id: true, userId:true, name: true, galaxy: true, system: true, slot: true } });
    if (!planet) continue;
    const fleetUnits = parseUnits(fleet.units);
    const target = { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot };
    // Nome + coord do alvo pras notícias (toda coord mostra o nome do planeta).
    const tgtNamed = await prisma.planet.findUnique({ where: { galaxy_system_slot: { galaxy: target.galaxy, system: target.system, slot: target.slot } }, select: { name: true, userId:true } });
    if (await fleetConflict(prisma, planet.userId, target, tgtNamed?.userId, true)) {
      if (await refundDeparture(fleet) !== null) {
        await addNews(planet.id, tick, `${fleet.name} não partiu pela regra de uma conta por jogador. Combustível devolvido.`);
      }
      continue;
    }
    const targetLabel = `${tgtNamed?.name ? `${tgtNamed.name} ` : ""}(${target.galaxy}:${target.system}:${target.slot})`;
    // Isolamento militar que caiu DEPOIS do agendamento cancela a partida (devolve o
    // combustível e volta pra base — não dá pra burlar o lock agendando antes).
    const lock = await prisma.planetEffect.findFirst({ where: { planetId: planet.id, kind: "fleetlock", expiresTick: { gt: tick } } });
    if (lock) {
      if (await refundDeparture(fleet) === null) continue;
      await addNews(planet.id, tick, `🚫 ${fleet.name} não partiu: planeta isolado militarmente (sabotagem). Combustível devolvido.`);
      continue;
    }
    // Parte: scheduled -> outbound (arriveTick já foi calculado no agendamento).
    const started = await prisma.fleet.updateMany({ where: { id: fleet.id, status: "scheduled", launchTick: fleet.launchTick }, data: { status: "outbound", departTick: tick } });
    if (!started.count) continue;
    const tt = Math.max(0, fleet.arriveTick - tick);
    const tipoMsg = fleet.mission === "attack" ? "ataque" : "defesa";
    await addNews(planet.id, tick, `🚀 ${fleet.name} (${tipoMsg}) partiu agora para ${targetLabel} (chega em ${tt}t)`);

    // Avisa o ALVO na partida (mesma regra do envio imediato: radar no ataque).
    const tgtP = await prisma.planet.findUnique({ where: { galaxy_system_slot: { galaxy: target.galaxy, system: target.system, slot: target.slot } }, select: { id: true, userId: true } });
    if (!tgtP || tgtP.id === planet.id) continue;
    const fromCoord = `${planet.galaxy}:${planet.system}:${planet.slot}`;
    if (fleet.mission === "attack") {
      if (fleet.fake) continue; // finta não avisa? segue a mesma regra: avisa pelo radar
      const visible = radarVisibleCount(fleetUnits);
      if (visible > 0) {
        await addNews(tgtP.id, tick, `🚨 ATAQUE! ${planet.name} (${fromCoord}) está te atacando com ${visible} nave(s) — chega em ${tt} tick(s)!`);
        pushToUser(tgtP.userId, { title: "🚨 ATAQUE a caminho!", body: `${planet.name} (${fromCoord}) está te atacando com ${visible} nave(s) — chega em ${tt} tick(s)!`, tag: "ataque", url: "/" }).catch(() => {});
      }
    } else {
      // Radar esconde invisíveis (Rakshasa): só conta as visíveis; frota toda invisível
      // não mostra número (senão vazaria que o reforço traz naves invisíveis).
      const vis = radarVisibleCount(fleetUnits);
      const qtd = vis > 0 ? `${vis} nave(s)` : "um reforço";
      await addNews(tgtP.id, tick, `🛡️ Reforço a caminho: ${planet.name} (${fromCoord}) mandou ${qtd} pra te defender — chega em ${tt} tick(s).`);
      pushToUser(tgtP.userId, { title: "🛡️ Defesa a caminho!", body: `${planet.name} (${fromCoord}) mandou ${qtd} pra te defender — chega em ${tt} tick(s).`, tag: "defesa", url: "/" }).catch(() => {});
    }
  }
}

export function recallPreview(f: Fleet, tick: number, prop: number) {
  if (!["scheduled", "outbound", "engaged", "garrison"].includes(f.status)) return null;
  const scheduled = f.status === "scheduled";
  const enRoute = f.status === "outbound" && tick < f.arriveTick;
  const immediate = scheduled || (enRoute && tick <= f.departTick);
  const units = parseUnits(f.units);
  const back = immediate ? 0 : enRoute ? tick - f.departTick :
    f.travelTicks || travelTime(galaxyId(f.targetGalaxy, f.targetSystem), galaxyId(f.originGalaxy, f.originSystem), units, prop);
  const refund = immediate ? (f.fuelPaid ?? baseFuel(units)) : 0;
  const revision = [tick, f.status, f.departTick, f.arriveTick, f.targetGalaxy, f.targetSystem, f.targetSlot, refund, back].join(":");
  return { revision, refund, returnTick: tick + back, ticks: back };
}

// Lê o tick dentro da mesma fila dos envios e do avanço da rodada.
export async function recallPlayerFleet(fleetId: string, ownerPlanetId: string, revision?: string) {
  return withWrite(async () => {
    const fleet = await prisma.fleet.findUnique({ where: { id: fleetId } });
    if (!fleet || fleet.ownerPlanetId !== ownerPlanetId) throw new Error("Frota não encontrada.");
    const tick = await currentTick();
    const owner = await prisma.planet.findUniqueOrThrow({ where: { id: ownerPlanetId }, select: { tech: true } });
    const preview = recallPreview(fleet, tick, propLevelOf(owner.tech));
    if (!preview) throw new Error(fleet.status === "idle" ? "A frota já está na base." : "A frota já está voltando.");
    if (revision !== undefined && revision !== preview.revision) {
      throw new Error("O tick ou a missão mudou. Confira a nova previsão e confirme novamente.");
    }
    await recallFleet(fleetId, ownerPlanetId, tick);
  });
}

// Baixa da viagem e crédito do espólio são uma só operação.
export async function returnFleetToBase(fleetId: string, tick: number) {
  await prisma.$transaction(async tx => {
    const fleet = await tx.fleet.findUnique({ where: { id: fleetId } });
    if (!fleet || fleet.status !== "returning" || fleet.arriveTick > tick) return;
    await tx.fleet.update({
      where: { id: fleetId },
      data: { status: "idle", capMetalium: 0, capCarbonum: 0, capPlutonium: 0,
        departTick: 0, arriveTick: 0, launchTick: 0, travelTicks: 0, fuelPaid: null },
    });
    if (fleet.capMetalium || fleet.capCarbonum || fleet.capPlutonium) {
      await tx.planet.update({
        where: { id: fleet.ownerPlanetId },
        data: {
          roidMetalium: { increment: fleet.capMetalium },
          roidCarbonum: { increment: fleet.capCarbonum },
          roidPlutonium: { increment: fleet.capPlutonium },
        },
      });
    }
  }, TX_OPTS);
}

async function scheduleReturn(fleetId: string, fleet: { ownerPlanetId: string; arriveTick: number; targetGalaxy: number; targetSystem: number; originGalaxy: number; originSystem: number; travelTicks?: number }, units: UnitMap) {
  const owner = await prisma.planet.findUnique({ where: { id: fleet.ownerPlanetId } });
  // IMPORTANTE: reler as units ATUAIS do banco. O combate deste mesmo tick pode ter
  // mudado a frota (ex.: Mech ASSIMILOU naves inimigas e elas foram salvas aqui). O
  // `units` recebido é o snapshot do INÍCIO do tick — usá-lo apagaria as assimiladas.
  const fresh = await prisma.fleet.findUnique({ where: { id: fleetId }, select: { units: true } });
  const current = fresh ? parseUnits(fresh.units) : units;
  // Volta = tempo de IDA fixado (simétrico); não recalcula pela frota (assimilar nave
  // lenta não aumenta o retorno). Legado (travelTicks 0/ausente): recalcula como antes.
  const back = (fleet.travelTicks && fleet.travelTicks > 0)
    ? fleet.travelTicks
    : travelTime(galaxyId(fleet.targetGalaxy, fleet.targetSystem), galaxyId(fleet.originGalaxy, fleet.originSystem), current, propLevelOf(owner?.tech ?? "{}"));
  await prisma.fleet.update({
    where: { id: fleetId },
    data: { status: "returning", departTick: fleet.arriveTick, arriveTick: fleet.arriveTick + back, units: stringifyUnits(current) },
  });
}

export async function processFleets(uptoTick: number) {
  const active = await prisma.fleet.findMany({
    // garrison entra TODO tick (pra registrar a defesa de cada tick, igual ataque);
    // as outras só quando já chegaram (arriveTick <= uptoTick) ou já engajadas.
    where: { status: { in: ["outbound", "engaged", "returning", "garrison"] }, OR: [{ arriveTick: { lte: uptoTick } }, { status: "engaged" }, { status: "garrison" }] },
  });
  if (active.length === 0) return;

  // Planetas que terão combate resolvido NESTE tick (1 batalha combinada cada).
  const besieged = new Set<string>();
  // Guarnições que terminam HOJE num planeta sob ataque: a volta é processada
  // DEPOIS do combate (no mesmo tick), pra levar as naves assimiladas sem esticar
  // a estadia. Guarda o id da frota (relê do banco após o resolveSiege).
  const returnAfterCombat: string[] = [];

  // Alvos que estão SOB ATAQUE neste tick (frota já engajada, ou atacante chegando
  // agora). Numa guarnição, se o alvo está sob ataque, o COMBATE gera o relatório —
  // então não gravamos também o registro de "guarneceu sem combate" (evita duplicar).
  const underAttackThisTick = new Set<string>();
  for (const f of active) {
    const isAtkArriving = f.mission === "attack" && f.status === "outbound" && !f.fake && f.arriveTick <= uptoTick;
    if (f.status === "engaged" || isAtkArriving) {
      underAttackThisTick.add(`${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`);
    }
  }

  // Grava 1 registro de DEFESA (guarnição sem combate) pra uma frota num tick.
  async function writeGarrisonRecord(fleet: typeof active[number], atTick: number) {
    const targetPlanet = await prisma.planet.findUnique({
      where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } },
      select: { id: true, name: true, galaxy: true, system: true, slot: true },
    });
    if (!targetPlanet) return;
    const sender = await prisma.planet.findUnique({ where: { id: fleet.ownerPlanetId }, select: { name: true, galaxy: true, system: true, slot: true } });
    // O relatório de defesa mostra TODAS as naves que defendiam o planeta neste tick
    // (pedido do FC): a base do planeta defendido + TODAS as guarnições (suas e dos
    // aliados). Antes mostrava só a frota do próprio dono. 1 registro por (dono, planeta,
    // tick) — se o mesmo dono mandou 2+ frotas, não duplica; todos veem a defesa total.
    const defAll: Record<string, number> = {};
    const basePlanet = await prisma.planet.findUnique({ where: { id: targetPlanet.id }, select: { units: true } });
    if (basePlanet) { const bu = parseUnits(basePlanet.units); for (const n of Object.keys(bu)) defAll[n] = (defAll[n] || 0) + bu[n]; }
    const garrisons = await prisma.fleet.findMany({ where: {
      status: "garrison", targetGalaxy: fleet.targetGalaxy, targetSystem: fleet.targetSystem, targetSlot: fleet.targetSlot,
    } });
    for (const g of garrisons) { const gu = parseUnits(g.units); for (const n of Object.keys(gu)) defAll[n] = (defAll[n] || 0) + gu[n]; }
    const defRows = Object.keys(defAll).filter((n) => defAll[n] > 0)
      .map((n) => ({ name: n, before: defAll[n], lost: 0, pem: 0, assim: 0, survivors: defAll[n] }));
    // 1 registro por (dono, planeta defendido, tick): se já existe, só reescreve com a
    // defesa total atual (não cria outro). Evita 2 frotas = 2 linhas "defendi".
    const existing = await prisma.battleReport.findFirst({ where: {
      tick: atTick, attackerPlanetId: fleet.ownerPlanetId, defenderPlanetId: targetPlanet.id, winner: "defense",
    } });
    if (existing) {
      const rep = JSON.parse(existing.report || "{}");
      rep.attacker = defRows;
      await prisma.battleReport.update({ where: { id: existing.id }, data: { report: JSON.stringify(rep) } });
      return;
    }
    await prisma.battleReport.create({ data: {
      tick: atTick,
      attackerPlanetId: fleet.ownerPlanetId, defenderPlanetId: targetPlanet.id,
      attackerName: sender?.name ?? "?", defenderName: targetPlanet.name,
      attackerCoords: sender ? `${sender.galaxy}:${sender.system}:${sender.slot}` : "?",
      defenderCoords: `${targetPlanet.galaxy}:${targetPlanet.system}:${targetPlanet.slot}`,
      winner: "defense",
      report: JSON.stringify({ defense: true, attacker: defRows, defender: [], ticks: 1 }),
    } });
  }

  for (const fleet of active) {
    if (fleet.status === "returning") {
      if (fleet.arriveTick <= uptoTick) await returnFleetToBase(fleet.id, uptoTick);
      continue;
    }
    // Já engajada: o combate é resolvido por PLANETA no fim (não por frota).
    if (fleet.status === "engaged") {
      besieged.add(`${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot}`);
      continue;
    }
    if (fleet.status === "garrison") {
      const gcoord = `${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot}`;
      // Guarnição que termina HOJE num planeta SOB ATAQUE: NÃO adia a volta (senão
      // a estadia esticaria 1 tick). Defende/assimila no combate de hoje e volta
      // no MESMO tick, DEPOIS do combate — a volta é processada após o resolveSiege
      // (returnAfterCombat), relendo as units do banco pra levar as assimiladas.
      if (fleet.arriveTick <= uptoTick && underAttackThisTick.has(gcoord)) {
        besieged.add(gcoord);
        returnAfterCombat.push(fleet.id);
        continue;
      }
      // Guarnição: fica estacionada até arriveTick (= fim do reforço), aí volta.
      if (fleet.arriveTick <= uptoTick) {
        const coord = `${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot}`;
        // Avisa o dono da frota e, se defendia outro planeta, o defendido.
        await prisma.news.create({ data: { planetId: fleet.ownerPlanetId, tick: uptoTick, message: `🔙 Sua guarnição em ${coord} terminou — ${fleet.name} está voltando pra base` } });
        const defended = await prisma.planet.findUnique({ where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } }, select: { id: true } });
        if (defended && defended.id !== fleet.ownerPlanetId) {
          const sender = await prisma.planet.findUnique({ where: { id: fleet.ownerPlanetId }, select: { name: true, galaxy: true, system: true, slot: true } });
          const sc = sender ? ` (${sender.galaxy}:${sender.system}:${sender.slot})` : "";
          await prisma.news.create({ data: { planetId: defended.id, tick: uptoTick, message: `🔙 O reforço de ${sender?.name ?? "um aliado"}${sc} terminou a defesa e está voltando pra base` } });
        }
        await scheduleReturn(fleet.id, fleet, parseUnits(fleet.units));
      } else {
        // Ainda guarnecendo: registra a defesa DESTE tick (igual ataque, 1 por tick),
        // a menos que o alvo esteja sob ataque agora (aí o combate gera o relatório).
        const coord = `${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot}`;
        if (!underAttackThisTick.has(coord)) await writeGarrisonRecord(fleet, uptoTick);
      }
      continue;
    }
    if (fleet.arriveTick > uptoTick) continue;

    // Ameaça FALSA: chegou na órbita e volta SEM engajar nem guarnecer.
    // A notícia NÃO menciona "finta/falso" (se espionada, estragaria a estratégia)
    // — parece só uma frota voltando pra base, como qualquer outra.
    if (fleet.fake) {
      await prisma.news.create({ data: { planetId: fleet.ownerPlanetId, tick: uptoTick, message: `${fleet.name} está voltando pra base` } });
      await scheduleReturn(fleet.id, fleet, parseUnits(fleet.units));
      continue;
    }

    const targetPlanet = await prisma.planet.findUnique({
      where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } },
    });
    if (fleet.mission === "attack" && targetPlanet) {
      // Chegou pra atacar: marca engajada; o combate combinado roda abaixo.
      await startEngagement(fleet.id, targetPlanet.id, fleet.arriveTick);
      besieged.add(`${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot}`);
      continue;
    }
    // Transporte/defesa: estaciona como GUARNIÇÃO por engageTicks; volta depois.
    if (targetPlanet) {
      await prisma.fleet.update({ where: { id: fleet.id }, data: { status: "garrison", arriveTick: fleet.arriveTick + Math.max(1, fleet.engageTicks ?? 1) } });
      // Avisa o planeta defendido que chegou reforço (se não for a própria frota dele).
      const sender = await prisma.planet.findUnique({ where: { id: fleet.ownerPlanetId }, select: { name: true, galaxy: true, system: true, slot: true } });
      if (targetPlanet.id !== fleet.ownerPlanetId) {
        const sc = sender ? ` (${sender.galaxy}:${sender.system}:${sender.slot})` : "";
        // Radar esconde invisíveis (Rakshasa): a contagem na notícia é só das naves
        // VISÍVEIS. Se a frota é toda invisível (0 visíveis), não mostra número nenhum
        // — senão vazaria que o aliado trouxe naves invisíveis.
        const vis = radarVisibleCount(parseUnits(fleet.units));
        const qtd = vis > 0 ? ` (${vis} nave[s])` : "";
        await prisma.news.create({ data: { planetId: targetPlanet.id, tick: uptoTick, message: `🛡️ Reforço chegou: a frota de ${sender?.name ?? "um aliado"}${sc} está defendendo seu planeta${qtd}` } });
      }
      // Registro de DEFESA no menu Combates (mesmo sem combate): comprova que a
      // frota chegou e guarneceu NESTE tick. 1 registro por tick (igual ataque) —
      // os ticks seguintes são gravados no bloco garrison acima. Se o planeta está
      // sob ataque agora, o combate combinado gera o relatório (não duplica aqui).
      const coord = `${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot}`;
      if (!underAttackThisTick.has(coord)) await writeGarrisonRecord(fleet, uptoTick);
      continue;
    }
    await scheduleReturn(fleet.id, fleet, parseUnits(fleet.units));
  }

  // Resolve cada planeta sob ataque UMA vez: junta TODAS as frotas atacantes +
  // a defesa numa só batalha (1 rodada por tick).
  for (const key of besieged) {
    const [g, s, slot] = key.split(":").map(Number);
    await resolveSiege({ galaxy: g, system: s, slot }, uptoTick);
  }

  // Guarnições que terminaram HOJE num planeta que teve combate: agora que o
  // combate rodou (e gravou as naves assimiladas na frota), processa a volta no
  // MESMO tick. scheduleReturn relê as units do banco, então leva as assimiladas
  // junto — e a estadia continua sendo a combinada (não esticou 1 tick).
  for (const fleetId of returnAfterCombat) {
    const fleet = await prisma.fleet.findUnique({ where: { id: fleetId } });
    if (!fleet || fleet.status !== "garrison") continue; // pode ter sido finalizada no combate
    if (totalUnits(parseUnits(fleet.units)) <= 0) continue; // frota aniquilada: nada volta
    const coord = `${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot}`;
    await prisma.news.create({ data: { planetId: fleet.ownerPlanetId, tick: uptoTick, message: `🔙 Sua guarnição em ${coord} terminou — ${fleet.name} está voltando pra base` } });
    const defended = await prisma.planet.findUnique({ where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } }, select: { id: true } });
    if (defended && defended.id !== fleet.ownerPlanetId) {
      const sender = await prisma.planet.findUnique({ where: { id: fleet.ownerPlanetId }, select: { name: true, galaxy: true, system: true, slot: true } });
      const sc = sender ? ` (${sender.galaxy}:${sender.system}:${sender.slot})` : "";
      await prisma.news.create({ data: { planetId: defended.id, tick: uptoTick, message: `🔙 O reforço de ${sender?.name ?? "um aliado"}${sc} terminou a defesa e está voltando pra base` } });
    }
    await scheduleReturn(fleet.id, fleet, parseUnits(fleet.units));
  }

  // SWEEP de segurança: nenhuma frota pode ficar presa FORA da base com 0 naves
  // (ex.: 100% assimilada/dizimada num combate combinado onde outra frota do mesmo
  // ataque ainda tinha naves — a vazia não entrava na finalização e travava no alvo
  // com "0 naves" na tela). Zera essas pra idle na base, limpando o estado órfão.
  const stuck = await prisma.fleet.findMany({
    where: { status: { in: ["outbound", "engaged", "returning", "garrison"] } },
    select: { id: true, units: true, ownerPlanetId: true, status: true, name: true },
  });
  for (const f of stuck) {
    if (totalUnits(parseUnits(f.units)) > 0) continue; // tem naves: segue normal
    // Vira idle na base (sem naves). Zera carga e tempos pra sumir do alvo.
    await prisma.fleet.update({
      where: { id: f.id },
      data: { status: "idle", units: "{}", battleState: null, departTick: 0, arriveTick: 0, launchTick: 0, capMetalium: 0, capCarbonum: 0, capPlutonium: 0 },
    });
  }
}

const RACE_TAG: Record<string, string> = { humanos: "Hum", daharan: "Dah", rakshasa: "Rak", mech: "c-M", insecta: "Ins" };
const ONLINE_MS = 5 * 60 * 1000;

// Visão rica de uma galáxia (setor:paralelo): cabeçalho + slots com pontuação/rank/status.
export async function viewSystem(galaxy: number, system: number, viewer: { id: string; galaxy: number; system: number } | null = null) {
  const thisGalId = galaxyId(galaxy, system);
  const nowMs = Date.now();
  const all = await prisma.planet.findMany({ where: onMap, include: { user: { select: {
    username: true, race: true, lastSeen: true, _count: { select: { memberRounds: true } },
  } } } });
  const ranked = scorePlanets(all, await prisma.fleet.findMany({ select: fleetFields }));
  const byId = new Map(ranked.map((r,i) => [r.planet.id, { rank: i+1, score: r.score }]));
  const systems = systemTotals(ranked);
  const systemIndex = systems.findIndex(r => r.galaxy === thisGalId);

  const gst = await prisma.galaxyState.findUnique({ where: { galaxy: thisGalId } });
  const state = await prisma.gameState.findUnique({ where: { id: 1 } });
  const nowTick = state?.tickNumber ?? 0;
  const mixed = mixedSystems(state);
  const inSystem = all.filter((p) => p.galaxy === galaxy && p.system === system);
  const byslot = new Map(inSystem.map((p) => [p.slot, p]));
  const privateSystem = !!gst?.isPrivate;
  const reservation = !privateSystem && !inSystem.length ? reservedFor(thisGalId) : undefined;
  const players = humanSlots(mixed, privateSystem);
  const capacity = reservation ? 0 : privateSystem ? Math.max(players, ...byslot.keys()) : totalSlots(mixed);
  // Tag de aliança só aparece pros planetas da MESMA aliança do viewer.
  const tags = await allianceTagsForViewer(inSystem.map((p) => p.id), viewer?.id ?? null);

  // Cargo de governo de cada planeta (para colorir o nome): cg/me/mg/md.
  const roleOf = (id: string): string | null =>
    gst?.cgPlanetId === id ? "cg" : gst?.mgPlanetId === id ? "mg" : gst?.mePlanetId === id ? "me" : gst?.mdPlanetId === id ? "md" : null;

  // Raça é SEGREDO: só aparece pro próprio planeta, pro MG desta galáxia, ou
  // pra quem já espionou o alvo (fica salvo). Resto vê "?".
  const viewerGalId = viewer ? galaxyId(viewer.galaxy, viewer.system) : null;
  const isMG = !!viewer && gst?.mgPlanetId === viewer.id;
  // Raça conhecida fica vinculada ao ID do planeta (estável), não à coordenada — assim
  // continua aparecendo pra quem espionou mesmo depois do alvo mudar de galáxia.
  // Fallback por nome cobre relatórios antigos (sem targetPlanetId gravado).
  const spiedRace = new Set<string>();
  if (viewer) {
    // Inclui os relatórios do PRÓPRIO viewer E os dos companheiros de ALIANÇA: qualquer
    // relatório que um aliado gerou está acessível à tag (Visualizar Espionagem / código),
    // então a raça que ele revela (Padrão, Militar etc.) também aparece no mapa da galáxia
    // pra todos os membros — não só pra quem clicou em espionar.
    const mates = await allianceMateIds(viewer.id).catch(() => []);
    const spyIds = [viewer.id, ...mates];
    const reports = await prisma.spyReport.findMany({ where: { spyPlanetId: { in: spyIds } }, select: { targetPlanetId: true, targetCoords: true, targetName: true } });
    reports.forEach((r) => {
      if (r.targetPlanetId) spiedRace.add(`id:${r.targetPlanetId}`); // novo: por ID (segue o planeta)
      else spiedRace.add(`cn:${r.targetCoords}|${r.targetName}`);    // antigo: por coord+nome (compat)
    });
  }

  const slots = [];
  for (let slot = 1; slot <= capacity; slot++) {
    const p: any = byslot.get(slot);
    if (!p) { slots.push({ slot, occupied: false, reservedBot: mixed && !privateSystem && slot > players }); continue; }
    const idleMs = nowMs - new Date(p.user.lastSeen).getTime();
    // Online/inatividade só visível na própria galáxia; fora dela vem null.
    const sameGalaxy = viewerGalId == null || thisGalId === viewerGalId;
    const showRace = viewer?.id === p.id || isMG || spiedRace.has(`id:${p.id}`) || spiedRace.has(`cn:${galaxy}:${system}:${slot}|${p.name}`);
    slots.push({
      slot, occupied: true, planetId: p.id, name: p.name, preposition: p.preposition,
      commander: p.user.username,
      memberRounds: p.user._count.memberRounds,
      skin: typeof p.skin === "string" && p.skin ? p.skin : "terra",
      race: showRace ? p.user.race : null,
      raceTag: showRace ? (RACE_TAG[p.user.race] ?? "?") : null,
      role: roleOf(p.id),
      allianceTag: tags[p.id] ?? null,
      roids: p.roidMetalium + p.roidCarbonum + p.roidPlutonium,
      ...byId.get(p.id)!,
      isBot: mixed && p.isBot,
      online: sameGalaxy && !(mixed && p.isBot) ? idleMs < ONLINE_MS : null,
      idleMs: sameGalaxy && !(mixed && p.isBot) ? idleMs : null,
      protected: isProtected(p, nowTick),
    });
  }
  return {
    galaxy, system,
    privateSystem,
    reservedFor: reservation,
    sectors: isClassic ? MAP_SECTORS : undefined,
    autonomous: mixed && !privateSystem && inSystem.some(autonomousSlot),
    name: gst?.name ?? null,
    flag: gst?.flag ?? null,
    score: systems[systemIndex]?.score ?? 0,
    rank: systemIndex < 0 ? null : systemIndex + 1,
    morale: null, // a definir
    slots,
  };
}

// Tráfego: frotas chegando em planetas da MINHA galáxia (consciência defensiva).
// Ataque (de outra galáxia) = vermelho; transporte (reforço/defesa) = verde.
export async function galaxyTraffic(planetId: string) {
  const me = await prisma.planet.findUnique({ where: { id: planetId }, select: { galaxy: true, system: true, slot: true } });
  if (!me) throw new Error("Planeta nao encontrado");
  const nowTick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;

  // Inclui "garrison": defesa que JÁ CHEGOU e está guarnecendo o planeta (ex.: defesa
  // de aliado na mesma galáxia, TEC 0). Sem isso a linha de defesa somia de "Frotas
  // chegando" assim que a frota chegava (ficava só em "Movimentação").
  const fleets = await prisma.fleet.findMany({ where: { targetGalaxy: me.galaxy, targetSystem: me.system, status: { in: ["outbound", "engaged", "garrison"] } } });
  const ownerIds = [...new Set(fleets.map((f) => f.ownerPlanetId))];
  const owners = await prisma.planet.findMany({ where: { id: { in: ownerIds } }, include: { user: { select: { username: true } } } });
  const ownerMap = new Map(owners.map((o) => [o.id, o]));
  const targets = await prisma.planet.findMany({ where: { galaxy: me.galaxy, system: me.system }, select: { system: true, slot: true, name: true } });
  const targetMap = new Map(targets.map((t) => [`${t.system}:${t.slot}`, t.name]));

  const list = fleets.map((f) => {
    const o = ownerMap.get(f.ownerPlanetId);
    return {
      origin: `${f.originGalaxy}:${f.originSystem}:${f.originSlot}`,
      originName: o?.name ?? null,   // nome do planeta de origem (pro formato "Planeta de Comandante (coord)")
      owner: o?.user.username ?? "?",
      fleetName: f.name,             // nome que o atacante deu à frota (intel, como no GW original)
      target: `${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`,
      targetName: targetMap.get(`${f.targetSystem}:${f.targetSlot}`) ?? null,
      mission: f.mission,            // "attack" | "transport"
      status: f.status,              // "outbound" | "engaged"
      // Radar: frota MINHA mostra tudo; frota de terceiro esconde naves invisíveis (Rakshasa).
      ships: radarVisibleCount(parseUnits(f.units)), // radar esconde as invisíveis até de quem é dono
      ticks: Math.max(0, f.arriveTick - nowTick),
      toMe: f.targetSystem === me.system && f.targetSlot === me.slot,
      own: f.ownerPlanetId === planetId, // frota MINHA (não conta como ameaça/reforço recebido)
    };
  }).sort((a, b) =>
    // Igual ao GW original: ATAQUES primeiro (em cima), DEFESAS depois — cada grupo por TEC.
    (a.mission === "attack" ? 0 : 1) - (b.mission === "attack" ? 0 : 1) || a.ticks - b.ticks
  );

  // Movimentação da galáxia: TODAS as frotas em movimento dos planetas da MINHA
  // galáxia (ataque/defesa), agrupadas por planeta dono.
  const galaxyPlanets = await prisma.planet.findMany({ where: { galaxy: me.galaxy, system: me.system }, include: { user: { select: { username: true } } } });
  const pById = new Map(galaxyPlanets.map((p) => [p.id, p]));
  const moving = await prisma.fleet.findMany({
    where: { ownerPlanetId: { in: galaxyPlanets.map((p) => p.id) }, status: { in: ["outbound", "engaged", "returning", "garrison"] } },
  });
  // Nome do planeta ALVO de cada frota (como no GW original). Os alvos podem estar em
  // qualquer galáxia, então busca por todas as coordenadas de destino em movimento.
  const targetCoordSet = new Set(moving.map((f) => `${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`));
  const targetPlanets = targetCoordSet.size
    ? await prisma.planet.findMany({
        where: { OR: [...targetCoordSet].map((c) => { const [g, s, sl] = c.split(":").map(Number); return { galaxy: g, system: s, slot: sl }; }) },
        select: { galaxy: true, system: true, slot: true, name: true },
      })
    : [];
  const targetNameMap = new Map(targetPlanets.map((t) => [`${t.galaxy}:${t.system}:${t.slot}`, t.name]));

  const byOwner = new Map<string, { planet: string; owner: string; coords: string; fleets: any[] }>();
  for (const f of moving) {
    const o = pById.get(f.ownerPlanetId);
    if (!o) continue;
    if (!byOwner.has(o.id)) byOwner.set(o.id, { planet: o.name, owner: o.user.username, coords: `${o.galaxy}:${o.system}:${o.slot}`, fleets: [] });
    const targetCoords = `${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`;
    byOwner.get(o.id)!.fleets.push({
      name: f.name, mission: f.mission, status: f.status,
      target: targetCoords,
      targetName: targetNameMap.get(targetCoords) ?? null, // nome do planeta alvo (vazio = coord deserta)
      ships: radarVisibleCount(parseUnits(f.units)), // radar esconde as invisíveis até de quem é dono
      ticks: Math.max(0, f.arriveTick - nowTick),
      captured: { metalium: f.capMetalium, carbonum: f.capCarbonum, plutonium: f.capPlutonium },
    });
  }
  const movements = [...byOwner.values()].sort((a, b) => a.coords.localeCompare(b.coords));

  return {
    galaxy: me.galaxy,
    incomingAttacks: list.filter((x) => x.mission === "attack").length,
    incomingToMe: list.filter((x) => x.toMe && x.mission === "attack").length,
    fleets: list,
    movements,
  };
}

// Tráfego pra desenhar no radar da galáxia que o jogador está VISUALIZANDO (não só
// a dele). Mostra: (a) se é a galáxia do jogador, todo o tráfego entrante; (b) em
// qualquer galáxia, as frotas DELE a caminho de lá (pra ver a própria linha de ataque).
export async function viewedTraffic(planetId: string, galaxy: number, system: number) {
  const nowTick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  const me = await prisma.planet.findUnique({ where: { id: planetId }, select: { galaxy: true, system: true } });
  const isMine = !!me && me.galaxy === galaxy && me.system === system;
  // Frotas com destino nessa galáxia. Se não é a minha, só as MINHAS (evita vazar
  // ataques de terceiros contra outros).
  // Inclui "garrison": frota que JÁ CHEGOU e está defendendo/guarnecendo o planeta
  // (ex.: defesa de aliado na mesma galáxia, TEC 0). Sem isso a linha de defesa some
  // do tráfego assim que a frota chega.
  const where = isMine
    ? { targetGalaxy: galaxy, targetSystem: system, status: { in: ["outbound", "engaged", "garrison"] } }
    : { ownerPlanetId: planetId, targetGalaxy: galaxy, targetSystem: system, status: { in: ["outbound", "engaged", "garrison"] } };
  const fleets = await prisma.fleet.findMany({ where: where as any });
  const fleetsOut = fleets.map((f) => ({
    origin: `${f.originGalaxy}:${f.originSystem}:${f.originSlot}`,
    target: `${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`,
    mission: f.mission,
    status: f.status,
    ships: radarVisibleCount(parseUnits(f.units)),
    ticks: Math.max(0, f.arriveTick - nowTick),
    own: f.ownerPlanetId === planetId,
  })).sort((a, b) => a.ticks - b.ticks);
  return { fleets: fleetsOut };
}
