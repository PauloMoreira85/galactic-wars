import { prisma } from "../db.js";
import { ROID_PRODUCTION_PER_TICK, ATTACK_RANGE_MIN_PCT, isProtected } from "./constants.js";
import { parseTech } from "./fleet.js";
import { levelOf, TECH_BY_KEY, miningBonus } from "./tech.js";
import { isRaceKey } from "./races.js";
import { parseUnits, addUnits } from "./unitmap.js";
import { planetScore } from "./score.js";
import { addNews } from "./news.js";
import { pushToUser } from "./push.js";
import { finalize } from "./combat.js";
import { parseAgents, spySuccessChance } from "./agents.js";
import { addMorale } from "./morale.js";
import { galaxyId } from "./geo.js";
import { hasActiveTreaty } from "./governance.js";

export const SUBORNO_TICKS = 8; // duração do Suborno: CE cortada pela metade por 8 ticks

// Categoria da sabotagem (Fase 1 da proposta bgnweb, fórum t=38): dá especialização
// racial. Cada raça tem bônus OFENSIVO (facilita a própria sabotagem) e DEFENSIVO
// (resiste melhor) em certas categorias. Regra: NÃO acumula — vale o MAIOR bônus.
export type SabCategory = "economica" | "industrial" | "tech" | "informacao" | "inteligencia" | "militar" | "roubo";

export interface SabotageDef { key: string; name: string; building: string; desc: string; ticks: number; plut: number; category: SabCategory }

// Bônus OFENSIVO racial por categoria (multiplica a força de espionagem do sabotador).
// Ex: mech ataca "tech" 30% mais forte. "all" vale pra qualquer categoria (Daharan).
const RACE_SAB_OFFENSE: Record<string, Partial<Record<SabCategory | "all", number>>> = {
  mech:     { tech: 0.30 },
  daharan:  { all: 0.25, inteligencia: 0.30 },
  rakshasa: { roubo: 0.30 },
  humanos:  { informacao: 0.30 },
  insecta:  {},
};
// Resistência DEFENSIVA racial por categoria (multiplica a contra-espionagem do alvo).
const RACE_SAB_DEFENSE: Record<string, Partial<Record<SabCategory | "all", number>>> = {
  mech:     { tech: 0.30, all: 0.20 },
  daharan:  {},
  rakshasa: {},
  humanos:  {},
  insecta:  {},
};
// Maior bônus aplicável (não acumula): compara o da categoria com o "all".
function raceBonus(table: Record<string, Partial<Record<SabCategory | "all", number>>>, race: string, cat: SabCategory): number {
  const r = table[isRaceKey(race) ? race : "humanos"] ?? {};
  return Math.max(r[cat] ?? 0, r["all"] ?? 0);
}

