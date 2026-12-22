// ===== Motor do jogo: estado, ticks, combate, missões, save =====
window.G = window.G || {};

G.S = null; // estado atual
G.SAVE_PREFIX = "gwsolo_slot_";
G.SAVE_VERSION = 2;

// ---------- tick em tempo real ----------
G.TICK_MS = 30000;          // 30 s por tick (constante p/ calibrar)
G.OFFLINE_CAP_TICKS = 960;  // teto do catch-up offline = 8 h

// ---------- utilidades ----------
G.rand = (a, b) => a + Math.random() * (b - a);
G.randInt = (a, b) => Math.floor(G.rand(a, b + 1));
G.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
G.emptyShips = () => Object.fromEntries(G.CLASSES.map((c) => [c, 0]));
G.countShips = (s) => G.CLASSES.reduce((t, c) => t + (s[c] || 0), 0);
G.fmt = (n) => {
  n = Math.floor(n);
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(2).replace(".", ",") + " bi";
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2).replace(".", ",") + " mi";
  return n.toLocaleString("pt-BR");
};
G.costMul = (cost, k) => Object.fromEntries(G.RES.map((r) => [r, Math.round((cost[r] || 0) * k)]));
G.canPay = (cost) => G.RES.every((r) => G.S.res[r] >= (cost[r] || 0));
G.pay = (cost) => G.RES.forEach((r) => (G.S.res[r] -= cost[r] || 0));
G.gain = (res) => G.RES.forEach((r) => (G.S.res[r] += res[r] || 0));

// ---------- novo jogo ----------
G.newGame = (name, race, slot) => {
  G.S = {
    v: G.SAVE_VERSION, slot, name, race,
    tick: 0, createdAt: Date.now(), lastTickAt: Date.now(),
    res: { metalium: 12000, carbonum: 8000, plutonium: 3000 },
    roids: { metalium: 4, carbonum: 4, plutonium: 3 },
    tech: { fundicaoCacas: 1 }, // árvore canônica: só a fábrica de caça já vem pronta
    research: null, // pesquisa em andamento {key, left, total}
    building: null, // construção em andamento {key, left, total} — fila paralela à pesquisa
    build: [], // [{cls, n, left}]
    home: Object.assign(G.emptyShips(), { caca: 6 }), // 1ª missão precisa ser vencível com a frota inicial
    fleets: [], // missões em andamento
    camp: 0, // índice global da próxima missão de campanha
    contracts: [], contractsAt: 0, endlessWins: 0,
    xp: 0, level: 1,
    stats: { wins: 0, losses: 0, killed: 0, lost: 0, raidsHeld: 0, raidsLost: 0, built: 0, contractWins: 0 },
    reports: [], log: [], raid: null, nextId: 1,
    flags: {}, // eventos ("abriu aba", "clicou link", "leu relatório")
    missions: { done: {}, claimed: {}, chaptersClaimed: {}, chapter: G.CHAPTER_IDS[0] }, // progresso das missões
  };
  G.refreshContracts(true);
  G.log(`Bem-vindo, ${name}. Seu planeta ${G.RACES[race].name} está pronto. Construa, pesquise e cumpra missões!`, "good");
  G.save();
};

// ---------- derivados ----------
G.raceMods = () => {
  const r = G.RACES[G.S.race];
  return {
    atk: (r.atk || 1),
    hull: r.hull,
    firstStrike: r.firstStrike, disable: r.disable, stealth: r.stealth, assimilate: r.assimilate,
  };
};
G.prodPerRoid = () => 120 * (1 + 0.02 * (G.S.level - 1));
// Produção dos roids + bônus FLAT das construções de mineração (árvore canônica).
G.production = () => {
  const bonus = G.miningBonus();
  return Object.fromEntries(G.RES.map((r) => [r, G.S.roids[r] * G.prodPerRoid() + (bonus[r] || 0)]));
};
G.totalRoids = () => G.RES.reduce((t, r) => t + G.S.roids[r], 0);
G.roidCost = () => {
  const base = Math.round(700 * Math.pow(1.085, G.totalRoids()));
  return { metalium: base, carbonum: Math.round(base * 0.6), plutonium: 0 };
};
G.shipCost = (cls) => G.costMul(G.SHIP[cls].cost, G.RACES[G.S.race].cost);
G.buildLines = () => 1; // sem upgrade de estaleiro na árvore canônica
G.travelTime = (base) => Math.max(1, base - G.travelReduction());
G.xpNext = (lvl) => Math.round(120 * Math.pow(lvl, 1.6));
G.rankName = (lvl) => G.RANKS[Math.min(lvl - 1, G.RANKS.length - 1)];

