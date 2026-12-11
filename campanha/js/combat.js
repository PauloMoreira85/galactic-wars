// ===== Combate oficial (porte de combat.ts do Galactic War) =====
// Até 3 rodadas (1 por tick). Em cada rodada todos atiram em ordem de INICIATIVA
// (menor primeiro); empate: a defesa atira primeiro. Cada nave mira as classes de `alvos`
// na ordem, repartindo o fogo dentro da classe. PEM paralisa (1 tick), Assimiladora
// captura por valor, Rainha dá +30% de fogo ao enxame. Roiders ativos capturam roids
// limitados pelo roidcap (5% a 15% por tick).
window.G = window.G || {};

G.BATTLE_TICKS = 3;
// Custo da assimilação em naves próprias = FRAÇÃO do valor assimilado (paridade com o
// server ASSIM_COST_FRAC). Antes era 1:1 e o Mech perdia ~o dobro do valor que ganhava.
G.ASSIM_COST_FRAC = 0.75;
G.roidCapRate = (atkScore, defScore) => Math.max(0.05, Math.min(0.15, 0.15 * Math.sqrt(Math.max(1, defScore) / Math.max(1, atkScore))));

// Um tipo de nave dispara. Retorna o log de efeitos (para relatório e visualizador).
G._fireAt = (typeName, count, enemyActive, enemyLost, enemyPem, side, assimOut, selfActive, selfLost, fogoMult, log) => {
  const A = G.UNIT[typeName];
  if (!A || A.qarm <= 0 || count <= 0) return 0;
  const pfog = A.pfog * (A.tipo === "Inseto" ? fogoMult : 1);
  const isPem = A.tipo === "PEM";
  const pool = (t) => (enemyActive[t] || 0) + (isPem ? 0 : (enemyPem[t] || 0));
  const cands = Object.keys({ ...enemyActive, ...(isPem ? {} : enemyPem) }).filter((t) => pool(t) > 0 && G.UNIT[t] && A.alvos.includes(G.UNIT[t].classe));
  if (!cands.length) return 0;
  const prioOf = (t) => { const i = A.alvos.indexOf(G.UNIT[t].classe); return i < 0 ? 999 : i; };
  const targets = cands.sort((a, b) => prioOf(a) - prioOf(b) || pool(b) - pool(a));
  const groups = [];
  { let cur = -1; for (const t of targets) { const p = prioOf(t); if (p !== cur) { groups.push([]); cur = p; } groups[groups.length - 1].push(t); } }
  let useful = 0, shotsLeft = count * A.qarm;
  const aCost = (A.m + A.c) || 1;
  let budget = A.tipo === "Assimiladora" ? count * aCost : 0;
  const needOf = (t) => {
    const T = G.UNIT[t];
    if (isPem) { const h = Math.max(0, (100 - T.rp) / 100); return h > 0 ? (enemyActive[t] || 0) / h : Infinity; }
    const cma = Math.max(0, Math.min(100, 25 + A.varm - T.agi)) / 100;
    return cma > 0 && pfog > 0 ? (pool(t) * T.fusel) / (cma * pfog) : Infinity;
  };
  const ordered = [];
  for (const g of groups) {
    if (shotsLeft <= 0) break;
    const needs = g.map((t) => ({ t, need: needOf(t) }));
    const tot = needs.reduce((s, x) => s + (isFinite(x.need) ? x.need : 0), 0);
    if (tot <= 0) continue;
    const gs = Math.min(shotsLeft, tot); shotsLeft -= gs;
    for (const x of needs) ordered.push({ t: x.t, shots: Math.min(x.need, gs * (isFinite(x.need) ? x.need / tot : 0)) });
  }
  for (const { t, shots } of ordered) {
    if (shots <= 0) continue;
    const T = G.UNIT[t];
    if (isPem) {
      const hit = Math.max(0, (100 - T.rp) / 100);
      const par = Math.min(enemyActive[t] || 0, Math.floor(shots * hit));
      enemyActive[t] = (enemyActive[t] || 0) - par; enemyPem[t] = (enemyPem[t] || 0) + par;
      if (hit > 0) useful += Math.min(shots, enemyActive[t] > 0 ? shots : par / hit);
      log.push({ side, ship: typeName, count, target: t, shots: Math.round(shots), action: "pem", amount: par, chance: Math.round(hit * 100) });
    } else {
      const cma = Math.max(0, Math.min(100, 25 + A.varm - T.agi)) / 100;
      // +1e-9: a alocação proporcional corta os tiros exatamente no "need" pra limpar o
      // alvo, mas o produto em float dá 5.9999999 em vez de 6.0 e o floor derrubava 1 pra
      // 0 — bug em que 1.011 Thor não matavam 1 Artemis (ela sobrevivia a 3.141 naves).
      const killed = Math.min(pool(t), Math.floor((shots * cma * pfog) / T.fusel + 1e-9));
      if (cma > 0 && pfog > 0) useful += Math.min(shots, pool(t) - killed > 0 ? shots : (killed * T.fusel) / (cma * pfog));
      const kp = Math.min(enemyPem[t] || 0, killed);
      if (kp > 0) enemyPem[t] -= kp;
      if (killed - kp > 0) enemyActive[t] -= killed - kp;
      enemyLost[t] = (enemyLost[t] || 0) + killed;
      let assimCost = 0, g = 0;
      if (A.tipo === "Assimiladora" && killed > 0 && budget > 0) {
        const tCost = (T.m + T.c) || 1;
        g = Math.min(killed, Math.floor(budget / tCost));
        if (g > 0) {
          assimOut[t] = (assimOut[t] || 0) + g;
          const spent = g * tCost; budget -= spent;
          assimCost = Math.min(selfActive[typeName] || 0, Math.max(1, Math.ceil((spent * G.ASSIM_COST_FRAC) / aCost)));
          selfActive[typeName] = (selfActive[typeName] || 0) - assimCost;
          selfLost[typeName] = (selfLost[typeName] || 0) + assimCost;
        }
      }
      log.push({ side, ship: typeName, count, target: t, shots: Math.round(shots), action: A.tipo === "Assimiladora" ? "assim" : "destroy", amount: killed, assimilated: g, assimCost, chance: Math.round(cma * 100) });
    }
  }
  return useful > 0 ? Math.min(count, Math.max(1, Math.ceil(useful / A.qarm))) : 0;
};