// Chance de sabotagem COM especialização racial (Fase 1). Aplica o bônus ofensivo do
// sabotador (sobe o AE efetivo) e a resistência do alvo (sobe o CE efetivo), sem
// acumular — cada lado usa só o maior bônus da sua raça naquela categoria.
function sabotageChance(attackerAE: number, attackerRace: string, targetCE: number, targetRoids: number, targetRace: string, cat: SabCategory): number {
  const off = raceBonus(RACE_SAB_OFFENSE, attackerRace, cat);
  const def = raceBonus(RACE_SAB_DEFENSE, targetRace, cat);
  return spySuccessChance(attackerAE * (1 + off), targetCE * (1 + def), targetRoids, targetRace, true);
}
// Cada sabotagem exige a construção (tech) correspondente.
//  `ticks` = tempo de CONCLUSÃO (lançada agora, efeito cai depois desses ticks).
//  `plut`  = custo em PLUTONIUM pago no lançamento (mesmo se a sabotagem falhar).
//            Sabotagem é cara e só gasta plutônio (nada de metal/carbono).
export const SABOTAGES: SabotageDef[] = [
  { key: "explosao_mina", name: "Explosão de Mina", building: "sabSistemasMineracao", ticks: 4, plut: 15000, desc: "Reduz a produção de recursos do alvo em 50% por 4 ticks.", category: "economica" },
  { key: "blackout", name: "Blackout Industrial", building: "sabEquipeProducao", ticks: 4, plut: 10000, desc: "Atrasa a produção de naves do alvo em 6 ticks.", category: "industrial" },
  { key: "roubo_recursos", name: "Roubo de Recursos", building: "sabInfiltracao", ticks: 8, plut: 18000, desc: "Rouba 15% dos recursos do alvo e destrói outros 15%.", category: "roubo" },
  { key: "vazamento", name: "Vazamento Radioativo", building: "sabEquipeMineracao", ticks: 10, plut: 90000, desc: "Reduz a produção do alvo em 75% por 6 ticks.", category: "economica" },
  { key: "virus", name: "Vírus Industrial", building: "sabProducaoAvancada", ticks: 12, plut: 70000, desc: "Atrasa a produção de naves do alvo em 16 ticks.", category: "tech" },
  { key: "forjar_ordem", name: "Forjar Ordem", building: "sabProducaoAvancada", ticks: 6, plut: 180000, desc: "Faz TODAS as frotas do alvo recuarem (até as que já estão defendendo).", category: "informacao" },
  { key: "roubo_tecnologia", name: "Roubo de Tecnologia", building: "sabAssimiladora", ticks: 16, plut: 150000, desc: "Copia uma tecnologia do alvo (ele NÃO perde a dele).", category: "tech" },
  { key: "boatos", name: "Boatos", building: "sabRedeBoatos", ticks: 8, plut: 40000, desc: "Espalha rumores e derruba a moral do alvo em 30.", category: "informacao" },
  { key: "intrigas", name: "Intrigas Internas", building: "sabIntrigas", ticks: 10, plut: 70000, desc: "Instala conflito interno: derruba a moral do alvo em 60.", category: "informacao" },
  { key: "suborno", name: "Suborno de Agentes", building: "sabSuborno", ticks: 12, plut: 380000, desc: "Reduz pela metade a contra-espionagem (CE) do alvo por 8 ticks (depois os agentes voltam).", category: "inteligencia" },
  { key: "isolamento", name: "Isolamento Militar", building: "sabIsolamento", ticks: 14, plut: 500000, desc: "Isola o alvo: ele não RECEBE defesa de aliados por 8 ticks.", category: "militar" },
];
const SAB_BY_KEY: Record<string, SabotageDef> = Object.fromEntries(SABOTAGES.map((s) => [s.key, s]));
function raceOf(r: string) { return isRaceKey(r) ? r : "humanos"; }

// Calculadora de Sabotagem: prevê o resultado no jogo ATUAL — disputa AE (sua
// força de espionagem) × AC (contra-espionagem do alvo), pesada pelos roids do alvo.
export function sabotageOdds(key: string, attackerAE: number, targetRoids: number, targetRace: string, targetCE: number, attackerRace = "humanos") {
  const def = SAB_BY_KEY[key];
  if (!def) return null;
  const success = sabotageChance(attackerAE, attackerRace, targetCE, targetRoids, targetRace, def.category);
  return { key, name: def.name, plut: def.plut, ticks: def.ticks, success };
}
export function sabotageCatalog() {
  return SABOTAGES.map((s) => ({ key: s.key, name: s.name, plut: s.plut, ticks: s.ticks }));
}

// Sabotagens que o sabotador pode usar (com base nas construções).
export function availableSabotages(techJson: string): string[] {
  const levels = parseTech(techJson);
  return SABOTAGES.filter((s) => levelOf(levels, s.building) >= 1).map((s) => s.key);
}

