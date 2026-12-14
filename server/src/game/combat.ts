import { prisma } from "../db.js";
import { isRaceKey, type RaceKey } from "./races.js";
import { unitByName, raceTable, radarVisibleCount } from "./catalog.js";
import { parseUnits, stringifyUnits, totalUnits, addUnits, type UnitMap } from "./unitmap.js";
import { travelTime } from "./travel.js";
import { galaxyId } from "./geo.js";
import { travelReductionTicks } from "./tech.js";
import { addNews } from "./news.js";
import { addMorale } from "./morale.js";
import { isLinked } from "./ipguard.js";
import { planetScore } from "./score.js";
import { isProtected, NEWBIE_PROTECTION_TICKS } from "./constants.js";

// ===== Balanceamento =====
export const BATTLE_TICKS = 3;
// FÓRMULA OFICIAL (Planetarion, de onde o Galactic Wars original copiou o roidcap —
// manual.pl?page=formulae, "Asteroid Capture"):
//   cap% = TETO × √(valor_do_alvo / valor_do_ataque)
// Quanto MAIOR a pontuação atacante vs o alvo, MENOR o saque (overkill rende menos).
// Ataque de valor igual/menor que o alvo = teto (15%); overkill cai SUAVE (raiz quadrada,
// sem degraus). Ex (teto 15%): igual=15% · 2×=10,6% · 4×=7,5% · 8×=5,3% · 50×=2,1%.
// `atkScore` = pontuação de COMBATE das naves enviadas (roiders NÃO contam → frota só de
// roiders tem score 0 → teto 15%). `defScore` = PONTUAÇÃO TOTAL do planeta alvo (roids+
// estoque+pesquisa+naves da base) + frotas ALIADAS defensoras.
const CAP_MAX = 0.15;      // teto (GW usa 15%; Planetarion usava 25%)
const CAP_MIN = 0.05;      // piso: overkill extremo nunca zera (mínimo 5% por tick)

export function roidCapRate(atkScore: number, defScore: number): number {
  const cap = CAP_MAX * Math.sqrt(Math.max(1, defScore) / Math.max(1, atkScore));
  return Math.max(CAP_MIN, Math.min(CAP_MAX, cap));
}
// Mech: a assimilação CONSOME a assimiladora e é equilibrada por VALOR (custo).
// ANTES era 1:1 (assimilar valor V custava V em assimiladoras), o que ficava PÉSSIMO:
// uma Danu (54k) assimilando um Sekmet (28k) gastava 1 Danu inteira por alvo barato —
// o Mech perdia ~2× o valor que ganhava, "não compensava" (reclamação do pessoal Mech:
// "preciso de 5 NM pra cada Cr que me ataca"). Agora o custo em naves próprias é só uma
// FRAÇÃO do valor assimilado (default 0.75), configurável por ASSIM_COST_FRAC.
// Ex. 0.75: assimilar 28k de inimigo custa ~21k de Mech, não 54k (antes 1:1 = perder o
// dobro). Buff moderado: o Mech ainda paga pra assimilar, mas deixa de ser prejuízo.
const ASSIM_COST_FRAC = (() => {
  const v = Number(process.env.ASSIM_COST_FRAC ?? "0.75");
  return Number.isFinite(v) && v > 0 ? Math.min(1, v) : 0.75;
})();

// Carga de roids por roider ATIVO (não-paralisado): cada roider rouba `qarm`
// roids (Quantidade de Armas da tabela). Ex.: Seth=1, Netuno=2, Thoth=3.
// Só naves com a flag `roider` carregam; as demais carregam 0.
function roiderCargo(name: string): number {
  const u = unitByName(name);
  if (!u || !u.roider) return 0;
  return u.qarm;
}

function raceOf(r: string): RaceKey { return isRaceKey(r) ? r : "humanos"; }

// "Pontuação das naves" (canon: 1M de m+c em naves = 100k pts).
function fleetScore(m: UnitMap): number {
  let s = 0;
  for (const name of Object.keys(m)) {
    const u = unitByName(name); if (!u) continue;
    s += m[name] * (u.m + u.c) * 0.1;
  }
  return s;
}

// Score só de COMBATE (ignora roiders): base do cap de roids, da priorização de alvo
// e da moral. Roider NÃO conta pontuação — é nave de roubo, não de combate. Por isso
// uma frota só de roiders tem score 0 e cai no "proporcional" (teto 15%) no cap.
function combatScore(m: UnitMap): number {
  let s = 0;
  for (const name of Object.keys(m)) {
    const u = unitByName(name); if (!u || u.roider) continue;
    s += m[name] * (u.m + u.c) * 0.1;
  }
  return s;
}

// Evento do log "Combate Completo" (um disparo de um tipo de nave contra um alvo).
interface LogEvent {
  side: "a" | "d"; ini: number; ship: string; count: number;
  target: string; shots: number; action: "pem" | "destroy" | "assim"; amount: number; chance: number;
  assimCost?: number; // naves assimiladoras consumidas nessa assimilação (Mech)
}

interface BattleState {
  atkInit: UnitMap; defInit: UnitMap;
  aActive: UnitMap; dActive: UnitMap; // podem atirar
  aLost: UnitMap; dLost: UnitMap;     // destruídas
  aPem: UnitMap; dPem: UnitMap;       // paralisadas que SOBREVIVERAM (estado p/ mecânica)
  // PEM TOTAL aplicada no tick — NÃO decrementa quando a nave paralisada é destruída
  // depois. O relatório mostra isto na coluna PEM (pedido: "marcar TODAS as paralisadas"),
  // enquanto a mecânica (survivors) usa aPem/dPem (as que sobraram vivas).
  aPemHit?: UnitMap; dPemHit?: UnitMap;
  rate: number;
  // Quem compõe a defesa: "base" (planeta + frotas idle do dono) + cada frota de
  // GUARNIÇÃO (reforço de aliado). Usado pra devolver sobreviventes a cada um.
  defContributors?: { id: string; units: UnitMap }[];
  log?: LogEvent[];                   // log da ÚLTIMA rodada
}

// Distribui os sobreviventes (por tipo) entre os contribuintes, proporcional à
// composição inicial de cada um (sobra vai pros maiores fracionários).
// `assimilated` (opcional) = naves que foram ASSIMILADAS neste combate: elas vão
// SEMPRE pro contribuinte com assimiladora (quem assimila fica com elas), mesmo que
// o tipo já exista em outra frota. Só o resto é repartido proporcionalmente.
function distributeUnits(survivors: UnitMap, contributors: { id: string; units: UnitMap }[], assimilated?: UnitMap, assimShare?: Record<string, UnitMap>): Record<string, UnitMap> {
  const out: Record<string, UnitMap> = {};
  for (const c of contributors) out[c.id] = {};
  // Naves ASSIMILADAS: vão pros donos da assimiladora QUE AS CAPTUROU — a parcela por
  // contribuinte já vem pronta em `assimShare` (calculada pelo log em assimiShareByContributor).
  // Ex: 9 Besouros capturados por Cerridwen (100% do Felipe) são 100% do Felipe, mesmo que
  // o aliado Mustafar tenha mais naves no total (bug Felipe×Mustafar).
  const assimCountOf = (c: { units: UnitMap }) =>
    Object.keys(c.units).reduce((s, n) => s + (unitByName(n)?.tipo === "Assimiladora" ? (c.units[n] || 0) : 0), 0);
  const assimHolders = contributors.map((c) => ({ id: c.id, weight: assimCountOf(c) })).filter((h) => h.weight > 0);
  for (const type of Object.keys(survivors)) {
    // Quantas desse tipo são naves assimiladas (vão pros donos da assimiladora que capturou).
    const assimN = Math.min(survivors[type], Math.max(0, assimilated?.[type] ?? 0));
    if (assimN > 0) {
      // Usa a parcela pré-calculada por contribuinte (por assimiladora capturante). Normaliza
      // pra somar exatamente assimN (proteção contra qualquer diferença de arredondamento).
      const raw = contributors.map((c) => ({ id: c.id, q: Math.max(0, assimShare?.[c.id]?.[type] ?? 0) }));
      const sumRaw = raw.reduce((s, r) => s + r.q, 0);
      if (sumRaw === assimN) { for (const r of raw) if (r.q > 0) out[r.id][type] = (out[r.id][type] || 0) + r.q; }
      else {
        // Reescala pro total real com maior-resto (ou, sem share, cai pro 1º holder).
        if (sumRaw <= 0) { const fb = assimHolders[0]?.id ?? contributors[0]?.id; if (fb) out[fb][type] = (out[fb][type] || 0) + assimN; }
        else {
          const parts = raw.filter((r) => r.q > 0).map((r) => { const exact = (assimN * r.q) / sumRaw; return { id: r.id, floor: Math.floor(exact), frac: exact - Math.floor(exact) }; });
          let assigned = 0; for (const p of parts) { out[p.id][type] = (out[p.id][type] || 0) + p.floor; assigned += p.floor; }
          let left = assimN - assigned; parts.sort((a, b) => b.frac - a.frac);
          for (let i = 0; i < parts.length && left > 0; i++) { out[parts[i].id][type] = (out[parts[i].id][type] || 0) + 1; left--; }
        }
      }
    }
    const rest = survivors[type] - assimN; // o que sobra reparte proporcional

    const totalInit = contributors.reduce((a, c) => a + (c.units[type] || 0), 0);
    if (rest <= 0) continue;
    if (totalInit <= 0) {
      // Tipo que nenhum contribuinte tinha E que não foi assimilado (fallback raro):
      // joga pro maior detentor de assimiladora, senão pro primeiro contribuinte.
      const fb = assimHolders.slice().sort((a, b) => b.weight - a.weight)[0]?.id ?? contributors[0]?.id;
      if (fb) out[fb][type] = (out[fb][type] || 0) + rest;
      continue;
    }
    const parts = contributors.map((c) => {
      const init = c.units[type] || 0; const exact = (rest * init) / totalInit;
      return { id: c.id, floor: Math.floor(exact), frac: exact - Math.floor(exact), init };
    });
    let assigned = 0;
    for (const p of parts) { out[p.id][type] = (out[p.id][type] || 0) + p.floor; assigned += p.floor; }
    let left = rest - assigned;
    parts.sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < parts.length && left > 0; i++) { if (parts[i].init > 0) { out[parts[i].id][type]++; left--; } }
  }
  return out;
}