// poder estimado de uma frota
G.power = (ships, mods) => G.CLASSES.reduce((t, c) => {
  const s = G.SHIP[c];
  return t + (ships[c] || 0) * (s.atk * (mods.atk || 1) + (s.hull * (mods.hull || 1) + s.shield) * 0.4);
}, 0);

// ---------- log / xp ----------
G.log = (text, type = "info") => {
  G.S.log.unshift({ tick: G.S.tick, text, type });
  if (G.S.log.length > 80) G.S.log.length = 80;
};
G.addXp = (n) => {
  G.S.xp += Math.round(n);
  while (G.S.xp >= G.xpNext(G.S.level)) {
    G.S.xp -= G.xpNext(G.S.level);
    const oldRank = G.rankName(G.S.level);
    G.S.level++;
    // [CTA RUR] subiu de patente ALTA? (Comandante em diante, nível ≥ 6) agenda o convite.
    // Patentes baixas só dão toast/log — evita spam de modal no começo.
    if (G.rankName(G.S.level) !== oldRank && G.S.level >= 6) G.ctaState().q.push({ k: "patente", rank: G.rankName(G.S.level) });
    G.log(`⭐ Promoção! Agora você é ${G.rankName(G.S.level)} (nível ${G.S.level}). +2% de produção.`, "good");
    G.toast(`Promovido a ${G.rankName(G.S.level)}!`, "good");
  }
};
G.toast = G.toast || (() => {});

// [CTA RUR] estado do funil dentro do jogo (vai junto no save).
// wins = vitórias em missões; last = nº da última vitória em que o CTA apareceu; q = modais pendentes.
G.ctaState = () => {
  const S = G.S;
  if (!S.cta) S.cta = { wins: 0, last: 0, q: [] };
  if (!S.cta.q) S.cta.q = [];
  return S.cta;
};

// ---------- ações do jogador ----------
G.buyRoid = (r) => {
  const cost = G.roidCost();
  if (!G.canPay(cost)) return false;
  G.pay(cost);
  G.S.roids[r]++;
  G.save();
  return true;
};
G.startResearch = (key) => {
  if (!G.canResearchTech(key)) return false;
  const cost = G.techCost(key), ticks = G.techTicks(key);
  if (!G.canPay(cost)) return false;
  G.pay(cost);
  G.S[G.techQueueKey(key)] = { key, left: ticks, total: ticks };
  G.save();
  return true;
};
G.queueShips = (cls, n) => {
  n = Math.floor(n);
  if (n < 1 || !G.canBuildShip(cls)) return false;
  const cost = G.costMul(G.shipCost(cls), n);
  if (!G.canPay(cost)) return false;
  G.pay(cost);
  const last = G.S.build[G.S.build.length - 1];
  if (last && last.cls === cls) last.n += n;
  else G.S.build.push({ cls, n, left: G.SHIP[cls].ticks });
  G.save();
  return true;
};
G.maxAffordable = (cls) => {
  const c = G.shipCost(cls);
  return Math.max(0, Math.floor(Math.min(...G.RES.filter((r) => c[r] > 0).map((r) => G.S.res[r] / c[r]))));
};
G.cancelBuild = (i) => {
  const b = G.S.build[i];
  if (!b) return;
  G.gain(G.costMul(G.shipCost(b.cls), b.n * 0.8)); // devolve 80%
  G.S.build.splice(i, 1);
  G.save();
};

