import { Router } from "express";
import { z } from "zod";
import { prisma, TX_OPTS, withWrite } from "../db.js";
import { requireAuth, requireAdmin, type AuthedRequest } from "../auth.js";
import { contactConflict, contactInUse, identifierInUse, isAdminAccount, isAdminUser } from "../identity.js";
import { RESOURCES, nextRoidCost, nextFleetSlotCost, MARKET_FEE, NEWBIE_PROTECTION_TICKS, isProtected } from "../game/constants.js";
import { production, tradeResources } from "../game/economy.js";
import { buildRoid, totalRoids } from "../game/roids.js";
import { RACES, isRaceKey, RACE_KEYS } from "../game/races.js";
import { PLANET_SKINS, SKIN_KEYS, DEFAULT_SKIN, isSkinKey } from "../game/skins.js";
import { startUpgrade, buildUnit, buildAgent, parseTech, cancelOrder, orderRefund } from "../game/fleet.js";
import { AGENTS, AGENT_KEYS, AGENT_FULL_NAME, isAgentKey, parseAgents, stringifyAgents, isShielded, ceNeeded, spySuccessChance, ROIDS_POR_CE } from "../game/agents.js";
import { recallPlayerFleet, recallPreview, createFleet, setFleetComposition, transferUnits, renameFleet, dispatchFleet, viewSystem, galaxyTraffic, viewedTraffic, type ShipCounts } from "../game/galaxy.js";
import { galaxyId, galaxyDecompose, NUM_PARALELOS } from "../game/geo.js";
import { isClassic, MAP_SECTORS, reservedFor } from "../game/mapLayout.js";
import { observeOrder } from "../game/automationLog.js";
import { allocateRurSlot, startingPlanet, resetOwnPlanet } from "../game/round.js";
import { BATTLE_TICKS, simulateCombat, roidCapRate, simulatedDefense } from "../game/combat.js";
import { unitsOfRace, isUnitUnlocked, CLASS_LABEL, unitByName, shipImage, radarVisibleCount, isInvisibleShip, raceTable } from "../game/catalog.js";
import { UNIT_TABLE, unitTableYear } from "../game/unitTable.js";
import { associadoView, becomeAssociado, recordMemberRound, changeName, changePlanetName, changeSkin, activateShield, deactivateShield } from "../game/associados.js";
import { autoExile } from "../game/relocation.js";
import { deleteOwnPlanet } from "../game/deleteplanet.js";
import { randomBytes } from "node:crypto";
import { createPrivateGalaxy, recreatePrivateGalaxy, invitePrivate, joinPrivate, declinePrivate, pendingPrivateInvites, privateView } from "../game/privategalaxy.js";
import { effectiveTec, fuelByDistance, galaxyPenalty, travelTime } from "../game/travel.js";
import { vote, banVote, banUnvote, appoint, setTax, setTaxPerResource, setMarketFee, setMarketLocked, donate, contributeToFund, govView, mgFleets, warInfo, economyInfo, setGalaxyName, setGalaxyFlag, proposeTreaty, acceptTreaty, cancelTreaty, hasActiveTreaty } from "../game/governance.js";
import { attackRange } from "../game/attackRange.js";
import { nextFleetSlotScore, planetScore, scoreBreakdown } from "../game/score.js";
import { clampMorale, moraleMult, history as moraleHistory } from "../game/morale.js";
import { addNews, personalNews, readSpyIntel, recentNews } from "../game/news.js";
import { createAlliance, renameAlliance, requestJoin, cancelJoinRequest, acceptRequest, rejectRequest, leaveAlliance, kickMember, setMemberRole, allianceView, allianceFleetsView, setOrders, attackBoardView, toggleAttackLock, addAttackTarget, removeAttackTarget, claimTarget, unclaimTarget, setTargetShared, shareIntel, allianceIntelView, unshareIntel, runAttackCommand, pushAlliance } from "../game/alliance.js";
import { forumIndex, listTopics, createTopic, getTopic, reply as forumReply, deleteTopic, isForum } from "../game/forum.js";
import { sendChat, recentChat, olderChat, resolveRoom } from "../game/chat.js";
import { almiranteOnPlayerMessage } from "../game/almirante/index.js";
import { pushPublicKey, saveSubscription, removeSubscription, PUSH_ENABLED, pushChatUniverso } from "../game/push.js";
import { checkMissions, missionsView } from "../game/missions.js";
import { sendPM, inbox, sentbox, markRead, unreadCount, conversations, conversation } from "../game/pm.js";
import { SABOTAGES, availableSabotages, executeSabotage, cancelSabotage, sabotageRefund, sabotageOdds, sabotageCatalog, readiness } from "../game/sabotage.js";
import { parseUnits, totalUnits } from "../game/unitmap.js";
import {
  TECHS, TECH_BY_KEY, levelOf, upgradeCost, upgradeTicks, reqsMet, espionageLevel, techQueueBusy,
  travelReductionTicks,
} from "../game/tech.js";
import { config } from "../config.js";
import { mobileOf, mobileHint } from "../contact.js";
import { RUR_PREFILL, RUR_BOTS_PER_GALAXY } from "../game/constants.js";
import { mixedSystems } from "../game/classicSystems.js";
import { nextScheduledStart } from "../game/tick.js";
import { pendingBeta2Start } from "../game/beta2.js";
import { roundResults } from "../game/hall.js";
import { roundCommunity } from "./roundCommunity.js";
import { recordVisit } from "../game/roundCommunity.js";
import { rurOperation, rurReport } from "../game/rurOperation.js";
import { allianceTotals, fleetFields, onMap, scoreFields, scorePlanets, systemTotals, teamFields } from "../game/standings.js";
import { clientIp, trackIp, isLinked, InteractionBlocked, MULTI_ACCOUNT_ALLOWED, MULTI_BLOCK_MSG } from "../game/ipguard.js";
import bcrypt from "bcryptjs";

const quickRound=RUR_PREFILL || RUR_BOTS_PER_GALAXY>0;
export const gameRouter = Router();
gameRouter.use((req, res, next) => {
  if (isClassic && req.method === "POST") res.locals.orderArrival = new Date();
  next();
});
gameRouter.use(requireAuth);

const paletteSchema = z.object({
  accent:z.number().int().min(0).max(7), tone:z.number().int().min(0).max(3),
  navigation:z.number().int().min(0).max(5),
}).strict();
function accountAppearance(user:{palette:string|null;paletteRevision:number}) {
  let colors = null;
  if (user.palette) {
    try { colors = paletteSchema.parse(JSON.parse(user.palette)); } catch { /* usa o padrão */ }
  }
  return {colors,revision:user.paletteRevision};
}

// Preferência da conta, independente das ações e do relógio do planeta.
gameRouter.post("/account/colors", async (req:AuthedRequest,res) => {
  const body = z.object({colors:paletteSchema,initial:z.boolean().optional()}).strict().safeParse(req.body);
  if (!body.success) return res.status(400).json({error:"Cores inválidas."});
  const {colors,initial} = body.data;
  const user = await withWrite(() => prisma.$transaction(async tx => {
    // Importar preferências antigas do navegador uma única vez, mesmo com dois aparelhos.
    await tx.user.updateMany({
      where:{id:req.userId!, ...(initial ? {paletteRevision:0} : {})},
      data:{palette:JSON.stringify(colors),paletteRevision:{increment:1}},
    });
    return tx.user.findUniqueOrThrow({where:{id:req.userId!},select:{palette:true,paletteRevision:true}});
  },TX_OPTS));
  res.json(accountAppearance(user));
});

// Também cobre os segundos entre a hora de abertura e o fim do primeiro tick.
function awaitingStart(state:{roundStartAt:Date|null; tickNumber:number}) {
  return !config.dailySchedule && !!state.roundStartAt &&
    (state.roundStartAt.getTime() > Date.now() || pendingBeta2Start(state));
}

// Round encerrado: congela AÇÕES (mutações). Leituras (GET) seguem liberadas.
// A janela de entrada do próximo round abre no soft-reset (roundResetLeadMinutes
// antes do início), quando o tick volta a 0 e este congelamento deixa de valer.
gameRouter.use(async (req: AuthedRequest, res, next) => {
  if (req.method === "GET") return next();
  if (!MULTI_ACCOUNT_ALLOWED) await trackIp(req.userId!, clientIp(req));
  const owner = await prisma.planet.findUnique({ where: { userId: req.userId! }, select: { id: true, isBot: true, pendingDeleteTick: true } });
  if (owner?.pendingDeleteTick) return res.status(403).json({ error: "Exclusão em andamento." });
  try {
    const st = await prisma.gameState.findUnique({ where: { id: 1 } });
    if (st && st.tickNumber >= config.roundTicks) {
      return res.status(403).json({ error: "Round encerrado — aguarde o próximo round." });
    }
    // No tick 0 as ações seguem as regras normais, inclusive proteção e custos.
    // Só o motor de ticks avança as filas, a produção e os prazos.
    if (owner && !owner.isBot && st && res.locals.orderArrival) {
      observeOrder(req, res, owner.id, st.tickNumber, res.locals.orderArrival);
    }
  } catch (error) { return next(error); }
  next();
});

// RUR mantém o registro antigo. Evita duplicar os dados no Clássico.
if (!isClassic) gameRouter.use((req: AuthedRequest, _res, next) => {
  if (req.method === "POST" && req.userId) {
    const path = req.path.replace(/\/c[a-z0-9]{20,}/gi, "/:id"); // cuid → :id
    prisma.activityLog.create({ data: { userId: req.userId, path } }).catch(() => {});
  }
  next();
});

if (!quickRound) gameRouter.use("/community",roundCommunity);

// Ordem canônica das classes de nave (igual ao Hangar/Frotas): Caça > Corveta >
// Fragata > Destroyer > Cruzador > Nave-mãe > Roider.
const SHIP_CLASS_ORDER: Record<string, number> = { Ca: 0, Co: 1, Fr: 2, De: 3, Cr: 4, Na: 5, Ro: 6 };
function shipSortKey(name: string): [number, number] {
  const u = unitByName(name);
  const cls = u ? (SHIP_CLASS_ORDER[u.classe] ?? 9) : 9;
  // Desempate: ordem da nave dentro da tabela oficial (mantém estável por raça).
  const idx = UNIT_TABLE.findIndex((r) => r.nome === name);
  return [cls, idx < 0 ? 999 : idx];
}
// Ordena uma lista de NOMES de nave por classe (depois pela tabela).
function sortShipNames(names: string[]): string[] {
  return [...names].sort((a, b) => {
    const ka = shipSortKey(a), kb = shipSortKey(b);
    return ka[0] - kb[0] || ka[1] - kb[1];
  });
}
// Reconstrói um mapa {nome: qtd} com as chaves em ordem de classe (a ordem de
// inserção das chaves é o que o front usa pra montar a grade de espionagem).
function sortUnitMap(u: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of sortShipNames(Object.keys(u))) out[name] = u[name];
  return out;
}