// Quanto da assimilação coube a CADA contribuinte. REGRA CORRETA (bug Felipe×Mustafar):
// cada nave assimilada vai pros donos da ASSIMILADORA QUE A CAPTUROU, não repartida pelo
// total de assimiladoras do lado. Ex: 9 Besouros capturados por Cerridwen (100% do Felipe)
// são 100% do Felipe, mesmo que o aliado Mustafar tenha muitas outras assimiladoras — o
// Mustafar não tinha Cerridwen, logo não participou daquela captura.
//
// O `log` traz cada captura: { ship: assimiladora, target: nave capturada, amount }.
// Pra cada captura, repartimos entre os donos DAQUELA assimiladora (ship), proporcional
// a quantas DAQUELE tipo cada um trouxe. Divisão por maior-resto (sem perder naves).
function assimiShareByContributor(
  contributors: { id: string; units: UnitMap }[],
  assimilated: UnitMap,
  log?: LogEvent[],
  side?: "a" | "d",
): Record<string, UnitMap> {
  const share: Record<string, UnitMap> = {};
  for (const c of contributors) share[c.id] = {};

  // Reparte `n` capturas do tipo `target` entre os donos da assimiladora `ship` (peso =
  // quantas DAQUELE ship o contribuinte trouxe). Sem donos do ship → peso por qualquer
  // assimiladora (fallback). Devolve quanto NÃO coube (pra caso raro de log incompleto).
  const splitByShip = (target: string, ship: string, n: number): number => {
    if (n <= 0) return 0;
    const weightOf = (c: { units: UnitMap }) => c.units[ship] || 0;
    let holders = contributors.map((c) => ({ id: c.id, weight: weightOf(c) })).filter((h) => h.weight > 0);
    if (holders.length === 0) {
      // Ninguém tem exatamente esse ship (log de combate anterior, etc.): cai pro peso
      // por total de assimiladoras — melhor que descartar.
      const anyAssim = (c: { units: UnitMap }) => Object.keys(c.units).reduce((s, nm) => s + (unitByName(nm)?.tipo === "Assimiladora" ? (c.units[nm] || 0) : 0), 0);
      holders = contributors.map((c) => ({ id: c.id, weight: anyAssim(c) })).filter((h) => h.weight > 0);
    }
    if (holders.length === 0) { if (contributors[0]) share[contributors[0].id][target] = (share[contributors[0].id][target] || 0) + n; return 0; }
    const totalW = holders.reduce((s, h) => s + h.weight, 0);
    const parts = holders.map((h) => { const exact = (n * h.weight) / totalW; return { id: h.id, floor: Math.floor(exact), frac: exact - Math.floor(exact) }; });
    let assigned = 0;
    for (const p of parts) { share[p.id][target] = (share[p.id][target] || 0) + p.floor; assigned += p.floor; }
    let left = n - assigned;
    parts.sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < parts.length && left > 0; i++) { share[parts[i].id][target] = (share[parts[i].id][target] || 0) + 1; left--; }
    return 0;
  };

  // Caminho principal: usa o log (sabe qual assimiladora capturou o quê).
  const assimEvents = (log ?? []).filter((e) => e.side === side && e.action === "assim" && e.amount > 0);
  if (assimEvents.length > 0) {
    // Soma por (target) o que o log contabilizou, pra bater com `assimilated` (total real).
    const byTargetLogged: Record<string, number> = {};
    for (const e of assimEvents) byTargetLogged[e.target] = (byTargetLogged[e.target] || 0) + e.amount;
    for (const e of assimEvents) {
      const totalReal = assimilated[e.target] || 0;
      const totalLog = byTargetLogged[e.target] || 0;
      if (totalLog <= 0) continue;
      // Escala a parcela do evento pro total REAL daquele target (evita diferença por arredondamento).
      const n = Math.round((e.amount / totalLog) * totalReal);
      splitByShip(e.target, e.ship, n);
    }
    return share;
  }

  // Fallback (sem log): reparte por total de assimiladoras (comportamento antigo).
  for (const type of Object.keys(assimilated)) splitByShip(type, "", assimilated[type] || 0);
  return share;
}