// ---------- sistema de missões (objetivos em capítulos) ----------
// Garante a estrutura (saves antigos / robustez).
G.mState = () => {
  const S = G.S;
  if (!S.missions) S.missions = { done: {}, claimed: {}, chaptersClaimed: {}, chapter: G.CHAPTER_IDS[0] };
  const m = S.missions;
  m.done = m.done || {}; m.claimed = m.claimed || {}; m.chaptersClaimed = m.chaptersClaimed || {};
  if (!m.chapter) m.chapter = G.CHAPTER_IDS[0];
  if (!S.flags) S.flags = {};
  return m;
};
// done[id] guarda o tick em que ficou pronta (pode ser 0 no tick inicial) — testa presença, não truthiness.
G.missionDone = (id) => { const m = G.mState(); return m.done[id] != null; };
G.missionReady = (id) => { const m = G.mState(); return m.done[id] != null && !m.claimed[id]; };
// Marca como prontas (done) todas as missões já cumpridas. Retorna as que viraram prontas AGORA.
G.checkMissions = () => {
  if (!G.S) return [];
  const m = G.mState(), S = G.S, novas = [];
  for (const mi of G.visibleMissions()) {
    if (m.done[mi.id] != null) continue;
    let ok = false;
    try { ok = !!mi.check(S); } catch (e) { ok = false; }
    if (ok) { m.done[mi.id] = S.tick; if (!S.offline) novas.push(mi); }
  }
  return novas;
};
// Aplica uma recompensa {metalium,carbonum,plutonium,roids,xp,ships:{cls:n}}.
G.applyReward = (rw) => {
  if (!rw) return;
  G.RES.forEach((r) => { if (rw[r]) G.S.res[r] += rw[r]; });
  if (rw.roids) for (let i = 0; i < rw.roids; i++) {
    const r = G.RES.reduce((a, b) => (G.S.roids[a] <= G.S.roids[b] ? a : b));
    G.S.roids[r]++;
  }
  if (rw.xp) G.addXp(rw.xp);
  if (rw.ships) for (const c of G.CLASSES) if (rw.ships[c]) G.S.home[c] += rw.ships[c];
};
G.rewardEmpty = (rw) => !rw || (!G.RES.some((r) => rw[r]) && !rw.roids && !rw.xp && !(rw.ships && G.CLASSES.some((c) => rw.ships[c])));
// Coleta a recompensa de uma missão pronta.
G.claimMission = (id) => {
  const m = G.mState(), mi = G.MISSION_BY_ID[id];
  if (!mi || m.done[id] == null || m.claimed[id]) return false;
  m.claimed[id] = true;
  G.applyReward(mi.reward);
  G.log(`🎁 Missão concluída: ${mi.title}.`, "good");
  G.maybeAdvanceChapter();
  G.save();
  return true;
};
// Quando todas as missões (coletáveis) de um capítulo foram coletadas, libera a recompensa
// de capítulo e passa pro próximo capítulo com missão pendente.
G.chapterCleared = (cap) => {
  const m = G.mState();
  return G.chapterMissions(cap).every((mi) => m.claimed[mi.id]);
};
G.maybeAdvanceChapter = () => {
  const m = G.mState();
  for (const cap of G.CHAPTER_IDS) {
    if (G.chapterCleared(cap) && !m.chaptersClaimed[cap]) {
      m.chaptersClaimed[cap] = true;
      const ch = G.CHAPTERS.find((c) => c.id === cap);
      if (ch && ch.reward) { G.applyReward(ch.reward); G.log(`🏅 Capítulo "${ch.name}" concluído! Recompensa entregue.`, "good"); }
    }
  }
  // capítulo atual = primeiro com missão não coletada
  const pend = G.CHAPTER_IDS.find((cap) => G.chapterMissions(cap).some((mi) => !m.claimed[mi.id]));
  m.chapter = pend || G.CHAPTER_IDS[G.CHAPTER_IDS.length - 1];
};
// Todas as missões coletadas → entra a aba Guerra.
G.allMissionsDone = () => { if (!G.S) return false; const m = G.mState(); return G.visibleMissions().every((mi) => m.claimed[mi.id]); };
// Primeira missão não concluída do capítulo atual (pro card "Próximo passo").
G.nextStepMission = () => {
  const m = G.mState();
  return G.chapterMissions(m.chapter).find((mi) => !m.claimed[mi.id]) || null;
};

G.campaignMission = (idx) => {
  let i = idx;
  for (let s = 0; s < G.CAMPAIGN.length; s++) {
    const sec = G.CAMPAIGN[s];
    if (i < sec.missions.length) return { sector: sec, sIdx: s, mIdx: i, m: sec.missions[i] };
    i -= sec.missions.length;
  }
  return null;
};
G.campaignTotal = () => G.CAMPAIGN.reduce((t, s) => t + s.missions.length, 0);
G.currentDiff = () => {
  const cm = G.campaignMission(G.S.camp);
  if (cm) return Math.max(1, cm.m.diff - 1);
  return 25 + Math.floor(G.S.endlessWins / 3);
};
G.currentFaction = () => {
  const cm = G.campaignMission(Math.min(G.S.camp, G.campaignTotal() - 1));
  return G.S.camp >= G.campaignTotal() ? G.pick(Object.keys(G.FACTIONS)) : cm.sector.faction;
};

G.estimatePower = (faction, diff, boss) => 38 * Math.pow(1.3, diff - 1) * (boss ? 1.4 : 1) * (G.FACTIONS[faction].swarm ? 1.1 : 1);

// gera frota inimiga a partir de um orçamento de poder
G.enemyFleet = (faction, diff, boss) => {
  const f = G.FACTIONS[faction];
  const mods = { atk: f.atk || 1, hull: f.hull };
  let budget = 38 * Math.pow(1.3, diff - 1) * (boss ? 1.4 : 1) * (f.swarm ? 1.1 : 1);
  const maxTier = Math.min(6, 1 + Math.floor(diff / 4));
  const minTier = Math.max(1, maxTier - 2);
  const ships = G.emptyShips();
  const unitPow = (c) => G.power({ [c]: 1 }, mods);
  if (boss) { // o chefe sempre traz a maior nave possível
    const c = G.CLASSES[maxTier - 1];
    ships[c] += 1; budget -= unitPow(c);
  }
  let guard = 0;
  while (budget > unitPow("caca") * 0.6 && guard++ < 2000) {
    const options = G.CLASSES.slice(minTier - 1, maxTier).filter((c) => unitPow(c) <= budget * 1.05);
    const c = options.length ? G.pick(options) : "caca";
    ships[c]++; budget -= unitPow(c);
  }
  if (G.countShips(ships) === 0) ships.caca = 1;
  return ships;
};