export async function executeSabotage(saboteurPlanetId: string, target: { galaxy: number; system: number; slot: number }, key: string) {
  const def = SAB_BY_KEY[key];
  if (!def) throw new Error("Sabotagem desconhecida");
  const me = await prisma.planet.findUnique({ where: { id: saboteurPlanetId }, include: { user: { select: { username: true, race: true } } } });
  if (!me) throw new Error("Planeta nao encontrado");
  if (levelOf(parseTech(me.tech), def.building) < 1) throw new Error("Você não desbloqueou essa sabotagem");

  const tgt = await prisma.planet.findUnique({ where: { galaxy_system_slot: target }, include: { user: { select: { race: true } } } });
  if (!tgt) throw new Error("Nenhum planeta nessas coordenadas");
  if (tgt.id === me.id) throw new Error("Você não pode sabotar a si mesmo");
  if (tgt.galaxy === me.galaxy && tgt.system === me.system) throw new Error("Não dá pra sabotar planetas da sua galáxia (aliados)");
  // Modo férias: planeta congelado não sabota e não pode ser sabotado.
  if (me.onVacation) throw new Error("Seu planeta está em modo férias — saia das férias pra sabotar.");
  if (tgt.onVacation) throw new Error("Esse planeta está em modo férias — não pode ser sabotado.");
  // Tratado de não-agressão: não pode sabotar galáxia com pacto ativo.
  if (await hasActiveTreaty(galaxyId(me.galaxy, me.system), galaxyId(tgt.galaxy, tgt.system))) {
    throw new Error("Há um tratado de não-agressão com essa galáxia — não pode sabotar.");
  }

  // Proteção: quem está sob proteção não sabota, e não se sabota quem está protegido.
  const nowTickSab = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  if (isProtected(me, nowTickSab)) throw new Error("Você está sob proteção — não pode sabotar enquanto estiver protegido (desative o escudo primeiro).");
  if (isProtected(tgt, nowTickSab)) throw new Error("Alvo sob proteção — não pode ser sabotado enquanto estiver protegido.");

  // SEM restrição de alcance: sabotagem pode ser mandada em QUALQUER planeta, independente
  // da pontuação (igual à espionagem). Pedido do FC — forte pode sabotar fraco e vice-versa.
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  // SEM cooldown global (pedido do FC): pode usar qualquer sabotagem disponível a qualquer
  // momento. A única trava é não repetir a MESMA sabotagem no MESMO alvo enquanto a anterior
  // ainda não concluiu (não dá pra empilhar duas iguais simultâneas no mesmo planeta).
  const pendente = await prisma.sabotageOrder.findFirst({ where: {
    saboteurPlanetId, key, targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
  } });
  if (pendente) throw new Error(`Você já tem uma "${def.name}" em andamento contra esse alvo — espere ela concluir.`);

  // Custo da operação: só PLUTONIUM, caro, pago AGORA (mesmo se a sabotagem falhar).
  if (me.plutonium < def.plut) throw new Error(`Plutonium insuficiente: a operação custa ${def.plut} (você tem ${me.plutonium})`);
  await prisma.planet.update({ where: { id: me.id }, data: { plutonium: { decrement: def.plut } } });

  // Sucesso = disputa AE (seu) × AC (do alvo), pesada pelos roids do alvo (nunca 0/100%).
  const tgtCE = parseAgents(tgt.agents)["CE"] ?? 0;
  const tgtRoids = tgt.roidMetalium + tgt.roidCarbonum + tgt.roidPlutonium;
  const myAE = parseAgents(me.agents)["AE"] ?? 0;
  // Fase 1 (bgnweb): chance com especialização racial — bônus ofensivo da raça do
  // sabotador e resistência da raça do alvo, conforme a categoria da sabotagem.
  const baseSucc = sabotageChance(myAE, me.user.race, tgtCE, tgtRoids, tgt.user.race, def.category);
  let succ = baseSucc;
  // Diminishing returns (bgnweb, princípio 4): a MESMA sabotagem repetida no mesmo alvo
  // em pouco tempo rende cada vez menos — o alvo já está prevenido. Cada sucesso do
  // mesmo tipo nos últimos DR_WINDOW ticks corta DR_STEP da chance (piso DR_FLOOR).
  const DR_WINDOW = 20, DR_STEP = 0.25, DR_FLOOR = 0.25;
  const recent = await prisma.sabotageLog.count({ where: {
    key, success: true, tick: { gt: tick - DR_WINDOW },
    targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
  } });
  if (recent > 0) succ = Math.max(succ * DR_FLOOR, succ * (1 - DR_STEP * recent));
  // O DR foi o que derrubou a chance? (a base era boa, mas caiu por repetição)
  const drCut = recent > 0 && baseSucc - succ > 0.1;
  const coord = `${target.galaxy}:${target.system}:${target.slot}`;
  const meCoord = `${me.galaxy}:${me.system}:${me.slot}`;
  const meNome = `${me.name} (${meCoord})`;
  if (Math.random() > succ) {
    // Mensagem HONESTA sobre a causa da falha (antes dizia sempre "contra-espionagem
    // do alvo", mesmo quando o alvo não tinha CE nenhum — parecia bug):
    //  • AE 0  → você não tem Agente de Espionagem (impossível operar).
    //  • CE>0  → a contra-espionagem REAL do alvo barrou.
    //  • senão → faltou força (AE baixo pros roids do alvo).
    const chancePct = Math.round(succ * 100);
    const basePct = Math.round(baseSucc * 100);
    let saboteurMsg: string;
    let detail: string;
    if (myAE <= 0) {
      saboteurMsg = `❌ Sua sabotagem (${def.name}) em ${tgt.name} (${coord}) falhou: você não tem Agente de Espionagem (AE). Treine AE na Inteligência.`;
      detail = "sem Agente de Espionagem (AE)";
    } else if (drCut) {
      // A chance caiu por REPETIÇÃO (diminishing returns), não por falta de AE nem
      // por CE do alvo. Deixa isso claro pra não mandar o jogador treinar AE à toa.
      saboteurMsg = `⏳ Sua sabotagem (${def.name}) em ${tgt.name} (${coord}) falhou: o alvo já está PREVENIDO (você repetiu essa sabotagem nele há pouco). A chance caiu de ${basePct}% pra ${chancePct}% — espere alguns ticks ou varie a sabotagem.`;
      detail = "alvo prevenido (repetição recente)";
    } else if (tgtCE > 0) {
      saboteurMsg = `🛡️ Sua sabotagem (${def.name}) em ${tgt.name} (${coord}) foi barrada pela contra-espionagem do alvo (chance era ${chancePct}%).`;
      detail = "barrada pela contra-espionagem do alvo";
    } else {
      saboteurMsg = `❌ Sua sabotagem (${def.name}) em ${tgt.name} (${coord}) falhou: AE insuficiente pro tamanho do alvo (chance era ${chancePct}%). Treine mais AE.`;
      detail = "AE insuficiente (alvo sem contra-espionagem)";
    }
    // O alvo só é avisado se a defesa dele (CE) é que barrou — se o atacante só
    // não tinha força, não vaza nada pro alvo.
    if (tgtCE > 0) {
      await addNews(tgt.id, tick, `🛡️ Sua contra-espionagem barrou uma tentativa de sabotagem de ${meNome} (${def.name})`);
    }
    await prisma.sabotageLog.create({ data: {
      saboteurPlanetId: me.id, targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
      targetName: tgt.name, key, success: false, detail, tick,
    } }).catch(() => {});
    await addNews(me.id, tick, saboteurMsg);
    return { success: false, message: `${saboteurMsg} Custou ${def.plut} de plutônio.` };
  }

  // Sucesso no lançamento: o efeito leva `def.ticks` ticks pra concluir.
  await prisma.sabotageOrder.create({ data: {
    saboteurPlanetId: me.id, targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
    key, launchTick: tick, resolveTick: tick + def.ticks,
  } });
  // +moral pela sabotagem bem-sucedida (nível = posição na cadeia de sabotagem).
  const tier = SABOTAGES.findIndex((s) => s.key === key) + 1;
  await addMorale(me.id, tier);
  return { success: true, message: `🕵️ ${def.name} infiltrada! Efeito em ${def.ticks} tick(s).` };
}