// Uma unidade dispara contra o lado inimigo (alvos por classe; aplica já as baixas).
// Retorna QUANTAS naves deste tipo foram EFETIVAMENTE necessárias (seus tiros de fato
// surtiram efeito). O excedente (count − usadas) são naves que "sobraram sem atirar":
// ex.: 100 Osíris precisam só de poucas pra paralisar 2 Perseu — o resto sobra.
// Retorna 0 se não havia arma ou alvo (nenhuma foi usada).
function fireAt(typeName: string, count: number, enemyActive: UnitMap, enemyLost: UnitMap, enemyPem: UnitMap, log?: LogEvent[], side?: "a" | "d", assimOut?: UnitMap, selfActive?: UnitMap, selfLost?: UnitMap, fogoMult = 1, enemyPemHit?: UnitMap, attackerIni?: number): number {
  const A = unitByName(typeName);
  if (!A || A.qarm <= 0 || count <= 0) return 0;
  // Bônus da RAINHA (nave-mãe Insecta): +20% de poder de fogo pras naves Insecta
  // (tipo "Inseto") quando há ao menos 1 Rainha viva no lado. fogoMult já vem 1.2
  // nesse caso; aplicamos só às naves Insecta (o enxame coordenado pela Rainha).
  const pfog = A.pfog * (A.tipo === "Inseto" ? fogoMult : 1);
  // Naves PARALISADAS (enemyPem) são alvos VÁLIDOS pra destruição/assimilação —
  // estão indefesas. (PEM não pode paralisar quem já está paralisado, então o
  // disparador PEM continua mirando só as ativas.) Alvejável = ativas + paralisadas.
  const isPem = A.tipo === "PEM";
  const pool = (t: string) => (enemyActive[t] || 0) + (isPem ? 0 : (enemyPem[t] || 0));
  const candidatos = Object.keys({ ...enemyActive, ...(isPem ? {} : enemyPem) }).filter((t) => {
    if (pool(t) <= 0) return false;
    const T = unitByName(t); return T ? A.alvos.includes(T.classe) : false;
  });
  if (candidatos.length === 0) return 0; // não foi usada: não há alvo pra esta nave
  // ORDEM DE PRIORIDADE: a nave ataca na ORDEM do campo `alvos` (ex.: alvos Ca/Co →
  // mira caça primeiro, depois corveta), esgotando uma CLASSE antes de passar pra
  // próxima. Mas DENTRO da mesma classe o fogo é DISTRIBUÍDO proporcionalmente entre
  // todos os alvos daquela classe (bug Lythorf: antes esgotava o maior pool primeiro —
  // ex.: Abelha 1.582 absorvia tudo e a Formiga 711 ficava intacta). Agora Formiga,
  // Abelha e Vespa (todas Ca) levam dano juntas, proporcional ao tamanho de cada uma.
  const prioOf = (t: string) => { const c = unitByName(t)?.classe; const i = c ? A.alvos.indexOf(c) : -1; return i < 0 ? 999 : i; };
  // PEM só paralisa quem AINDA VAI ATIRAR neste tick (pedido JJIM): paralisar uma nave
  // que já disparou é desperdício — o tiro dela já saiu. Dentro da rodada a ordem é por
  // INICIATIVA (menor primeiro; empate = defesa antes do ataque). Então, do ponto de
  // vista deste PEM (lado `side`, iniciativa `attackerIni`), uma nave inimiga do tipo t
  // (iniciativa Tini) JÁ atirou se vem antes dele nessa ordem. Priorizamos as que ainda
  // não atiraram; as que já atiraram só levam PEM se SOBRAR tiro (viram 2º grupo).
  const enemyIsDefense = side === "a"; // o PEM do atacante mira a defesa, e vice-versa
  const jaAtirou = (t: string): boolean => {
    if (!isPem || attackerIni == null) return false;
    const Tini = unitByName(t)?.ini ?? 999;
    if (Tini < attackerIni) return true;
    if (Tini > attackerIni) return false;
    return enemyIsDefense; // empate: a defesa atira antes do ataque
  };
  const fireOrderOf = (t: string) => (jaAtirou(t) ? 1 : 0); // 0 = ainda vai atirar (prioridade)
  // Ordena: 1º quem ainda vai atirar, 2º prioridade de classe, 3º maior pool.
  const targets = candidatos.sort((a, b) => fireOrderOf(a) - fireOrderOf(b) || prioOf(a) - prioOf(b) || pool(b) - pool(a));
  // Agrupa os alvos preservando a ordem já ordenada. Para o PEM, a chave de grupo
  // inclui "ainda vai atirar vs já atirou", pra esgotar o 1º grupo antes de gastar PEM
  // no 2º. Pras demais naves, só a prioridade de classe (comportamento inalterado).
  const groupKeyOf = (t: string) => (isPem ? `${fireOrderOf(t)}:${prioOf(t)}` : `${prioOf(t)}`);
  const classGroups: string[][] = [];
  { let curKey = ""; let first = true; for (const t of targets) { const k = groupKeyOf(t); if (first || k !== curKey) { classGroups.push([]); curKey = k; first = false; } classGroups[classGroups.length - 1].push(t); } }
  // "useful" = tiros que o inimigo ABSORVEU (até esgotar os alvos). Uma nave só "sobra
  // sem atirar" quando os tiros da frota EXCEDEM o que era preciso pra lidar com todos
  // os alvos. Mede a CAPACIDADE do alvo, não quantos tiros mataram no RNG — senão uma
  // frota inteira necessária (ex.: 80 Njord pra fechar a defesa) apareceria "sem uso".
  let usefulShots = 0;
  // Tiros são gastos POR ORDEM de prioridade: cada alvo recebe o que precisa pra ser
  // limpo (ou o que sobrar do orçamento), e o resto passa pro próximo alvo da lista.
  let shotsLeft = count * A.qarm;
  // Orçamento de assimilação = VALOR total da esquadra assimiladora (custo × qtd).
  // Cada nave inimiga assimilada gasta o custo dela desse orçamento; o Mech perde
  // assimiladoras de valor equivalente. Assim a troca é justa (valor por valor).
  const aCost = (A.m + A.c + A.p) || 1;
  let valueBudget = A.tipo === "Assimiladora" ? count * aCost : 0;
  // "Tiros pra limpar TODO o pool" de um alvo (capacidade de absorção dele).
  const needToClearOf = (t: string): number => {
    const T = unitByName(t)!;
    if (A.tipo === "PEM") {
      const hitAll = Math.max(0, (100 - T.rp) / 100);
      return hitAll > 0 ? (enemyActive[t] || 0) / hitAll : Infinity;
    }
    const cmaAll = Math.max(0, Math.min(100, 25 + A.varm - T.agi)) / 100;
    return (cmaAll > 0 && pfog > 0) ? (pool(t) * T.fusel) / (cmaAll * pfog) : Infinity;
  };
  // Percorre os alvos CLASSE POR CLASSE (na ordem de prioridade). Em cada classe,
  // reparte os tiros disponíveis entre TODOS os alvos daquela classe, proporcional
  // ao quanto cada um precisa pra ser limpo — assim nenhum alvo da mesma classe fica
  // intacto enquanto outro maior absorve tudo. Sobra passa pra próxima classe.
  const orderedTargets: { t: string; shotsT: number }[] = [];
  for (const group of classGroups) {
    if (shotsLeft <= 0) break;
    const needs = group.map((t) => ({ t, need: needToClearOf(t) }));
    const totalNeed = needs.reduce((s, x) => s + (isFinite(x.need) ? x.need : 0), 0);
    if (totalNeed <= 0) { // nenhum alvo absorve (ex.: 0% de acerto): pula a classe
      for (const x of needs) orderedTargets.push({ t: x.t, shotsT: 0 });
      continue;
    }
    // Tiros que esta classe inteira consegue absorver, limitado ao que resta.
    const groupShots = Math.min(shotsLeft, totalNeed);
    shotsLeft -= groupShots;
    // Fatia proporcional de cada alvo (cada um recebe no máximo o que precisa).
    for (const x of needs) {
      const frac = isFinite(x.need) && totalNeed > 0 ? x.need / totalNeed : 0;
      orderedTargets.push({ t: x.t, shotsT: Math.min(x.need, groupShots * frac) });
    }
  }
  for (const { t, shotsT } of orderedTargets) {
    if (shotsT <= 0) continue;
    const T = unitByName(t)!;
    if (A.tipo === "PEM") {
      const hit = Math.max(0, (100 - T.rp) / 100); // RP = chance de resistir
      const par = Math.min(enemyActive[t], Math.floor(shotsT * hit));
      enemyActive[t] -= par; enemyPem[t] = (enemyPem[t] || 0) + par;
      // PEM total do tick (não decrementa quando a nave morre depois) — p/ relatório.
      if (enemyPemHit && par > 0) enemyPemHit[t] = (enemyPemHit[t] || 0) + par;
      // Tiros que o alvo absorve = tiros pra paralisar TODAS as ativas (capacidade),
      // limitado aos tiros alocados a este alvo. Se sobrou alvo, todos os tiros foram úteis.
      if (hit > 0) {
        const needed = enemyActive[t] > 0 ? shotsT /* ainda há alvo: tudo foi usado */ : par / hit;
        usefulShots += Math.min(shotsT, needed);
      }
      if (log && side && par > 0) log.push({ side, ini: A.ini, ship: typeName, count, target: t, shots: Math.round(shotsT), action: "pem", amount: par, chance: Math.round(hit * 100) });
    } else {
      // Chance Média de Acerto (oficial): CMA% = 25 + (Varm atacante - Agi defensor)
      const cma = Math.max(0, Math.min(100, 25 + A.varm - T.agi)) / 100;
      const dmg = shotsT * cma * pfog;
      // +1e-9: a alocação proporcional de tiros corta shotsT exatamente no "need" pra
      // limpar o alvo, mas o produto em ponto flutuante dá 5.9999999 em vez de 6.0 e o
      // floor derrubava 1 pra 0 — bug em que 1.011 Thor não matavam 1 Artemis e ela
      // sobrevivia a 3.141 naves ("sem vencedor"). O epsilon absorve esse erro de float.
      const killed = Math.min(pool(t), Math.floor(dmg / T.fusel + 1e-9));
      // Tiros que o alvo absorve: se ainda sobrou alvo deste tipo, TODOS os tiros
      // alocados foram úteis; se o alvo acabou, só os tiros que bastaram pra abatê-lo.
      if (cma > 0 && pfog > 0) {
        const poolLeft = pool(t) - killed;
        const needed = poolLeft > 0 ? shotsT : (killed * T.fusel) / (cma * pfog);
        usefulShots += Math.min(shotsT, needed);
      }
      // Abate primeiro as ATIVAS (as que ainda lutam/roubam), depois as paralisadas.
      // Assim PEM + destruição somados zeram os roiders ativos (ex.: 202 PEM + 32
      // destruídas em 227 Besouros → 0 ativo pra roubar), em vez de preservar ativos
      // abatendo só as indefesas. (pedido: nave paralisada+destruída não sobra roiders.)
      const killAct = Math.min(enemyActive[t] || 0, killed);
      if (killAct > 0) enemyActive[t] -= killAct;
      const killPem = killed - killAct;
      if (killPem > 0) enemyPem[t] = (enemyPem[t] || 0) - killPem;
      enemyLost[t] = (enemyLost[t] || 0) + killed;
      // Mech: das naves que ABATE, assimila as que couberem no orçamento de VALOR
      // (luta pelo Mech a partir do próximo tick). Gasta assimiladoras de valor
      // equivalente (selfLost) — o resto abatido é só destruído.
      let assimCost = 0;
      if (A.tipo === "Assimiladora" && assimOut && killed > 0 && valueBudget > 0) {
        const tCost = (T.m + T.c + T.p) || 1;
        const g = Math.min(killed, Math.floor(valueBudget / tCost)); // quantas dá pra assimilar
        if (g > 0) {
          assimOut[t] = (assimOut[t] || 0) + g;
          const spent = g * tCost;
          valueBudget -= spent;
          if (selfActive && selfLost) {
            // Custo em naves próprias = FRAÇÃO (ASSIM_COST_FRAC) do valor assimilado,
            // convertida em naves desta assimiladora. Arredonda pra CIMA (mín 1): toda
            // assimilação ainda custa ao menos 1 nave, mas MUITO menos que o 1:1 antigo.
            assimCost = Math.min(selfActive[typeName] ?? 0, Math.max(1, Math.ceil((spent * ASSIM_COST_FRAC) / aCost)));
            selfActive[typeName] = (selfActive[typeName] ?? 0) - assimCost;
            selfLost[typeName] = (selfLost[typeName] ?? 0) + assimCost;
          }
        }
      }
      if (log && side && killed > 0) log.push({ side, ini: A.ini, ship: typeName, count, target: t, shots: Math.round(shotsT), action: A.tipo === "Assimiladora" ? "assim" : "destroy", amount: killed, chance: Math.round(cma * 100), assimCost });
    }
  }
  // Naves efetivamente necessárias = tiros ÚTEIS (absorvidos pelo alvo) ÷ armas por nave.
  // O excedente (count − usadas) são as que "sobraram sem atirar". Se ainda havia alvo pra
  // todos os tiros, usefulShots == shots e usadas == count (nenhuma sobra).
  const usadas = usefulShots > 0 ? Math.min(count, Math.max(1, Math.ceil(usefulShots / A.qarm))) : 0;
  return usadas;
}

// Uma rodada (1 tick): todos atiram em ordem de INICIATIVA (menor primeiro).
// Empate de iniciativa: a DEFESA atira primeiro (vantagem sempre da defesa).
function oneRound(st: BattleState, firedA?: UnitMap, firedD?: UnitMap): { aAssim: UnitMap; dAssim: UnitMap } {
  st.log = []; // registra só a última rodada
  const firers: { side: "a" | "d"; type: string; ini: number }[] = [];
  for (const t of Object.keys(st.aActive)) if (st.aActive[t] > 0) firers.push({ side: "a", type: t, ini: unitByName(t)?.ini ?? 999 });
  for (const t of Object.keys(st.dActive)) if (st.dActive[t] > 0) firers.push({ side: "d", type: t, ini: unitByName(t)?.ini ?? 999 });
  firers.sort((x, y) => (x.ini - y.ini) || (x.side === y.side ? 0 : x.side === "d" ? -1 : 1));
  const aAssim: UnitMap = {}, dAssim: UnitMap = {}; // naves assimiladas nesta rodada
  // Bônus da RAINHA: +30% de fogo às naves Insecta se há ao menos 1 Rainha viva no lado
  // (fixo — 1 ou 50 Rainhas dá o mesmo buff). Recalculado a cada rodada (Rainha pode morrer).
  const QUEEN_FOGO = 1.3;
  const temRainha = (active: UnitMap) => (active["Rainha"] ?? 0) > 0;
  const aFogo = temRainha(st.aActive) ? QUEEN_FOGO : 1;
  const dFogo = temRainha(st.dActive) ? QUEEN_FOGO : 1;
  for (const f of firers) {
    const me = f.side === "a" ? st.aActive : st.dActive;
    if ((me[f.type] || 0) <= 0) continue; // pode ter sido destruída/paralisada antes de atirar
    const usadas = f.side === "a"
      ? fireAt(f.type, me[f.type], st.dActive, st.dLost, st.dPem, st.log, "a", aAssim, st.aActive, st.aLost, aFogo, (st.dPemHit ??= {}), f.ini)
      : fireAt(f.type, me[f.type], st.aActive, st.aLost, st.aPem, st.log, "d", dAssim, st.dActive, st.dLost, dFogo, (st.aPemHit ??= {}), f.ini);
    // Acumula quantas naves deste tipo FORAM USADAS (tiros surtiram efeito) neste tick.
    // O excedente (vivas − usadas) = "sobraram sem atirar".
    if (usadas > 0) { const acc = f.side === "a" ? firedA : firedD; if (acc) acc[f.type] = (acc[f.type] || 0) + usadas; }
  }
  // Assimiladas entram nos ativos do assimilador AO FIM da rodada -> combatem
  // só a partir do próximo tick (se assimilar mais no tick seguinte, somam de novo).
  for (const t of Object.keys(aAssim)) if (aAssim[t] > 0) st.aActive[t] = (st.aActive[t] || 0) + aAssim[t];
  for (const t of Object.keys(dAssim)) if (dAssim[t] > 0) st.dActive[t] = (st.dActive[t] || 0) + dAssim[t];
  return { aAssim, dAssim };
}