G.refreshContracts = (force) => {
  const S = G.S;
  if (!force && S.tick - S.contractsAt < 8) return;
  S.contractsAt = S.tick;
  const base = G.currentDiff();
  const keep = S.contracts.slice(0, 1); // mantém 1 antigo, renova o resto
  S.contracts = keep;
  while (S.contracts.length < 4) S.contracts.push(G.makeContract(base));
  S.contracts.sort((a, b) => a.diff - b.diff);
};
G.makeContract = (base) => {
  const t = G.pick(G.CONTRACT_TYPES);
  const faction = G.pick(Object.keys(G.FACTIONS).filter((k) => k !== "vazio" || base >= 19));
  const diff = Math.max(1, Math.round((base + G.randInt(-2, 3)) * (t.harder || 1)));
  const value = 1400 * Math.pow(1.27, diff - 1) * t.res;
  const reward = t.plut
    ? { metalium: Math.round(value * 0.3), carbonum: 0, plutonium: Math.round(value * 0.9) }
    : { metalium: Math.round(value * 0.6), carbonum: Math.round(value * 0.45), plutonium: Math.round(value * 0.2) };
  if (t.roids) reward.roids = t.roids * (1 + Math.floor(diff / 7));
  return {
    id: G.S.nextId++, type: t.key, name: t.name, faction, diff,
    text: t.text.replace("{f}", G.FACTIONS[faction].name), travel: G.randInt(1, 3) + Math.floor(diff / 10), reward,
  };
};

// Envia frota para uma missão. mission: {kind:'camp'|'contract', ...}
G.sendFleet = (mission, ships) => {
  const S = G.S;
  if (G.countShips(ships) <= 0) return false;
  for (const c of G.CLASSES) if ((ships[c] || 0) > S.home[c]) return false;
  for (const c of G.CLASSES) S.home[c] -= ships[c] || 0;
  if (mission.kind === "contract") S.contracts = S.contracts.filter((c) => c.id !== mission.id);
  const t = G.travelTime(mission.travel);
  S.fleets.push({ id: S.nextId++, mission, ships: { ...ships }, phase: "going", left: t, total: t, result: null });
  G.log(`🚀 Frota enviada: "${mission.name}" (chega em ${t} tick${t > 1 ? "s" : ""}).`);
  G.save();
  return true;
};
G.campaignBusy = () => G.S.fleets.some((f) => f.mission.kind === "camp" && f.phase === "going");

G.missionFromCampaign = () => {
  const cm = G.campaignMission(G.S.camp);
  if (!cm) return null;
  return {
    kind: "camp", idx: G.S.camp, name: cm.m.name, faction: cm.sector.faction, diff: cm.m.diff,
    boss: !!cm.m.boss, travel: cm.m.travel, reward: cm.m.reward, text: cm.m.text,
  };
};