// Cancela/aborta uma sabotagem AINDA em andamento (antes do efeito concluir).
// Só o dono (saboteur) pode cancelar a própria ordem. Devolve o plutônio
// proporcional ao tempo que ainda FALTAVA (igual ao cancelamento de treino/
// construção) — a parte já "gasta" na infiltração não volta.
export async function cancelSabotage(saboteurPlanetId: string, orderId: string) {
  const order = await prisma.sabotageOrder.findUnique({ where: { id: orderId } });
  if (!order || order.saboteurPlanetId !== saboteurPlanetId) throw new Error("Sabotagem não encontrada (ou não é sua).");
  const def = SAB_BY_KEY[order.key];
  const tick = (await prisma.gameState.findUnique({ where: { id: 1 } }))?.tickNumber ?? 0;
  // Fração do tempo que ainda falta pra concluir (0..1). total = resolveTick - launchTick.
  const total = Math.max(1, order.resolveTick - order.launchTick);
  const restante = Math.max(0, Math.min(total, order.resolveTick - tick));
  const refund = def ? Math.floor(def.plut * (restante / total)) : 0;
  await prisma.sabotageOrder.delete({ where: { id: order.id } });
  if (refund > 0) await prisma.planet.update({ where: { id: saboteurPlanetId }, data: { plutonium: { increment: refund } } });
  const coord = `${order.targetGalaxy}:${order.targetSystem}:${order.targetSlot}`;
  await addNews(saboteurPlanetId, tick, `🚫 Você abortou a sabotagem (${def?.name ?? order.key}) em ${coord}${refund > 0 ? ` — ${refund} P devolvidos` : ""}.`).catch(() => {});
  return { ok: true, refund, message: `Sabotagem abortada.${refund > 0 ? ` Reembolso: ${refund} de plutônio.` : ""}` };
}