function survivors(active: UnitMap, pem: UnitMap): UnitMap {
  return addUnits(active, pem);
}
function raidCapacity(active: UnitMap): number {
  let cap = 0;
  for (const n of Object.keys(active)) cap += active[n] * roiderCargo(n);
  return cap;
}

// ===== Simulador (Calculadora de Combate) =====
// Roda o MESMO motor do combate real (oneRound) por até `ticks` rodadas, SEM
// tocar no banco. Cada tick parte dos sobreviventes do anterior (PEM dura 1 tick;
// assimiladas entram no fim da rodada). Usado pela ferramenta pra prever o resultado.
export interface SimRow { name: string; before: number; lost: number; pem: number; assim: number; survivors: number }
export interface SimTick {
  tick: number;
  attacker: SimRow[]; defender: SimRow[];
  aBefore: number; dBefore: number; aAfter: number; dAfter: number;
  // Pontuação (pontos) de cada lado ANTES e DEPOIS deste tick, e quanto perdeu.
  aScoreBefore: number; dScoreBefore: number; aScoreAfter: number; dScoreAfter: number;
  aScoreLost: number; dScoreLost: number;
  // Naves PARALISADAS pelo PEM neste tick (sobraram, não foram destruídas).
  aPemShips: number; dPemShips: number;
  raidCapacity: number; // roids que os roiders atacantes vivos carregariam neste tick
  ratePct: number;      // cap de roids deste tick (5–15%), pela razão de combate
}
export interface SimResult {
  ticks: SimTick[];
  winner: "atacante" | "defesa" | "ambos_destruidos" | "indefinido";
  finalAttacker: UnitMap; finalDefender: UnitMap;
  // Resumo do combate inteiro (início → fim): pontos de cada lado e total perdido.
  aScoreStart: number; dScoreStart: number; aScoreEnd: number; dScoreEnd: number;
  aScoreLostTotal: number; dScoreLostTotal: number;
  // Naves que SOBRARAM SEM ATIRAR (sobreviventes que, no fim, não acharam alvo —
  // ex.: excedente Daharan depois de paralisar tudo). Por tipo + total.
  aUnused: { name: string; count: number }[]; dUnused: { name: string; count: number }[];
  aUnusedTotal: number; dUnusedTotal: number;
}
// `defExtraScore` = pontuação EXTRA do defensor que não está nas naves da simulação
// (roids+estoque+pesquisa do planeta alvo). Quando o combate real chama isto, passa
// esse valor pro divisor do roidcap bater com o resolveSiege (defesa = pontuação total
// do planeta + aliados). A calculadora pura de naves não passa (fica só naves).
export function simulateCombat(attacker0: UnitMap, defender0: UnitMap, ticks = BATTLE_TICKS, defExtraScore = 0): SimResult {
  let aCur: UnitMap = { ...attacker0 };
  let dCur: UnitMap = { ...defender0 };
  const N = Math.max(1, Math.min(BATTLE_TICKS, Math.floor(ticks)));
  const out: SimTick[] = [];
  // Naves que CHEGARAM a disparar no ÚLTIMO tick processado (pra calcular "sobraram
  // sem atirar" = sobreviventes que não acharam alvo no fim do combate).
  let lastFiredA: UnitMap = {}, lastFiredD: UnitMap = {};
  for (let t = 1; t <= N; t++) {
    if (totalUnits(aCur) <= 0 || totalUnits(dCur) <= 0) break;
    // Cap de roids: ataque = combate das naves enviadas (roider não conta); defesa =
    // combate das naves defensoras + pontuação extra do planeta (roids/estoque/pesquisa).
    const rate = roidCapRate(combatScore(aCur), combatScore(dCur) + defExtraScore);
    const st: BattleState = { atkInit: { ...aCur }, defInit: { ...dCur }, aActive: { ...aCur }, dActive: { ...dCur }, aLost: {}, dLost: {}, aPem: {}, dPem: {}, rate };
    const firedA: UnitMap = {}, firedD: UnitMap = {};
    const { aAssim, dAssim } = oneRound(st, firedA, firedD); // aAssim = atacantes assimilados pela DEFESA; dAssim = defensores assimilados pelo ATACANTE
    lastFiredA = firedA; lastFiredD = firedD;
    const aSurv = survivors(st.aActive, st.aPem);
    const dSurv = survivors(st.dActive, st.dPem);
    const keys = (init: UnitMap, assim: UnitMap, surv: UnitMap) =>
      Array.from(new Set([...Object.keys(init), ...Object.keys(assim), ...Object.keys(surv)]));
    const rowsOf = (init: UnitMap, lost: UnitMap, pem: UnitMap, assim: UnitMap, surv: UnitMap): SimRow[] =>
      keys(init, assim, surv).map((n) => ({ name: n, before: init[n] || 0, lost: lost[n] || 0, pem: pem[n] || 0, assim: assim[n] || 0, survivors: surv[n] || 0 }))
        .filter((r) => r.before > 0 || r.lost > 0 || r.pem > 0 || r.assim > 0 || r.survivors > 0);
    const aScoreBefore = fleetScore(st.atkInit), dScoreBefore = fleetScore(st.defInit);
    const aScoreAfter = fleetScore(aSurv), dScoreAfter = fleetScore(dSurv);
    out.push({
      tick: t,
      // Coluna PEM = PEM TOTAL do tick (inclui as paralisadas que morreram depois);
      // survivors já veio certo de survivors() usando a PEM viva.
      attacker: rowsOf(st.atkInit, st.aLost, st.aPemHit ?? st.aPem, dAssim, aSurv),
      defender: rowsOf(st.defInit, st.dLost, st.dPemHit ?? st.dPem, aAssim, dSurv),
      aBefore: totalUnits(st.atkInit), dBefore: totalUnits(st.defInit),
      aAfter: totalUnits(aSurv), dAfter: totalUnits(dSurv),
      aScoreBefore, dScoreBefore, aScoreAfter, dScoreAfter,
      // Pontos perdidos = o que foi destruído (paralisadas voltam como survivors, não contam).
      aScoreLost: Math.max(0, aScoreBefore - aScoreAfter),
      dScoreLost: Math.max(0, dScoreBefore - dScoreAfter),
      aPemShips: totalUnits(st.aPem), dPemShips: totalUnits(st.dPem),
      raidCapacity: raidCapacity(st.aActive),
      ratePct: Math.round(rate * 100),
    });
    aCur = aSurv; dCur = dSurv;
  }
  const aLeft = totalUnits(aCur), dLeft = totalUnits(dCur);
  const winner: SimResult["winner"] =
    aLeft <= 0 && dLeft <= 0 ? "ambos_destruidos" :
    dLeft <= 0 ? "atacante" :
    aLeft <= 0 ? "defesa" : "indefinido";
  const aScoreStart = fleetScore(attacker0), dScoreStart = fleetScore(defender0);
  const aScoreEnd = fleetScore(aCur), dScoreEnd = fleetScore(dCur);
  // "Sobraram sem atirar" = naves vivas no fim que não chegaram a disparar no último
  // tick (não havia alvo pra elas). Ex.: excedente Daharan após paralisar tudo, ou
  // naves de uma classe sem alvo correspondente no inimigo.
  const unusedOf = (surv: UnitMap, fired: UnitMap) =>
    Object.keys(surv).map((n) => ({ name: n, count: Math.max(0, (surv[n] || 0) - (fired[n] || 0)) }))
      .filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
  const aUnused = unusedOf(aCur, lastFiredA), dUnused = unusedOf(dCur, lastFiredD);
  return {
    ticks: out, winner, finalAttacker: aCur, finalDefender: dCur,
    aScoreStart, dScoreStart, aScoreEnd, dScoreEnd,
    aScoreLostTotal: Math.max(0, aScoreStart - aScoreEnd),
    dScoreLostTotal: Math.max(0, dScoreStart - dScoreEnd),
    aUnused, dUnused,
    aUnusedTotal: aUnused.reduce((s, r) => s + r.count, 0),
    dUnusedTotal: dUnused.reduce((s, r) => s + r.count, 0),
  };
}

// Marca uma frota como ENGAJADA no alvo. A batalha em si é resolvida POR PLANETA
// em resolveSiege (todas as frotas atacantes + a defesa, 1 rodada por tick).
export async function startEngagement(fleetId: string, _defenderPlanetId: string, arriveTick: number) {
  await prisma.fleet.update({
    where: { id: fleetId },
    data: { status: "engaged", battleStartTick: arriveTick, battleTicksDone: 0, battleState: null },
  });
}

// Avisa quem mandou DEFESA (guarnição) num planeta que o ataque terminou/recuou —
// assim o aliado sabe que pode recuar a frota de defesa. Notifica o dono de cada
// guarnição no planeta (menos o próprio dono do planeta defendido). `exceptPlanetId`
// evita duplicar aviso pra um dono já notificado por outra via.
async function notifyDefendersAttackEnded(
  target: { galaxy: number; system: number; slot: number }, tick: number, motivo: string, defendedPlanetId?: string,
  includeSameTick = false,
) {
  // Defensores do alvo = frotas de DEFESA (transport) nesse planeta, tanto as que
  // já guarnecem (garrison) quanto as que estão A CAMINHO (outbound) — os dois
  // precisam saber que o ataque acabou pra decidir recuar.
  // Por padrão EXCLUI as que acabaram de PARTIR neste mesmo tick (departTick === tick):
  // avisar "já pode recuar" no envio agendado que parte e já recebe o aviso é confuso.
  // Mas quando o gatilho é um RECUO do atacante (includeSameTick=true), cobrimos também
  // quem partiu agora — é um defensor do alvo e o aviso é verdadeiro (pedido do usuário).
  const defs = await prisma.fleet.findMany({
    where: {
      mission: "transport",
      targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot,
      OR: [
        { status: "garrison" },
        { status: "outbound", departTick: includeSameTick ? { lte: tick } : { lt: tick } },
      ],
    },
    select: { ownerPlanetId: true },
  });
  const owners = [...new Set(defs.map((f) => f.ownerPlanetId))].filter((id) => id !== defendedPlanetId);
  if (owners.length === 0) return;
  const tp = await prisma.planet.findUnique({ where: { galaxy_system_slot: { galaxy: target.galaxy, system: target.system, slot: target.slot } }, select: { name: true } });
  const coord = `${tp?.name ? `${tp.name} ` : ""}(${target.galaxy}:${target.system}:${target.slot})`;
  for (const ownerId of owners) {
    await addNews(ownerId, tick, `🏳️ ${motivo} em ${coord} — sua defesa já pode recuar pra base.`).catch(() => {});
  }
}