// ---------- combate ----------
// side: {label, color, race, ships, mods:{atk,hull,firstStrike,disable,stealth,assimilate}}
G.battle = (A, B) => {
  const mk = (side) => G.CLASSES.filter((c) => side.ships[c] > 0).map((c) => ({
    cls: c, n: side.ships[c], dmg: 0,
    dur: G.SHIP[c].hull * side.mods.hull + G.SHIP[c].shield,
    atk: G.SHIP[c].atk * side.mods.atk,
  }));
  const st = { A: mk(A), B: mk(B) };
  const res = {
    A: { destroyed: G.emptyShips(), disabled: G.emptyShips(), assim: G.emptyShips() },
    B: { destroyed: G.emptyShips(), disabled: G.emptyShips(), assim: G.emptyShips() },
  };
  const sideOf = { A, B };
  const snap = () => ({
    A: Object.fromEntries(st.A.map((s) => [s.cls, s.n])),
    B: Object.fromEntries(st.B.map((s) => [s.cls, s.n])),
  });
  const alive = (k) => st[k].some((s) => s.n > 0);
  const rounds = [];
  const start = snap();

  // calcula os tiros de um lado (sem aplicar)
  const fire = (k) => {
    const foe = k === "A" ? "B" : "A";
    const targets = st[foe].filter((s) => s.n > 0);
    if (!targets.length) return [];
    const wsum = targets.reduce((t, s) => t + s.n * Math.sqrt(s.dur), 0);
    const shots = [];
    for (const a of st[k]) {
      if (a.n <= 0) continue;
      const dmg = a.n * a.atk * G.rand(0.85, 1.15);
      for (const t of targets) {
        const portion = dmg * (t.n * Math.sqrt(t.dur)) / wsum;
        if (portion > 0) shots.push({ side: k, from: a.cls, to: t.cls, dmg: portion, kills: 0 });
      }
    }
    return shots;
  };
  const apply = (shots) => {
    for (const sh of shots) {
      const foe = sh.side === "A" ? "B" : "A";
      const t = st[foe].find((s) => s.cls === sh.to);
      if (!t || t.n <= 0) continue;
      t.dmg += sh.dmg;
      const k = Math.min(t.n, Math.floor(t.dmg / t.dur));
      if (k > 0) {
        t.n -= k; t.dmg -= k * t.dur; sh.kills = k;
        const att = sideOf[sh.side].mods;
        if (att.disable) res[foe].disabled[t.cls] += k;
        else {
          res[foe].destroyed[t.cls] += k;
          if (att.assimilate) for (let i = 0; i < k; i++) if (Math.random() < 0.2) res[sh.side].assim[t.cls]++;
        }
      }
      if (t.n <= 0) t.dmg = 0;
    }
  };

  for (let r = 1; r <= 8 && alive("A") && alive("B"); r++) {
    let note = "";
    const canFire = { A: true, B: true };
    if (r === 1) {
      if (A.mods.stealth && !B.mods.stealth) { canFire.B = false; note = `Emboscada! ${B.label} não vê ${A.label} chegar.`; }
      if (B.mods.stealth && !A.mods.stealth) { canFire.A = false; note = `Emboscada! ${A.label} não vê ${B.label} chegar.`; }
    }
    const order = [];
    if (A.mods.firstStrike && !B.mods.firstStrike) order.push(["A"], ["B"]);
    else if (B.mods.firstStrike && !A.mods.firstStrike) order.push(["B"], ["A"]);
    else order.push(["A", "B"]);
    const all = [];
    for (const group of order) {
      const shots = group.filter((k) => canFire[k]).flatMap(fire);
      apply(shots);
      all.push(...shots);
    }
    rounds.push({ r, shots: all, after: snap(), note });
  }
  const winner = alive("A") && !alive("B") ? "A" : alive("B") && !alive("A") ? "B" : "draw";
  return { winner, start, rounds, res, A: { label: A.label, color: A.color, race: A.race }, B: { label: B.label, color: B.color, race: B.race } };
};

G.playerSide = (ships) => ({
  label: G.S.name, color: G.RACES[G.S.race].color, race: G.S.race, ships, mods: G.raceMods(),
});
G.enemySide = (faction, ships) => {
  const f = G.FACTIONS[faction];
  return {
    label: f.name, color: f.color, race: faction, ships,
    mods: { atk: f.atk || 1, hull: f.hull, firstStrike: f.firstStrike, disable: f.disable, stealth: f.stealth, assimilate: f.assimilate },
  };
};
G.shipsValue = (ships) => G.RES.reduce((acc, r) => {
  acc[r] = G.CLASSES.reduce((t, c) => t + (ships[c] || 0) * G.SHIP[c].cost[r], 0);
  return acc;
}, {});

// cria relatório de batalha
G.addReport = (title, battle, win, summary) => {
  const rep = { id: G.S.nextId++, tick: G.S.tick, title, win, battle, summary, seen: false };
  G.S.reports.unshift(rep);
  if (G.S.reports.length > 25) G.S.reports.length = 25;
  return rep;
};