// Aplica o EFEITO de uma sabotagem já infiltrada (chamado quando o resolveTick chega).
async function applySabotageEffect(saboteurPlanetId: string, target: { galaxy: number; system: number; slot: number }, key: string, tick: number): Promise<string> {
  const tgt = await prisma.planet.findUnique({ where: { galaxy_system_slot: target } });
  if (!tgt) return ""; // alvo sumiu (reset/exílio) — efeito perdido
  // Identificação do sabotador pra notícia da vítima (quem fez + coordenada).
  const saboteur = await prisma.planet.findUnique({ where: { id: saboteurPlanetId }, select: { name: true, galaxy: true, system: true, slot: true } });
  const sabCoord = saboteur ? `${saboteur.galaxy}:${saboteur.system}:${saboteur.slot}` : "?";
  const sabNome = saboteur ? `${saboteur.name} (${sabCoord})` : "um inimigo desconhecido";
  let detail = "";
  switch (key) {
    case "explosao_mina":
      await prisma.planetEffect.create({ data: { planetId: tgt.id, kind: "proddebuff", pct: 50, expiresTick: tick + 4 } });
      detail = "-50% de produção por 4 ticks"; break;
    case "vazamento":
      await prisma.planetEffect.create({ data: { planetId: tgt.id, kind: "proddebuff", pct: 75, expiresTick: tick + 6 } });
      detail = "-75% de produção por 6 ticks"; break;
    case "blackout":
    case "virus": {
      const add = key === "virus" ? 16 : 6;
      const orders = await prisma.buildOrder.findMany({ where: { planetId: tgt.id, kind: "ship" } });
      for (const o of orders) await prisma.buildOrder.update({ where: { id: o.id }, data: { completeTick: o.completeTick + add } });
      detail = `produção de naves atrasada em ${add} ticks`; break;
    }
    case "roubo_recursos": {
      // Rouba 15% dos recursos do alvo (vai pro saboteur) e destrói outros 15% (perda total
      // de 30% do estoque do alvo). Mais forte: 8% era pouco pra valer a pena (pedido do FC).
      const steal = { m: Math.floor(tgt.metalium * 0.15), c: Math.floor(tgt.carbonum * 0.15), p: Math.floor(tgt.plutonium * 0.15) };
      const lose = { m: steal.m * 2, c: steal.c * 2, p: steal.p * 2 }; // metade vai pro saboteur, metade é destruída
      await prisma.planet.update({ where: { id: tgt.id }, data: { metalium: { decrement: lose.m }, carbonum: { decrement: lose.c }, plutonium: { decrement: lose.p } } });
      await prisma.planet.update({ where: { id: saboteurPlanetId }, data: { metalium: { increment: steal.m }, carbonum: { increment: steal.c }, plutonium: { increment: steal.p } } }).catch(() => {});
      detail = `roubou ${steal.m.toLocaleString("pt-BR")}M ${steal.c.toLocaleString("pt-BR")}C ${steal.p.toLocaleString("pt-BR")}P (e destruiu o mesmo tanto)`; break;
    }
    case "forjar_ordem": {
      // Ordem falsa: faz TODAS as frotas do alvo recuarem — as em trânsito (indo/agendadas)
      // E as que já estão guarnecendo/defendendo outro planeta (garrison). Sabotagem cara
      // e devastadora: cancela ataques a caminho e desmancha a defesa que ele emprestou.
      const fleets = await prisma.fleet.findMany({ where: { ownerPlanetId: tgt.id, status: { in: ["outbound", "scheduled", "garrison"] } } });
      for (const f of fleets) await finalize(f.id, tick);
      detail = `${fleets.length} frota(s) forçada(s) a recuar`; break;
    }
    case "roubo_tecnologia": {
      // Fase 1 (bgnweb, princípio 7): COPIAR não APAGA. O alvo NÃO perde a tech dele —
      // o sabotador só ganha o conhecimento (um nível, se ainda não tiver tudo).
      const tl = parseTech(tgt.tech);
      const owned = Object.keys(tl).filter((k) => tl[k] >= 1 && TECH_BY_KEY[k]);
      if (owned.length === 0) { detail = "alvo não tinha tecnologia para copiar"; break; }
      const me = await prisma.planet.findUnique({ where: { id: saboteurPlanetId } });
      if (!me) { detail = "sabotador sumiu"; break; }
      const myTl = parseTech(me.tech);
      // Prioriza copiar uma tech em que o sabotador está ATRÁS do alvo (ganho real);
      // se já tem tudo igual/maior, pega qualquer uma que o alvo tenha (sem efeito prático).
      const behind = owned.filter((k) => (myTl[k] ?? 0) < tl[k]);
      const pool = behind.length > 0 ? behind : owned;
      const stolen = pool[Math.floor(Math.random() * pool.length)];
      myTl[stolen] = Math.min(TECH_BY_KEY[stolen].max, (myTl[stolen] ?? 0) + 1);
      await prisma.planet.update({ where: { id: saboteurPlanetId }, data: { tech: JSON.stringify(myTl) } });
      detail = `copiou a tecnologia: ${TECH_BY_KEY[stolen].name} (o alvo mantém a dele)`; break;
    }
    case "suborno": {
      const ag = parseAgents(tgt.agents);
      const ce = ag["CE"] ?? 0;
      if (ce <= 0) { detail = "alvo não tinha contra-espionagem para subornar"; break; }
      const left = Math.floor(ce / 2);
      const cut = ce - left; // quanto a CE caiu — devolvido quando o efeito expirar
      ag["CE"] = left;
      await prisma.planet.update({ where: { id: tgt.id }, data: { agents: JSON.stringify(ag) } });
      // Suborno é TEMPORÁRIO (8 ticks): a CE cai pela metade agora e os agentes voltam
      // ao expirar. Guarda quanto foi cortado no `pct` pra processEffects restaurar.
      await prisma.planetEffect.create({ data: { planetId: tgt.id, kind: "briberestore", pct: cut, expiresTick: tick + SUBORNO_TICKS } });
      detail = `subornou metade da contra-espionagem do alvo por ${SUBORNO_TICKS} ticks`; break;
    }
    case "isolamento": {
      const dur = 8;
      // Isola o planeta dos ALIADOS: não pode RECEBER defesa por `dur` ticks (fica
      // sozinho pra se virar). NÃO trava o envio das frotas do próprio alvo.
      await prisma.planetEffect.create({ data: { planetId: tgt.id, kind: "defenselock", pct: 0, expiresTick: tick + dur } });
      // Reforços de aliados JÁ a caminho (transport de outros) são repelidos: voltam pra base.
      const reforcos = await prisma.fleet.findMany({ where: {
        mission: "transport", status: { in: ["outbound"] },
        targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
        ownerPlanetId: { not: tgt.id },
      } });
      for (const f of reforcos) await finalize(f.id, tick);
      detail = `isolado militarmente: não recebe defesa de aliados por ${dur} ticks (${reforcos.length} reforço(s) repelido(s))`; break;
    }
  }
  const sd = SAB_BY_KEY[key];
  const coord = `${target.galaxy}:${target.system}:${target.slot}`;
  await addNews(tgt.id, tick, `💥 Você sofreu sabotagem de ${sabNome}: ${sd?.name ?? key} (${detail})`);
  // Push (categoria "Notícias"): sofrer sabotagem é importante e não tinha aviso.
  pushToUser(tgt.userId, { title: "💥 Você foi sabotado!", body: `${sabNome} — ${sd?.name ?? key}: ${detail}`, tag: "noticia", url: "/" }).catch(() => {});

  // Log + notícia pro SABOTEUR (pedido do lythorf): histórico de quem você sabotou.
  await prisma.sabotageLog.create({ data: {
    saboteurPlanetId, targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
    targetName: tgt.name, key, success: true, detail, tick,
  } }).catch(() => {});
  const me = await prisma.planet.findUnique({ where: { id: saboteurPlanetId }, select: { userId: true } });
  await addNews(saboteurPlanetId, tick, `🕵️ Sua sabotagem em ${tgt.name} (${coord}) surtiu efeito: ${sd?.name ?? key} — ${detail}`);
  if (me) pushToUser(me.userId, { title: "🕵️ Sabotagem concluída", body: `${tgt.name} (${coord}) — ${sd?.name ?? key}: ${detail}`, tag: "noticia", url: "/" }).catch(() => {});
  return detail;
}