// Monta o "snapshot" do planeta + dados derivados pro front.
async function planetView(userId: string) {
  const planet = await prisma.planet.findUnique({
    where: { userId },
    include: { user: { select: { username: true, loginName: true, race: true, avatar: true, raceRound: true, onlineMs: true,
      palette:true, paletteRevision:true, _count: { select: { memberRounds: true } } } } },
  });
  if (!planet) return null;
  // Planeta "abandonado" (o dono já pediu exclusão; só espera os combates nele
  // resolverem). Trata como se não existisse — o jogador já saiu do jogo.
  if (planet.pendingDeleteTick > 0) return null;
  const state = await prisma.gameState.findUnique({ where: { id: 1 } });
  // Ciclo diário: se o round atual (roundStartAt) != round da última escolha de
  // raça, o player precisa (re)escolher a raça antes de jogar (tela obrigatória).
  const roundStartMs = state?.roundStartAt ? new Date(state.roundStartAt).getTime() : null;
  const raceRoundMs = planet.user.raceRound ? new Date(planet.user.raceRound).getTime() : null;
  const mustChooseRace = roundStartMs != null && raceRoundMs !== roundStartMs;

  const raceKey = isRaceKey(planet.user.race) ? planet.user.race : "humanos";
  const race = RACES[raceKey];
  const tick = state?.tickNumber ?? 0;
  const levels = parseTech(planet.tech);
  const hangar = parseUnits(planet.units);
  const propLevel = travelReductionTicks(levels); // redução de viagem (ticks)


  const orders = await prisma.buildOrder.findMany({ where: { planetId: planet.id }, orderBy: { completeTick: "asc" } });
  const myFleets = await prisma.fleet.findMany({ where: { ownerPlanetId: planet.id } });
  // Total de cada nave = base (hangar) + TODAS as frotas (idle/atacando/defendendo).
  const shipTotals: Record<string, number> = { ...hangar };
  for (const f of myFleets) {
    const fu = parseUnits(f.units);
    for (const n of Object.keys(fu)) shipTotals[n] = (shipTotals[n] || 0) + fu[n];
  }
  const breakdown = scoreBreakdown(planet, shipTotals);

  // Rank global por pontuação canônica (naves + estoque + roids + agentes + evoluções).
  const allP = await prisma.planet.findMany({ where: onMap, select: scoreFields });
  const allF = await prisma.fleet.findMany({ select: fleetFields });
  const position = scorePlanets(allP, allF).findIndex(r => r.planet.id === planet.id);
  const rank = position < 0 ? null : position + 1;
  const onlineCount = await prisma.user.count({ where: { lastSeen: { gt: new Date(Date.now() - 5 * 60 * 1000) } } });
  const gstate = await prisma.galaxyState.findUnique({ where: { galaxy: galaxyId(planet.galaxy, planet.system) } });
  const income = production(planet,gstate);
  const cargo = gstate?.cgPlanetId === planet.id ? "Comandante de Galáxia"
    : gstate?.mePlanetId === planet.id ? "Ministro da Economia"
    : gstate?.mgPlanetId === planet.id ? "Ministro de Guerra"
    : gstate?.mdPlanetId === planet.id ? "Ministro da Diplomacia" : null;
  const afford = (c: { metalium: number; carbonum: number; plutonium: number }) =>
    planet.metalium >= c.metalium && planet.carbonum >= c.carbonum && planet.plutonium >= c.plutonium;

  // Tecnologias (Pesquisa + Construcao).
  const techCatalog = TECHS.map((def) => {
    const level = levelOf(levels, def.key);
    const maxed = level >= def.max;
    const cost = maxed ? null : upgradeCost(def, level);
    const ok = reqsMet(def, levels);
    return {
      key: def.key, name: def.name, category: def.category, kind: def.kind, desc: def.desc,
      ...(def.category === "sabotagem" && def.kind === "building" && {
        unlocksSabotages: SABOTAGES.filter(s => s.building === def.key).map(s => s.name),
      }),
      level, max: def.max, maxed, cost, ticks: maxed ? null : upgradeTicks(def, level),
      reqsMet: ok, requires: def.requires.map((r) => ({ name: TECH_BY_KEY[r.key]?.name ?? r.key, level: r.level })),
      affordable: !!cost && afford(cost),
      canStart: !maxed && ok && !!cost && afford(cost) && !techQueueBusy(def, orders),
    };
  });

  // Catalogo de naves REAIS da raca (tabela oficial).
  const units = unitsOfRace(raceKey).map((u) => ({
    name: u.nome, race: u.race, classe: u.classe, classeLabel: CLASS_LABEL[u.classe], tipo: u.tipo, roider: u.roider,
    img: shipImage(u.nome),
    alvos: u.alvos.map((a) => CLASS_LABEL[a]),
    stats: { ini: u.ini, agi: u.agi, varm: u.varm, qarm: u.qarm, pfog: u.pfog, fusel: u.fusel, rp: u.rp, tec: u.tec, comb: u.comb },
    travelTec: effectiveTec(u.classe, propLevel, u.tec), // TEC efetivo dentro da galáxia (com propulsão)
    cost: { metalium: u.m, carbonum: u.c, plutonium: u.p },
    ticks: u.ticks,
    count: hangar[u.nome] ?? 0,           // na BASE (pra Frotas usar)
    total: shipTotals[u.nome] ?? 0,       // base + todas as frotas
    unlocked: isUnitUnlocked(raceKey, u, levels),
    captured: false,
  }));

  // Naves CAPTURADAS/assimiladas: de OUTRA raça (na base ou em frotas). Aparecem
  // pra você ver e CARREGAR em frotas (não dá pra construir — não é sua raça).
  const ownNames = new Set(unitsOfRace(raceKey).map((u) => u.nome));
  for (const name of Object.keys(shipTotals)) {
    if ((shipTotals[name] ?? 0) <= 0 || ownNames.has(name)) continue;
    const u = unitByName(name);
    if (!u) continue;
    units.push({
      name: u.nome, race: u.race, classe: u.classe, classeLabel: CLASS_LABEL[u.classe], tipo: u.tipo, roider: u.roider,
      img: shipImage(u.nome),
      alvos: u.alvos.map((a) => CLASS_LABEL[a]),
      stats: { ini: u.ini, agi: u.agi, varm: u.varm, qarm: u.qarm, pfog: u.pfog, fusel: u.fusel, rp: u.rp, tec: u.tec, comb: u.comb },
      travelTec: effectiveTec(u.classe, propLevel, u.tec),
      cost: { metalium: u.m, carbonum: u.c, plutonium: u.p },
      ticks: u.ticks,
      count: hangar[name] ?? 0,
      total: shipTotals[name] ?? 0,
      unlocked: false,
      captured: true,
    });
  }

  // Sabotagens ATIVAS sofridas: efeitos em vigor no planeta (ficam visíveis enquanto
  // duram). Mostra o que a sabotagem faz e quantos ticks faltam pra acabar.
  const activeEffects = await prisma.planetEffect.findMany({ where: { planetId: planet.id, expiresTick: { gt: tick } } });
  const freezeUntil = activeEffects.find(e => e.kind === "prodfreeze")?.expiresTick;
  const queue = orders.map((o) => ({
    id: o.id, kind: o.kind, shipClass: o.shipClass, key: o.techKey ?? null,
    // research | building (pra distinguir pesquisa de construção na fila) | null p/ naves
    techKind: o.kind === "tech" ? (TECH_BY_KEY[o.techKey ?? ""]?.kind ?? null) : null,
    label: o.kind === "ship" && o.shipClass
      ? `${o.quantity}x ${o.shipClass}`
      : o.kind === "agent" && o.shipClass
      ? `${o.quantity}x ${AGENTS[o.shipClass as keyof typeof AGENTS]?.name ?? o.shipClass}`
      : `${TECH_BY_KEY[o.techKey ?? ""]?.name ?? o.techKey} (nv ${o.targetLevel})`,
    quantity: o.quantity,
    ticksRemaining: Math.max(0, o.completeTick - tick),
    refund: o.kind === "tech" || o.kind === "ship" ? orderRefund(o, tick, freezeUntil) : undefined,
  }));

  const roids = { metalium: planet.roidMetalium, carbonum: planet.roidCarbonum, plutonium: planet.roidPlutonium, total: totalRoids(planet) };

  const sabotageEffects = activeEffects.map((e) => {
    let label: string;
    if (e.kind === "prodfreeze") label = "🏭 Linha de produção de naves paralisada";
    else if (e.kind === "proddebuff") label = `📉 Produção reduzida em ${e.pct}%`;
    else label = e.kind;
    return { kind: e.kind, pct: e.pct, label, ticksRemaining: Math.max(0, e.expiresTick - tick) };
  }).sort((a, b) => b.ticksRemaining - a.ticksRemaining);

  return {
    commander: planet.user.username,
    orientation: quickRound || mustChooseRace ? undefined : {
      elapsed:Math.max(0,tick-planet.createdTick),
      until:planet.createdTick+NEWBIE_PROTECTION_TICKS,
      requests:await prisma.apprenticeship.count({where:{mentorId:planet.id,accepted:false}}),
    },
    rur: quickRound && !mustChooseRace && tick < config.roundTicks
      ? await rurOperation(prisma,planet,myFleets) : undefined,
    progressResetAt: planet.progressResetAt,
    memberRounds: planet.user._count.memberRounds,
    commanderAvatar: planet.user.avatar ?? null,
    commanderTitle: `${planet.user.username} ${planet.preposition} ${planet.name}`,
    onlineMs: Number(planet.user.onlineMs ?? 0n), // tempo total no GW (brincadeira do Lythorf)
    // `table` = rótulo da raça na TABELA de naves ("Humana", "c-Mech"...), que é o
    // que cada nave traz em `race`. O front compara por ele pra saber o que é da
    // SUA raça x capturada (name "Humanos" != table "Humana" marcava tudo errado).
    race: { key: race.key, name: race.name, table: raceTable(raceKey), tagline: race.tagline, lore: race.lore, traits: race.traits, img: `/art/races/${race.key}.png` },
    planet: {
      id: planet.id, name: planet.name, coords: `${planet.galaxy}:${planet.system}:${planet.slot}`,
      skin: isSkinKey(planet.skin) ? planet.skin : DEFAULT_SKIN,
      resources: { metalium: planet.metalium, carbonum: planet.carbonum, plutonium: planet.plutonium },
      roids,
      productionPerTick: income.net,
      productionTax: income.tax,
      // Custo do próximo roid de CADA recurso, pago no PRÓPRIO recurso (canon original):
      // roid de Metalium custa Metalium, de Carbonum custa Carbonum, de Plutonium custa Plutonium.
      nextRoidCost: {
        metalium: nextRoidCost("metalium", planet.roidMetalium).metalium,
        carbonum: nextRoidCost("carbonum", planet.roidCarbonum).carbonum,
        plutonium: nextRoidCost("plutonium", planet.roidPlutonium).plutonium,
      },
      miningBonus: income.bonus, travelReduction: propLevel,
      score: breakdown.total, scoreBreakdown: breakdown, rank, cargo,
      fleetSlots: planet.fleetSlots, fleetsActive: myFleets.length,
      nextFleetSlotCost: nextFleetSlotCost(planet.fleetSlots),
      nextFleetSlotScore: nextFleetSlotScore(planet),
      autoExiles: planet.autoExiles,
      onVacation: planet.onVacation,
      morale: clampMorale(planet.morale), stealth: planet.stealth, readiness: readiness(planet),
      alertBonus: planet.alertBonus, moraleHistory: moraleHistory(planet).reverse(),
      moralePct: Math.round(moraleMult(planet.morale) * 100), // % de produção pela moral
      protection: (() => {
        // Proteção = a de novato (createdTick+72) OU o escudo manual (shieldUntilTick), o que durar mais.
        const novatoUntil = planet.createdTick + NEWBIE_PROTECTION_TICKS;
        const until = Math.max(novatoUntil, planet.shieldUntilTick ?? 0);
        return {
          active: tick < until,
          ticksLeft: Math.max(0, until - tick),
          source: tick < until ? ((planet.shieldUntilTick ?? 0) > novatoUntil ? "shield" : "novato") : null,
        };
      })(),
    },
    agents: (() => {
      const a = parseAgents(planet.agents);
      const myCE = a["CE"] ?? 0;
      const need = ceNeeded(roids.total, raceKey);
      return {
        counts: a,
        protection: { ce: myCE, needed: need, shielded: myCE >= need, roids: roids.total, roidsPerCE: ROIDS_POR_CE },
      };
    })(),
    onlineCount,
    newsUnread: await prisma.news.count({ where: { planetId: planet.id, ...personalNews, createdAt: { gt: planet.newsSeenAt ?? new Date(0) } } }),
    admin: isAdminAccount(planet.user),
    appearance: accountAppearance(planet.user),
    privateInvites: await pendingPrivateInvites(planet.id),
    galaxyFund: {
      metalium: gstate?.fundMetalium ?? 0, carbonum: gstate?.fundCarbonum ?? 0, plutonium: gstate?.fundPlutonium ?? 0,
      taxRate: gstate?.taxRate ?? 0, marketFee: gstate?.marketFee ?? MARKET_FEE * 100,
      marketLocked: gstate?.marketLocked ?? false,
      // Cargos desta galáxia (pro menu lateral mostrar o item de cada cargo).
      iAmCG: gstate?.cgPlanetId === planet.id, // Comandante da Galáxia
      iAmME: gstate?.mePlanetId === planet.id, // Ministro da Economia
      iAmMG: gstate?.mgPlanetId === planet.id, // Ministro da Guerra
      iAmMD: gstate?.mdPlanetId === planet.id, // Ministro da Diplomacia
    },
    tech: techCatalog,
    units,
    queue,
    effects: { espionage: espionageLevel(levels) },
    sabotageEffects,
    mustChooseRace,
    game: {
      tickNumber: tick, lastTickAt: state?.lastTickAt ?? null, tickIntervalSeconds: config.tickIntervalSeconds,
      roundTicks: config.roundTicks, roundEnded: tick >= config.roundTicks,
      preparing: !!state && awaitingStart(state),
      roundStartAt: state?.roundStartAt ?? null,
      nextRoundStartAt: config.dailySchedule && roundStartMs != null ? new Date(nextScheduledStart(roundStartMs)) : null,
    },
  };
}

gameRouter.get("/round-results", async (req: AuthedRequest, res, next) => {
  try {
    const results = await prisma.$transaction(async tx => {
      const state = await tx.gameState.findUnique({where:{id:1}});
      if (!state || state.tickNumber < config.roundTicks) return null;
      const board=await roundResults(tx, req.userId);
      if (!quickRound || !req.userId || !board.personal) return board;
      return {...board,rur:await rurReport(tx,req.userId)};
    }, TX_OPTS);
    if (!results) return res.status(409).json({error:"O round não está encerrado."});
    res.set("Cache-Control","private, no-store").json(results);
  } catch (error) { next(error); }
});

gameRouter.get("/me", async (req: AuthedRequest, res) => {
  // Acumula o TEMPO ONLINE: soma o intervalo desde o último ping, se for curto
  // (< 2 min = jogador seguia ativo). Intervalo maior = ficou fora, não conta.
  await withWrite(async () => {
    const prev = await prisma.user.findUnique({ where: { id: req.userId! }, select: { lastSeen: true } });
    const now = new Date();
    const deltaMs = prev ? now.getTime() - new Date(prev.lastSeen).getTime() : 0;
    const add = deltaMs > 0 && deltaMs < 2 * 60 * 1000 ? deltaMs : 0;
    await prisma.user.update({ where: { id: req.userId! }, data: { lastSeen: now, onlineMs: { increment: BigInt(add) } } });
  }).catch(() => {});
  await trackIp(req.userId!, clientIp(req));
  // Verifica/concede missões de novato cumpridas (recompensa automática).
  await withWrite(async () => {
    const myP = await prisma.planet.findUnique({ where: { userId: req.userId! },
      select: { id:true,galaxy:true,isBot:true,pendingDeleteTick:true,slot:true,user:{select:{raceRound:true,associado:true}} } });
    if (!myP || myP.galaxy > MAP_SECTORS) return;
    const state = await prisma.gameState.findUnique({ where: { id: 1 } });
    if (state?.roundStartAt && myP.user.raceRound?.getTime() !== state.roundStartAt.getTime()) return;
    if (state && (state.tickNumber >= config.roundTicks || awaitingStart(state))) return;
    await checkMissions(myP.id, state?.tickNumber ?? 0);
    if (myP.user.associado) await recordMemberRound(prisma, req.userId!, state);
    if (!quickRound && req.query.visit==="1" && state && state.tickNumber>0 &&
        !myP.isBot && !myP.pendingDeleteTick && myP.slot>0) await recordVisit(prisma,myP.id);
  }).catch(() => {});
  const view = await planetView(req.userId!);
  if (!view) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json(view);
});

gameRouter.get("/missions", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! }, select: { id: true } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const state = await prisma.gameState.findUnique({ where: { id: 1 } });
  res.json({ missions: await missionsView(planet.id, !!state && awaitingStart(state)) });
});