// resolve a chegada de uma frota ao alvo
G.resolveMission = (fl) => {
  const S = G.S;
  const m = fl.mission;
  const enemy = G.enemyFleet(m.faction, m.diff, m.boss);
  const b = G.battle(G.playerSide(fl.ships), G.enemySide(m.faction, enemy));
  const win = b.winner === "A";
  const after = { ...G.emptyShips(), ...b.rounds.length ? b.rounds[b.rounds.length - 1].after.A : fl.ships };
  // naves paralisadas (PEM inimigo) voltam pra casa
  for (const c of G.CLASSES) after[c] = (after[c] || 0) + b.res.A.disabled[c] + b.res.A.assim[c];
  const lost = G.countShips(b.res.A.destroyed);
  const killed = G.countShips(b.res.B.destroyed) + G.countShips(b.res.B.disabled);
  S.stats.lost += lost; S.stats.killed += killed;
  const loot = { metalium: 0, carbonum: 0, plutonium: 0, roids: 0 };
  const lines = [];
  if (win) {
    S.stats.wins++;
    if (m.kind === "contract") S.stats.contractWins = (S.stats.contractWins || 0) + 1;
    if (lost === 0) { if (!S.flags) S.flags = {}; S.flags.flawlessWin = true; } // missão "Sem baixas"
    const rw = m.reward;
    G.RES.forEach((r) => (loot[r] += rw[r] || 0));
    loot.roids += rw.roids || 0;
    // sucata das naves paralisadas pelo PEM Daharan
    const salv = G.shipsValue(b.res.B.disabled);
    if (G.countShips(b.res.B.disabled) > 0) {
      G.RES.forEach((r) => (loot[r] += Math.round(salv[r] * 0.35)));
      lines.push(`Sucata recuperada das naves paralisadas pelo PEM.`);
    }
    if (G.countShips(b.res.A.assim) > 0) lines.push(`Assimiladas: ${G.shipList(b.res.A.assim)}.`);
    G.addXp(m.diff * 12 * (m.boss ? 2 : 1));
    if (m.kind === "camp") {
      S.camp = Math.max(S.camp, m.idx + 1);
      const cm = G.campaignMission(m.idx);
      if (m.boss) {
        lines.push(`🏆 Setor "${cm.sector.name}" conquistado!`);
        G.ctaState().q.push({ k: "setor", sector: cm.sector.name, last: m.idx + 1 >= G.campaignTotal() });
      }
      if (S.camp >= G.campaignTotal() && !S.campaignDone) {
        S.campaignDone = true;
        lines.push("👑 Campanha concluída! A Zona de Guerra Infinita está aberta nos Contratos.");
      }
      G.refreshContracts(true);
    } else if (S.camp >= G.campaignTotal()) S.endlessWins++;
  } else {
    S.stats.losses++;
    G.addXp(m.diff * 3);
  }
  const title = `${win ? "Vitória" : b.winner === "draw" ? "Retirada" : "Derrota"} — ${m.name}`;
  const rep = G.addReport(title, b, win, {
    lost, killed, loot, lines, enemy, mine: fl.ships, back: after,
  });
  // [CTA RUR] linha pós-vitória: no máximo 1 a cada 3 vitórias (e nunca em vitórias seguidas).
  // Se um modal grande (setor/patente) já vai aparecer, ele conta como o CTA da vez.
  if (win) {
    const c = G.ctaState();
    c.wins++;
    if (c.q.length) c.last = c.wins;
    else if (c.wins - c.last >= 3) { c.last = c.wins; rep.summary.cta = true; }
  }
  fl.ships = after;
  fl.loot = loot;
  fl.phase = "returning";
  fl.left = fl.total;
  fl.reportId = rep.id;
  G.log(`${win ? "✅" : "❌"} ${title}. Perdas: ${lost} nave(s). Inimigos abatidos: ${killed}.`, win ? "good" : "bad");
  return rep;
};

G.shipList = (ships, race) => G.CLASSES.filter((c) => ships[c] > 0)
  .map((c) => `${ships[c]} ${race ? G.shipName(race, c) : G.CLASS_NAME[c]}`).join(", ") || "nenhuma";

// ---------- ataques piratas ao planeta ----------
G.maybeRaid = () => {
  const S = G.S;
  if (S.raid) {
    S.raid.left--;
    if (S.raid.left > 0) return null;
    const raid = S.raid; S.raid = null;
    const b = G.battle(G.enemySide(raid.faction, raid.ships), G.playerSide({ ...S.home }));
    const held = b.winner !== "A";
    const after = { ...G.emptyShips(), ...b.rounds.length ? b.rounds[b.rounds.length - 1].after.B : {} };
    for (const c of G.CLASSES) S.home[c] = (b.rounds.length ? after[c] || 0 : S.home[c]) + b.res.B.disabled[c] + b.res.B.assim[c];
    const lines = [];
    const loot = { metalium: 0, carbonum: 0, plutonium: 0, roids: 0 };
    if (held) {
      S.stats.raidsHeld++;
      const salv = G.shipsValue(b.res.A.destroyed);
      G.RES.forEach((r) => (loot[r] = Math.round(salv[r] * 0.15)));
      G.gain(loot);
      G.addXp(raid.diff * 6);
      lines.push("Seu planeta resistiu! Destroços inimigos viraram recursos.");
    } else {
      S.stats.raidsLost++;
      G.RES.forEach((r) => { const l = Math.floor(S.res[r] * 0.2); S.res[r] -= l; loot[r] = -l; });
      const rr = G.RES.filter((r) => S.roids[r] > 2);
      if (rr.length) { const r = G.pick(rr); S.roids[r]--; loot.roids = -1; lines.push(`Perdemos 1 roid de ${G.RES_NAME[r]}.`); }
      lines.push("Os invasores saquearam 20% dos recursos.");
    }
    S.stats.lost += G.countShips(b.res.B.destroyed);
    const title = held ? `Defesa bem-sucedida — ${G.FACTIONS[raid.faction].name}` : `Planeta saqueado — ${G.FACTIONS[raid.faction].name}`;
    const rep = G.addReport(title, b, held, { lost: G.countShips(b.res.B.destroyed), killed: G.countShips(b.res.A.destroyed) + G.countShips(b.res.A.disabled), loot, lines, enemy: raid.ships, mine: null, defense: true });
    G.log(`${held ? "🛡️" : "🔥"} ${title}`, held ? "good" : "bad");
    return rep;
  }
  if (S.tick < 15) return null;
  // Escudo de novato: nenhum ataque nos 2 primeiros dias da conta.
  if (G.novatoShield()) return null;
  // Ausência (catch-up offline): no máximo 1 ataque resolvido durante toda a ausência.
  if (S.offline && (S._offlineRaids || 0) >= 1) return null;
  if (Math.random() < 0.045) {
    const faction = G.currentFaction();
    const diff = Math.max(1, G.currentDiff() - G.randInt(1, 3));
    // Offline o ataque chega "agora" (left:1): resolve dentro da própria ausência, não fica pendente.
    S.raid = { faction, diff, ships: G.enemyFleet(faction, diff), left: S.offline ? 1 : 3 };
    if (S.offline) S._offlineRaids = (S._offlineRaids || 0) + 1;
    if (!S.offline) {
      G.log(`⚠️ Radar: frota de ${G.FACTIONS[faction].name} vindo atacar seu planeta! Chega em 3 ticks.`, "warn");
      G.toast("Ataque inimigo a caminho!", "warn");
    }
  }
  return null;
};
// Escudo de novato: conta tem menos de 2 dias de vida real.
G.NOVATO_MS = 2 * 24 * 60 * 60 * 1000;
G.novatoShield = () => !!(G.S && G.S.createdAt && (Date.now() - G.S.createdAt) < G.NOVATO_MS);