// Resolve UMA rodada de combate de um PLANETA num tick: junta TODAS as frotas
// atacantes engajadas + a defesa (base + frotas idle do dono + guarnições),
// roda 1 rodada e redistribui perdas/espólio. Gera 1 relatório por planeta atacante.
export async function resolveSiege(target: { galaxy: number; system: number; slot: number }, tick: number) {
  const engaged = await prisma.fleet.findMany({ where: { status: "engaged", targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot } });
  if (engaged.length === 0) return;
  const def = await prisma.planet.findUnique({ where: { galaxy_system_slot: target }, include: { user: { select: { race: true, username: true } } } });
  if (!def) { for (const f of engaged) await finalize(f.id, tick); return; }

  // PROTEÇÃO na CHEGADA (regra do dono): a proteção NÃO é retroativa. Quem mandou a
  // frota ANTES de o alvo se proteger ATACA normalmente — só recuam as frotas que
  // partiram DEPOIS do início da proteção (não dá pra usar escudo como anti-ataque de
  // última hora). O início da proteção ATIVA é o começo do novato (createdTick) e/ou
  // do escudo manual (shieldUntilTick − 72); pega o MENOR entre as que ainda cobrem o
  // tick atual. Frota que partiu nesse tick ou depois = barrada.
  if (isProtected(def, tick)) {
    const novatoActive = tick < def.createdTick + NEWBIE_PROTECTION_TICKS;
    const shieldActive = tick < (def.shieldUntilTick ?? 0);
    const starts: number[] = [];
    if (novatoActive) starts.push(def.createdTick);
    if (shieldActive) starts.push((def.shieldUntilTick ?? 0) - NEWBIE_PROTECTION_TICKS);
    const protStart = starts.length ? Math.min(...starts) : tick;
    const barradas = engaged.filter((f) => f.departTick >= protStart);
    const passam = engaged.filter((f) => f.departTick < protStart);
    // Recua só as que partiram DEPOIS da proteção.
    for (const f of barradas) {
      await addNews(f.ownerPlanetId, tick, `🛡️ Seu ataque a ${def.name} (${target.galaxy}:${target.system}:${target.slot}) foi barrado: o alvo se protegeu antes da sua frota partir. A frota está voltando.`).catch(() => {});
      await finalize(f.id, tick, true); // recuo, sem combate e sem notícia de "terminou o combate"
    }
    if (barradas.length > 0) {
      await addNews(def.id, tick, `🛡️ Um ataque enviado DEPOIS da sua proteção foi barrado e a frota inimiga recuou.`).catch(() => {});
    }
    // Se TODAS foram barradas, acabou. Se alguma partiu antes, o combate segue só com
    // essas (segue o fluxo normal abaixo, mas apenas com `passam`).
    if (passam.length === 0) return;
    // Continua o cerco só com as frotas que partiram antes da proteção.
    engaged.length = 0;
    engaged.push(...passam);
  }

  // Atacantes vivos (frotas vazias finalizam direto).
  const atkContribs: { id: string; units: UnitMap }[] = [];
  for (const f of engaged) { const u = parseUnits(f.units); if (totalUnits(u) > 0) atkContribs.push({ id: f.id, units: u }); }
  if (atkContribs.length === 0) { for (const f of engaged) await finalize(f.id, tick); return; }

  // Defesa: base + frotas idle do dono + guarnições estacionadas no planeta.
  const defContribs: { id: string; units: UnitMap }[] = [{ id: "base", units: parseUnits(def.units) }];
  const idle = await prisma.fleet.findMany({ where: { ownerPlanetId: def.id, status: "idle" } });
  for (const f of idle) { const u = parseUnits(f.units); if (totalUnits(u) > 0) defContribs.push({ id: f.id, units: u }); }
  const garrAll = await prisma.fleet.findMany({ where: { status: "garrison", targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot } });
  // Anti multi-conta na RESOLUÇÃO do combate (não só no envio): uma guarnição cujo DONO
  // é do mesmo IP do planeta defendido OU de algum atacante NÃO participa — fecha o furo
  // de defender um clone com a frota já a caminho quando as contas ficam ligadas depois.
  // A frota não some: fica parada e pode recuar. Base/idle do próprio dono nunca entram
  // nessa checagem (o dono sempre pode se defender). Só vale no round principal — no RUR
  // a trava já está desligada (isLinked retorna false).
  const garr: typeof garrAll = [];
  if (garrAll.length > 0) {
    const defOwnerUser = (await prisma.planet.findUnique({ where: { id: def.id }, select: { userId: true } }))?.userId ?? "";
    const atkOwnerPlanets = await prisma.planet.findMany({ where: { id: { in: [...new Set(engaged.map((f) => f.ownerPlanetId))] } }, select: { userId: true } });
    const atkUsers = [...new Set(atkOwnerPlanets.map((p) => p.userId))];
    // Dono (userId) de cada guarnição.
    const garrPlanetIds = [...new Set(garrAll.map((f) => f.ownerPlanetId))];
    const garrPlanets = await prisma.planet.findMany({ where: { id: { in: garrPlanetIds } }, select: { id: true, userId: true } });
    const userOfPlanet = new Map(garrPlanets.map((p) => [p.id, p.userId]));
    // Cache de decisão por userId pra não repetir isLinked.
    const blockedUser = new Map<string, boolean>();
    for (const f of garrAll) {
      const gu = userOfPlanet.get(f.ownerPlanetId) ?? "";
      let blocked = blockedUser.get(gu);
      if (blocked === undefined) {
        blocked = false;
        if (gu && gu !== defOwnerUser) {
          if (await isLinked(gu, defOwnerUser)) blocked = true;
          else { for (const au of atkUsers) { if (gu !== au && await isLinked(gu, au)) { blocked = true; break; } } }
        }
        blockedUser.set(gu, blocked);
      }
      if (blocked) {
        await addNews(f.ownerPlanetId, tick, `🚫 Sua defesa em ${def.name} (${target.galaxy}:${target.system}:${target.slot}) não entrou no combate: proteção anti multi-conta (mesmo IP do alvo/atacante). Recue a frota.`).catch(() => {});
        continue;
      }
      garr.push(f);
    }
  }
  for (const f of garr) { const u = parseUnits(f.units); if (totalUnits(u) > 0) defContribs.push({ id: f.id, units: u }); }

  // Participantes (nome + total de naves) — pra saber QUEM atacou e QUEM defendeu,
  // sem poluir a tabela de naves (escala mesmo com muita gente).
  const atkTotals = new Map<string, number>();
  for (const f of engaged) atkTotals.set(f.ownerPlanetId, (atkTotals.get(f.ownerPlanetId) ?? 0) + totalUnits(parseUnits(f.units)));
  const defTotals = new Map<string, number>();
  let defOwn = totalUnits(parseUnits(def.units));
  for (const f of idle) defOwn += totalUnits(parseUnits(f.units));
  if (defOwn > 0) defTotals.set(def.id, defOwn);
  for (const f of garr) defTotals.set(f.ownerPlanetId, (defTotals.get(f.ownerPlanetId) ?? 0) + totalUnits(parseUnits(f.units)));
  const partIds = [...new Set([...atkTotals.keys(), ...defTotals.keys()])];
  const partPlanets = await prisma.planet.findMany({ where: { id: { in: partIds } }, select: { id: true, name: true, galaxy: true, system: true, slot: true } });
  const partName = new Map(partPlanets.map((p) => [p.id, p.name]));
  const partCoord = new Map(partPlanets.map((p) => [p.id, `${p.galaxy}:${p.system}:${p.slot}`]));
  // Inclui a coord de cada participante pro relatório ter link direto (ver quem
  // atacou/defendeu sem ir no ranking procurar).
  const attackers = [...atkTotals].map(([id, ships]) => ({ name: partName.get(id) ?? "?", coords: partCoord.get(id) ?? "", ships })).sort((a, b) => b.ships - a.ships);
  const defenders = [...defTotals].map(([id, ships]) => ({ name: partName.get(id) ?? "?", coords: partCoord.get(id) ?? "", ships, you: id === def.id })).sort((a, b) => b.ships - a.ships);

  const aActive: UnitMap = {}; for (const c of atkContribs) for (const n of Object.keys(c.units)) aActive[n] = (aActive[n] || 0) + c.units[n];
  const dActive: UnitMap = {}; for (const c of defContribs) for (const n of Object.keys(c.units)) dActive[n] = (dActive[n] || 0) + c.units[n];

  // Cap de roids: ATAQUE = pontuação de combate das naves ENVIADAS (roider não conta);
  // DEFESA = PONTUAÇÃO TOTAL do planeta alvo — e isso inclui TODAS as naves dele, mesmo
  // as que saíram (frotas fora atacando/defendendo). Antes o score usava só a base
  // (def.units), então quem esvaziava a base virava "alvo fraco" e o atacante caía em
  // overkill, saqueando menos (bug: dava pra blindar o roid tirando a frota). Agora
  // somamos as naves de TODAS as frotas do alvo ao score dele. (+ frotas ALIADAS que
  // vieram defender — garrison.)
  const tgtFleets = await prisma.fleet.findMany({ where: { ownerPlanetId: def.id }, select: { units: true } });
  const defAllShips: UnitMap = parseUnits(def.units);
  for (const f of tgtFleets) { const fu = parseUnits(f.units); for (const n of Object.keys(fu)) defAllShips[n] = (defAllShips[n] || 0) + fu[n]; }
  const alliedDefScore = garr.reduce((s, f) => s + combatScore(parseUnits(f.units)), 0);
  const defTotalScore = planetScore(def, defAllShips) + alliedDefScore;
  const rate = roidCapRate(combatScore(aActive), defTotalScore);
  const st: BattleState = { atkInit: { ...aActive }, defInit: { ...dActive }, aActive: { ...aActive }, dActive: { ...dActive }, aLost: {}, dLost: {}, aPem: {}, dPem: {}, rate };
  // dAssim = atacantes assimilados pela defesa; aAssim = defensores assimilados pelo atacante.
  const firedA: UnitMap = {}, firedD: UnitMap = {};
  const { aAssim, dAssim } = oneRound(st, firedA, firedD);
  // "Sem uso" = naves vivas que não acharam alvo pra disparar neste tick (ex.: excedente
  // de roiders, ou naves sem alvo correspondente). Por lado.
  const unusedSide = (active: UnitMap, pem: UnitMap, fired: UnitMap) => {
    const surv = survivors(active, pem);
    return Object.keys(surv).map((n) => ({ name: n, count: Math.max(0, (surv[n] || 0) - (fired[n] || 0)) }))
      .filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
  };
  const aUnused = unusedSide(st.aActive, st.aPem, firedA);
  const dUnused = unusedSide(st.dActive, st.dPem, firedD);

  // Roids: roiders atacantes ativos × cap% × roids do alvo (por tick).
  const roids = { metalium: def.roidMetalium, carbonum: def.roidCarbonum, plutonium: def.roidPlutonium };
  const targetRoidsTotal = def.roidMetalium + def.roidCarbonum + def.roidPlutonium; // roids do alvo ANTES do saque
  const capacity = raidCapacity(st.aActive);
  // Cota do tick = MENOR entre a capacidade das naves e `rate`×(total de roids do alvo).
  // O limite é calculado no TOTAL (não por recurso) pra bater com o que a UI mostra;
  // depois a cota é repartida entre os recursos proporcional ao que o alvo tem, sem
  // perder roids pro arredondamento (o floor por-recurso antigo comia quase tudo).
  const tickCap = Math.floor(targetRoidsTotal * st.rate);
  const room = Math.min(capacity, tickCap);
  const roundCap = { metalium: 0, carbonum: 0, plutonium: 0 };
  // Reparte a cota PROPORCIONALMENTE ao que o alvo tem de cada recurso (não concentra
  // num só). Ex: alvo 50M/30C/20P e cota 10 → ~5M/3C/2P. O resto do arredondamento
  // vai pros maiores fracionários; nunca tira mais do que o alvo tem de cada recurso.
  const keys = ["metalium", "carbonum", "plutonium"] as const;
  if (room > 0 && targetRoidsTotal > 0) {
    const parts = keys.map((r) => {
      const exact = room * (roids[r] / targetRoidsTotal);
      return { r, floor: Math.min(roids[r], Math.floor(exact)), frac: exact - Math.floor(exact) };
    });
    let assigned = 0;
    for (const p of parts) { roundCap[p.r] = p.floor; assigned += p.floor; }
    let left = room - assigned;
    // Distribui a sobra pros recursos com maior fração, respeitando o que o alvo ainda tem.
    parts.sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < parts.length && left > 0; i++) {
      const p = parts[i];
      if (roundCap[p.r] < roids[p.r]) { roundCap[p.r]++; left--; }
    }
    for (const r of keys) roids[r] -= roundCap[r];
  }

  // Parcela de assimilação por contribuinte, pela assimiladora QUE CAPTUROU (usa o log).
  // Vale tanto pra DISTRIBUIÇÃO REAL das naves quanto pro relatório — a mesma regra, sem
  // o aliado abocanhar naves capturadas por assimiladora que ele não trouxe (bug Felipe).
  const aAssimShare = assimiShareByContributor(atkContribs, aAssim, st.log, "a");
  const dAssimShare = assimiShareByContributor(defContribs, dAssim, st.log, "d");
  // Sobreviventes -> distribui de volta a cada frota/contribuinte.
  // aAssim = o que o ATACANTE assimilou (entrou em st.aActive) -> vai pra frota atacante com assimiladora.
  // dAssim = o que a DEFESA assimilou (entrou em st.dActive) -> vai pra frota defensora com assimiladora.
  const aDist = distributeUnits(survivors(st.aActive, st.aPem), atkContribs, aAssim, aAssimShare);
  const dDist = distributeUnits(survivors(st.dActive, st.dPem), defContribs, dAssim, dAssimShare);
  const assimRows = (m: UnitMap) => Object.entries(m).filter(([, q]) => q > 0).map(([name, count]) => ({ name, count }));

  // "Suas naves" do relatório = SÓ as naves do leitor (não o lado defensor inteiro com
  // aliados). Monta as rows a partir dos contribuintes daquele dono: before = iniciais
  // somadas, survivors = sobreviventes (dDist) somados, lost/pem derivam. Bug corrigido:
  // a coluna "Suas naves" mostrava o lado DEFENDENDO completo (base + aliados).
  const yourSideRows = (contribIds: string[]) => {
    const ids = new Set(contribIds);
    const before: UnitMap = {}, surv: UnitMap = {};
    for (const c of defContribs) if (ids.has(c.id)) for (const n of Object.keys(c.units)) before[n] = (before[n] || 0) + c.units[n];
    for (const id of contribIds) { const s = dDist[id] ?? {}; for (const n of Object.keys(s)) surv[n] = (surv[n] || 0) + s[n]; }
    return initKeys.map((n) => {
      const b = before[n] || 0, sv = surv[n] || 0;
      return { name: n, before: b, lost: Math.max(0, b - sv), pem: 0, assim: 0, survivors: sv };
    }).filter((r) => r.before > 0 || r.lost > 0);
  };
  // IDs dos contribuintes que pertencem ao DONO DA BASE (base + frotas idle dele; as
  // guarnições são de aliados e viram relatório próprio).
  const baseOwnerIds = ["base", ...idle.filter((f) => totalUnits(parseUnits(f.units)) > 0).map((f) => f.id)];
  // "Suas naves" do lado ATACANTE pra um dono: só as frotas DELE (atkContribs são frotas,
  // cada uma de um dono). before = iniciais do tick (atkInit por frota), surv = aDist.
  const atkInitById = new Map(atkContribs.map((c) => [c.id, c.units]));
  const yourSideAtk = (ownerPlanetId: string) => {
    const myFleetIds = engaged.filter((f) => f.ownerPlanetId === ownerPlanetId).map((f) => f.id);
    const before: UnitMap = {}, surv: UnitMap = {};
    for (const id of myFleetIds) {
      const b = atkInitById.get(id) ?? {}; for (const n of Object.keys(b)) before[n] = (before[n] || 0) + b[n];
      const s = aDist[id] ?? {}; for (const n of Object.keys(s)) surv[n] = (surv[n] || 0) + s[n];
    }
    return initKeys.map((n) => {
      const b = before[n] || 0, sv = surv[n] || 0;
      return { name: n, before: b, lost: Math.max(0, b - sv), pem: 0, assim: 0, survivors: sv };
    }).filter((r) => r.before > 0 || r.lost > 0);
  };

  // Persiste a defesa (base + frotas defensoras) e os roids restantes.
  await prisma.planet.update({ where: { id: def.id }, data: { units: stringifyUnits(dDist["base"] ?? {}), roidMetalium: roids.metalium, roidCarbonum: roids.carbonum, roidPlutonium: roids.plutonium } });
  for (const c of defContribs) if (c.id !== "base") await prisma.fleet.update({ where: { id: c.id }, data: { units: stringifyUnits(dDist[c.id] ?? {}) } });

  // Espólio dividido entre frotas atacantes por capacidade de roider de cada uma.
  const caps = atkContribs.map((c) => ({ id: c.id, cap: raidCapacity(aDist[c.id] ?? {}) }));

  // Linhas do relatório (combinado): antes = init do tick, perdas/pem = desta rodada.
  // `pemLive` = PEM que sobrou viva (p/ survivors); `pemHit` = PEM TOTAL aplicada no tick
  // (inclui as que foram destruídas depois) — é o que a coluna PEM mostra. Survivors
  // continua = before − lost − pemLive (a conta certa; as mortas já estão em lost).
  const initKeys = Array.from(new Set([...Object.keys(st.atkInit), ...Object.keys(st.defInit)]));
  const rows = (before: UnitMap, lost: UnitMap, pemLive: UnitMap, pemHit: UnitMap | undefined, assim: UnitMap) =>
    initKeys.map((n) => ({ name: n, before: before[n] || 0, lost: lost[n] || 0, pem: (pemHit ?? pemLive)[n] || 0, assim: assim[n] ?? 0, survivors: Math.max(0, (before[n] || 0) - (lost[n] || 0) - (pemLive[n] || 0)) }))
      .filter((r) => r.before > 0 || r.lost > 0 || r.pem > 0);
  const raidRows = Object.keys(st.aActive).filter((n) => st.aActive[n] > 0 && roiderCargo(n) > 0)
    .map((n) => ({ name: n, active: st.aActive[n], cargo: roiderCargo(n), capacity: st.aActive[n] * roiderCargo(n) }));
  const baseReport = {
    defenderRace: raceTable(raceOf(def.user.race)),
    attacker: rows(st.atkInit, st.aLost, st.aPem, st.aPemHit, dAssim),
    defender: rows(st.defInit, st.dLost, st.dPem, st.dPemHit, aAssim),
    captured: roundCap,
    // capturedByRes = TOTAL que saiu do alvo neste tick (todos os atacantes). A coluna
    // "Perdidos" (do alvo) usa isto; "Sua captura" usa `captured` (a parcela do leitor,
    // injetada por atacante no myReport). roundCap é o total — aqui no baseReport.
    capturedByRes: roundCap,
    // Roids do alvo ANTES do saque, por recurso (pro relatório estilo original:
    // Total | Perdidos | Sua captura). Perdidos do alvo = o que foi capturado (total).
    targetRoidsByRes: { metalium: roids.metalium + roundCap.metalium, carbonum: roids.carbonum + roundCap.carbonum, plutonium: roids.plutonium + roundCap.plutonium },
    raid: { capacity, ratePct: Math.round(st.rate * 100), targetRoids: targetRoidsTotal, rows: raidRows, captured: roundCap.metalium + roundCap.carbonum + roundCap.plutonium },
    attackers, defenders,
    // Assimilação (c-Mech): o que CADA lado capturou do outro, pra deixar claro que
    // essas naves voltam na frota do assimilador. dAssim = a defesa capturou do
    // atacante; aAssim = o atacante capturou da defesa.
    assimByDefense: Object.entries(dAssim).filter(([, q]) => q > 0).map(([name, count]) => ({ name, count })),
    assimByAttacker: Object.entries(aAssim).filter(([, q]) => q > 0).map(([name, count]) => ({ name, count })),
    aUnused, dUnused, // naves que sobraram sem atirar, por lado
    // Pontos perdidos por lado neste combate = pontuação das naves ANTES menos a das
    // sobreviventes (naves destruídas; paralisadas que sobrevivem não perdem pontos).
    aScoreLost: Math.round(fleetScore(st.atkInit) - fleetScore(survivors(st.aActive, st.aPem))),
    dScoreLost: Math.round(fleetScore(st.defInit) - fleetScore(survivors(st.dActive, st.dPem))),
    // "Suas naves" do DONO DA BASE defensora = só a frota dele (base + idle dele), não o
    // lado defensor inteiro com aliados. O atacante que lê usa o próprio lado (atacante).
    yourSide: yourSideRows(baseOwnerIds),
    round: 1, ticks: 1, log: st.log ?? [],
  };

  // Aplica sobreviventes em cada frota atacante; finaliza quem acabou.
  // Os roids saqueados são creditados DIRETO no planeta do atacante NESTE tick
  // (roidar instantâneo): se a frota morrer no caminho de volta, os roids NÃO se
  // perdem — já estão em casa. (capMetalium/etc. fica sempre 0.)
  const atkOwners = new Set<string>();
  const roidGain: Record<string, { m: number; c: number; p: number }> = {};
  // Reparte a cota de cada recurso entre as frotas engajadas SEM perder nada por
  // arredondamento (bug Enders: floor por frota fazia o atacante ganhar menos do
  // que o defensor perdia). Divisão por maior-resto: o total creditado às frotas
  // é EXATAMENTE roundCap[r] (= o que saiu do defensor).
  const engCaps = engaged.map((f) => ({ id: f.id, cap: (caps.find((x) => x.id === f.id)?.cap ?? 0) }));
  const engTotalCap = engCaps.reduce((s, x) => s + x.cap, 0);
  const splitRoid = (total: number): Record<string, number> => {
    const out: Record<string, number> = {}; for (const e of engaged) out[e.id] = 0;
    if (total <= 0 || engaged.length === 0) return out;
    // Sem capacidade de roider (caso raro): divide igual entre as frotas.
    const base = engTotalCap > 0 ? engCaps.map((e) => ({ id: e.id, exact: total * e.cap / engTotalCap }))
                                 : engCaps.map((e) => ({ id: e.id, exact: total / engaged.length }));
    let assigned = 0;
    const parts = base.map((b) => { const fl = Math.floor(b.exact); out[b.id] = fl; assigned += fl; return { id: b.id, frac: b.exact - fl }; });
    let left = total - assigned;
    parts.sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < parts.length && left > 0; i++) { out[parts[i].id]++; left--; }
    return out;
  };
  const gainM = splitRoid(roundCap.metalium), gainC = splitRoid(roundCap.carbonum), gainP = splitRoid(roundCap.plutonium);
  for (const f of engaged) {
    const surv = aDist[f.id] ?? {};
    const done = (f.battleTicksDone ?? 0) + 1;
    const maxT = Math.max(1, Math.min(BATTLE_TICKS, f.engageTicks ?? BATTLE_TICKS));
    await prisma.fleet.update({ where: { id: f.id }, data: { units: stringifyUnits(surv), battleTicksDone: done } });
    // Acumula o espólio desta frota pro planeta dono (credita de uma vez abaixo).
    const g = (roidGain[f.ownerPlanetId] ??= { m: 0, c: 0, p: 0 });
    g.m += gainM[f.id] ?? 0;
    g.c += gainC[f.id] ?? 0;
    g.p += gainP[f.id] ?? 0;
    atkOwners.add(f.ownerPlanetId);
    if (done >= maxT || totalUnits(surv) <= 0) await finalize(f.id, tick);
  }
  // Credita os roids saqueados nos planetas atacantes AGORA (instantâneo).
  for (const [ownerId, g] of Object.entries(roidGain)) {
    if (g.m + g.c + g.p <= 0) continue;
    await prisma.planet.update({ where: { id: ownerId }, data: {
      roidMetalium: { increment: g.m }, roidCarbonum: { increment: g.c }, roidPlutonium: { increment: g.p },
    } });
  }

  // O CERCO ACABOU? Se não sobrou nenhum atacante ainda engajado neste planeta
  // (todos recuaram, terminaram ou foram dizimados), avisa quem mandou DEFESA
  // (guarnições) que o ataque acabou — assim o aliado sabe que pode recuar.
  const aindaEngajados = await prisma.fleet.count({
    where: { status: "engaged", targetGalaxy: target.galaxy, targetSystem: target.system, targetSlot: target.slot },
  });
  if (aindaEngajados === 0) {
    await notifyDefendersAttackEnded(target, tick, "O ataque terminou", def.id);
  }

  // 1 relatório por planeta atacante (cada um vê o combate COMBINADO).
  // IMPORTANTE: a captura de roids é DIVIDIDA entre todos os atacantes (por capacidade
  // de roider). O relatório de cada um mostra a PARCELA DELE (roidGain[ownerId]), não o
  // total do tick (roundCap). Antes todos viam o total como se fosse só seu — parecia
  // que um atacante sozinho tinha levado tudo. "Perdidos" do alvo segue sendo o total
  // (é o que o alvo perdeu); "Sua captura"/"Capturado neste tick" é só a parte dele.
  const atkCoordsList: string[] = [];
  for (const ownerId of atkOwners) {
    const atk = await prisma.planet.findUnique({ where: { id: ownerId }, include: { user: { select: { race: true } } } });
    if (!atk) continue;
    atkCoordsList.push(`${atk.name} (${atk.galaxy}:${atk.system}:${atk.slot})`);
    const mine = roidGain[ownerId] ?? { m: 0, c: 0, p: 0 };
    const myCap = { metalium: mine.m, carbonum: mine.c, plutonium: mine.p };
    const myReport = {
      ...baseReport,
      captured: myCap, // "Sua captura" = parcela DESTE atacante
      // targetRoidsByRes: Total do alvo (antes do saque) = restante + TOTAL perdido
      // (roundCap), não só a minha parte — a coluna "Total"/"Perdidos" é do alvo.
      raid: { ...baseReport.raid, captured: myCap.metalium + myCap.carbonum + myCap.plutonium, capturedTotal: roundCap.metalium + roundCap.carbonum + roundCap.plutonium },
      attackerRace: raceTable(raceOf(atk.user.race)),
      assimByYouDefender: assimRows(dAssimShare["base"] ?? {}),
      // "Suas naves" do ATACANTE = só as frotas DELE (não o lado atacante inteiro, que
      // pode ter várias frotas de aliados atacando junto).
      yourSide: yourSideAtk(ownerId),
    };
    await prisma.battleReport.create({ data: {
      tick, attackerPlanetId: atk.id, defenderPlanetId: def.id,
      attackerName: atk.name, defenderName: def.name,
      attackerCoords: `${atk.galaxy}:${atk.system}:${atk.slot}`, defenderCoords: `${def.galaxy}:${def.system}:${def.slot}`,
      winner: "engaged",
      // Persistido na coluna = parcela DESTE atacante (bate com o que ele recebeu).
      capturedMetalium: myCap.metalium, capturedCarbonum: myCap.carbonum, capturedPlutonium: myCap.plutonium,
      report: JSON.stringify(myReport),
    }});
  }
  // Relatório também pros ALIADOS que mandaram defesa (donos das guarnições): sem
  // isso, quem veio defender não via o combate que participou. defenderPlanetId =
  // o aliado, pra ele achar o relatório e aparecer como "fui defendido/defensor".
  const garrOwners = new Set(garr.map((f) => f.ownerPlanetId));
  garrOwners.delete(def.id); // o dono da base já vê pelo relatório do atacante
  for (const allyId of garrOwners) {
    const ally = await prisma.planet.findUnique({ where: { id: allyId } });
    if (!ally) continue;
    // Soma a parcela de assimilação de TODAS as frotas deste aliado (pode ter mandado +de1).
    const myAssim: UnitMap = {};
    for (const f of garr) if (f.ownerPlanetId === allyId) { const sh = dAssimShare[f.id] ?? {}; for (const n of Object.keys(sh)) myAssim[n] = (myAssim[n] || 0) + sh[n]; }
    await prisma.battleReport.create({ data: {
      tick, attackerPlanetId: def.id, defenderPlanetId: ally.id, // "defenderPlanetId" = o aliado (pra ele achar)
      attackerName: def.name, defenderName: ally.name,
      attackerCoords: `${def.galaxy}:${def.system}:${def.slot}`, defenderCoords: `${ally.galaxy}:${ally.system}:${ally.slot}`,
      winner: "ally-defense",
      // assimByYouDefender = o que ESTE aliado assimilou (a parcela dele, não o total do lado).
      // yourSide = só as frotas DESTE aliado (não o lado defensor inteiro).
      report: JSON.stringify({ ...baseReport, allyDefense: true, defendedCoords: `${def.galaxy}:${def.system}:${def.slot}`, defendedName: def.name, assimByYouDefender: assimRows(myAssim), yourSide: yourSideRows(garr.filter((f) => f.ownerPlanetId === allyId).map((f) => f.id)) }),
    }});
  }
  // Moral do combate (canon): atacar planeta MAIS FORTE (+7/tick); atacar alvo
  // bem mais fraco = bullying (−1/tick); defensor perdendo roids p/ bem mais forte (+3/tick).
  const ratio = combatScore(aActive) / Math.max(1, combatScore(dActive)); // ataque/defesa
  for (const ownerId of atkOwners) {
    if (ratio < 1) await addMorale(ownerId, 7);
    else if (ratio > 2) await addMorale(ownerId, -1);
  }
  if (ratio > 2) await addMorale(def.id, 3);

  const origem = atkCoordsList.length ? ` (de ${atkCoordsList.join(", ")})` : "";
  await addNews(def.id, tick, `🛡️ Combate no seu planeta${origem} — ${atkContribs.length} frota(s) atacante(s); você perdeu ${totalUnits(st.dLost)} nave(s), inimigo perdeu ${totalUnits(st.aLost)}`);
}