const buildSchema = z.object({ resource: z.enum(["metalium", "carbonum", "plutonium"]), count: z.number().int().min(1).max(1000).optional() });
gameRouter.post("/roids/build", async (req: AuthedRequest, res) => {
  const parsed = buildSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Recurso invalido" });
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  if (planet.onVacation) return res.status(400).json({ error: "Planeta em modo férias — congelado. Saia das férias pra evoluir." });
  try { await buildRoid(planet.id, parsed.data.resource, parsed.data.count ?? 1); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao produzir roid" }); }
  res.json(await planetView(req.userId!));
});

const upgradeSchema = z.object({ key: z.string() });
gameRouter.post("/upgrade", async (req: AuthedRequest, res) => {
  const parsed = upgradeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  if (planet.onVacation) return res.status(400).json({ error: "Planeta em modo férias — congelado. Saia das férias pra evoluir." });
  try { await startUpgrade(planet.id, parsed.data.key); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha no upgrade" }); }
  res.json(await planetView(req.userId!));
});

// Cancela um item da fila (reembolso proporcional ao tempo restante).
gameRouter.post("/queue/:id/cancel", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await cancelOrder(planet.id, req.params.id); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao cancelar" }); }
  res.json(await planetView(req.userId!));
});

const buildUnitSchema = z.object({ name: z.string(), quantity: z.number().int().min(1).max(100_000_000) });
gameRouter.post("/units/build", async (req: AuthedRequest, res) => {
  const parsed = buildUnitSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  if (planet.onVacation) return res.status(400).json({ error: "Planeta em modo férias — congelado. Saia das férias pra construir." });
  try { await buildUnit(planet.id, parsed.data.name, parsed.data.quantity); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha na construcao" }); }
  res.json(await planetView(req.userId!));
});

// ===== Galaxia & frotas =====
gameRouter.get("/galaxy/:galaxy/:system", async (req: AuthedRequest, res) => {
  const galaxy = Number(req.params.galaxy), system = Number(req.params.system);
  if (!Number.isInteger(galaxy) || !Number.isInteger(system) || galaxy < 1 || system < 1) {
    return res.status(400).json({ error: "Coordenadas invalidas" });
  }
  const me = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  // Online/inatividade só na própria galáxia; raça é segredo (própria/MG/espionada).
  const view: any = await viewSystem(galaxy, system, me ? { id: me.id, galaxy: me.galaxy, system: me.system } : null);
  // Agentes que EU posso USAR aqui: precisa ter PESQUISADO o tipo E ter pelo menos
  // 1 TREINADO (espionar gasta 1). Sem treinar, o botão fica desabilitado.
  const lvl = me ? espionageLevel(parseTech(me.tech)) : 0;
  const myAgents = me ? parseAgents(me.agents) : {};
  const usable = (k: string, need: number) => lvl >= need && (myAgents[k] ?? 0) >= 1;
  view.agents = { P: usable("P", 2), M: usable("M", 3), T: usable("T", 4), D: usable("D", 5) };
  res.json(view);
});

gameRouter.get("/fleets", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const state = await prisma.gameState.findUnique({ where: { id: 1 } });
  const tick = state?.tickNumber ?? 0;
  // Redução de propulsão = nº de construções de deslocamento feitas (NÃO existe
  // tech "propulsao" — isso retornava 0 e a tela mostrava TEC sem redução).
  const prop = travelReductionTicks(parseTech(planet.tech));
  // Ordem ESTÁVEL por criação (cuid cresce com o tempo): Frota 1, 2, 3... sempre na
  // mesma posição mesmo depois de renomeada. Ordenar por `name` embaralhava as colunas
  // quando o jogador batizava as frotas (bug: "Defesa Rápida" era a 1ª e ia pro fim).
  const fleets = await prisma.fleet.findMany({ where: { ownerPlanetId: planet.id }, orderBy: { id: "asc" } });
  const out = fleets.map((f) => {
    const units = parseUnits(f.units);
    const myGalId = galaxyId(planet.galaxy, planet.system);
    const tecBase = travelTime(myGalId, myGalId, units, prop); // TEC da frota (penalidade 0)
    const costs = fuelByDistance(units);
    const recall = recallPreview(f, tick, prop);
    return {
      id: f.id, name: f.name, mission: f.mission, status: f.status, idle: f.status === "idle",
      origin: `${f.originGalaxy}:${f.originSystem}:${f.originSlot}`,
      target: `${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}`,
      units, totalShips: totalUnits(units),
      travelTicks: f.travelTicks,
      // Agendada (scheduled): ainda na base, parte em launchTick. Mostra a contagem até a partida.
      scheduled: f.status === "scheduled",
      launchIn: f.status === "scheduled" ? Math.max(0, f.launchTick - tick) : 0,
      ticksRemaining: f.status === "engaged" ? Math.max(0, BATTLE_TICKS - f.battleTicksDone)
        : f.status === "scheduled" ? Math.max(0, f.launchTick - tick)
        : Math.max(0, f.arriveTick - tick),
      captured: { metalium: f.capMetalium, carbonum: f.capCarbonum, plutonium: f.capPlutonium },
      // Pode recuar enquanto está fora: indo, em combate OU guarnecendo/defendendo
      // (garrison). Agendada também dá pra cancelar (ainda nem partiu). Só não dá
      // quando já está voltando (returning) ou na base (idle).
      canRecall: !!recall, recall,
      // Mantém as chaves antigas de TEC. Custos indexados pelo adicional de distância.
      travel: { galaxia: tecBase, setor: tecBase + 2, universo: tecBase + 4, costs,
        fuel: f.status === "idle" ? costs[0] : (f.fuelPaid ?? costs[4]) },
    };
  });
  res.json({ fleets: out });
});

// Tráfego: frotas chegando na sua galáxia (ataques/defesas).
gameRouter.get("/traffic", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json(await galaxyTraffic(planet.id));
});
// Tráfego pra desenhar no radar da galáxia que está sendo VISUALIZADA (inclui as
// minhas frotas indo pra lá — ex: a linha do meu ataque).
gameRouter.get("/traffic-at/:galaxy/:system", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json(await viewedTraffic(planet.id, Number(req.params.galaxy), Number(req.params.system)));
});

gameRouter.post("/fleets/:id/recall", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try {
    const previousStatus = await recallPlayerFleet(req.params.id, planet.id, req.body?.revision);
    res.locals.cancelledSchedule = previousStatus === "scheduled";
  }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao recuar" }); }
  res.json({ ok: true });
});

// Cria uma frota persistente (paga, custo ×5, máx 5).
gameRouter.post("/fleets/create", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await createFleet(planet.id); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao criar frota" }); }
  res.json(await planetView(req.userId!));
});

// Carrega/descarrega naves de uma frota idle (define a composição desejada).
const loadSchema = z.object({ units: z.record(z.string(), z.number().int().min(0)) });
gameRouter.post("/fleets/:id/load", async (req: AuthedRequest, res) => {
  const parsed = loadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await setFleetComposition(planet.id, req.params.id, parsed.data.units as ShipCounts); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao carregar" }); }
  res.json(await planetView(req.userId!));
});

// Transfere naves DIRETO entre frotas (ou base <-> frota), sem descarregar antes.
const transferSchema = z.object({
  from: z.string().min(1), // id da frota ou "base"
  to: z.string().min(1),
  units: z.record(z.string(), z.number().int().min(0)),
});
gameRouter.post("/fleets/transfer", async (req: AuthedRequest, res) => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await transferUnits(planet.id, parsed.data.from, parsed.data.to, parsed.data.units as ShipCounts); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao transferir" }); }
  res.json(await planetView(req.userId!));
});

gameRouter.post("/fleets/:id/rename", async (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : "";
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await renameFleet(planet.id, req.params.id, name); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao renomear" }); }
  res.json({ ok: true });
});

// Envia uma frota idle (já carregada) a um destino.
const dispatchSchema = z.object({
  galaxy: z.number().int().min(1), system: z.number().int().min(1), slot: z.number().int().min(1),
  mission: z.enum(["attack", "transport"]),
  ticks: z.number().int().min(1).max(6).optional(), // ataque clampa 3, defesa 6 (em dispatchFleet)
  fake: z.boolean().optional(),
  launchDelay: z.number().int().min(0).max(6).optional(), // envio agendado: parte em N ticks (0 = agora)
});
gameRouter.post("/fleets/:id/dispatch", async (req: AuthedRequest, res) => {
  const parsed = dispatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const { galaxy, system, slot, mission, ticks, fake, launchDelay } = parsed.data;
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await dispatchFleet(planet.id, req.params.id, { galaxy, system, slot }, mission, ticks ?? 3, !!fake, launchDelay ?? 0); }
  catch (e: any) { return res.status(e instanceof InteractionBlocked ? 403 : 400).json({ error: e.message ?? "Falha ao enviar frota" }); }
  res.json({ ok: true });
});

// Penalidade de distância (TEC) até uma galáxia. O cliente soma o TEC da frota selecionada.
gameRouter.get("/travel/:galaxy/:system/:slot", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json({ penalty: galaxyPenalty(galaxyId(planet.galaxy, planet.system), galaxyId(Number(req.params.galaxy), Number(req.params.system))) });
});

// ===== Treino de agentes de inteligência =====
gameRouter.get("/agents", async (req: AuthedRequest, res) => {
  const me = await prisma.planet.findUnique({ where: { userId: req.userId! }, include: { user: { select: { race: true } } } });
  if (!me) return res.status(404).json({ error: "Planeta nao encontrado" });
  const lvl = espionageLevel(parseTech(me.tech));
  const counts = parseAgents(me.agents);
  const raceKey = isRaceKey(me.user.race) ? me.user.race : "humanos";
  const myRoids = me.roidMetalium + me.roidCarbonum + me.roidPlutonium;
  const myCE = counts["CE"] ?? 0;
  const need = ceNeeded(myRoids, raceKey);
  const orders = await prisma.buildOrder.findMany({ where: { planetId: me.id, kind: "agent" }, orderBy: { completeTick: "asc" } });
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  res.json({
    race: raceKey, // raça do jogador — o cliente usa pra escolher a arte dos agentes
    catalog: AGENT_KEYS.map((k) => {
      const d = AGENTS[k];
      return { key: k, name: d.name, desc: d.desc, level: d.level, offensive: d.offensive,
        cost: { metalium: d.m, carbonum: d.c, plutonium: d.p }, ticks: d.ticks,
        unlocked: lvl >= d.level, count: counts[k] ?? 0 };
    }),
    protection: { ce: myCE, needed: need, shielded: myCE >= need, roids: myRoids, roidsPerCE: ROIDS_POR_CE },
    // Estoque atual — o cliente usa pra mostrar "total: X/Y/Z · falta recurso" (pedido Zima).
    resources: { metalium: me.metalium, carbonum: me.carbonum, plutonium: me.plutonium },
    training: orders.map((o) => ({ id: o.id, key: o.shipClass, quantity: o.quantity, ticksRemaining: Math.max(0, o.completeTick - tick) })),
  });
});