G._oneRound = (st) => {
  const log = [];
  const firers = [];
  for (const t of Object.keys(st.aActive)) if (st.aActive[t] > 0) firers.push({ side: "a", type: t, ini: G.UNIT[t] ? G.UNIT[t].ini : 999 });
  for (const t of Object.keys(st.dActive)) if (st.dActive[t] > 0) firers.push({ side: "d", type: t, ini: G.UNIT[t] ? G.UNIT[t].ini : 999 });
  firers.sort((x, y) => (x.ini - y.ini) || (x.side === y.side ? 0 : x.side === "d" ? -1 : 1));
  const aAssim = {}, dAssim = {};
  const aFogo = (st.aActive.Rainha || 0) > 0 ? 1.3 : 1, dFogo = (st.dActive.Rainha || 0) > 0 ? 1.3 : 1;
  for (const f of firers) {
    const me = f.side === "a" ? st.aActive : st.dActive;
    if ((me[f.type] || 0) <= 0) continue;
    if (f.side === "a") G._fireAt(f.type, me[f.type], st.dActive, st.dLost, st.dPem, "a", aAssim, st.aActive, st.aLost, aFogo, log);
    else G._fireAt(f.type, me[f.type], st.aActive, st.aLost, st.aPem, "d", dAssim, st.dActive, st.dLost, dFogo, log);
  }
  // assimiladas entram no fim da rodada (lutam a partir do próximo tick)
  for (const t in aAssim) st.aActive[t] = (st.aActive[t] || 0) + aAssim[t];
  for (const t in dAssim) st.dActive[t] = (st.dActive[t] || 0) + dAssim[t];
  return { log, aAssim, dAssim };
};

// Distribui `n` roids capturados entre os recursos do alvo, proporcional ao que ele tem
// (maior resto fica com a sobra). Retorna {metalium, carbonum, plutonium}.
G._splitRoids = (n, roids) => {
  const tot = G.RES.reduce((t, r) => t + (roids[r] || 0), 0);
  const out = { metalium: 0, carbonum: 0, plutonium: 0 };
  if (n <= 0 || tot <= 0) return out;
  n = Math.min(n, tot);
  const rem = [];
  let used = 0;
  for (const r of G.RES) { const x = (n * (roids[r] || 0)) / tot; out[r] = Math.min(roids[r] || 0, Math.floor(x)); used += out[r]; rem.push([r, x - Math.floor(x)]); }
  rem.sort((a, b) => b[1] - a[1]);
  for (const [r] of rem) { if (used >= n) break; if (out[r] < (roids[r] || 0)) { out[r]++; used++; } }
  return out;
};