// Manda a frota de volta pra casa com o que sobrou (+ espólio já acumulado).
export async function finalize(fleetId: string, tick: number, quiet = false, manualRecall = false) {
  const fleet = await prisma.fleet.findUnique({ where: { id: fleetId } });
  if (!fleet) return;
  const atkP = await prisma.planet.findUnique({ where: { id: fleet.ownerPlanetId } });
  const atkSurv = parseUnits(fleet.units);
  // Nome + coord do ALVO pras notícias (toda coord mostra o nome do planeta).
  const tgtNamed = await prisma.planet.findUnique({
    where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } },
    select: { name: true },
  });
  const tgtLabel = `${tgtNamed?.name ? `${tgtNamed.name} ` : ""}(${fleet.targetGalaxy}:${fleet.targetSystem}:${fleet.targetSlot})`;
  let propLevel = 0;
  try { propLevel = atkP ? travelReductionTicks(JSON.parse(atkP.tech)) : 0; } catch {}
  // "Chegou" = em combate, guarnecendo (garrison), ou já passou do arriveTick.
  // IMPORTANTE: em garrison o arriveTick é estendido pro FIM da defesa, então não
  // dá pra confiar só em `tick >= arriveTick` — a frota em garrison JÁ chegou, e a
  // volta deve ser o tempo de viagem (simétrico à ida), não ticksTraveled.
  const arrived = fleet.status === "engaged" || fleet.status === "garrison" || tick >= fleet.arriveTick;
  // Recuo NO MESMO TICK do lançamento: a frota nem saiu — devolve as naves na HORA
  // (sem tempo de volta). Só vale pra quem ainda não chegou (outbound) e partiu agora.
  const ticksTraveled = tick - fleet.departTick;
  if (!arrived && ticksTraveled <= 0 && totalUnits(atkSurv) > 0) {
    // Vira idle JÁ, mantendo as naves (inline pra evitar import circular de galaxy.ts).
    await prisma.fleet.update({ where: { id: fleetId }, data: { status: "idle", departTick: 0, arriveTick: 0, capMetalium: 0, capCarbonum: 0, capPlutonium: 0 } });
    // Reembolso do combustível: a frota recuou no MESMO tick do envio — nem chegou a
    // viajar, então devolve 100% do plutônio gasto no lançamento. (Pedido do Kxsto:
    // reembolso proporcional no recuo, igual ao cancelamento de treino/construção.)
    if (atkP) {
      let fuel = 0;
      for (const n of Object.keys(atkSurv)) { const u = unitByName(n); if (u) fuel += atkSurv[n] * u.comb; }
      if (fuel > 0) {
        await prisma.planet.update({ where: { id: atkP.id }, data: { plutonium: { increment: fuel } } });
        await addNews(atkP.id, tick, `↩️ Frota recuada no mesmo tick — combustível (${fuel} P) devolvido.`);
      }
    }
    // Avisa o ALVO e seus defensores que o ataque recuou — mas SÓ se a frota era
    // visível no radar (se era 100% invisível, o alvo nunca soube da ameaça, então
    // avisar do recuo vazaria). Só vale pra missão de ATAQUE.
    if (!fleet.fake && fleet.mission === "attack" && radarVisibleCount(atkSurv) > 0) {
      const tgt0 = await prisma.planet.findUnique({
        where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } },
        select: { id: true },
      });
      const atkLabel = atkP ? `${atkP.name} (${atkP.galaxy}:${atkP.system}:${atkP.slot})` : "um atacante";
      if (tgt0) await addNews(tgt0.id, tick, `🏳️ O ataque de ${atkLabel} recuou — desistiu antes de chegar`);
      await notifyDefendersAttackEnded(
        { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot },
        tick, `O ataque de ${atkLabel} recuou`, tgt0?.id, true);
    }
    return;
  }
  // Volta = tempo de IDA (simétrico), fixado no envio (fleet.travelTicks). NÃO recalcula
  // pela frota sobrevivente — assim assimilar uma nave lenta (Mech pega uma Nave-mãe) não
  // aumenta o retorno. Legado (travelTicks 0): recalcula como antes.
  const back = arrived
    ? (fleet.travelTicks > 0
        ? fleet.travelTicks
        : travelTime(galaxyId(fleet.targetGalaxy, fleet.targetSystem), galaxyId(fleet.originGalaxy, fleet.originSystem), atkSurv, propLevel))
    : Math.max(1, ticksTraveled);
  if (totalUnits(atkSurv) <= 0) {
    await prisma.fleet.update({ where: { id: fleetId }, data: { status: "idle", units: "{}", battleState: null, departTick: 0, arriveTick: 0, capMetalium: 0, capCarbonum: 0, capPlutonium: 0 } });
    if (atkP) await addNews(atkP.id, tick, `💥 Sua frota foi dizimada no combate em ${tgtLabel}`);
    return;
  }
  await prisma.fleet.update({ where: { id: fleetId }, data: {
    status: "returning", battleState: null, departTick: tick, arriveTick: tick + back, units: stringifyUnits(atkSurv),
  }});
  // Os roids saqueados já foram creditados no planeta (roidar instantâneo), então
  // aqui a notícia só avisa que a frota está voltando.
  if (atkP && arrived && !quiet) await addNews(atkP.id, tick, `⚔️ Sua frota terminou o combate em ${tgtLabel} e está voltando`);
  // Recuo DURANTE o combate (a frota já tinha chegado e estava engajada/guarnecendo):
  // o alvo e os defensores dele precisam saber que esse atacante desengajou e voltou.
  // SÓ no recuo MANUAL (o jogador clicou recuar) — no fim NATURAL do cerco o
  // resolveSiege já avisa a defesa, então não duplicamos.
  // Só ATAQUE, não-fake e radar-visível (frota invisível não vaza o recuo).
  if (arrived && manualRecall && fleet.mission === "attack" && !fleet.fake && radarVisibleCount(atkSurv) > 0) {
    const tgtR = await prisma.planet.findUnique({
      where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } },
      select: { id: true },
    });
    const atkLabel = atkP ? `${atkP.name} (${atkP.galaxy}:${atkP.system}:${atkP.slot})` : "um atacante";
    if (tgtR) await addNews(tgtR.id, tick, `🏳️ O ataque de ${atkLabel} recuou do combate — a frota está voltando`);
    await notifyDefendersAttackEnded(
      { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot },
      tick, `O ataque de ${atkLabel} recuou do combate`, tgtR?.id, true);
  }
  // Recuo ANTES de chegar (desistência): avisa os dois lados — ataque E defesa.
  const tgtCoord = tgtLabel;
  if (!arrived && !fleet.fake) {
    const tgt = await prisma.planet.findUnique({
      where: { galaxy_system_slot: { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot } },
      select: { id: true },
    });
    if (fleet.mission === "attack") {
      if (atkP) await addNews(atkP.id, tick, `↩️ Você recuou do ataque a ${tgtCoord} — a frota está voltando`);
      // Avisa o ALVO e os defensores só se a frota era VISÍVEL no radar (se era
      // invisível, o alvo nunca soube da ameaça — avisar do recuo vazaria).
      if (radarVisibleCount(atkSurv) > 0) {
        const atkLabel = atkP ? `${atkP.name} (${atkP.galaxy}:${atkP.system}:${atkP.slot})` : "um atacante";
        if (tgt) await addNews(tgt.id, tick, `🏳️ O ataque de ${atkLabel} recuou — desistiu antes de chegar`);
        await notifyDefendersAttackEnded(
          { galaxy: fleet.targetGalaxy, system: fleet.targetSystem, slot: fleet.targetSlot },
          tick, `O ataque de ${atkLabel} recuou`, tgt?.id, true);
      }
    } else {
      // Defesa recuada (o reforço voltou antes de chegar ao aliado).
      if (atkP) await addNews(atkP.id, tick, `↩️ Você recuou a defesa a ${tgtCoord} — a frota está voltando`);
      if (tgt && atkP && tgt.id !== atkP.id) await addNews(tgt.id, tick, `🏳️ Um reforço que vinha te defender recuou antes de chegar`);
    }
  }
}