const buildAgentSchema = z.object({ key: z.string(), quantity: z.number().int().min(1).max(1_000_000) });
gameRouter.post("/agents/build", async (req: AuthedRequest, res) => {
  const parsed = buildAgentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  if (planet.onVacation) return res.status(400).json({ error: "Planeta em modo férias — congelado. Saia das férias pra treinar agentes." });
  try { await buildAgent(planet.id, parsed.data.key, parsed.data.quantity); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha no treino" }); }
  res.json(await planetView(req.userId!));
});

// Espionagem por AGENTE: P(padrão) M(militar) T(transmissão) D(duplo).
// Gasta 1 agente do tipo (dê certo ou não). Sucesso é DETERMINÍSTICO: o alvo
// está protegido se CE × 2 ≥ roids do alvo (Rakshasa: CE +30%).
const spySchema = z.object({
  galaxy: z.number().int().min(1), system: z.number().int().min(1), slot: z.number().int().min(1).max(15),
  agent: z.enum(["P", "M", "T", "D"]),
});
gameRouter.post("/spy", async (req: AuthedRequest, res) => {
  const parsed = spySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  try {
  const me = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!me) return res.status(404).json({ error: "Planeta nao encontrado" });
  const lvl = espionageLevel(parseTech(me.tech));
  const { galaxy, system, slot, agent } = parsed.data;
  if (lvl < AGENTS[agent].level) return res.status(400).json({ error: `Pesquise mais Inteligência para o agente ${agent}` });

  // Uma tentativa consome um agente, mesmo se a operação falhar.
  const myAgents = parseAgents(me.agents);
  const have = myAgents[agent] ?? 0;
  if (have < 1) return res.status(400).json({ error: `Você não tem agentes ${agent} treinados (treine na Inteligência)` });

  const target = await prisma.planet.findUnique({ where: { galaxy_system_slot: { galaxy, system, slot } }, include: { user: { select: { username: true, race: true, lastSeen: true } } } });
  if (!target) return res.status(404).json({ error: "Nenhum planeta nessas coordenadas" });
  if (target.id === me.id) return res.status(400).json({ error: "Você não espiona o próprio planeta" });
  // Modo férias: planeta congelado não espiona e não pode ser espionado.
  if (me.onVacation) return res.status(400).json({ error: "Seu planeta está em modo férias — saia das férias pra espionar." });
  if (target.onVacation) return res.status(400).json({ error: "Esse planeta está em modo férias — não pode ser espionado." });
  // Proteção: quem está protegido não espiona, e não se espiona quem está protegido.
  const tkProt = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  if (isProtected(me, tkProt)) return res.status(400).json({ error: "Você está sob proteção — não pode espionar enquanto estiver protegido (desative o escudo primeiro)." });
  if (isProtected(target, tkProt)) return res.status(400).json({ error: "Alvo sob proteção — não pode ser espionado enquanto estiver protegido." });
  const raceKey = isRaceKey(target.user.race) ? target.user.race : "humanos";

  const consumed = await withWrite(async () => {
    // Verifica na mesma fila da assinatura, sem consumir o agente se o pacto já vale.
    if (await hasActiveTreaty(galaxyId(me.galaxy, me.system), galaxyId(target.galaxy, target.system))) return "pacto";
    if (await isLinked(me.userId, target.userId)) return null;
    myAgents[agent] = have - 1;
    return prisma.planet.updateMany({
      where: { id: me.id, agents: me.agents }, data: { agents: stringifyAgents(myAgents) },
    });
  });
  if (consumed === "pacto") return res.status(400).json({ error: "Há um pacto de não agressão com esse sistema. Você não pode espionar." });
  if (!consumed) return res.status(403).json({error:MULTI_BLOCK_MSG});
  if (!consumed.count) return res.status(409).json({ error: "A quantidade de agentes mudou. Atualize e tente novamente." });

  const ownRoids = me.roidMetalium + me.roidCarbonum + me.roidPlutonium;
  const tkNow = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  const tgtAgents = parseAgents(target.agents);
  const tgtCE = tgtAgents["CE"] ?? 0;
  const tgtRoids = target.roidMetalium + target.roidCarbonum + target.roidPlutonium;
  const myAE = myAgents["AE"] ?? 0;
  const myCoords = `${me.galaxy}:${me.system}:${me.slot}`;
  const succ = spySuccessChance(myAE, ownRoids, tgtCE, tgtRoids, target.user.race);
  if (Math.random() >= succ) {
    // Mensagem honesta: só avisa o alvo (e credita à CE dele) se o alvo TEM CE.
    // Sem AE / AE fraco não é "contra-espionagem do alvo".
    const chancePct = Math.round(succ * 100);
    if (myAE <= 0) {
      return res.json({ failed: true, error: `Você não tem Coordenador de Operação (CO) — treine CO na Inteligência. Perdeu 1 agente ${agent}.` });
    }
    if (tgtCE > 0) {
      await addNews(target.id, tkNow, `🛡️ Sua contra-espionagem barrou um ${AGENT_FULL_NAME[agent]} de ${me.name} (${myCoords})`);
      return res.json({ failed: true, error: `Espionagem barrada pela contra-espionagem do alvo (chance era ${chancePct}%). Perdeu 1 agente ${agent}.` });
    }
    return res.json({ failed: true, error: `Espionagem falhou: operação frustrada (chance era ${chancePct}%). Treine mais CO. Perdeu 1 agente ${agent}.` });
  }
  // Naves do alvo = base (hangar) + TODAS as frotas dele (idle/atacando/defendendo).
  // (Sem isso, a pontuação/força espionada saía MUITO menor que a real quando o
  // alvo tinha a frota fora da base.)
  const units = parseUnits(target.units);
  const tgtFleets = await prisma.fleet.findMany({ where: { ownerPlanetId: target.id }, select: { units: true } });
  for (const f of tgtFleets) { const fu = parseUnits(f.units); for (const n of Object.keys(fu)) units[n] = (units[n] || 0) + fu[n]; }
  const intel: any = { agent, tick: tkNow, coords: `${galaxy}:${system}:${slot}`, name: target.name, commander: target.user.username, race: RACES[raceKey].name };

  if (agent === "P") {
    // Padrão: raça, pontuação, recursos em estoque, roids e qtd TOTAL de naves.
    intel.score = planetScore(target, units);
    intel.raceKey = raceKey;
    intel.readiness = readiness(target);
    intel.morale = clampMorale(target.morale);
    intel.resources = { metalium: target.metalium, carbonum: target.carbonum, plutonium: target.plutonium };
    intel.roids = { metalium: target.roidMetalium, carbonum: target.roidCarbonum, plutonium: target.roidPlutonium };
    // Rakshasa: invisíveis não contam — só roiders. Demais raças: total normal.
    intel.totalShips = radarVisibleCount(units);
    intel.online = Date.now() - new Date(target.user.lastSeen).getTime() < 5 * 60 * 1000;
  } else if (agent === "M") {
    // Militar: QUAIS e quantas naves — TODAS do alvo (base + todas as frotas, já
    // somadas em `units` acima). Naves INVISÍVEIS (tipo Invisivel, ex.: Rakshasa)
    // NUNCA aparecem — nem quando foram ASSIMILADAS pelo Mech (a invisibilidade é
    // da nave, não da raça do dono). Só as roiders invisíveis são detectáveis.
    const u = Object.fromEntries(Object.entries(units).filter(([n]) => !isInvisibleShip(n)));
    intel.ships = sortShipNames(Object.keys(u)).map((name) => ({ name, count: u[name] }));
  } else if (agent === "T") {
    // Transmissão: notícias recentes do alvo. Pega 60 (mesmo tanto que o dono vê na
    // aba Notícias) — o código de 20 trazia pouco histórico (reclamação: "AT muito curto").
    intel.news = (await recentNews(target.id, 60)).map((n) => `#${n.tick} ${n.message}`);
    // E o TRÁFEGO chegando no alvo (ataques/defesas a caminho) — a descrição da tech
    // promete "Notícias do alvo E tráfego" e no round passado o AT mostrava isso embaixo
    // das notícias. Frotas que miram a coord EXATA do alvo (outbound/engaged/garrison).
    const tkNow2 = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
    const incoming = await prisma.fleet.findMany({
      where: { targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot, status: { in: ["outbound", "engaged", "garrison"] } },
    });
    if (incoming.length) {
      const srcIds = [...new Set(incoming.map((f) => f.ownerPlanetId))];
      const srcs = await prisma.planet.findMany({ where: { id: { in: srcIds } }, include: { user: { select: { username: true } } } });
      const srcMap = new Map(srcs.map((p) => [p.id, p]));
      // Estruturado (igual à aba Tráfego): ataque = vermelho, defesa = verde.
      intel.traffic = incoming
        .sort((a, b) => (a.mission === "attack" ? 0 : 1) - (b.mission === "attack" ? 0 : 1) || (a.arriveTick - b.arriveTick))
        .map((f) => {
          const o = srcMap.get(f.ownerPlanetId);
          return {
            attack: f.mission === "attack",
            owner: o?.user.username ?? "?",
            originName: o?.name ?? null,
            origin: `${f.originGalaxy}:${f.originSystem}:${f.originSlot}`,
            fleetName: f.name,
            ships: radarVisibleCount(parseUnits(f.units)),
            status: f.status,
            ticks: Math.max(0, f.arriveTick - tkNow2),
          };
        });
    }
  } else if (agent === "D") {
    // Duplo: frotas do alvo AGORA (estado atual). Frota parada (idle) aparece
    // como "na base" — sem o destino/missão do último ataque (lixo antigo).
    const state = await prisma.gameState.findUnique({ where: { id: 1 } });
    const tick = state?.tickNumber ?? 0;
    const STATUS_PT: Record<string, string> = { idle: "na base", outbound: "indo", engaged: "em combate", returning: "voltando", garrison: "guarnição" };
    const fleets = await prisma.fleet.findMany({ where: { ownerPlanetId: target.id } });
    // Agente Duplo é o nível MÁXIMO de espionagem: mostra TODAS as naves do alvo,
    // INCLUSIVE as invisíveis (Rakshasa) — diferente do Militar (M) e do radar comum,
    // que escondem as invisíveis. Por isso aqui NÃO filtra por isInvisibleShip.
    intel.fleets = fleets
      .map((f) => ({ f, u: parseUnits(f.units) }))
      .filter(({ u }) => Object.values(u).reduce((a, b) => a + b, 0) > 0) // ignora frotas vazias
      .map(({ f, u }) => {
        const moving = f.status !== "idle";
        return {
          name: f.name,
          mission: moving ? f.mission : "—",
          status: STATUS_PT[f.status] ?? f.status,
          target: moving ? `${f.targetGalaxy}:${f.targetSystem}:${f.targetSlot}` : "—",
          ticksRemaining: moving ? (f.status === "engaged" ? Math.max(0, BATTLE_TICKS - f.battleTicksDone) : Math.max(0, f.arriveTick - tick)) : 0,
          units: sortUnitMap(u),
        };
      });
    // BASE = só as naves REALMENTE paradas na base (parseUnits(target.units)), NÃO o
    // `units` somado com as frotas — senão a mesma frota aparecia na BASE e na coluna
    // dela (duplicava, ex.: Hela 700 na base E na frota voltando). Invisíveis incluídas.
    intel.base = sortUnitMap(parseUnits(target.units));
  }
  // O alvo é notificado da espionagem (com a coordenada do espião — assim, via
  // agente T, dá pra ver quem andou espionando o alvo).
  const tk = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  const hash = randomBytes(6).toString("hex").toUpperCase();
  // Notificar o alvo e salvar o relatório são SECUNDÁRIOS: se falharem, ainda
  // devolvemos o intel (não trava a espionagem por causa disso).
  await addNews(target.id, tk, `🛰️ Você foi espionado (${AGENT_FULL_NAME[agent]}) por ${me.name} (${myCoords})`).catch(e => console.error("[spy] falha no aviso:", e));
  try {
    await prisma.spyReport.create({ data: {
      hash, spyPlanetId: me.id, targetPlanetId: target.id, targetName: target.name, targetCoords: `${target.galaxy}:${target.system}:${target.slot}`,
      agent, tick: tk, data: JSON.stringify(intel),
    } });
  } catch (e) {
    console.error("[spy] falha ao salvar relatório:", e);
    return res.json({ intel });
  }
  res.json({ intel, hash });
  } catch (e: any) {
    console.error("[spy] erro:", e);
    return res.status(500).json({ error: `Falha na espionagem: ${e?.message ?? e}` });
  }
});

// Histórico de espionagem (Visualizar Espionagem).
gameRouter.get("/spy-reports", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const reports = await prisma.spyReport.findMany({
    where: { spyPlanetId: planet.id, createdAt: planet.progressResetAt ? { gt: planet.progressResetAt } : undefined },
    orderBy: { createdAt: "desc" }, take: 50,
  });
  res.json({ reports: reports.map((r) => ({ id: r.id, hash: r.hash, targetName: r.targetName, targetCoords: r.targetCoords, agent: r.agent, tick: r.tick, intel: readSpyIntel(r.data) })) });
});

// Abrir uma espionagem por código (qualquer jogador com o hash pode ver).
gameRouter.get("/spy/lookup/:hash", async (req: AuthedRequest, res) => {
  const r = await prisma.spyReport.findUnique({ where: { hash: req.params.hash.trim().toUpperCase() } });
  if (!r) return res.status(404).json({ error: "Código não encontrado" });
  res.json({ hash: r.hash, targetName: r.targetName, targetCoords: r.targetCoords, agent: r.agent, tick: r.tick, intel: readSpyIntel(r.data) });
});

// Notícias do meu planeta.
gameRouter.get("/news", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json({ news: await recentNews(planet.id) });
});

// Marca as notícias como lidas (apaga o aviso amarelo até chegar algo novo).
gameRouter.post("/news/seen", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  await prisma.planet.updateMany({ where: { id: planet.id, progressResetAt: planet.progressResetAt }, data: { newsSeenAt: new Date() } });
  res.json({ ok: true });
});

// Marca que o jogador abriu uma tela das missões de tutorial.
gameRouter.post("/seen/:what", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const field = req.params.what === "tools" ? "toolsSeenAt" : req.params.what === "galaxy" ? "galaxySeenAt"
    : req.params.what === "alliance" ? "allianceSeenAt" : null;
  if (!field) return res.status(400).json({ error: "Tela inválida" });
  // Só grava a 1ª vez (basta pra missão); evita update desnecessário todo refresh.
  if (planet[field] == null) {
    await prisma.planet.updateMany({ where: { id: planet.id, progressResetAt: planet.progressResetAt }, data: { [field]: new Date() } });
  }
  res.json({ ok: true });
});

// ===== Governo da galáxia (CG, ministros, imposto, fundo) =====
async function myPlanet(userId: string) {
  return prisma.planet.findUnique({ where: { userId } });
}