// A/B: {label, color, race, units}. A = atacante, B = defesa.
// opts.defScore = pontuação total do planeta defensor (roids + estoque + pesquisa + naves).
// opts.roids = roids do planeta defensor (cópia é alterada ao capturar).
G.combat = (A, B, opts = {}) => {
  const ticks = Math.max(1, Math.min(G.BATTLE_TICKS, opts.ticks || G.BATTLE_TICKS));
  let aCur = G.umap.clean(A.units), dCur = G.umap.clean(B.units);
  const roids = { ...(opts.roids || { metalium: 0, carbonum: 0, plutonium: 0 }) };
  const captured = { metalium: 0, carbonum: 0, plutonium: 0 };
  const start = { A: { ...aCur }, B: { ...dCur } };
  const rounds = [];
  const tot = { A: { lost: {}, pem: {}, assim: {} }, B: { lost: {}, pem: {}, assim: {} } };
  for (let t = 1; t <= ticks; t++) {
    if (G.umap.total(aCur) <= 0 || G.umap.total(dCur) <= 0) break;
    const defScore = (opts.defScore != null ? opts.defScore : G.combatScore(dCur)) + (opts.defExtra || 0);
    const rate = G.roidCapRate(G.combatScore(aCur), defScore);
    const st = { aActive: { ...aCur }, dActive: { ...dCur }, aLost: {}, dLost: {}, aPem: {}, dPem: {} };
    const { log, aAssim, dAssim } = G._oneRound(st);
    // captura de roids pelos roiders ATIVOS (paralisados não carregam)
    const roidTot = G.RES.reduce((s, r) => s + roids[r], 0);
    const cap = Math.min(G.raidCapacity(st.aActive), Math.floor(roidTot * rate));
    const got = G._splitRoids(cap, roids);
    for (const r of G.RES) { roids[r] -= got[r]; captured[r] += got[r]; }
    const aSurv = G.umap.add(st.aActive, st.aPem), dSurv = G.umap.add(st.dActive, st.dPem);
    const shots = log.map((e) => ({ side: e.side === "a" ? "A" : "B", from: e.ship, to: e.target, dmg: Math.max(1, e.amount || 0) * ((G.UNIT[e.target] || {}).fusel || 1), action: e.action, amount: e.amount }));
    const add = (dst, src) => { for (const k in src) if (src[k] > 0) dst[k] = (dst[k] || 0) + src[k]; };
    add(tot.A.lost, st.aLost); add(tot.B.lost, st.dLost); add(tot.A.pem, st.aPem); add(tot.B.pem, st.dPem);
    add(tot.A.assim, aAssim); add(tot.B.assim, dAssim);
    const pemN = G.umap.total(st.aPem) + G.umap.total(st.dPem);
    const capN = got.metalium + got.carbonum + got.plutonium;
    let note = "";
    if (pemN > 0) note = `PEM: ${G.fmt(pemN)} nave(s) paralisada(s) neste tick.`;
    if (G.umap.total(aAssim) + G.umap.total(dAssim) > 0) note = `Assimilação: ${G.fmt(G.umap.total(aAssim) + G.umap.total(dAssim))} nave(s) capturada(s).`;
    if (capN > 0) note = (note ? note + " " : "") + `Roiders capturaram ${capN} roid(s).`;
    rounds.push({ r: t, tick: t, shots, log, after: { A: { ...aSurv }, B: { ...dSurv } }, note, ratePct: Math.round(rate * 100), roids: got,
      lost: { A: st.aLost, B: st.dLost }, pem: { A: st.aPem, B: st.dPem }, assim: { A: aAssim, B: dAssim } });
    aCur = aSurv; dCur = dSurv;
  }
  const aLeft = G.umap.total(aCur), dLeft = G.umap.total(dCur);
  const official = aLeft <= 0 && dLeft <= 0 ? "ambos_destruidos" : dLeft <= 0 ? "atacante" : aLeft <= 0 ? "defesa" : "indefinido";
  // Combate sem nenhuma nave na defesa: o atacante ocupa a órbita sem luta.
  const winner = official === "atacante" ? "A" : official === "defesa" ? "B" : "draw";
  return {
    winner, official, start, rounds, captured, roidsLeft: roids,
    finalA: aCur, finalB: dCur, totals: tot,
    A: { label: A.label, color: A.color, race: A.race }, B: { label: B.label, color: B.color, race: B.race },
  };
};