// ---------- avanço de tick ----------
G.advance = () => {
  const S = G.S;
  S.tick++;
  const newReports = [];
  // produção
  G.gain(G.production());
  // pesquisa e construção (filas separadas, correm em paralelo)
  ["research", "building"].forEach((q) => {
    const job = S[q];
    if (!job) return;
    job.left--;
    if (job.left <= 0) {
      const t = G.TECH_BY_KEY[job.key];
      S.tech[job.key] = 1;
      const building = t && t.kind === "building";
      G.log(`${building ? "🛠️" : "🔬"} ${building ? "Construção concluída" : "Pesquisa concluída"}: ${t ? t.name : job.key}.`, "good");
      S[q] = null;
    }
  });
  // estaleiro
  const lines = G.buildLines();
  for (let i = 0; i < Math.min(lines, S.build.length); i++) {
    const b = S.build[i];
    b.left--;
    if (b.left <= 0) {
      S.home[b.cls]++; b.n--; S.stats.built++;
      b.left = G.SHIP[b.cls].ticks;
    }
  }
  const done = S.build.filter((b) => b.n <= 0);
  S.build = S.build.filter((b) => b.n > 0);
  if (done.length) G.log(`🛠️ Produção concluída: ${done.map((b) => G.CLASS_NAME[b.cls]).join(", ")}.`);
  // frotas
  for (const fl of [...S.fleets]) {
    fl.left--;
    if (fl.left > 0) continue;
    if (fl.phase === "going") newReports.push(G.resolveMission(fl));
    else {
      for (const c of G.CLASSES) S.home[c] += fl.ships[c] || 0;
      if (fl.loot) {
        G.gain(fl.loot);
        if (fl.loot.roids > 0) {
          for (let i = 0; i < fl.loot.roids; i++) {
            const r = G.RES.reduce((a, b) => (S.roids[a] <= S.roids[b] ? a : b));
            S.roids[r]++;
          }
        }
      }
      S.fleets = S.fleets.filter((f) => f !== fl);
      G.log(`🏠 Frota de "${fl.mission.name}" voltou${fl.loot && G.RES.some((r) => fl.loot[r] > 0) ? " com o espólio" : ""}.`);
    }
  }
  // ataques
  const rr = G.maybeRaid();
  if (rr) newReports.push(rr);
  G.refreshContracts(false);
  // missões: marca as que ficaram prontas neste tick (não acumula toast em catch-up offline)
  const ready = G.checkMissions();
  if (ready.length && !S.offline) S._missionsReady = (S._missionsReady || []).concat(ready.map((mi) => mi.id));
  G.save();
  return newReports;
};