// Resolve as sabotagens cujo efeito venceu (chamado a cada tick pelo motor).
export async function resolveSabotages(tick: number) {
  const due = await prisma.sabotageOrder.findMany({ where: { resolveTick: { lte: tick } } });
  for (const o of due) {
    try {
      await applySabotageEffect(o.saboteurPlanetId, { galaxy: o.targetGalaxy, system: o.targetSystem, slot: o.targetSlot }, o.key, tick);
    } catch (e) { console.error("[sabotage] falha ao resolver:", e); }
    await prisma.sabotageOrder.delete({ where: { id: o.id } }).catch(() => {});
  }
}

// Aplica os efeitos temporários (debuff de produção) e limpa os expirados. Chamado no tick.
export async function processEffects(n: number, newTick: number) {
  const active = await prisma.planetEffect.findMany({ where: { kind: "proddebuff", expiresTick: { gt: newTick - n } } });
  for (const e of active) {
    const p = await prisma.planet.findUnique({ where: { id: e.planetId } });
    if (!p) continue;
    const bonus = miningBonus(parseTech(p.tech));
    // Produção do recurso por n ticks × pct do debuff (limitado ao estoque).
    const cut = (roid: number, b: number, stock: number) =>
      Math.min(stock, Math.floor((roid * ROID_PRODUCTION_PER_TICK + b) * n * e.pct / 100));
    await prisma.planet.update({
      where: { id: p.id },
      data: {
        metalium: { decrement: cut(p.roidMetalium, bonus.metalium, p.metalium) },
        carbonum: { decrement: cut(p.roidCarbonum, bonus.carbonum, p.carbonum) },
        plutonium: { decrement: cut(p.roidPlutonium, bonus.plutonium, p.plutonium) },
      },
    });
  }
  // Suborno expirou: devolve a CES que tinha sido cortada (os agentes "voltam").
  const bribes = await prisma.planetEffect.findMany({ where: { kind: "briberestore", expiresTick: { lte: newTick } } });
  for (const b of bribes) {
    const p = await prisma.planet.findUnique({ where: { id: b.planetId } });
    if (!p) continue;
    const ag = parseAgents(p.agents);
    ag["CE"] = (ag["CE"] ?? 0) + b.pct; // pct = quanto foi subornado
    await prisma.planet.update({ where: { id: p.id }, data: { agents: JSON.stringify(ag) } });
    await addNews(p.id, newTick, `🕵️ O suborno acabou: seus agentes de contra-espionagem (+${b.pct} CE) voltaram.`);
  }
  await prisma.planetEffect.deleteMany({ where: { expiresTick: { lte: newTick } } });
}