gameRouter.get("/galaxy/gov", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/vote", async (req: AuthedRequest, res) => {
  const parsed = z.object({ candidatePlanetId: z.string() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await withWrite(() => vote(planet.id, parsed.data.candidatePlanetId)); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao votar" }); }
  res.json(await govView(planet.id));
});

// Votação de banimento: votar/desistir de expulsar um membro da galáxia.
gameRouter.post("/galaxy/ban-vote", async (req: AuthedRequest, res) => {
  const parsed = z.object({ targetPlanetId: z.string() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await banVote(planet.id, parsed.data.targetPlanetId); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao votar" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/ban-unvote", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await banUnvote(planet.id); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/appoint", async (req: AuthedRequest, res) => {
  const parsed = z.object({ role: z.enum(["me", "mg", "md"]), planetId: z.string() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await withWrite(() => appoint(planet.id, parsed.data.role, parsed.data.planetId)); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao nomear" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/tax", async (req: AuthedRequest, res) => {
  const parsed = z.object({ rate: z.number().int().min(0).max(25) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Taxa invalida" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await setTax(planet.id, parsed.data.rate); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/tax-per-resource", async (req: AuthedRequest, res) => {
  const parsed = z.object({
    metalium: z.number().int().min(0).max(25),
    carbonum: z.number().int().min(0).max(25),
    plutonium: z.number().int().min(0).max(25),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Aliquota invalida" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await setTaxPerResource(planet.id, parsed.data); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/market-fee", async (req: AuthedRequest, res) => {
  const parsed = z.object({ rate: z.number().int().min(0).max(25) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Taxa invalida" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await setMarketFee(planet.id, parsed.data.rate); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/market-lock", async (req: AuthedRequest, res) => {
  const parsed = z.object({ locked: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await setMarketLocked(planet.id, parsed.data.locked); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/donate", async (req: AuthedRequest, res) => {
  const parsed = z.object({ toPlanetId: z.string(), metalium: z.number().int().min(0), carbonum: z.number().int().min(0), plutonium: z.number().int().min(0) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await withWrite(() => donate(planet.id, parsed.data.toPlanetId, parsed.data)); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao doar" }); }
  res.json(await govView(planet.id));
});

// QUALQUER planeta da galáxia doa recursos PRA o fundo (voluntário).
gameRouter.post("/galaxy/contribute", async (req: AuthedRequest, res) => {
  const parsed = z.object({ metalium: z.number().int().min(0), carbonum: z.number().int().min(0), plutonium: z.number().int().min(0) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await withWrite(() => contributeToFund(planet.id, parsed.data)); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha ao doar ao fundo" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/name", async (req: AuthedRequest, res) => {
  const parsed = z.object({ name: z.string().min(1).max(40) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Nome invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await setGalaxyName(planet.id, parsed.data.name); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

gameRouter.post("/galaxy/flag", async (req: AuthedRequest, res) => {
  const parsed = z.object({ image: z.string().max(80000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Imagem invalida" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await setGalaxyFlag(planet.id, parsed.data.image); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

// Diplomacia (MD): tratados de não-agressão entre galáxias.
gameRouter.post("/galaxy/treaty/:action", async (req: AuthedRequest, res) => {
  const parsed = z.object({
    otherGalaxy: z.number().int().min(1),
    startISO: z.string().datetime().nullish(),
    endISO: z.string().datetime().nullish(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const { otherGalaxy, startISO, endISO } = parsed.data;
  try {
    if (req.params.action === "propose") await proposeTreaty(planet.id, otherGalaxy, { startISO, endISO });
    else if (req.params.action === "accept") await acceptTreaty(planet.id, otherGalaxy);
    else if (req.params.action === "cancel") await cancelTreaty(planet.id, otherGalaxy);
    else return res.status(400).json({ error: "Acao invalida" });
  }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await govView(planet.id));
});

gameRouter.get("/galaxy/mg-fleets", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { res.json({ planets: await mgFleets(planet.id) }); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
});

// Informação de Guerra (MG + CG): ataques e defesas por planeta da galáxia, por TEC.
gameRouter.get("/galaxy/war-info", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { res.json(await warInfo(planet.id)); }
  catch (e: any) { return res.status(403).json({ error: e.message ?? "Sem acesso" }); }
});

// Informação de Economia (ME + CG): recursos e roids de cada planeta da galáxia.
gameRouter.get("/galaxy/economy-info", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { res.json(await economyInfo(planet.id)); }
  catch (e: any) { return res.status(403).json({ error: e.message ?? "Sem acesso" }); }
});

// ===== Alianças =====
gameRouter.get("/alliance", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json(await allianceView(planet.id));
});

// Movimentação da aliança (só DC/CA). 403 se não tiver o cargo.
gameRouter.get("/alliance/fleets", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { res.json(await allianceFleetsView(planet.id)); }
  catch (e: any) { res.status(403).json({ error: e.message ?? "Sem acesso" }); }
});

async function allianceAction(req: AuthedRequest, res: any, fn: (planetId: string) => Promise<any>) {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await fn(planet.id); } catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await allianceView(planet.id));
}

gameRouter.post("/alliance/create", (req: AuthedRequest, res) => {
  const p = z.object({ name: z.string(), tag: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return allianceAction(req, res, (id) => createAlliance(id, p.data.name, p.data.tag));
});
// Renomear a aliança (só o TL). A tag não muda.
gameRouter.post("/alliance/rename", (req: AuthedRequest, res) => {
  const p = z.object({ name: z.string(), tag: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return allianceAction(req, res, (id) => renameAlliance(id, p.data.name, p.data.tag));
});
// Jogador PEDE pra entrar numa aliança (por tag/nome).
gameRouter.post("/alliance/request", async (req: AuthedRequest, res) => {
  const p = z.object({
    tag: z.string().trim().min(1),
    listingId: z.string().min(1).max(100).optional(),
    message: z.string().trim().max(300).optional(),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Verifique a aliança e use até 300 caracteres na apresentação." });
  // (Trava anti multi-conta REMOVIDA das alianças — contas do mesmo IP podem se aliar.
  //  A proteção segue ativa em ataque/defesa, que é onde o abuso importa.)
  return allianceAction(req, res, (id) => requestJoin(id, p.data.tag, p.data.listingId, p.data.message));
});
// Jogador cancela o próprio pedido.
gameRouter.post("/alliance/request/cancel", (req: AuthedRequest, res) => {
  const p = z.object({ requestId: z.string().trim().min(1).max(100) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Atualize a página e escolha o pedido que deseja cancelar." });
  return allianceAction(req, res, (id) => cancelJoinRequest(id, p.data.requestId));
});
// Vincula a decisão ao pedido lido. Clientes antigos só enviam o planeta.
const allianceDecision = z.object({planetId:z.string().min(1),requestId:z.string().min(1).max(100).optional()});
gameRouter.post("/alliance/request/accept", (req: AuthedRequest, res) => {
  const p = allianceDecision.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return allianceAction(req, res, (id) => acceptRequest(id, p.data.planetId, p.data.requestId));
});
// TL/HC recusa um pedido pendente.
gameRouter.post("/alliance/request/reject", (req: AuthedRequest, res) => {
  const p = allianceDecision.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return allianceAction(req, res, (id) => rejectRequest(id, p.data.planetId, p.data.requestId));
});
gameRouter.post("/alliance/leave", (req: AuthedRequest, res) => {
  // Clientes anteriores enviavam a confirmação sem corpo.
  const p=z.union([
    z.object({allianceId:z.string().min(1),dissolve:z.boolean()}),
    z.object({}).strict().transform(()=>undefined),
  ]).safeParse(req.body??{});
  if(!p.success) return res.status(400).json({error:"Confira os membros e confirme a saída."});
  return allianceAction(req,res,id=>leaveAlliance(id,p.data));
});
gameRouter.post("/alliance/kick", (req: AuthedRequest, res) => {
  const p = z.object({ planetId: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return allianceAction(req, res, (id) => kickMember(id, p.data.planetId));
});
gameRouter.post("/alliance/role", (req: AuthedRequest, res) => {
  const p = z.object({ planetId: z.string(), role: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return allianceAction(req, res, (id) => setMemberRole(id, p.data.planetId, p.data.role));
});
gameRouter.post("/alliance/orders", (req: AuthedRequest, res) => {
  const p = z.object({ text: z.string().max(500) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return allianceAction(req, res, (id) => setOrders(id, p.data.text));
});

// ===== Quadro de Ataque da Aliança =====
gameRouter.get("/alliance/attack", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { res.json(await attackBoardView(planet.id)); }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});
async function attackAction(req: AuthedRequest, res: any, fn: (planetId: string) => Promise<any>) {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await fn(planet.id); res.json(await attackBoardView(planet.id)); }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
}
gameRouter.post("/alliance/attack/lock", (req: AuthedRequest, res) => {
  const p = z.object({ locked: z.boolean() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return attackAction(req, res, (id) => toggleAttackLock(id, p.data.locked));
});
gameRouter.post("/alliance/attack/add", (req: AuthedRequest, res) => {
  const p = z.object({ coord: z.string(), note: z.string().max(120).optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return attackAction(req, res, (id) => addAttackTarget(id, p.data.coord, p.data.note ?? ""));
});
gameRouter.post("/alliance/attack/remove", (req: AuthedRequest, res) => {
  const p = z.object({ targetId: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return attackAction(req, res, (id) => removeAttackTarget(id, p.data.targetId));
});
gameRouter.post("/alliance/attack/claim", (req: AuthedRequest, res) => {
  const p = z.object({ targetId: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return attackAction(req, res, (id) => claimTarget(id, p.data.targetId));
});
gameRouter.post("/alliance/attack/unclaim", (req: AuthedRequest, res) => {
  const p = z.object({ targetId: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return attackAction(req, res, (id) => unclaimTarget(id, p.data.targetId));
});
gameRouter.post("/alliance/attack/share", (req: AuthedRequest, res) => {
  const p = z.object({ targetId: z.string(), shared: z.boolean() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  return attackAction(req, res, (id) => setTargetShared(id, p.data.targetId, p.data.shared));
});

// ===== Intel da Tag (espionagens compartilhadas) =====
gameRouter.get("/alliance/intel", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { res.json({ intel: await allianceIntelView(planet.id) }); }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});
gameRouter.post("/alliance/intel/share", async (req: AuthedRequest, res) => {
  const p = z.object({ hash: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await shareIntel(planet.id, p.data.hash); res.json({ intel: await allianceIntelView(planet.id) }); }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});
gameRouter.post("/alliance/intel/unshare", async (req: AuthedRequest, res) => {
  const p = z.object({ id: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await unshareIntel(planet.id, p.data.id); res.json({ intel: await allianceIntelView(planet.id) }); }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});

// ===== Sabotagem =====
gameRouter.get("/sabotage", async (req: AuthedRequest, res) => {
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const available = availableSabotages(planet.tech);
  const nameOf = (k: string) => SABOTAGES.find((s) => s.key === k)?.name ?? k;
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  // Em andamento: sabotagens lançadas por mim, aguardando efeito (TEC = ticks restantes).
  const orders = await prisma.sabotageOrder.findMany({ where: { saboteurPlanetId: planet.id }, orderBy: { resolveTick: "asc" } });
  // Histórico: sabotagens já concluídas (sucesso ou barradas), mais recentes primeiro.
  const logs = await prisma.sabotageLog.findMany({ where: { saboteurPlanetId: planet.id }, orderBy: { tick: "desc" }, take: 40 });
  // Comandante de cada alvo (padrão "Planeta (Comandante)" — pedido Felipe).
  const coordKeys = new Set<string>();
  for (const o of orders) coordKeys.add(`${o.targetGalaxy}:${o.targetSystem}:${o.targetSlot}`);
  for (const l of logs) coordKeys.add(`${l.targetGalaxy}:${l.targetSystem}:${l.targetSlot}`);
  const tgtPlanets = await prisma.planet.findMany({
    where: { OR: [...coordKeys].map((c) => { const [g, s, sl] = c.split(":").map(Number); return { galaxy: g, system: s, slot: sl }; }) },
    select: { galaxy: true, system: true, slot: true, name: true, user: { select: { username: true } } },
  });
  const cmdByCoord = new Map(tgtPlanets.map((p) => [`${p.galaxy}:${p.system}:${p.slot}`, p.user.username]));
  const pending = orders.map((o) => {
    const coords = `${o.targetGalaxy}:${o.targetSystem}:${o.targetSlot}`;
    return {
      id: o.id, key: o.key, name: nameOf(o.key),
      coords, commander: cmdByCoord.get(coords) ?? null,
      tec: Math.max(0, o.resolveTick - tick), refund: sabotageRefund(o, tick),
    };
  });
  const history = logs.map((l) => {
    const coords = `${l.targetGalaxy}:${l.targetSystem}:${l.targetSlot}`;
    return {
      id: l.id, key: l.key, name: nameOf(l.key), target: l.targetName,
      coords, commander: cmdByCoord.get(coords) ?? null,
      success: l.success, detail: l.detail, tick: l.tick,
    };
  });
  // Tipos de sabotagem OCUPADOS (já têm uma em andamento): não dá pra lançar outra
  // do mesmo tipo até concluir. O front usa pra desabilitar o botão e mostrar "em
  // andamento". Pode usar os OUTROS tipos em paralelo.
  const busyKeys = [...new Set(orders.map((o) => o.key))];
  res.json({ stealth: planet.stealth, morale: clampMorale(planet.morale), readiness: readiness(planet), all: SABOTAGES, available, pending, history, tick, busyKeys, cooldownLeft: 0, cooldownUntilTick: 0 });
});
gameRouter.post("/sabotage", async (req: AuthedRequest, res) => {
  const p = z.object({ galaxy: z.number().int().min(1), system: z.number().int().min(1), slot: z.number().int().min(1).max(15), key: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try {
    const r = await executeSabotage(planet.id, { galaxy: p.data.galaxy, system: p.data.system, slot: p.data.slot }, p.data.key);
    res.json(r);
  } catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});

// Cancelar/abortar uma sabotagem em andamento (devolve plutônio proporcional).
gameRouter.post("/sabotage/cancel", async (req: AuthedRequest, res) => {
  const p = z.object({ orderId: z.string(), tick: z.number().int().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  const planet = await myPlanet(req.userId!);
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try {
    const r = await cancelSabotage(planet.id, p.data.orderId, p.data.tick);
    res.json(r);
  } catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});

// ===== Mensagem privada =====
// Contagem leve de não-lidas (pra destacar o ícone no menu/abas).
gameRouter.get("/pm/unread", async (req: AuthedRequest, res) => {
  res.json({ unread: await unreadCount(req.userId!) });
});
// Modo CHAT: lista de conversas e mensagens de uma conversa.
gameRouter.get("/pm/conversations", async (req: AuthedRequest, res) => {
  res.json({ conversations: await conversations(req.userId!) });
});
gameRouter.get("/pm/conversation/:otherId", async (req: AuthedRequest, res) => {
  res.json({ messages: await conversation(req.userId!, req.params.otherId) });
});
gameRouter.get("/pm", async (req: AuthedRequest, res) => {
  res.json({ inbox: await inbox(req.userId!), sent: await sentbox(req.userId!), unread: await unreadCount(req.userId!) });
});
gameRouter.post("/pm", async (req: AuthedRequest, res) => {
  const p = z.object({ to: z.string(), subject: z.string().optional(), body: z.string(), anonymous: z.boolean().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  try { await sendPM(req.userId!, await myName(req.userId!), p.data.to, p.data.subject ?? "", p.data.body, !!p.data.anonymous); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json({ inbox: await inbox(req.userId!), sent: await sentbox(req.userId!), unread: await unreadCount(req.userId!) });
});
gameRouter.post("/pm/:id/read", async (req: AuthedRequest, res) => {
  await markRead(req.userId!, req.params.id);
  res.json({ ok: true });
});

// ===== Fórum =====
async function myName(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { username: true } });
  return u?.username ?? "?";
}

gameRouter.get("/forum", async (_req, res) => res.json({ forums: await forumIndex() }));

// Garante que, num fórum de galáxia (gal-<n>), o jogador é daquela galáxia.
async function galaxyForumOk(userId: string, key: string): Promise<boolean> {
  const m = key.match(/^gal-(\d+)$/);
  if (!m) return true; // fórum universal
  const planet = await prisma.planet.findUnique({ where: { userId } });
  return !!planet && galaxyId(planet.galaxy, planet.system) === Number(m[1]);
}

gameRouter.get("/forum/topics/:key", async (req: AuthedRequest, res) => {
  if (!isForum(req.params.key)) return res.status(404).json({ error: "Fórum inválido" });
  if (!(await galaxyForumOk(req.userId!, req.params.key))) return res.status(403).json({ error: "Fórum de outra galáxia" });
  res.json({ topics: await listTopics(req.params.key) });
});

gameRouter.post("/forum/topics/:key", async (req: AuthedRequest, res) => {
  const p = z.object({ title: z.string(), body: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  if (!(await galaxyForumOk(req.userId!, req.params.key))) return res.status(403).json({ error: "Fórum de outra galáxia" });
  try {
    const id = await createTopic(req.userId!, await myName(req.userId!), req.params.key, p.data.title, p.data.body);
    res.json({ id });
  } catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});

// ===== Chat (salas: universo | galaxia | alianca) =====
// Nº de mensagens novas no chat UNIVERSAL desde a última vez que o jogador abriu
// o chat (acende o alerta laranja no menu). Universal = sala que todos veem.
gameRouter.get("/chat/unread", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.json({ unread: 0, byRoom: {} });
  const since = planet.chatSeenAt ?? new Date(0);
  // Não-lidas POR SALA (cada sala tem seu próprio alerta no menu): universo, galáxia,
  // aliança e ataque. "unread" = total (compat). As salas de aliança só contam se o
  // jogador estiver numa aliança.
  const mem = await prisma.allianceMember.findUnique({ where: { planetId: planet.id } });
  const roomKeys: Record<string, string> = {
    universo: "universo",
    galaxia: `gal-${galaxyId(planet.galaxy, planet.system)}`,
  };
  if (mem) { roomKeys.alianca = `ali-${mem.allianceId}`; roomKeys.ataque = `aliatk-${mem.allianceId}`; }
  const byRoom: Record<string, number> = {};
  let unread = 0;
  for (const [logical, key] of Object.entries(roomKeys)) {
    const n = await prisma.chatMessage.count({ where: { room: key, createdAt: { gt: since } } });
    byRoom[logical] = n; unread += n;
  }
  res.json({ unread, byRoom });
});
// Marca o chat como lido (zera o alerta).
// ===== Notificações push (Web Push) =====
// Chave pública VAPID (cliente usa pra se inscrever). enabled=false = push off.
gameRouter.get("/push/key", (_req, res) => {
  res.json({ key: pushPublicKey(), enabled: PUSH_ENABLED });
});
// Preferências de notificação: quais TIPOS o jogador quer receber.
const NOTIF_TYPES = ["ataque", "defesa", "build", "noticia", "chatuniverso", "pm", "alianca"] as const;
gameRouter.get("/notif-prefs", async (req: AuthedRequest, res) => {
  const u = await prisma.user.findUnique({ where: { id: req.userId! }, select: { notifOff: true } });
  let off: string[] = [];
  try { off = u?.notifOff ? JSON.parse(u.notifOff) : []; } catch {}
  const hasPrefs = u?.notifOff != null;
  // "on" por tipo: tudo ligado por padrão, menos chatuniverso (opt-in: off até salvar).
  const on: Record<string, boolean> = {};
  for (const t of NOTIF_TYPES) on[t] = t === "chatuniverso" ? (hasPrefs && !off.includes(t)) : !off.includes(t);
  res.json({ on });
});
gameRouter.post("/notif-prefs", async (req: AuthedRequest, res) => {
  const on = (req.body?.on ?? {}) as Record<string, boolean>;
  const off = NOTIF_TYPES.filter((t) => on[t] === false);
  await prisma.user.update({ where: { id: req.userId! }, data: { notifOff: JSON.stringify(off) } });
  res.json({ ok: true });
});
gameRouter.post("/push/subscribe", async (req: AuthedRequest, res) => {
  try { await saveSubscription(req.userId!, req.body?.subscription ?? req.body); res.json({ ok: true }); }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha ao inscrever" }); }
});
gameRouter.post("/push/unsubscribe", async (req: AuthedRequest, res) => {
  const ep = req.body?.endpoint;
  if (ep) await removeSubscription(ep);
  res.json({ ok: true });
});

gameRouter.post("/chat/seen", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (planet) await prisma.planet.update({ where: { id: planet.id }, data: { chatSeenAt: new Date() } }).catch(() => {});
  res.json({ ok: true });
});
gameRouter.get("/chat/:room", async (req: AuthedRequest, res) => {
  const room = await resolveRoom(req.userId!, req.params.room);
  if (!room) return res.status(400).json({ error: "Sala indisponível (entre numa aliança?)" });
  // ?before=<id> → carrega mensagens ANTIGAS (rolar pra trás). Sem isso, as recentes.
  const before = typeof req.query.before === "string" ? req.query.before : "";
  const messages = before ? await olderChat(room.key, before) : await recentChat(room.key);
  res.json({ label: room.label, messages });
});
gameRouter.post("/chat/:room", async (req: AuthedRequest, res) => {
  const p = z.object({ body: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  const room = await resolveRoom(req.userId!, req.params.room);
  if (!room) return res.status(400).json({ error: "Sala indisponível" });
  try {
    // Sala de ataque: "!comando" é interpretado pelo bot (não vira msg normal).
    if (req.params.room === "ataque" && p.data.body.trim().startsWith("!")) {
      const planet = await myPlanet(req.userId!);
      const handled = planet ? await runAttackCommand(planet.id, p.data.body) : false;
      if (handled) return res.json({ label: room.label, messages: await recentChat(room.key) });
    }
    const author = await myName(req.userId!);
    await sendChat(room.key, author, p.data.body);
    // Almirante IA [BOT]: analisa a mensagem e, se for o caso, responde no chat.
    // Sem await de propósito: não atrasa a resposta do jogador.
    almiranteOnPlayerMessage({
      logicalRoom: req.params.room,
      roomKey: room.key,
      userId: req.userId!,
      author,
      body: p.data.body,
    });
    // Push aos outros membros quando a mensagem é na sala de Aliança ou Ataque
    // (avisa no celular mesmo com o app fechado). Universo/galáxia não pusham.
    if (req.params.room === "alianca" || req.params.room === "ataque") {
      const planet = await myPlanet(req.userId!);
      const mem = planet ? await prisma.allianceMember.findUnique({ where: { planetId: planet.id } }) : null;
      if (mem) {
        const label = req.params.room === "ataque" ? "⚔️ Sala de Ataque" : "🤝 Chat da aliança";
        await pushAlliance(mem.allianceId, planet!.id, label, `${author}: ${p.data.body.slice(0, 120)}`);
      }
    } else if (req.params.room === "universo") {
      // Chat do universo: avisa só quem optou por receber (tag opt-in).
      await pushChatUniverso(req.userId!, author, p.data.body);
    }
    res.json({ label: room.label, messages: await recentChat(room.key) });
  }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});

gameRouter.get("/forum/topic/:id", async (req: AuthedRequest, res) => {
  const isAdmin = !!req.userId && await isAdminUser(req.userId);
  const t = await getTopic(req.params.id, req.userId, isAdmin);
  if (!t) return res.status(404).json({ error: "Tópico não encontrado" });
  res.json(t);
});

gameRouter.post("/forum/topic/:id/reply", async (req: AuthedRequest, res) => {
  const p = z.object({ body: z.string() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Pedido invalido" });
  try { await forumReply(req.userId!, await myName(req.userId!), req.params.id, p.data.body); res.json({ ok: true }); }
  catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});

// Apagar o próprio tópico (só o autor; admin também pode).
gameRouter.delete("/forum/topic/:id", async (req: AuthedRequest, res) => {
  try {
    const isAdmin = await isAdminUser(req.userId!);
    await deleteTopic(req.userId!, req.params.id, isAdmin);
    res.json({ ok: true });
  } catch (e: any) { res.status(400).json({ error: e.message ?? "Falha" }); }
});

// ===== Combates =====
gameRouter.get("/combats", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  // No relatório ally-defense (aliado que veio defender) gravamos attackerPlanetId = planeta
  // DEFENDIDO (a base) e defenderPlanetId = o ALIADO. Esse relatório é do aliado — o dono da
  // base NÃO deve vê-lo (ele já tem o relatório "engaged" dele). Então um ally-defense só
  // aparece pra quem é o defenderPlanetId (o aliado), nunca pra quem é o attackerPlanetId (a base).
  // Bug JJIM: a base via 1 relatório por defensor aliado, além do seu. (winner="ally-defense")
  const reports = await prisma.battleReport.findMany({
    where: {
      createdAt: planet.progressResetAt ? { gt: planet.progressResetAt } : undefined,
      OR: [
        { defenderPlanetId: planet.id },
        { attackerPlanetId: planet.id, winner: { not: "ally-defense" } },
      ],
    },
    orderBy: { tick: "desc" }, take: 50,
  });
  // Comandante de cada planeta oponente (pra UI mostrar "Planeta (Comandante)").
  const oppIds = [...new Set(reports.map((r) => (r.attackerPlanetId === planet.id ? r.defenderPlanetId : r.attackerPlanetId)))];
  const oppPlanets = await prisma.planet.findMany({ where: { id: { in: oppIds } }, select: { id: true, user: { select: { username: true } } } });
  const oppCmd = new Map(oppPlanets.map((p) => [p.id, p.user.username]));
  // No ally-defense o oponente é o planeta DEFENDIDO (por coords) — resolve o comandante dele tbm,
  // senão em defesa de aliado o nome do líder somia (bug Felipe).
  const defendedCoords = new Set<string>();
  for (const r of reports) {
    if (r.winner !== "ally-defense") continue;
    const d = JSON.parse(r.report);
    if (d.defendedCoords) defendedCoords.add(d.defendedCoords);
  }
  const defCmdByCoord = new Map<string, string>();
  if (defendedCoords.size > 0) {
    const defPlanets = await prisma.planet.findMany({
      where: { OR: [...defendedCoords].map((c) => { const [g, s, sl] = c.split(":").map(Number); return { galaxy: g, system: s, slot: sl }; }) },
      select: { galaxy: true, system: true, slot: true, user: { select: { username: true } } },
    });
    for (const p of defPlanets) defCmdByCoord.set(`${p.galaxy}:${p.system}:${p.slot}`, p.user.username);
  }
  const out = reports.map((r) => {
    const iAmAttacker = r.attackerPlanetId === planet.id;
    const oppId = iAmAttacker ? r.defenderPlanetId : r.attackerPlanetId;
    const detail = JSON.parse(r.report);
    const sumLost = (rows: { lost: number }[]) => rows.reduce((s, x) => s + x.lost, 0);
    // Registro de DEFESA (sem combate): atacante = quem defendeu; defensor = planeta protegido.
    const isDefense = r.winner === "defense";
    // Relatório de ALIADO que defendeu COM combate: ele é o defenderPlanetId.
    const isAllyDefense = r.winner === "ally-defense";
    const role = isAllyDefense ? "defender" // viu a batalha pelo lado da defesa
      : isDefense ? (iAmAttacker ? "defense-sent" : "defense-received")
      : (iAmAttacker ? "attacker" : "defender");
    return {
      id: r.id, tick: r.tick, role,
      // No ally-defense o "oponente" é quem foi defendido (defendedName), não o def.name genérico.
      opponent: isAllyDefense ? (detail.defendedName ?? r.attackerName) : (iAmAttacker ? r.defenderName : r.attackerName),
      opponentCommander: isAllyDefense ? (defCmdByCoord.get(detail.defendedCoords) ?? null) : (oppCmd.get(oppId) ?? null),
      opponentCoords: isAllyDefense ? (detail.defendedCoords ?? r.attackerCoords) : (iAmAttacker ? r.defenderCoords : r.attackerCoords),
      // Perdas do MEU lado: atacante olha detail.attacker; defensor (base ou aliado) olha detail.defender.
      myLost: isDefense ? 0 : sumLost((iAmAttacker && !isAllyDefense ? detail.attacker : detail.defender) ?? []),
      oppLost: isDefense ? 0 : sumLost((iAmAttacker && !isAllyDefense ? detail.defender : detail.attacker) ?? []),
      captured: { metalium: r.capturedMetalium, carbonum: r.capturedCarbonum, plutonium: r.capturedPlutonium },
    };
  });
  res.json({ combats: out });
});

gameRouter.get("/combats/:id", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const r = await prisma.battleReport.findUnique({ where: { id: req.params.id } });
  if (!r || (planet.progressResetAt && r.createdAt <= planet.progressResetAt) ||
      (r.attackerPlanetId !== planet.id && r.defenderPlanetId !== planet.id)) {
    return res.status(404).json({ error: "Relatorio nao encontrado" });
  }
  // Comandantes dos dois lados, pra UI mostrar "Planeta (Comandante)" padronizado.
  const sides = await prisma.planet.findMany({ where: { id: { in: [r.attackerPlanetId, r.defenderPlanetId] } }, select: { id: true, user: { select: { username: true } } } });
  const cmdById = new Map(sides.map((p) => [p.id, p.user.username]));
  res.json({
    id: r.id, tick: r.tick, attackerName: r.attackerName, defenderName: r.defenderName,
    attackerCommander: cmdById.get(r.attackerPlanetId) ?? null, defenderCommander: cmdById.get(r.defenderPlanetId) ?? null,
    attackerCoords: r.attackerCoords, defenderCoords: r.defenderCoords,
    iAmAttacker: r.attackerPlanetId === planet.id, detail: JSON.parse(r.report),
  });
});

gameRouter.get("/ranking", async (req: AuthedRequest, res) => {
  const planets = await prisma.planet.findMany({
    where: onMap, select: { ...scoreFields, userId: true, name: true, createdTick: true, shieldUntilTick: true,
      onVacation: true, pendingDeleteTick: true,
      user: { select: { username: true, _count: { select: { memberRounds: true } } } } },
  });
  const state = await prisma.gameState.findUnique({ where: { id: 1 }, select: { tickNumber: true, roundStartAt: true } });
  const nowTick = state?.tickNumber ?? 0;
  const roundBlock = nowTick >= config.roundTicks ? "Round encerrado" :
    state && awaitingStart(state) ? "Aguardando início do round" : null;
  const scored = scorePlanets(planets, await prisma.fleet.findMany({ select: fleetFields }));
  const mine = scored.find(r => r.planet.userId === req.userId);
  const myP = mine?.planet;
  const myPlanetId = myP?.id;
  const range = mine ? await attackRange(prisma, mine.planet, mine.score, nowTick) : null;
  // Alertas coletivos da aliança ficam apenas em allianceFleetsView.
  // Ataques ativos (frota mission=attack, ainda a caminho ou engajada).
  const atkFleets = myP ? await prisma.fleet.findMany({
    where: { mission: "attack", status: { in: ["outbound", "engaged"] } },
    select: { ownerPlanetId: true, targetGalaxy: true, targetSystem: true, targetSlot: true },
  }) : [];
  const coordStr = (g: number, s: number, sl: number) => `${g}:${s}:${sl}`;
  // Pra cada planeta ATACANTE, as coords que ele está atacando.
  const attacksByOwner = new Map<string, Set<string>>();
  // Alvos mirados por CADA planeta atacante (pra saber se EU estou atacando alguém).
  for (const f of atkFleets) {
    let set = attacksByOwner.get(f.ownerPlanetId);
    if (!set) { set = new Set(); attacksByOwner.set(f.ownerPlanetId, set); }
    set.add(coordStr(f.targetGalaxy, f.targetSystem, f.targetSlot));
  }
  const myCoord = myP ? coordStr(myP.galaxy, myP.system, myP.slot) : "";
  // coords da MINHA galáxia (setor:paralelo), menos eu, pra "ataca alguém da minha galáxia".
  const myGalaxyCoords = new Set<string>();
  if (myP) for (const p of planets) if (p.galaxy === myP.galaxy && p.system === myP.system && p.id !== myP.id) myGalaxyCoords.add(coordStr(p.galaxy, p.system, p.slot));

  const ranked = scored.map(({planet: p, score}) => {
      const you = p.id === myPlanetId;
      // Relação com o jogador (estática): mesma galáxia / aliado.
      const sameGalaxy = !!myP && p.galaxy === myP.galaxy && p.system === myP.system;
      const ally = range?.allies.has(p.id) ?? false;
      const attackBlock = roundBlock ?? (range ? range.block(p, score) : "Aguardando vaga");
      const inRange = attackBlock === null;
      // Estados de combate (só pro viewer): o que ESTE planeta p está fazendo em relação a mim.
      const pAttacks = attacksByOwner.get(p.id) ?? new Set<string>();
      const pCoord = coordStr(p.galaxy, p.system, p.slot);
      const iAttack = !you && !!myP && (attacksByOwner.get(myP.id)?.has(pCoord) ?? false); // EU ataco p
      const attacksMe = !you && pAttacks.has(myCoord);                                      // p me ataca
      const attacksMyGalaxy = !you && [...pAttacks].some((c) => myGalaxyCoords.has(c));      // p ataca minha galáxia
      return {
        username: p.user.username,
        memberRounds: p.user._count.memberRounds,
        planet: p.name, coords: pCoord,
        score, roids: totalRoids(p),
        you, // marca a própria linha
        inRange, attackBlock,
        sameGalaxy, ally, // relações estáticas (🔵 mesma galáxia, 🟢 aliado)
        iAttack, attacksMe, attacksMyGalaxy, // estados de combate (só pro viewer)
      };
    });
  // A composição pode revelar agentes, estoque e naves. Só o dono recebe a sua.
  res.json({ ranking: ranked, tick: nowTick, myScoreBreakdown: mine?.breakdown,
    attackLimit: range ? { minimum: range.minimum, percent: range.percent } : null });
});

// Antes do tick 1, comparar os totais entre inscrições revelaria a raça de quem entrou.
gameRouter.get("/ranking/races", async (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  const users = await prisma.$transaction(async db => {
    if (RUR_PREFILL || RUR_BOTS_PER_GALAXY > 0) return db.user.findMany({select:{race:true}});
    const state = await db.gameState.findUnique({where:{id:1}, select:{tickNumber:true,roundStartAt:true}});
    if (!state || state.tickNumber < 1 || awaitingStart(state)) return [];
    // Mesma população do ranking, sem contas da Campanha que não têm planeta.
    return db.user.findMany({where:{planet:{is:onMap}}, select:{race:true}});
  });
  if (!users.length) return res.json({total:0, dist:[]});
  const counts: Record<string, number> = {};
  for (const k of RACE_KEYS) counts[k] = 0;
  for (const u of users) { const k = isRaceKey(u.race) ? u.race : "humanos"; counts[k] = (counts[k] || 0) + 1; }
  const total = users.length;
  const dist = RACE_KEYS.map((k) => ({
    key: k, name: RACES[k].name, count: counts[k],
    pct: Math.round((counts[k] / total) * 1000) / 10,
  })).sort((a, b) => b.count - a.count);
  res.json({ total: users.length, dist });
});

// Ranking/lista de ALIANÇAS: pontuação somada dos membros + nº de membros.
gameRouter.get("/ranking/alliances", async (_req, res) => {
  const [teams, planets, fleets] = await Promise.all([
    prisma.alliance.findMany({ select: teamFields }),
    prisma.planet.findMany({ where: onMap, select: scoreFields }),
    prisma.fleet.findMany({ select: fleetFields }),
  ]);
  const ranking = allianceTotals(scorePlanets(planets, fleets), teams);
  res.json({ ranking });
});

const marketSchema = z.object({
  from: z.enum(["metalium", "carbonum", "plutonium"]),
  to: z.enum(["metalium", "carbonum", "plutonium"]),
  amount: z.number().int().min(1),
});
for (const [path, useFund] of [["/market/trade",false],["/market/fund-trade",true]] as const) {
  gameRouter.post(path, async (req: AuthedRequest, res) => {
    const parsed = marketSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Pedido inválido" });
    const {from,to,amount} = parsed.data;
    try {
      await tradeResources(req.userId!,from,to,amount,useFund);
    } catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha na troca" }); }
    res.json(await planetView(req.userId!));
  });
}

// ===== Minha Conta (perfil editável) =====
const MAX_AVATAR_BYTES = 80000; // ~80KB (data URL base64)

gameRouter.get("/account", async (req: AuthedRequest, res) => {
  const u = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { email: true, username: true, whatsapp: true, pixKey: true, avatar: true },
  });
  if (!u) return res.status(404).json({ error: "Usuario nao encontrado" });
  res.json(u);
});

// Atualiza contato/premiação/avatar. Campos ausentes não são alterados;
// No universo principal, o celular precisa continuar preenchido.
const profileSchema = z.object({
  whatsapp: z.string().max(30).optional(),
  pixKey: z.string().max(80).optional(),
  avatar: z.string().max(MAX_AVATAR_BYTES).optional(),
});
gameRouter.post("/account/profile", async (req: AuthedRequest, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados inválidos (avatar muito grande?)" });
  const { whatsapp, pixKey, avatar } = parsed.data;
  const data: any = {};
  if (whatsapp !== undefined) {
    if (RUR_PREFILL || RUR_BOTS_PER_GALAXY > 0) data.whatsapp = whatsapp.trim() || null;
    else {
      const mobile = mobileOf(whatsapp);
      if (!mobile) return res.status(400).json({ error: mobileHint });
      data.whatsapp = mobile;
    }
  }
  if (pixKey !== undefined) data.pixKey = pixKey.trim() || null;
  if (avatar !== undefined) {
    const v = avatar.trim();
    if (v && !/^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(v)) return res.status(400).json({ error: "Imagem inválida" });
    data.avatar = v || null;
  }
  const u = await withWrite(async () => {
    if (data.whatsapp && !RUR_PREFILL && !RUR_BOTS_PER_GALAXY &&
        await contactInUse(data.whatsapp, undefined, req.userId!)) return null;
    return prisma.user.update({ where: { id: req.userId! }, data,
      select: { email: true, username: true, whatsapp: true, pixKey: true, avatar: true } });
  });
  if (!u) return res.status(409).json({error:contactConflict});
  res.json(u);
});

// Trocar o e-mail (confirma a senha + checa unicidade).
gameRouter.post("/account/email", async (req: AuthedRequest, res) => {
  const parsed = z.object({ password: z.string(), email: z.string().trim().max(254).email() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "E-mail inválido" });
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user) return res.status(404).json({ error: "Usuario nao encontrado" });
  if (!(await bcrypt.compare(parsed.data.password, user.password))) return res.status(400).json({ error: "Senha incorreta" });
  const email = parsed.data.email.toLowerCase().trim();
  const changed = await withWrite(async () => {
    if (await identifierInUse(email, user.id)) return false;
    await prisma.user.update({ where: { id: user.id }, data: { email } });
    return true;
  });
  if (!changed) return res.status(409).json({ error: "Esse e-mail já está em uso" });
  res.json({ ok: true, email });
});

// A confirmação da preparação vale apenas para o round e as encomendas exibidas.
// Uma aba aberta no tick 0 nunca deve disparar o reinício da proteção de novato.
const raceChoiceSchema = z.object({
  race: z.enum(RACE_KEYS as [string, ...string[]]),
  preparation: z.object({
    roundStartAt: z.string().datetime(),
    shipOrderIds: z.array(z.string()),
  }).optional(),
});
gameRouter.post("/account/race", async (req: AuthedRequest, res) => {
  const parsed = raceChoiceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Raça inválida" });
  const { race, preparation } = parsed.data;
  const userId = req.userId!;
  const error = await withWrite(() => prisma.$transaction(async tx => {
    const planet = await tx.planet.findUnique({
      where: { userId }, include: { user: { select: { race: true, raceRound: true } } },
    });
    if (!planet) return { status: 404, message: "Planeta não encontrado." };
    const state = await tx.gameState.findUnique({ where: { id: 1 } });
    const tick = state?.tickNumber ?? 0;
    const start = state?.roundStartAt ?? null;
    const firstChoice = start && start.getTime() !== planet.user.raceRound?.getTime();
    const preparing = !RUR_PREFILL && !RUR_BOTS_PER_GALAXY && state && tick === 0 && awaitingStart(state);
    if (preparation && (!preparing || preparation.roundStartAt !== start?.toISOString())) {
      return { status: 409, message: "A preparação desse round terminou. Atualize a página. Seu planeta foi preservado." };
    }
    if (preparing) {
      if (!firstChoice && planet.user.race === race) return null;
      const slot = planet.galaxy > MAP_SECTORS ? await allocateRurSlot(tx) : undefined;
      if (slot === null) return { status: 409, message: "Universo cheio. Tente novamente quando houver uma vaga." };
      const ships = await tx.buildOrder.findMany({ where: { planetId: planet.id, kind: "ship" } });
      const confirmed = new Set(preparation?.shipOrderIds);
      if (ships.length !== confirmed.size || ships.some(o => !confirmed.has(o.id))) {
        return { status: 409, message: "Confira as naves em produção e confirme a troca novamente. Nenhuma ordem foi cancelada." };
      }
      if (ships.length) {
        const refund = { metalium: 0, carbonum: 0, plutonium: 0 };
        for (const order of ships) {
          const cost = orderRefund(order, tick);
          if (order.startTick < tick || order.completeTick <= order.startTick || !Object.values(cost).some(v => v > 0)) {
            return { status: 409, message: "Não foi possível garantir o reembolso integral das naves. A troca não foi realizada." };
          }
          refund.metalium += cost.metalium;
          refund.carbonum += cost.carbonum;
          refund.plutonium += cost.plutonium;
        }
        await tx.buildOrder.deleteMany({ where: { planetId: planet.id, kind: "ship" } });
        await tx.planet.update({ where: { id: planet.id }, data: {
          metalium: { increment: refund.metalium }, carbonum: { increment: refund.carbonum }, plutonium: { increment: refund.plutonium },
        } });
      }
      if (slot) await tx.planet.update({ where: { id: planet.id }, data: slot });
      await tx.user.update({ where: { id: userId }, data: { race, raceRound: start } });
      return null;
    }
    // RUR e escolha após a abertura continuam seguindo a regra de reinício.
    if (!firstChoice && tick >= planet.createdTick + NEWBIE_PROTECTION_TICKS) {
      return { status: 400, message: "A troca de raça só fica disponível durante a proteção inicial." };
    }
    const coords = planet.galaxy > MAP_SECTORS ? await allocateRurSlot(tx) : {};
    if (!coords) return { status: 409, message: "Universo cheio. Tente novamente quando houver uma vaga." };
    await tx.fleet.deleteMany({ where: { ownerPlanetId: planet.id } });
    await tx.buildOrder.deleteMany({ where: { planetId: planet.id } });
    await tx.user.update({ where: { id: userId }, data: { race, raceRound: start } });
    await tx.planet.update({ where: { id: planet.id }, data: { ...coords, ...startingPlanet() } });
    await recordMemberRound(tx, userId, state);
    return null;
  }, TX_OPTS));
  if (error) return res.status(error.status).json({ error: error.message });
  res.json(await planetView(req.userId!));
});

const resetPlanetSchema = z.object({
  confirm: z.literal(true),
  planetId: z.string().min(1),
  roundStartAt: z.string().datetime().nullable(),
}).strict();
gameRouter.post("/account/reset-planet", async (req: AuthedRequest, res) => {
  const parsed = resetPlanetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Confirme o reset do seu planeta." });
  const failure = await resetOwnPlanet(req.userId!, parsed.data.planetId, parsed.data.roundStartAt);
  if (failure) return res.status(failure.status).json({ error: failure.message });
  res.json(await planetView(req.userId!));
});

// Alterar a própria senha (precisa da senha atual).
gameRouter.post("/change-password", async (req: AuthedRequest, res) => {
  const parsed = z.object({ current: z.string(), next: z.string().min(6).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Nova senha precisa de 6 a 100 caracteres" });
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user) return res.status(404).json({ error: "Usuario nao encontrado" });
  if (!(await bcrypt.compare(parsed.data.current, user.password))) {
    return res.status(400).json({ error: "Senha atual incorreta" });
  }
  await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(parsed.data.next, 10) } });
  res.json({ ok: true });
});

// EXCLUIR o próprio planeta (irreversível, dentro do round): some pra sempre.
// Exclui o próprio planeta. A confirmação é feita na UI (checkbox no modal);
// aqui só exigimos a flag confirm=true pra evitar exclusão por chamada acidental.
gameRouter.post("/account/delete", async (req: AuthedRequest, res) => {
  const parsed = z.object({ confirm: z.union([z.boolean(), z.string()]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { id: true, username: true } });
  if (!user) return res.status(404).json({ error: "Usuario nao encontrado" });
  const ok = parsed.data.confirm === true || String(parsed.data.confirm).trim().toLowerCase() === "true";
  if (!ok) return res.status(400).json({ error: "Confirmação necessária." });
  try { res.json({ ok: true, ...await deleteOwnPlanet(user.id) }); }
  catch (e: any) { return res.status(500).json({ error: e.message ?? "Falha ao excluir" }); }

});

// Auto-exílio: cai numa galáxia aleatória não-privada (máx 3 por planeta).
gameRouter.post("/auto-exile", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await autoExile(planet.id); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha no auto-exílio" }); }
  res.json(await planetView(req.userId!));
});

// Modo férias: congela o planeta (sem produção, pesquisa, ataque/defesa). Liga/desliga.
// Entrar exige: sem combate mirando o planeta e sem frotas suas fora da base.
const vacationSchema = z.object({ on: z.boolean() });
gameRouter.post("/vacation", async (req: AuthedRequest, res) => {
  const parsed = vacationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Pedido invalido" });
  const failure = await withWrite(async () => {
    const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
    if (!planet) return { status: 404, error: "Planeta nao encontrado" };

    if (parsed.data.on) {
      if (planet.onVacation) return;
      const sabotage = await prisma.sabotageOrder.findFirst({
        where: { OR: [
          { saboteurPlanetId: planet.id },
          { targetGalaxy: planet.galaxy, targetSystem: planet.system, targetSlot: planet.slot },
        ] },
        select: { id: true },
      });
      if (sabotage) return { status: 400, error: "Aguarde o fim das sabotagens enviadas ou recebidas para entrar de férias." };
      // Não pode entrar de férias com combate NELE ou indo até ele.
      const incoming = await prisma.fleet.count({
        where: {
          ownerPlanetId: { not: planet.id },
          mission: "attack",
          targetGalaxy: planet.galaxy, targetSystem: planet.system, targetSlot: planet.slot,
          status: { in: ["scheduled", "outbound", "engaged", "garrison"] },
        },
      });
      if (incoming > 0) return { status: 400, error: "Há ataque em andamento contra o seu planeta — não dá pra entrar de férias agora." };
      // Não pode entrar com frotas SUAS fora da base (em missão/voltando).
      const away = await prisma.fleet.count({
        where: { ownerPlanetId: planet.id, status: { in: ["scheduled", "outbound", "engaged", "garrison", "returning"] } },
      });
      if (away > 0) return { status: 400, error: "Você tem frotas fora da base — recolha todas antes de entrar de férias." };
      // Não pode entrar com construção/pesquisa/treino na fila (senão evoluiria de férias).
      const building = await prisma.buildOrder.count({ where: { planetId: planet.id } });
      if (building > 0) return { status: 400, error: "Você tem itens na fila (construção/pesquisa/treino) — espere terminar ou cancele antes de entrar de férias." };
      await prisma.planet.update({ where: { id: planet.id }, data: { onVacation: true } });
    } else {
      await prisma.planet.update({ where: { id: planet.id }, data: { onVacation: false } });
    }
  });
  if (failure) return res.status(failure.status).json({ error: failure.error });
  res.json(await planetView(req.userId!));
});

// ===== Associados =====
gameRouter.get("/associado", async (req: AuthedRequest, res) => {
  res.json(await associadoView(req.userId!));
});
gameRouter.post("/associado/join", async (req: AuthedRequest, res) => {
  try { await becomeAssociado(req.userId!); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await associadoView(req.userId!));
});
gameRouter.post("/associado/rename", async (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : "";
  try { await changeName(req.userId!, name); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await associadoView(req.userId!));
});
// Trocar o NOME do planeta — recurso de Associado (compartilha o pool de trocas).
gameRouter.post("/associado/rename-planet", async (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : "";
  try { await changePlanetName(req.userId!, name); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await associadoView(req.userId!));
});
// Trocar a aparência (skin) do planeta — recurso de Associado.
gameRouter.post("/associado/skin", async (req: AuthedRequest, res) => {
  const skin = typeof req.body?.skin === "string" ? req.body.skin : "";
  try { await changeSkin(req.userId!, skin); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await associadoView(req.userId!));
});
// Ativar o ESCUDO de proteção (72 ticks) — uso ÚNICO por planeta.
gameRouter.post("/associado/shield", async (req: AuthedRequest, res) => {
  try { await withWrite(() => activateShield(req.userId!)); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await associadoView(req.userId!));
});
gameRouter.post("/associado/shield/off", async (req: AuthedRequest, res) => {
  try { await withWrite(() => deactivateShield(req.userId!)); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await associadoView(req.userId!));
});

// ===== Galáxia privada (associado) =====
gameRouter.get("/private", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  res.json(await privateView(planet.id));
});
gameRouter.post("/private/create", async (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : "";
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await createPrivateGalaxy(planet.id, name); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await privateView(planet.id));
});
// Recria a galáxia privada da regra antiga no universo novo (leva os membros).
gameRouter.post("/private/recreate", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await recreatePrivateGalaxy(planet.id); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await privateView(planet.id));
});
gameRouter.post("/private/invite", async (req: AuthedRequest, res) => {
  const username = typeof req.body?.username === "string" ? req.body.username : "";
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await invitePrivate(planet.id, username); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await privateView(planet.id));
});
gameRouter.post("/private/join", async (req: AuthedRequest, res) => {
  const galaxy = Number(req.body?.galaxy);
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await joinPrivate(planet.id, galaxy); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await privateView(planet.id));
});
gameRouter.post("/private/decline", async (req: AuthedRequest, res) => {
  const galaxy = Number(req.body?.galaxy);
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  try { await declinePrivate(planet.id, galaxy); }
  catch (e: any) { return res.status(400).json({ error: e.message ?? "Falha" }); }
  res.json(await privateView(planet.id));
});

// Visão de UNIVERSO: grade de setores×paralelos com resumo de cada galáxia +
// distância (em ticks de penalidade) até a galáxia do jogador.
gameRouter.get("/universe", async (req: AuthedRequest, res) => {
  const planet = await prisma.planet.findUnique({ where: { userId: req.userId! } });
  if (!planet) return res.status(404).json({ error: "Planeta nao encontrado" });
  const myGal = galaxyId(planet.galaxy, planet.system);
  // Minha aliança (pra marcar galáxias com aliado meu).
  const myMem = await prisma.allianceMember.findUnique({ where: { planetId: planet.id } });
  const planets = await prisma.planet.findMany({ where:isClassic ? onMap : undefined, select: { id: true, galaxy: true, system: true } });
  const myAllyPlanetIds = myMem
    ? new Set((await prisma.allianceMember.findMany({ where: { allianceId: myMem.allianceId }, select: { planetId: true } })).map((m) => m.planetId))
    : new Set<string>();
  const states = await prisma.galaxyState.findMany({ select: { galaxy: true, name: true } });
  const nameOf = new Map(states.map((s) => [s.galaxy, s.name]));

  const agg: Record<string, { planets: number; hasAlly: boolean }> = {};
  for (const p of planets) {
    const key = `${p.galaxy}:${p.system}`;
    const a = (agg[key] ??= { planets: 0, hasAlly: false });
    a.planets++;
    if (myAllyPlanetIds.has(p.id)) a.hasAlly = true;
  }

  const maxSetor = isClassic ? MAP_SECTORS : Math.max(MAP_SECTORS, planet.galaxy, ...planets.map(p=>p.galaxy));
  const maxParalelo = isClassic ? NUM_PARALELOS : Math.max(NUM_PARALELOS, planet.system, ...planets.map(p=>p.system));

  const galaxies = [];
  for (let setor = 1; setor <= maxSetor; setor++) {
    for (let paralelo = 1; paralelo <= maxParalelo; paralelo++) {
      const key = `${setor}:${paralelo}`;
      const a = agg[key] ?? { planets: 0, hasAlly: false };
      const gid = galaxyId(setor, paralelo);
      const dist = galaxyPenalty(myGal, gid);
      const reservation = !a.planets && !nameOf.has(gid) ? reservedFor(gid) : undefined;
      galaxies.push({
        setor, paralelo, coord: key,
        name: nameOf.get(gid) ?? (reservation==="ia" ? "Reserva de IA" : reservation==="private" ? "Reserva privada" : null),
        planets: a.planets,
        hasAlly: a.hasAlly,
        isMine: setor === planet.galaxy && paralelo === planet.system,
        distanceTicks: dist,
      });
    }
  }
  res.json({ setores: maxSetor, paralelos: maxParalelo, myCoord: `${planet.galaxy}:${planet.system}`, galaxies });
});

// ===== Ferramentas (kit de apoio) =====

// Tabela de unidades completa (todas as raças) — referência pros jogadores.
gameRouter.get("/tools/units", async (_req, res) => {
  res.json({
    year: unitTableYear,
    units: UNIT_TABLE.map((u) => ({
      name: u.nome, race: u.race, classe: CLASS_LABEL[u.classe], roider: u.roider, tipo: u.tipo,
      img: shipImage(u.nome),
      alvos: u.alvos.map((a) => CLASS_LABEL[a]),
      ini: u.ini, agi: u.agi, varm: u.varm, qarm: u.qarm, pfog: u.pfog, fusel: u.fusel, rp: u.rp,
      m: u.m, c: u.c, p: u.p, ticks: u.ticks, comb: u.comb, tec: u.tec,
    })),
  });
});

// Classificação completa dos sistemas. O painel de ferramentas limita a exibição ao Top 25.
gameRouter.get("/tools/galaxy-ranking", async (_req, res) => {
  const [planets, fleets, states] = await Promise.all([
    prisma.planet.findMany({ where: onMap, select: scoreFields }),
    prisma.fleet.findMany({ select: fleetFields }),
    prisma.galaxyState.findMany({ select: { galaxy: true, name: true } }),
  ]);
  const names = new Map(states.map(s => [s.galaxy, s.name]));
  const ranking = systemTotals(scorePlanets(planets, fleets)).map(group => {
    const { setor, paralelo } = galaxyDecompose(group.galaxy);
    return { ...group, coord: setor + ":" + paralelo, name: names.get(group.galaxy) ?? null, morale: null };
  });
  res.json({ ranking });
});

// Árvore tecnológica completa (catálogo, sem nível do jogador).
gameRouter.get("/tools/techtree", async (_req, res) => {
  res.json({
    techs: TECHS.map((t) => ({
      key: t.key, name: t.name, category: t.category, kind: t.kind, desc: t.desc, max: t.max,
      cost: t.baseCost.metalium, ticks: t.baseTicks,
      requires: t.requires.map((r) => ({ name: TECH_BY_KEY[r.key]?.name ?? r.key, level: r.level })),
    })),
  });
});

// Calculadora de Combate: simula ataque × defesa por até 3 ticks (motor real,
// sem tocar no banco). Recebe { attacker:{nave:qtd}, defender:{nave:qtd}, ticks }.
gameRouter.post("/tools/combat-sim", async (req: AuthedRequest, res) => {
  const fleetSchema = z.record(z.string(), z.number().int().min(0).max(100_000_000));
  const parsed = z.object({
    attacker: fleetSchema, defender: fleetSchema, ticks: z.number().int().min(1).max(BATTLE_TICKS).optional(),
    targetRoids: z.number().int().min(0).max(1e9).optional(),
    targetScore: z.number().int().min(0).max(1e12).optional(),
    supportScore: z.number().int().min(0).max(1e12).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados inválidos" });
  // Sanitiza: só naves válidas, qtd > 0.
  const clean = (m: Record<string, number>) => {
    const out: Record<string, number> = {};
    for (const [name, qty] of Object.entries(m)) if (qty > 0 && unitByName(name)) out[name] = Math.floor(qty);
    return out;
  };
  const attacker = clean(parsed.data.attacker);
  const defender = clean(parsed.data.defender);
  if (Object.keys(attacker).length === 0 && Object.keys(defender).length === 0) {
    return res.status(400).json({ error: "Adicione naves no ataque e/ou na defesa." });
  }
  res.json(simulateCombat(attacker, defender, parsed.data.ticks ?? BATTLE_TICKS, parsed.data));
});

// Calculadora rápida de ROIDCAP: informa pontuação do ataque, da defesa e os roids do
// alvo → devolve o % de cap e o saque por tick. Usa a MESMA função do combate real.
gameRouter.post("/tools/roidcap", (req, res) => {
  const parsed = z.object({
    atkScore: z.number().min(0).max(1e12),
    defScore: z.number().min(0).max(1e12).optional(),
    mountedScore: z.number().min(0).max(1e12).optional(),
    roids: z.number().int().min(0).max(1e9).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados inválidos" });
  const { atkScore, defScore: total, mountedScore, roids } = parsed.data;
  if (total == null && mountedScore == null) return res.status(400).json({error: "Informe os pontos da defesa."});
  const defScore = simulatedDefense({targetRoids: roids, targetScore: total}, mountedScore ?? 0);
  const rate = roidCapRate(atkScore, defScore);
  const saque = roids == null ? null : Math.floor(roids * rate);
  res.json({ ratePct: rate * 100, defScore, saque, roids: roids ?? null });
});

// Calculadora de Sabotagem: prevê chance/custo no jogo atual (catálogo + odds).
gameRouter.get("/tools/sabotage", async (req: AuthedRequest, res) => {
  const p = await myPlanet(req.userId!);
  if (!p) return res.status(404).json({ error: "Planeta não encontrado" });
  res.json({ sabotages: sabotageCatalog(), morale: clampMorale(p.morale), stealth: p.stealth });
});
gameRouter.post("/tools/sabotage-sim", async (req: AuthedRequest, res) => {
  const points = z.number().int().min(0).max(100);
  const parsed = z.object({
    key: z.string(), morale: points, stealth: points, targetMorale: points, targetReadiness: points,
    targetRace: z.enum(["humanos","daharan","rakshasa","mech","insecta"]),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Use valores de 0 a 100 e uma raça válida." });
  const meUser = await prisma.user.findUnique({ where: { id: req.userId! }, select: { race: true } });
  const odds = sabotageOdds(parsed.data, meUser?.race ?? "humanos");
  if (!odds) return res.status(400).json({ error: "Sabotagem desconhecida" });
  res.json(odds);
});

// Lista de planetas com pontuação (Procura de Planetas / Universo / Gráficos).
gameRouter.get("/tools/planets", async (_req, res) => {
  const planets = await prisma.planet.findMany({ include: { user: { select: { username: true, race: true, lastSeen: true } } } });
  const fleets = await prisma.fleet.findMany({ select: { ownerPlanetId: true, units: true } });
  const fleetUnitsBy: Record<string, Record<string, number>> = {};
  for (const f of fleets) { const fu = parseUnits(f.units); const m = (fleetUnitsBy[f.ownerPlanetId] ??= {}); for (const n of Object.keys(fu)) m[n] = (m[n] || 0) + fu[n]; }
  const state = await prisma.gameState.findUnique({ where: { id: 1 } });
  const nowTick = state?.tickNumber ?? 0;
  const list = planets.map((p) => {
    const u: Record<string, number> = { ...parseUnits(p.units) };
    const fl = fleetUnitsBy[p.id] ?? {}; for (const n of Object.keys(fl)) u[n] = (u[n] || 0) + fl[n];
    return {
      name: p.name, commander: p.user.username, coords: `${p.galaxy}:${p.system}:${p.slot}`,
      galaxy: p.galaxy,
      roids: totalRoids(p),
      score: planetScore(p, u),
      protected: nowTick < p.createdTick + 72,
    };
  }).sort((a, b) => b.score - a.score);
  const totalUsers = mixedSystems(state) ? planets.filter(p=>!p.isBot).length : await prisma.user.count();
  res.json({ planets: list, totalUsers });
});

// ===== Enquetes (votação) =====
// Lista as enquetes ATIVAS, com as opções, o total de votos de cada uma e o que ESTE
// usuário já votou (pra marcar na tela). Resultado some antes de votar? Não — mostramos
// sempre (transparente), mas o voto é 1 por usuário.
gameRouter.get("/polls", async (req: AuthedRequest, res) => {
  const polls = await prisma.poll.findMany({ where: { active: true }, orderBy: { createdAt: "desc" } });
  const myVotes = await prisma.pollVote.findMany({ where: { userId: req.userId!, pollId: { in: polls.map((p) => p.id) } } });
  const myBy = new Map(myVotes.map((v) => [v.pollId, v.option]));
  const out = await Promise.all(polls.map(async (p) => {
    const votes = await prisma.pollVote.groupBy({ by: ["option"], where: { pollId: p.id }, _count: true });
    const opts: string[] = JSON.parse(p.options);
    const counts = opts.map((_, i) => votes.find((v) => v.option === i)?._count ?? 0);
    return { id: p.id, question: p.question, description: p.description ?? null, options: opts, counts, total: counts.reduce((a, b) => a + b, 0), myVote: myBy.get(p.id) ?? null };
  }));
  res.json({ polls: out });
});

// Vota numa enquete (1 voto por usuário; não troca depois de votado).
gameRouter.post("/polls/:id/vote", async (req: AuthedRequest, res) => {
  const parsed = z.object({ option: z.number().int().min(0).max(9) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Opção inválida" });
  const poll = await prisma.poll.findUnique({ where: { id: req.params.id } });
  if (!poll || !poll.active) return res.status(404).json({ error: "Enquete não encontrada ou encerrada" });
  const opts: string[] = JSON.parse(poll.options);
  if (parsed.data.option >= opts.length) return res.status(400).json({ error: "Opção inválida" });
  const already = await prisma.pollVote.findUnique({ where: { pollId_userId: { pollId: poll.id, userId: req.userId! } } });
  if (already) return res.status(409).json({ error: "Você já votou nesta enquete" });
  await prisma.pollVote.create({ data: { pollId: poll.id, userId: req.userId!, option: parsed.data.option } });
  res.json({ ok: true });
});

// [ADMIN] Cria uma enquete e manda uma NOTÍCIA pra TODOS os jogadores avisando.
gameRouter.post("/admin/polls", requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const parsed = z.object({
    question: z.string().trim().min(3).max(200),
    description: z.string().trim().max(3000).optional(),
    options: z.array(z.string().trim().min(1).max(60)).min(2).max(10),
    notify: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados inválidos (pergunta + 2 a 10 opções)" });
  const poll = await prisma.poll.create({ data: { question: parsed.data.question, description: parsed.data.description?.trim() || null, options: JSON.stringify(parsed.data.options) } });
  // Notícia pra todos os planetas (broadcast): avisa que há enquete nova pra votar.
  if (parsed.data.notify !== false) {
    const tickNow = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
    const planets = await prisma.planet.findMany({ select: { id: true } });
    const msg = `🗳️ Nova enquete: "${parsed.data.question}" — vote no menu Enquetes!`;
    // Em lote pra não abrir uma transação por planeta.
    await prisma.news.createMany({ data: planets.map((p) => ({ planetId: p.id, tick: tickNow, message: msg })) });
  }
  res.json({ ok: true, id: poll.id });
});

// [ADMIN] Encerra (desativa) uma enquete. Os votos ficam salvos pra consulta.
gameRouter.post("/admin/polls/:id/close", requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  await prisma.poll.update({ where: { id: req.params.id }, data: { active: false } }).catch(() => {});
  res.json({ ok: true });
});

// [ADMIN] Manda uma NOTÍCIA avulsa pra TODOS (sem enquete) — ex: avisar da divisão.
gameRouter.post("/admin/broadcast", requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const parsed = z.object({ message: z.string().trim().min(1).max(2000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Mensagem inválida" });
  const tickNow = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  const planets = await prisma.planet.findMany({ select: { id: true } });
  await prisma.news.createMany({ data: planets.map((p) => ({ planetId: p.id, tick: tickNow, message: `📢 ${parsed.data.message}` })) });
  res.json({ ok: true, sent: planets.length });
});

export { RESOURCES };