export async function recallFleet(fleetId: string, ownerPlanetId: string, tick: number) {
  const fleet = await prisma.fleet.findUnique({ where: { id: fleetId } });
  if (!fleet) throw new Error("Frota nao encontrada");
  if (fleet.ownerPlanetId !== ownerPlanetId) throw new Error("Essa frota nao e sua");
  if (fleet.status === "returning") throw new Error("A frota ja esta voltando");
  // Agendada (ainda nem partiu): só cancela — devolve o combustível e volta pra base.
  if (fleet.status === "scheduled") {
    const units = parseUnits(fleet.units);
    let fuel = 0;
    for (const name of Object.keys(units)) { const u = unitByName(name); if (u) fuel += units[name] * u.comb; }
    await prisma.planet.update({ where: { id: ownerPlanetId }, data: { plutonium: { increment: fuel } } });
    await prisma.fleet.update({ where: { id: fleetId }, data: { status: "idle", departTick: 0, arriveTick: 0, launchTick: 0 } });
    await addNews(ownerPlanetId, tick, `🚫 ${fleet.name} (agendada) cancelada — combustível (${fuel} P) devolvido.`).catch(() => {});
    return;
  }
  // manualRecall=true: o jogador clicou recuar. Faz o finalize avisar o alvo e os
  // defensores quando o recuo acontece DURANTE o combate (frota já tinha chegado).
  await finalize(fleetId, tick, false, true);
}