// ---------- save ----------
G.save = () => {
  if (!G.S) return;
  try {
    localStorage.setItem(G.SAVE_PREFIX + G.S.slot, JSON.stringify(G.S));
  } catch (e) {
    // relatórios antigos ocupam espaço: corta e tenta de novo
    G.S.reports.length = Math.min(G.S.reports.length, 5);
    try { localStorage.setItem(G.SAVE_PREFIX + G.S.slot, JSON.stringify(G.S)); } catch (e2) { console.error(e2); }
  }
};
G.loadSlot = (slot) => {
  const raw = localStorage.getItem(G.SAVE_PREFIX + slot);
  if (!raw) return false;
  G.S = JSON.parse(raw);
  G.S.slot = slot;
  G.migrateSave(G.S);
  return true;
};

// Migração leve: saves antigos usavam S.upg/S.tier. Converte para S.tech (árvore
// canônica). Garante fundicaoCacas e libera as fábricas de nave até o antigo tier.
G.migrateSave = (S) => {
  if (!S.tech) {
    S.tech = { fundicaoCacas: 1 };
    const tier = S.tier || 1;
    // Classe i (1-based) liberada se tier >= i → marca a fábrica correspondente feita.
    G.CLASSES.forEach((cls, i) => { if (tier >= i + 1) S.tech[G.SHIP_FACTORY[cls]] = 1; });
  }
  delete S.upg; delete S.tier;
  // research antigo trazia kind/level; o novo formato é {key,left,total}.
  if (S.research && (S.research.kind || !G.TECH_BY_KEY[S.research.key])) S.research = null;
  // Filas separadas: um job de construção que estava na fila 'research' migra pra 'building'.
  if (S.building === undefined) S.building = null;
  if (S.research && G.techIsBuilding(S.research.key)) { S.building = S.research; S.research = null; }
  // v1 → v2: tick em tempo real. Reescala os tempos (ticks/4) e ancora o relógio.
  if (!S.v || S.v < 2) {
    const rescale = (job) => { if (job) { job.total = Math.max(1, Math.round(job.total / 4)); job.left = Math.max(1, Math.round(job.left / 4)); } };
    rescale(S.research); rescale(S.building);
    (S.build || []).forEach((b) => { if (b.left) b.left = Math.max(1, Math.round(b.left / 4)); });
    S.lastTickAt = Date.now(); // sem ticks retroativos para saves antigos
    S.v = 2;
  }
  if (!S.lastTickAt) S.lastTickAt = Date.now();
  // Sistema de missões: estrutura + marca como prontas as já cumpridas (saves antigos
  // começam com várias pra coletar). Roda sempre, é idempotente.
  if (!S.flags) S.flags = {};
  if (!S.stats) S.stats = {};
  if (S.stats.contractWins === undefined) S.stats.contractWins = 0;
  if (!S.missions) S.missions = { done: {}, claimed: {}, chaptersClaimed: {}, chapter: G.CHAPTER_IDS[0] };
  const prev = G.S; G.S = S; // checkMissions/mState usam G.S
  G.checkMissions();
  G.maybeAdvanceChapter();
  G.S = prev;
};

// ---------- catch-up pelo relógio ----------
// Avança os ticks devidos desde lastTickAt. Retorna os relatórios gerados.
G.catchUp = (silent) => {
  const S = G.S;
  if (!S) return [];
  const now = Date.now();
  let due = Math.floor((now - S.lastTickAt) / G.TICK_MS);
  if (due <= 0) return [];
  const capped = Math.min(due, G.OFFLINE_CAP_TICKS);
  const reports = [];
  S.offline = !!silent && due > 4; // modo ausência (relatórios resumidos)
  S._offlineRaids = 0; // no máximo 1 ataque por ausência
  // A primeira defesa precisa dos quatro ticks de aviso depois que o jogador voltar.
  for (let i = 0; i < capped; i++) reports.push(...G.advance({ replaying: i + 1 < capped }));
  S.offline = false;
  S.lastTickAt += due * G.TICK_MS; // descarta o excedente além do teto
  G.save();
  return reports;
};
// Milissegundos até o próximo tick (para o contador regressivo).
G.msToNextTick = () => {
  if (!G.S) return G.TICK_MS;
  const elapsed = (Date.now() - G.S.lastTickAt) % G.TICK_MS;
  return G.TICK_MS - elapsed;
};
G.slotInfo = (slot) => {
  const raw = localStorage.getItem(G.SAVE_PREFIX + slot);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    return { name: s.name, race: s.race, tick: s.tick, level: s.level, camp: s.camp };
  } catch { return null; }
};
G.deleteSlot = (slot) => localStorage.removeItem(G.SAVE_PREFIX + slot);
G.exportSave = () => btoa(unescape(encodeURIComponent(JSON.stringify(G.S))));
G.importSave = (txt, slot) => {
  const s = JSON.parse(decodeURIComponent(escape(atob(txt.trim()))));
  if (!s || !s.race || !s.res) throw new Error("save inválido");
  s.slot = slot;
  G.migrateSave(s);
  G.S = s;
  G.save();
};
