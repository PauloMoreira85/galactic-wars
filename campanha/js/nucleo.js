// ===== Núcleo fiel ao Galactic War original (save v3) =====
// Carregado DEPOIS de engine.js e ANTES de missoes.js: substitui as regras do modelo
// antigo de 6 classes pelas do original (naves oficiais, frotas, combustível, roidcap,
// combate oficial, inteligência e sabotagem contra planetas da Campanha).
// engine.js continua cuidando de: tick em tempo real, catch-up offline, missões, save.
window.G = window.G || {};

G.SAVE_VERSION = 3;
G.ROID_PRODUCTION_PER_TICK = 250;
G.STARTING = { res: { metalium: 10000, carbonum: 10000, plutonium: 10000 }, roids: { metalium: 3, carbonum: 2, plutonium: 1 } };
G.NEWBIE_PROTECTION_TICKS = 72;
G.FLEET_SLOTS_MAX = 5;
G.fleetSlotCost = (n) => { const v = 5000 * Math.pow(5, n); return { metalium: v, carbonum: v, plutonium: 0 }; };
G.MORALE_DECAY_EVERY = 5;
G.moraleMult = (m) => 0.7 + 0.003 * Math.max(0, Math.min(100, m == null ? 100 : m));
G.addMorale = (d) => { const S = G.S; S.morale = Math.max(0, Math.min(100, (S.morale == null ? 100 : S.morale) + d)); };

// ---------- compat com o modelo antigo (missões e telas) ----------
G.emptyShips = () => ({});
G.countShips = (m) => G.umap.total(m);
G.shipList = (m) => G.umap.list(m);

// PRNG determinístico por chave (NPCs não mudam ao recarregar)
G.seedRng = (str) => {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

// ---------- novo jogo (igual ao original) ----------
G.newGame = (name, race, slot) => {
  G.S = {
    v: G.SAVE_VERSION, slot, name, race,
    tick: 0, createdAt: Date.now(), lastTickAt: Date.now(),
    res: { ...G.STARTING.res }, roids: { ...G.STARTING.roids },
    tech: {}, research: null, building: null,
    build: [],            // [{name, n, left, total}] cada pedido corre em paralelo
    home: {},             // hangar do planeta {nomeDaNave: qtd}
    fleetSlots: 0, fleets: [], // frotas criadas (máx 5)
    agents: {}, agentQueue: [], sabs: [],
    npc: {}, raids: [], raid: null, ally: null, allyEvents: [],
    morale: 100,
    camp: 0, contracts: [], contractsAt: 0, endlessWins: 0,
    xp: 0, level: 1,
    stats: { wins: 0, losses: 0, killed: 0, lost: 0, raidsHeld: 0, raidsLost: 0, built: 0, contractWins: 0, roidsCaptured: 0, roidsLost: 0, spyOk: 0, sabOk: 0 },
    reports: [], log: [], nextId: 1, flags: {},
    missions: { done: {}, claimed: {}, chaptersClaimed: {}, chapter: G.CHAPTER_IDS[0] },
  };
  G.refreshContracts(true);
  G.log(`Bem-vindo, ${name}. Seu planeta ${G.RACES[race].name} começa com 10.000 de cada recurso e 6 roids. Construa as Indústrias de Naves para fabricar sua primeira frota.`, "good");
  G.save();
};

// ---------- economia ----------
G.prodPerRoid = () => G.ROID_PRODUCTION_PER_TICK;
G.production = () => {
  const b = G.miningBonus(), mm = G.moraleMult(G.S.morale);
  return Object.fromEntries(G.RES.map((r) => [r, Math.floor((G.S.roids[r] * G.ROID_PRODUCTION_PER_TICK + (b[r] || 0)) * mm)]));
};
G.totalRoids = () => G.RES.reduce((t, r) => t + G.S.roids[r], 0);
// Custo do próximo roid: pago no PRÓPRIO recurso do roid, 1.000 × (roids desse recurso + 1).
G.roidCost = (r) => { r = r || "metalium"; const c = { metalium: 0, carbonum: 0, plutonium: 0 }; c[r] = 1000 * ((G.S.roids[r] || 0) + 1); return c; };
G.buyRoid = (r) => {
  if (!G.RES.includes(r)) return false;
  const cost = G.roidCost(r);
  if (!G.canPay(cost)) return false;
  G.pay(cost); G.S.roids[r]++; G.save();
  return true;
};
G.RESOURCE_CAP = 30000000;

// ---------- patente: só cosmética ----------
G.addXp = (n) => {
  const S = G.S;
  S.xp += Math.round(n);
  while (S.xp >= G.xpNext(S.level)) {
    S.xp -= G.xpNext(S.level);
    S.level++;
    G.log(`Promoção: agora você é ${G.rankName(S.level)} (nível ${S.level}).`, "good");
    if (!S.offline) G.soloReward?.("rank", G.rankName(S.level), "Nível "+S.level);
  }
};

// ---------- pontuação (score.ts) ----------
G.allPlayerShips = () => {
  let m = { ...G.S.home };
  for (const f of G.S.fleets) m = G.umap.add(m, f.units);
  return m;
};
G.evolutions = (tech) => Object.values(tech || {}).reduce((t, v) => t + (Number(v) || 0), 0);
G.score = () => {
  const S = G.S;
  const agents = Object.values(S.agents || {}).reduce((a, b) => a + (b || 0), 0);
  const ev = G.evolutions(S.tech);
  return Math.floor(G.fleetScore(G.allPlayerShips()) + (S.res.metalium + S.res.carbonum + S.res.plutonium) / 100 + G.totalRoids() * 250 + agents * 50 + ev * ev * 200);
};

// ---------- estaleiro ----------
G.shipCost = (name) => { const u = G.UNIT[name]; return u ? { metalium: u.m, carbonum: u.c, plutonium: 0 } : { metalium: 0, carbonum: 0, plutonium: 0 }; };
G.raceUnits = () => G.unitsOfRace(G.S.race);
G.canBuildShip = (nameOrCls) => {
  if (G.UNIT[nameOrCls]) return G.UNIT[nameOrCls].race === G.S.race && G.unitUnlocked(G.UNIT[nameOrCls]);
  const code = G.OLD_CLS[nameOrCls] || nameOrCls; // compat: classe antiga
  return G.techLevel(G.CLS_FACTORY[code]) >= 1;
};
G.maxAffordable = (name) => {
  const c = G.shipCost(name);
  const lim = G.RES.filter((r) => c[r] > 0).map((r) => G.S.res[r] / c[r]);
  return lim.length ? Math.max(0, Math.floor(Math.min(...lim))) : 0;
};
G.queueShips = (name, n) => {
  n = Math.floor(n);
  const u = G.UNIT[name];
  if (!u || n < 1 || !G.canBuildShip(name)) return false;
  const cost = G.costMul(G.shipCost(name), n);
  if (!G.canPay(cost)) return false;
  G.pay(cost);
  G.S.build.push({ id: G.S.nextId++, name, n, left: u.ticks, total: u.ticks });
  G.save();
  return true;
};
// Cancelar: devolve proporcional ao tempo que falta (igual ao original).
G.cancelBuild = (i) => {
  const b = G.S.build[i];
  if (!b) return;
  const k = Math.max(0, Math.min(1, b.left / Math.max(1, b.total)));
  G.gain(G.costMul(G.shipCost(b.name), b.n * k));
  G.S.build.splice(i, 1);
  G.save();
};

// ---------- frotas ----------
G.fleetById = (id) => G.S.fleets.find((f) => f.id === +id);
G.fleetsOut = () => G.S.fleets.filter((f) => f.status !== "base");
G.FLEET_STATUS = { base: "No planeta", ida: "Indo", combate: "Em combate", volta: "Voltando", defesa: "Defendendo" };
G.buyFleetSlot = () => {
  const S = G.S;
  if (S.fleetSlots >= G.FLEET_SLOTS_MAX) return false;
  const cost = G.fleetSlotCost(S.fleetSlots);
  if (!G.canPay(cost)) return false;
  G.pay(cost);
  S.fleetSlots++;
  S.fleets.push({ id: S.nextId++, name: `Frota ${S.fleetSlots}`, units: {}, status: "base", left: 0, total: 0, fuel: 0 });
  G.addMorale(10); // criar frota: +10 de moral
  G.log(`Frota ${S.fleetSlots} criada. Transfira naves do hangar para ela.`, "good");
  G.save();
  return true;
};
G.transferShips = (fid, name, n, toFleet) => {
  const S = G.S, f = G.fleetById(fid);
  n = Math.floor(n);
  if (!f || f.status !== "base" || n < 1 || !G.UNIT[name]) return false;
  const from = toFleet ? S.home : f.units, to = toFleet ? f.units : S.home;
  n = Math.min(n, from[name] || 0);
  if (n < 1) return false;
  from[name] -= n; if (from[name] <= 0) delete from[name];
  to[name] = (to[name] || 0) + n;
  G.save();
  return true;
};

// Os destacamentos dos chefes fazem parte da guarnição local. Assim eles
// aparecem nos scans e no replay e são reconstruídos pelas regras do planeta.
G.sectorBosses = {
  s1: { ship:"Ares", formation:{ Artemis:2 }, trait:"Escolta do Galeão",
    hint:"O Galeão traz caças Artemis para cobrir as corvetas. Combine naves que atinjam as duas classes." },
  s2: { ship:"Rainha", formation:{ Rainha:1 }, trait:"Fúria do enxame",
    hint:"A Rainha aumenta o poder de fogo do enxame em 30% enquanto estiver ativa. Leve naves que atinjam naves-mãe." },
  s3: { ship:"Cernunnos", formation:{ Caillech:32, Cerridwen:18 }, trait:"Linha de assimilação",
    hint:"Os caças do Núcleo assimilam caças, corvetas e fragatas. Use o Agente Militar e confira os alvos antes de partir." },
  s4: { ship:"Amon-Rá", formation:{ "Amon-Rá":12, Sekmet:140, Bastet:160 }, trait:"Cerco eletromagnético",
    hint:"O Arauto combina pulsos PEM contra várias classes. Compare a resistência a PEM e leve escoltas para manter a frota em ação." }
};

// ---------- planetas NPC ----------
G.npcBudget = (diff, boss) => 2600 * Math.pow(1.45, diff - 1) * (boss ? 1.5 : 1);
G.npcMaxRank = (diff) => Math.min(6, 1 + Math.floor((diff - 1) / 3));
G.genShips = (race, budget, maxRank, rng, opts = {}) => {
  const pool = G.unitsOfRace(race).filter((u) => !u.roider && G.CLS_RANK[u.classe] <= maxRank && u.qarm > 0);
  const out = {};
  if (!pool.length || budget <= 0) return out;
  // 2 a 4 tipos, com peso maior para as classes mais altas disponíveis
  const picks = [];
  const k = Math.min(pool.length, 2 + Math.floor(rng() * 3));
  const weighted = pool.map((u) => ({ u, w: (1 + G.CLS_RANK[u.classe]) * (0.5 + rng()) })).sort((a, b) => b.w - a.w);
  for (let i = 0; i < k; i++) picks.push(weighted[i].u);
  if (opts.boss) { const top = pool.slice().sort((a, b) => G.CLS_RANK[b.classe] - G.CLS_RANK[a.classe] || (b.m + b.c) - (a.m + a.c))[0]; out[top.nome] = 1; budget -= top.m + top.c; }
  const shares = picks.map(() => 0.5 + rng()), tot = shares.reduce((a, b) => a + b, 0);
  picks.forEach((u, i) => { const n = Math.floor((budget * shares[i] / tot) / (u.m + u.c)); if (n > 0) out[u.nome] = (out[u.nome] || 0) + n; });
  if (!G.umap.total(out)) { const cheap = pool.slice().sort((a, b) => (a.m + a.c) - (b.m + b.c))[0]; out[cheap.nome] = 1; }
  return out;
};
G.makeNpc = (key, spec) => {
  const rng = G.seedRng(key + ":" + spec.diff);
  const fac = G.FACTIONS[spec.faction] || G.FACTIONS.piratas;
  const race = spec.race || fac.race;
  const ships = spec.ships || G.genShips(race, G.npcBudget(spec.diff, spec.boss), G.npcMaxRank(spec.diff), rng, { boss: spec.boss });
  const roidN = 4 + spec.diff * 2;
  const roids = { metalium: Math.ceil(roidN * 0.45), carbonum: Math.ceil(roidN * 0.35), plutonium: Math.max(1, Math.floor(roidN * 0.2)) };
  const r = Math.round(2000 * Math.pow(spec.diff, 1.5));
  return {
    key, name: spec.name, faction: spec.faction, race, diff: spec.diff, boss: !!spec.boss, sector: spec.sector || 0,
    ships, base: { ...ships }, roids, res: { metalium: r, carbonum: r, plutonium: Math.round(r / 2) },
    ce: Math.floor(spec.diff * 1.5) + (spec.boss ? 5 : 0), morale: 100,
    fx: {}, news: [], intel: {}, tech: spec.diff * 2,
  };
};
G.npcScore = (n) => {
  const ev = n.tech || 0;
  return Math.floor(G.fleetScore(n.ships) + (n.res.metalium + n.res.carbonum + n.res.plutonium) / 100 + G.RES.reduce((t, r) => t + n.roids[r], 0) * 250 + (n.ce || 0) * 50 + ev * ev * 200);
};
G.npcCE = (n) => (n.fx.ceHalfUntil > G.S.tick ? Math.floor(n.ce / 2) : n.ce);
G.npcRoids = (n) => G.RES.reduce((t, r) => t + n.roids[r], 0);
G.npcNews = (n, text) => { n.news.unshift({ tick: G.S.tick, text }); if (n.news.length > 8) n.news.length = 8; };
// Planeta NPC do alvo (gerado na primeira vez e guardado no save).
G.npcFor = (t) => {
  const S = G.S;
  if (!S.npc) S.npc = {};
  if (t.kind === "camp") {
    const key = "c" + t.idx;
    if (!S.npc[key]) {
      const cm = G.campaignMission(t.idx);
      const npc = G.makeNpc(key, { name: cm.m.name, faction: cm.sector.faction, diff: cm.m.diff, boss: !!cm.m.boss, sector: cm.sIdx });
      const boss = cm.m.boss && G.sectorBosses[cm.sector.id];
      if (boss) {
        npc.detachment = { ...boss.formation };
        npc.ships = G.umap.add(npc.ships, npc.detachment);
        npc.base = { ...npc.ships };
      }
      S.npc[key] = npc;
    }
    return S.npc[key];
  }
  if (t.kind === "contract") {
    const key = "k" + t.id;
    if (!S.npc[key]) {
      const c = S.contracts.find((x) => x.id === t.id) || t;
      S.npc[key] = G.makeNpc(key, { name: c.name, faction: c.faction, diff: c.diff, sector: G.sectorOfDiff(c.diff) });
    }
    return S.npc[key];
  }
  return null;
};
G.sectorOfDiff = (d) => (d <= 6 ? 0 : d <= 12 ? 1 : d <= 18 ? 2 : 3);
// NPC: produz recursos e reconstrói as naves perdidas (sabotagens atrapalham).
G.npcTick = (n) => {
  const S = G.S;
  let mul = G.moraleMult(n.morale);
  if (n.fx.prodUntil > S.tick) mul *= 1 - (n.fx.prodCut || 0);
  for (const r of G.RES) n.res[r] = Math.min(G.RESOURCE_CAP, n.res[r] + Math.floor(n.roids[r] * G.ROID_PRODUCTION_PER_TICK * mul));
  if (n.done) return;
  if (S.tick % 4 !== 0 || n.fx.delayUntil > S.tick) return;
  for (const name of Object.keys(n.base)) {
    const miss = (n.base[name] || 0) - (n.ships[name] || 0);
    if (miss <= 0) continue;
    const u = G.UNIT[name];
    let k = Math.max(1, Math.ceil(n.base[name] * 0.1 * (n.morale < 50 ? 0.5 : 1)));
    k = Math.min(miss, k, Math.floor(n.res.metalium / u.m || Infinity), Math.floor(n.res.carbonum / Math.max(1, u.c)));
    if (k <= 0) continue;
    n.res.metalium -= k * u.m; n.res.carbonum -= k * u.c;
    n.ships[name] = (n.ships[name] || 0) + k;
  }
};

// ---------- alvos ----------
G.missionFromCampaign = () => {
  const cm = G.campaignMission(G.S.camp);
  if (!cm) return null;
  return { kind: "camp", idx: G.S.camp, name: cm.m.name, faction: cm.sector.faction, diff: cm.m.diff, boss: !!cm.m.boss, sector: cm.sIdx, reward: cm.m.reward, text: cm.m.text };
};
G.targetTravel = (t, units) => G.fleetTec(units) + G.distPenalty(t.sector != null ? t.sector : G.sectorOfDiff(t.diff || 1));
G.campaignBusy = () => G.S.fleets.some((f) => f.mission && f.mission.kind === "camp" && f.mission.idx === G.S.camp && (f.status === "ida" || f.status === "combate"));

// ---------- envio, recall e combustível ----------
G.sendFleet = (fid, target) => {
  const S = G.S;
  // compat: assinatura antiga sendFleet(mission, ships) não existe mais no v3
  if (typeof fid === "object") return false;
  const f = G.fleetById(fid);
  if (!f || f.status !== "base" || !target) return false;
  // Uma janela de envio pode ficar aberta enquanto outra frota chega.
  if (target.kind === "camp" && (target.idx !== S.camp || G.campaignBusy() || !G.missionFromCampaign())) return false;
  if (G.umap.total(f.units) <= 0) return false;
  const fuel = G.fuelCost(f.units);
  if (S.res.plutonium < fuel) return false;
  if (target.kind === "ally") {
    const ev = S.allyEvents.find((e) => e.id === target.eventId);
    if (!ev) return false;
  }
  S.res.plutonium -= fuel;
  const t = G.targetTravel(target, f.units);
  Object.assign(f, { status: "ida", mission: { ...target }, left: t, total: t, fuel, sentTick: S.tick, battleId: null, loot: null });
  if (target.kind === "contract") S.contracts = S.contracts.filter((c) => c.id !== target.id);
  G.log(`${f.name} partiu para "${target.name}". Chega em ${t} tick(s). Combustível: ${G.fmt(fuel)} de Plutonium.`);
  G.save();
  return true;
};
// Recall: no mesmo tick devolve o combustível e a frota fica no planeta.
G.recallFleet = (fid) => {
  const S = G.S, f = G.fleetById(fid);
  if (!f || (f.status !== "ida" && f.status !== "defesa" && f.status !== "combate")) return false;
  if (f.status === "ida" && f.sentTick === S.tick) {
    S.res.plutonium += f.fuel || 0;
    if (f.mission && f.mission.kind === "contract" && f.mission._contract) S.contracts.push(f.mission._contract);
    Object.assign(f, { status: "base", mission: null, left: 0, total: 0, fuel: 0 });
    G.log(`${f.name} cancelou a partida. Combustível devolvido.`);
  } else {
    const back = f.status === "ida" ? Math.max(1, f.total - f.left) : f.total;
    Object.assign(f, { status: "volta", left: back, total: back });
    G.log(`${f.name} recebeu ordem de retorno. Chega em ${back} tick(s).`);
  }
  G.save();
  return true;
};

// ---------- relatórios ----------
G.addReport = (title, battle, win, summary) => {
  const rep = { id: G.S.nextId++, tick: G.S.tick, title, win, battle, summary, seen: false };
  G.S.reports.unshift(rep);
  if (G.S.reports.length > 25) G.S.reports.length = 25;
  return rep;
};
G.playerSide = (units) => ({ label: G.S.name, color: G.RACES[G.S.race].color, race: G.S.race, units });
G.npcSide = (n, units) => ({ label: `${(G.FACTIONS[n.faction] || {}).name || "Inimigo"} · ${n.name}`, color: (G.FACTIONS[n.faction] || {}).color || "#ff6b5a", race: n.race, units });
G.killedOf = (b, side) => G.umap.total(b.totals[side].lost);

// Chegada no alvo: combate oficial de até 3 ticks.
// O resultado do combate fica no relatório. Só a Campanha tem objetivos de escolta.
G.operationSuccess = (race, battle) => {
  if (battle.official === "atacante") return true;
  if (race !== "daharan" || !G.umap.total(battle.finalA)) return false;
  return battle.rounds.some(r => {
    const ships = G.umap.total(r.after.B);
    if (!ships || G.umap.total(r.pem.B) !== ships) return false;
    // Mesmo um planeta esgotado pode ser conquistado. A roider precisa estar
    // operacional na rodada de bloqueio, independentemente do limite de captura.
    return Object.keys(r.after.A).some(k => G.UNIT[k]?.roider && r.after.A[k] > (r.pem.A[k] || 0));
  });
};

G.resolveMission = (f) => {
  const S = G.S, m = f.mission;
  const n = G.npcFor(m);
  // Isolamento: sem isso, os vizinhos do setor mandam 25% das naves do chefe do setor como guarnição.
  let defUnits = { ...n.ships }, allyNote = "";
  if (m.kind === "camp" && n.diff >= 7 && !(n.fx.isolatedUntil > S.tick)) {
    const cm = G.campaignMission(m.idx), sec = cm && cm.sector;
    if (sec && !m.boss) {
      const bossIdx = G.CAMPAIGN.slice(0, cm.sIdx).reduce((t, s) => t + s.missions.length, 0) + sec.missions.length - 1;
      const boss = G.npcFor({ kind: "camp", idx: bossIdx });
      const help = {};
      for (const k in boss.ships) {
        const available = boss.ships[k] - (boss.detachment?.[k] || 0);
        const h = Math.floor(available * 0.25);
        if (h > 0) help[k] = h;
      }
      if (G.umap.total(help)) { defUnits = G.umap.add(defUnits, help); allyNote = `Vizinhos do setor mandaram ${G.fmt(G.umap.total(help))} nave(s) para defender (use Isolamento Militar para impedir).`; }
    }
  }
  const b = G.combat(G.playerSide(f.units), G.npcSide(n, defUnits), { roids: n.roids, defScore: G.npcScore(n) });
  const win = G.operationSuccess(S.race, b);
  const secured = win && b.official !== "atacante";
  if (S.race === "daharan") {
    const peak = Math.max(0, ...b.rounds.map(r => G.umap.total(r.pem.B)));
    S.stats.neutralized = (S.stats.neutralized || 0) + peak;
  }
  // naves do NPC: sobreviventes (a ajuda dos vizinhos volta pra casa sem contar perdas extras)
  const survDef = b.finalB;
  const newShips = {};
  for (const k in n.ships) newShips[k] = Math.min(n.ships[k], survDef[k] || 0);
  n.ships = G.umap.clean(newShips);
  n.roids = b.roidsLeft;
  G.npcNews(n, `Atacado por ${S.name}: ${secured ? "defesa paralisada" : win ? "defesa destruída" : "defesa resistiu"}.`);
  // roids capturados entram na hora
  const got = b.captured, gotN = got.metalium + got.carbonum + got.plutonium;
  for (const r of G.RES) S.roids[r] += got[r];
  S.stats.roidsCaptured = (S.stats.roidsCaptured || 0) + gotN;
  const lost = G.killedOf(b, "A"), killed = G.killedOf(b, "B");
  S.stats.lost += lost; S.stats.killed += killed;
  const lines = [];
  if (secured) lines.push("Objetivo cumprido. A defesa inteira foi paralisada com uma roider em ação.");
  else if (!win && S.race === "daharan") lines.push("Para cumprir o objetivo, paralise toda a defesa em uma rodada com uma roider ativa. Leve escoltas que atinjam as classes da defesa.");
  if (allyNote) lines.push(allyNote);
  if (gotN) lines.push(`Seus roiders capturaram ${gotN} roid(s): ${G.RES.filter((r) => got[r]).map((r) => `${got[r]} de ${G.RES_NAME[r]}`).join(", ")}.`);
  const assim = G.umap.total(b.totals.A.assim);
  if (assim) lines.push(`Assimiladas: ${G.umap.list(b.totals.A.assim)}.`);
  const loot = { metalium: 0, carbonum: 0, plutonium: 0, roids: 0 };
  if (win) {
    S.stats.wins++;
    G.addMorale(5);
    if (m.kind === "contract") S.stats.contractWins = (S.stats.contractWins || 0) + 1;
    if (lost === 0) S.flags.flawlessWin = true;
    const rw = m.reward || {};
    G.RES.forEach((r) => (loot[r] += rw[r] || 0));
    loot.roids += rw.roids || 0;
    G.addXp(m.diff * 12 * (m.boss ? 2 : 1));
    n.done = true;
    if (m.kind === "camp") {
      S.camp = Math.max(S.camp, m.idx + 1);
      const cm = G.campaignMission(m.idx);
      if (m.boss) { lines.push(`Setor "${cm.sector.name}" conquistado.`); G.ctaState().q.push({ k: "setor", sector: cm.sector.name, last: m.idx + 1 >= G.campaignTotal() }); }
      if (S.camp >= G.campaignTotal() && !S.campaignDone) { S.campaignDone = true; lines.push("Campanha concluída. A Zona de Guerra Infinita está aberta nos Contratos."); }
      G.refreshContracts(true);
    } else if (S.camp >= G.campaignTotal()) S.endlessWins++;
  } else {
    S.stats.losses++;
    G.addXp(m.diff * 3);
    if (S.race !== "daharan" && G.umap.total(n.ships)) lines.push(`O planeta ainda tem ${G.fmt(G.umap.total(n.ships))} nave(s). As perdas dele ficam: mande outra onda antes que ele reconstrua.`);
  }
  const title = `${secured ? "Escolta concluída" : win ? "Vitória" : b.official === "defesa" ? "Derrota" : "Combate sem vencedor"}: ${m.name}`;
  const rep = G.addReport(title, b, win, { kind: "ataque", lost, killed, loot, captured: got, lines, enemy: b.start.B, mine: b.start.A, back: b.finalA, target: n.key });
  if (m.kind === "camp") rep.summary.campIndex = m.idx;
  if (win) { const c = G.ctaState(); c.wins++; if (c.q.length) c.last = c.wins; else if (c.wins - c.last >= 3) { c.last = c.wins; rep.summary.cta = true; } }
  f.units = b.finalA;
  f.loot = loot;
  f.battleId = rep.id;
  f.status = "combate";
  f.left = Math.max(1, b.rounds.length);  // fica engajada pelos ticks do combate
  G.log(`${title}. Perdas: ${lost}. Abates: ${killed}.${gotN ? ` Roids capturados: ${gotN}.` : ""}`, win ? "good" : "bad");
  return rep;
};

// ---------- defesa do planeta (ataques NPC) ----------
G.novatoShield = () => !!(G.S && G.S.tick < G.NEWBIE_PROTECTION_TICKS);
G.raidSource = () => {
  const S = G.S;
  const cm = G.campaignMission(Math.min(S.camp, G.campaignTotal() - 1));
  if (S.camp < G.campaignTotal()) {
    const n = G.npcFor({ kind: "camp", idx: S.camp });
    if (n.morale >= 50) return n;
    return null; // moral baixa (Boatos/Intrigas): não ataca
  }
  return G.makeNpc("raid" + S.tick, { name: "Frota errante", faction: G.pick(Object.keys(G.FACTIONS)), diff: G.currentDiff() });
};
G.launchRaid = (n, left) => {
  const S = G.S;
  const rng = G.seedRng("raid" + S.tick + n.key);
  const diff = Math.max(1, n.diff - 1);
  const units = G.genShips(n.race, G.npcBudget(diff) * 0.8, G.npcMaxRank(diff), rng);
  const roider = G.nativeRoider(n.race);
  units[roider] = (units[roider] || 0) + 2 + Math.floor(diff * 1.5);
  const raid = { id: S.nextId++, src: n.key, faction: n.faction, race: n.race, name: n.name, units, left, total: left, diff };
  S.raids.push(raid);
  G.npcNews(n, `Prepara um ataque contra ${S.name}.`);
  return raid;
};
// A defesa obrigatória do capítulo 1 usa o mesmo combate dos demais ataques.
// A missão é verificada pelo progresso salvo, inclusive em carreiras além do tick 72.
G.firstDefensePending = () => !!G.S && !G.S.stats.raidsHeld && !G.missionDone("m011") &&
  G.nextStepMission()?.id === "m011";

function announceRaid(n) {
  const raid = G.launchRaid(n, 4);
  G.S.raid = raid;
  const vis = G.radarVisible(raid.units);
  G.log(`Radar: frota de ${G.FACTIONS[raid.faction].name} vindo atacar seu planeta. ${vis ? `${G.fmt(vis)} nave(s) visíveis.` : "Nenhuma nave visível (invisíveis)."} Chega em ${raid.left} ticks.`, "warn");
  G.toast("Ataque inimigo a caminho", "warn");
}

function startFirstDefense() {
  // Se a moral do alvo estiver baixa, uma patrulha independente assume o ataque.
  const enemy = G.raidSource() || G.makeNpc("patrulha-m011", {
    name: "Patrulha pirata", faction: "piratas", diff: 3,
  });
  announceRaid(enemy);
}

G.retryFirstDefense = () => {
  const s = G.S;
  if (!s || s.paused || s.offline || G.novatoShield() || s.raids.length ||
      !s.flags?.retryDefense || !G.firstDefensePending() || (G.isOwner && !G.isOwner())) return false;
  startFirstDefense();
  G.setFlagNoCheck("radarSeen");
  G.save();
  return true;
};

G.maybeRaid = ({ replaying = false } = {}) => {
  const S = G.S;
  const lesson = !G.novatoShield() && G.firstDefensePending();
  let rep = null;
  for (const raid of [...S.raids]) {
    raid.left--;
    if (raid.left > 0) continue;
    S.raids = S.raids.filter((x) => x !== raid);
    rep = G.resolveRaid(raid) || rep;
  }
  if (lesson && rep) {
    if (!rep.win) G.setFlagNoCheck("retryDefense");
  } else if (lesson && !S.flags.retryDefense) {
    if (!replaying && !S.offline && !S.paused && !S.raids.length) startFirstDefense();
  } else if (!G.novatoShield() && !(S.offline && (S._offlineRaids || 0) >= 1) && S.raids.length === 0 && Math.random() < 0.035) {
    const n = G.raidSource();
    if (n) {
      if (S.offline) {
        G.launchRaid(n, 1);
        S._offlineRaids = (S._offlineRaids || 0) + 1;
      } else announceRaid(n);
    }
  }
  S.raid = S.raids[0] || null;
  return rep;
};
// Reparte sobreviventes entre quem defendeu (proporcional ao que cada um trouxe).
G.splitSurvivors = (contribs, surv) => {
  const out = contribs.map(() => ({}));
  for (const name of Object.keys(surv)) {
    const tot = contribs.reduce((t, c) => t + (c.units[name] || 0), 0);
    let left = surv[name];
    if (tot <= 0) { out[0][name] = (out[0][name] || 0) + left; continue; } // assimiladas vão pro hangar
    contribs.forEach((c, i) => { const k = Math.floor((surv[name] * (c.units[name] || 0)) / tot); if (k > 0) { out[i][name] = k; left -= k; } });
    for (let i = 0; left > 0 && i < contribs.length; i++) if ((contribs[i].units[name] || 0) > 0) { out[i][name] = (out[i][name] || 0) + 1; left--; }
  }
  return out;
};
G.resolveRaid = (raid) => {
  const S = G.S;
  const contribs = [{ id: "home", units: { ...S.home } }];
  for (const f of S.fleets) if (f.status === "base" && G.umap.total(f.units)) contribs.push({ id: f.id, units: { ...f.units } });
  let allyHelp = null;
  if (S.ally && S.ally.unlocked) {
    const h = {}; for (const k in S.ally.units) { const x = Math.floor(S.ally.units[k] * 0.5); if (x > 0) h[k] = x; }
    if (G.umap.total(h)) { allyHelp = h; contribs.push({ id: "ally", units: h }); }
  }
  const def = contribs.reduce((m, c) => G.umap.add(m, c.units), {});
  const src = S.npc[raid.src];
  const atk = { label: `${G.FACTIONS[raid.faction].name} · ${raid.name}`, color: G.FACTIONS[raid.faction].color, race: raid.race, units: raid.units };
  const b = G.combat(atk, { label: S.name, color: G.RACES[S.race].color, race: S.race, units: def }, { roids: S.roids, defScore: G.score() + (allyHelp ? G.fleetScore(allyHelp) : 0) });
  const parts = G.splitSurvivors(contribs, b.finalB);
  S.home = G.umap.clean(parts[0]);
  contribs.forEach((c, i) => {
    if (c.id === "home") return;
    if (c.id === "ally") { S.ally.units = G.umap.add(G.umap.sub(S.ally.units, c.units), parts[i]); return; }
    const f = G.fleetById(c.id); if (f) f.units = G.umap.clean(parts[i]);
  });
  const lostR = G.RES.reduce((t, r) => t + (S.roids[r] - b.roidsLeft[r]), 0);
  S.roids = { ...b.roidsLeft };
  if (src) { for (const r of G.RES) src.roids[r] += b.captured[r]; }
  const held = b.official !== "atacante" && lostR === 0;
  const lost = G.killedOf(b, "B"), killed = G.killedOf(b, "A");
  S.stats.lost += lost; S.stats.killed += killed;
  S.stats.roidsLost = (S.stats.roidsLost || 0) + lostR;
  if (held) {
    S.stats.raidsHeld = (S.stats.raidsHeld || 0) + 1;
    G.addXp(raid.diff * 6);
  } else S.stats.raidsLost = (S.stats.raidsLost || 0) + 1;
  const lines = [];
  if (allyHelp) lines.push(`Seu aliado ${S.ally.name} mandou ${G.fmt(G.umap.total(allyHelp))} nave(s) de guarnição.`);
  if (lostR) lines.push(`Os roiders inimigos capturaram ${lostR} roid(s) do seu planeta.`);
  else lines.push("Nenhum roid perdido.");
  lines.push("No Galactic War a defesa não rouba recursos de quem ataca: o que conta é proteger os roids.");
  const title = held ? `Defesa bem-sucedida: ${G.FACTIONS[raid.faction].name}` : `Planeta atacado: ${G.FACTIONS[raid.faction].name}`;
  const rep = G.addReport(title, b, held, { kind: "defesa", defense: true, lost, killed, lostRoids: lostR, lines, enemy: b.start.A, mine: b.start.B, back: b.finalB, loot: { metalium: 0, carbonum: 0, plutonium: 0, roids: -lostR } });
  G.log(`${title}. Perdas: ${lost}. Abates: ${killed}. Roids perdidos: ${lostR}.`, held ? "good" : "bad");
  return rep;
};

// ---------- aliado NPC (ensina defesa e guarnição) ----------
G.ALLY_UNLOCK_CAMP = 2;
G.ensureAlly = () => {
  const S = G.S;
  if (S.ally && S.ally.unlocked) return;
  if (S.camp < G.ALLY_UNLOCK_CAMP) return;
  const race = S.race === "humanos" ? "daharan" : "humanos";
  const rng = G.seedRng("ally" + S.name);
  S.ally = { unlocked: true, name: "Estação Aurora", race, units: G.genShips(race, G.npcBudget(Math.max(1, G.currentDiff())) * 0.8, G.npcMaxRank(G.currentDiff()), rng), nextEventAt: S.tick + 12 };
  G.log(`Aliança: a ${S.ally.name} (${G.RACES[race].name}) agora é sua aliada. Quando seu planeta for atacado ela manda guarnição, e ela pode pedir a sua ajuda na defesa.`, "good");
};
G.allyTick = () => {
  const S = G.S;
  G.ensureAlly();
  if (!S.ally || !S.ally.unlocked) return;
  if (S.tick % 8 === 0) { // reforço lento até o tamanho da dificuldade atual
    const target = G.npcBudget(Math.max(1, G.currentDiff())) * 0.8;
    if (G.fleetScore(S.ally.units) * 10 < target) {
      const add = G.genShips(S.ally.race, target * 0.1, G.npcMaxRank(G.currentDiff()), G.seedRng("allyadd" + S.tick));
      S.ally.units = G.umap.add(S.ally.units, add);
    }
  }
  if (!S.allyEvents.length && S.tick >= S.ally.nextEventAt) {
    const diff = Math.max(1, G.currentDiff());
    const fac = G.pick(Object.keys(G.FACTIONS).filter((k) => k !== "vazio" || diff >= 19));
    const units = G.genShips(G.FACTIONS[fac].race, G.npcBudget(diff) * 1.1, G.npcMaxRank(diff), G.seedRng("allyev" + S.tick));
    const left = 10 + G.randInt(0, 4);
    const v = 1400 * Math.pow(1.27, diff - 1);
    S.allyEvents.push({ id: S.nextId++, faction: fac, race: G.FACTIONS[fac].race, units, left, total: left, diff, reward: { metalium: Math.round(v * 0.6), carbonum: Math.round(v * 0.45), plutonium: Math.round(v * 0.3) } });
    G.log(`A ${S.ally.name} pede ajuda: ${G.FACTIONS[fac].name} vai atacá-la em ${left} ticks. Mande uma frota em Defesa.`, "warn");
    S.ally.nextEventAt = S.tick + 60;
  }
  for (const ev of [...S.allyEvents]) {
    ev.left--;
    if (ev.left > 0) continue;
    S.allyEvents = S.allyEvents.filter((x) => x !== ev);
    G.resolveAllyEvent(ev);
  }
};
G.resolveAllyEvent = (ev) => {
  const S = G.S;
  const helpers = S.fleets.filter((f) => f.status === "defesa" && f.mission && f.mission.kind === "ally" && f.mission.eventId === ev.id);
  const contribs = [{ id: "ally", units: { ...S.ally.units } }, ...helpers.map((f) => ({ id: f.id, units: { ...f.units } }))];
  const def = contribs.reduce((m, c) => G.umap.add(m, c.units), {});
  const b = G.combat({ label: G.FACTIONS[ev.faction].name, color: G.FACTIONS[ev.faction].color, race: ev.race, units: ev.units },
    { label: helpers.length ? `${S.ally.name} + ${S.name}` : S.ally.name, color: G.RACES[S.race].color, race: S.ally.race, units: def }, { defScore: G.fleetScore(def) + 20000 });
  const parts = G.splitSurvivors(contribs, b.finalB);
  S.ally.units = G.umap.clean(parts[0]);
  const held = b.official !== "atacante";
  helpers.forEach((f, i) => {
    f.units = G.umap.clean(parts[i + 1]);
    f.loot = held ? { ...ev.reward, roids: 0 } : null;
    Object.assign(f, { status: "volta", left: f.total, mission: { ...f.mission } });
  });
  const lost = helpers.reduce((t, f, i) => t + G.umap.total(contribs[i + 1].units) - G.umap.total(f.units), 0);
  if (helpers.length) {
    S.stats.lost += lost; S.stats.killed += G.killedOf(b, "A");
    if (held) { S.stats.allyDefended = (S.stats.allyDefended || 0) + 1; G.addXp(ev.diff * 8); }
    const rep = G.addReport(held ? `Aliado defendido: ${S.ally.name}` : `Aliado derrotado: ${S.ally.name}`, b, held,
      { kind: "aliado", defense: true, lost, killed: G.killedOf(b, "A"), lines: [held ? "A guarnição segurou o ataque. A recompensa volta com a sua frota." : "O inimigo venceu a defesa do aliado."], enemy: b.start.A, mine: b.start.B, back: b.finalB, loot: held ? { ...ev.reward } : {} });
    G.log(rep.title, held ? "good" : "bad");
    return rep;
  }
  G.log(held ? `A ${S.ally.name} se defendeu sozinha.` : `A ${S.ally.name} foi atacada e perdeu naves. Da próxima vez mande uma frota em Defesa.`, held ? "info" : "bad");
  return null;
};

// ---------- inteligência ----------
G.trainAgents = (key, n) => {
  const a = G.AGENT_BY_KEY[key]; n = Math.floor(n);
  if (!a || n < 1 || G.espionageLevel() < a.level) return false;
  const cost = { metalium: a.m * n, carbonum: a.c * n, plutonium: a.p * n };
  if (!G.canPay(cost)) return false;
  G.pay(cost);
  G.S.agentQueue.push({ id: G.S.nextId++, key, n, left: a.ticks, total: a.ticks });
  G.save();
  return true;
};
G.intelTargets = () => {
  const S = G.S, out = [];
  if (S.camp < G.campaignTotal()) { const t = G.missionFromCampaign(); out.push({ t, n: G.npcFor(t) }); }
  for (const c of S.contracts) { const t = { kind: "contract", id: c.id, name: c.name, faction: c.faction, diff: c.diff, reward: c.reward }; out.push({ t, n: G.npcFor(t) }); }
  return out;
};
G.npcByKey = (key) => G.S.npc && G.S.npc[key];
G.spy = (npcKey, type) => {
  const S = G.S, n = G.npcByKey(npcKey), a = G.AGENT_BY_KEY[type];
  if (!n || !a || !G.SPY_KEYS.includes(type)) return null;
  if (G.espionageLevel() < a.level || (S.agents[type] || 0) < 1) return null;
  S.agents[type]--;
  const chance = G.spyChance(S.agents.AE || 0, G.npcCE(n), G.npcRoids(n), n.race, false);
  const ok = Math.random() < chance;
  const data = {};
  if (ok) {
    if (type === "P") Object.assign(data, { race: n.race, score: G.npcScore(n), roids: { ...n.roids }, res: { ...n.res }, ships: G.umap.total(n.ships), ce: G.npcCE(n), morale: n.morale });
    if (type === "M") data.units = { ...n.ships };
    if (type === "T") data.news = n.news.slice(0, 6);
    if (type === "D") data.fleets = [{ name: "Defesa do planeta", units: { ...n.ships } }, ...S.raids.filter((r) => r.src === n.key).map((r) => ({ name: `Ataque contra ${S.name}, chega em ${r.left} tick(s)`, units: { ...r.units } }))];
    n.intel[type] = { tick: S.tick, data };
    S.stats.spyOk = (S.stats.spyOk || 0) + 1;
  }
  const rep = G.addReport(`${ok ? "Espionagem" : "Espionagem falhou"}: ${n.name} (${a.short})`, null, ok, { kind: "espionagem", type, npc: n.key, chance, data, lines: [ok ? `Agente ${a.short} voltou com informações.` : "O agente foi descoberto pela contra-espionagem do alvo."] });
  G.log(`${rep.title}. Chance era ${Math.round(chance * 100)}%.`, ok ? "good" : "bad");
  G.save();
  return rep;
};
G.sabAvailable = (key) => { const d = G.SAB_BY_KEY[key]; return !!d && G.techLevel(d.building) >= 1; };
G.launchSab = (key, npcKey) => {
  const S = G.S, d = G.SAB_BY_KEY[key], n = G.npcByKey(npcKey);
  if (!d || !n || !G.sabAvailable(key)) return false;
  if (S.sabs.some((x) => x.key === key)) return false; // não pode ter duas do mesmo tipo em andamento
  if (S.res.plutonium < d.plut) return false;
  S.res.plutonium -= d.plut;
  S.sabs.push({ id: S.nextId++, key, npc: npcKey, left: d.ticks, total: d.ticks });
  G.log(`Sabotagem "${d.name}" lançada contra ${n.name}. Conclui em ${d.ticks} tick(s).`);
  G.save();
  return true;
};
G.resolveSab = (s) => {
  const S = G.S, d = G.SAB_BY_KEY[s.key], n = G.npcByKey(s.npc);
  if (!d || !n) return null;
  const chance = G.sabChance(s.key, S.agents.AE || 0, S.race, G.npcCE(n), G.npcRoids(n), n.race);
  const ok = Math.random() < chance;
  const lines = [];
  if (ok) {
    S.stats.sabOk = (S.stats.sabOk || 0) + 1;
    G.addMorale(3);
    switch (s.key) {
      case "explosao_mina": n.fx.prodUntil = S.tick + 4; n.fx.prodCut = 0.5; lines.push("Produção do alvo -50% por 4 ticks: ele reconstrói menos naves."); break;
      case "vazamento": n.fx.prodUntil = S.tick + 6; n.fx.prodCut = 0.75; lines.push("Produção do alvo -75% por 6 ticks."); break;
      case "blackout": n.fx.delayUntil = Math.max(n.fx.delayUntil || 0, S.tick + 6); lines.push("A reconstrução de naves do alvo parou por 6 ticks."); break;
      case "virus": n.fx.delayUntil = Math.max(n.fx.delayUntil || 0, S.tick + 16); lines.push("A reconstrução de naves do alvo parou por 16 ticks."); break;
      case "roubo_recursos": {
        const got = {};
        for (const r of G.RES) { got[r] = Math.floor(n.res[r] * 0.15); n.res[r] -= Math.floor(n.res[r] * 0.3); }
        G.gain(got);
        lines.push(`Roubados: ${G.RES.map((r) => `${G.fmt(got[r])} de ${G.RES_NAME[r]}`).join(", ")}. Outros 15% foram destruídos.`);
        break;
      }
      case "forjar_ordem": {
        const rs = S.raids.filter((r) => r.src === n.key);
        S.raids = S.raids.filter((r) => r.src !== n.key);
        lines.push(rs.length ? `${rs.length} frota(s) inimiga(s) que vinham atacar você recuaram.` : "Nenhuma frota do alvo estava em missão: a ordem não teve efeito.");
        break;
      }
      case "roubo_tecnologia": {
        const job = S.research || S.building;
        if (job) { job.left = 1; lines.push(`Tecnologia copiada: ${G.TECH_BY_KEY[job.key].name} conclui no próximo tick.`); }
        else lines.push("Você não tinha pesquisa nem construção em andamento: nada para acelerar.");
        break;
      }
      case "boatos": n.morale = Math.max(0, n.morale - 30); lines.push(`Moral do alvo: ${n.morale}. Com moral abaixo de 50 ele não ataca e reconstrói mais devagar.`); break;
      case "intrigas": n.morale = Math.max(0, n.morale - 60); lines.push(`Moral do alvo: ${n.morale}. Com moral abaixo de 50 ele não ataca e reconstrói mais devagar.`); break;
      case "suborno": n.fx.ceHalfUntil = S.tick + 8; lines.push("Contra-espionagem do alvo pela metade por 8 ticks."); break;
      case "isolamento": n.fx.isolatedUntil = S.tick + 8; lines.push("O alvo não recebe ajuda dos vizinhos por 8 ticks."); break;
    }
    G.npcNews(n, `Sofreu sabotagem: ${d.name}.`);
  } else lines.push("A contra-espionagem do alvo descobriu a operação. O Plutonium foi gasto.");
  const rep = G.addReport(`${ok ? "Sabotagem" : "Sabotagem falhou"}: ${d.name} em ${n.name}`, null, ok, { kind: "sabotagem", key: s.key, npc: n.key, chance, lines });
  G.log(`${rep.title}.`, ok ? "good" : "bad");
  return rep;
};

// ---------- recompensas (naves antigas por classe viram a nave da sua raça) ----------
G.applyReward = (rw) => {
  if (!rw) return;
  G.RES.forEach((r) => { if (rw[r]) G.S.res[r] += rw[r]; });
  if (rw.roids) for (let i = 0; i < rw.roids; i++) { const r = G.RES.reduce((a, b) => (G.S.roids[a] <= G.S.roids[b] ? a : b)); G.S.roids[r]++; }
  if (rw.xp) G.addXp(rw.xp);
  if (rw.ships) for (const c of Object.keys(rw.ships)) {
    const name = G.UNIT[c] ? c : G.repShip(G.S.race, c);
    if (name && rw.ships[c] > 0) G.S.home[name] = (G.S.home[name] || 0) + rw.ships[c];
  }
};

// Uma oportunidade por vez. Só decisões explícitas consomem recursos ou
// provocam um novo ataque. Nenhuma penalidade ao fechar ou deixar pendente.
G.incidentTick = () => {
  const s=G.S;
  if (!s.camp || s.offline || s.incident || s.raids.length || s.allyEvents.length || s.paused) return;
  if (!s.incidentAt) s.incidentAt=s.tick+G.randInt(3,7);
  if (s.tick<s.incidentAt) return;
  const pool=["resgate","campo"];
  if (!G.novatoShield()) pool.push("invasao");
  const kind=G.pick(pool.filter(k=>k!==s.lastIncident));
  s.incident={id:s.nextId++,kind,resource:G.pick(G.RES),tick:s.tick};
  G.toast("Novo sinal recebido. Abra o Diário para decidir.","good");
};
G.respondIncident = (id,action) => {
  const s=G.S, event=s?.incident;
  if (!event || event.id!==id || s.paused || (G.isOwner && !G.isOwner())) return false;
  let message;
  if(action==="skip") message="Sinal arquivado.";
  else if(event.kind==="campo" && action==="mine"){
    s.roids[event.resource]++;
    message="Campo de asteroides · +1 roid de "+G.RES_NAME[event.resource]+".";
  } else if(event.kind==="campo" && action==="sell"){
    G.gain({metalium:3000,carbonum:3000});
    message="Venda do minério · +3.000 de Metalium e Carbonum.";
  } else if(event.kind==="resgate" && action==="rescue"){
    if(s.res.plutonium<1000) return false;
    s.res.plutonium-=1000;
    G.addXp(40);
    message="Tripulação resgatada · +40 XP.";
  } else if(event.kind==="resgate" && action==="relay"){
    G.addXp(10);
    message="Pedido retransmitido à Estação Aurora · +10 XP.";
  } else if(event.kind==="invasao" && action==="intercept"){
    if (G.novatoShield() || s.raids.length || s.allyEvents.length) return false;
    const enemy=G.raidSource();
    if(!enemy) return false;
    s.raid=G.launchRaid(enemy,4);
    message="Você desviou a invasão para seu planeta. Prepare a defesa em 4 ticks.";
  } else return false;
  s.lastIncident=event.kind;
  s.incident=null;
  s.incidentAt=s.tick+G.randInt(18,36);
  G.log(message, action==="intercept"?"warn":"good");
  G.toast(message);
  G.checkMissions();
  G.save();
  return true;
};

// ---------- tick ----------
// A aceleração acompanha a primeira patrulha, inclusive a volta com o espólio.
// Sem evento, o tempo só passa pelo relógio real. Nunca pule um ataque ou
// ultrapasse o fim da proteção inicial.
G.tutorialEvent = () => {
  const s = G.S;
  if (!s || s.paused || s.tick >= G.NEWBIE_PROTECTION_TICKS || s.raids.length || s.allyEvents.length) return null;
  const returning = s.fleets.some(f => f.mission?.kind === "camp" && f.mission.idx === 0 && ["combate","volta"].includes(f.status));
  if (s.camp !== 0 && !(s.camp === 1 && returning)) return null;
  const events = [];
  const add = (job,label) => {
    if (job && Number.isInteger(job.left) && job.left>0) events.push({ticks:job.left,label});
  };
  for (const job of [s.research,s.building]) if (job) add(job,G.TECH_BY_KEY[job.key].name);
  for (const job of s.build) add(job,job.n+" "+job.name+" no hangar");
  for (const job of s.agentQueue) add(job,"Treino de agentes");
  for (const job of s.sabs) add(job,"Fim da preparação");
  for (const f of s.fleets) {
    if (f.status==="ida") add(f,"Chegada de "+f.name);
    if (f.status==="combate") add(f,"Fim do combate");
    if (f.status==="volta") add(f,"Retorno de "+f.name);
  }
  const first = events.sort((a,b)=>a.ticks-b.ticks)[0];
  if (!first || first.ticks+s.tick>G.NEWBIE_PROTECTION_TICKS) return null;
  return { ...first, at:s.tick, simultaneous:events.filter(e=>e.ticks===first.ticks).length };
};

G.advanceTutorial = (at) => {
  const s = G.S, event = G.tutorialEvent();
  if (!event || event.at !== at || (G.isOwner && !G.isOwner())) return [];
  // Resolva primeiro uma virada real que tenha ocorrido entre o desenho e o clique.
  if (Date.now()-s.lastTickAt >= G.TICK_MS) return G.catchUp(false);
  const reports = [];
  for (let i=0; i<event.ticks; i++) {
    reports.push(...G.advance());
    if (reports.length || s.raids.length || s.allyEvents.length) break;
  }
  s.lastTickAt = Date.now();
  G.save();
  return reports;
};

G.advance = (options) => {
  const S = G.S, oldLevel = S.level;
  S.tick++;
  const out = [];
  G.gain(G.production());
  for (const r of G.RES) S.res[r] = Math.min(G.RESOURCE_CAP, S.res[r]);
  if (S.tick % G.MORALE_DECAY_EVERY === 0) G.addMorale(-1);
  ["research", "building"].forEach((q) => {
    const job = S[q];
    if (!job) return;
    job.left--;
    if (job.left <= 0) {
      const t = G.TECH_BY_KEY[job.key];
      S.tech[job.key] = 1;
      if (!S.offline && t) G.soloReward?.(q, t.name, job.key);
      G.addMorale(5);
      G.log(`${t && t.kind === "building" ? "Construção concluída" : "Pesquisa concluída"}: ${t ? t.name : job.key}.`, "good");
      S[q] = null;
    }
  });
  // estaleiro: cada pedido conclui inteiro depois do tempo de construção da nave
  const doneB = [];
  for (const b of S.build) { b.left--; if (b.left <= 0) { S.home[b.name] = (S.home[b.name] || 0) + b.n; S.stats.built += b.n; doneB.push(b); } }
  if (doneB.length) { S.build = S.build.filter((b) => !doneB.includes(b)); G.log(`Naves prontas no hangar: ${doneB.map((b) => `${b.n} ${b.name}`).join(", ")}.`, "good"); }
  // agentes
  const doneA = [];
  for (const q of S.agentQueue) { q.left--; if (q.left <= 0) { S.agents[q.key] = (S.agents[q.key] || 0) + q.n; doneA.push(q); } }
  if (doneA.length) { S.agentQueue = S.agentQueue.filter((q) => !doneA.includes(q)); G.log(`Agentes treinados: ${doneA.map((q) => `${q.n} ${G.AGENT_BY_KEY[q.key].short}`).join(", ")}.`, "good"); }
  // sabotagens
  for (const s of [...S.sabs]) { s.left--; if (s.left <= 0) { S.sabs = S.sabs.filter((x) => x !== s); const r = G.resolveSab(s); if (r) out.push(r); } }
  // NPCs
  for (const k of Object.keys(S.npc || {})) G.npcTick(S.npc[k]);
  // frotas
  for (const f of S.fleets) {
    if (f.status === "base" || f.status === "defesa") continue;
    f.left--;
    if (f.left > 0) continue;
    if (f.status === "ida") {
      if (f.mission.kind === "ally") {
        if (S.allyEvents.some((e) => e.id === f.mission.eventId)) { f.status = "defesa"; G.log(`${f.name} chegou na ${S.ally.name} e está de guarnição.`); }
        else { Object.assign(f, { status: "volta", left: f.total }); G.log(`${f.name} chegou tarde: o ataque à ${S.ally ? S.ally.name : "estação"} já acabou. Voltando.`); }
      } else out.push(G.resolveMission(f));
    } else if (f.status === "combate") {
      Object.assign(f, { status: "volta", left: f.total });
    } else if (f.status === "volta") {
      if (f.loot) {
        G.gain(f.loot);
        for (let i = 0; i < (f.loot.roids || 0); i++) { const r = G.RES.reduce((a, b) => (S.roids[a] <= S.roids[b] ? a : b)); S.roids[r]++; }
      }
      G.log(`${f.name} voltou ao planeta${f.loot && G.RES.some((r) => f.loot[r] > 0) ? " com a recompensa" : ""}.`);
      Object.assign(f, { status: "base", mission: null, left: 0, total: 0, fuel: 0, loot: null });
    }
  }
  G.allyTick();
  const rr = G.maybeRaid(options);
  G.incidentTick();
  if (rr) out.push(rr);
  if (out.length && S.level>oldLevel) {
    const report=out.find(r=>r?.battle);
    if (report) report.summary.promotion = S.level;
  }
  // ataques ao aliado resolvidos dentro do allyTick geram relatório no topo
  G.refreshContracts(false);
  const ready = G.checkMissions();
  if (ready.length && !S.offline) S._missionsReady = (S._missionsReady || []).concat(ready.map((mi) => mi.id));
  G.save();
  return out;
};

G.currentFaction = () => {
  const cm = G.campaignMission(Math.min(G.S.camp, G.campaignTotal() - 1));
  return G.S.camp >= G.campaignTotal() ? G.pick(Object.keys(G.FACTIONS)) : cm.sector.faction;
};

// ---------- migração v2 -> v3 ----------
// v2 tinha 6 classes genéricas ({caca: n...}) em S.home e frotas em missão.
// v3: cada classe vira a nave representante da raça, 1 frota grátis, recursos ajustados.
G.convertOldShips = (race, m) => {
  const out = {};
  for (const c of Object.keys(m || {})) {
    if (G.UNIT[c]) { out[c] = (out[c] || 0) + m[c]; continue; }
    const name = G.repShip(race, c);
    if (name && m[c] > 0) out[name] = (out[name] || 0) + m[c];
  }
  return out;
};
const _migrateV2 = G.migrateSave;
G.migrateSave = (S) => {
  _migrateV2(S);
  if (S.v >= 3) { // saves v3: só garante campos
    S.npc = S.npc || {}; S.raids = S.raids || []; S.allyEvents = S.allyEvents || []; S.agents = S.agents || {}; S.agentQueue = S.agentQueue || []; S.sabs = S.sabs || [];
    if (S.morale == null) S.morale = 100;
    return;
  }
  const race = S.race;
  let home = G.convertOldShips(race, S.home);
  // frotas em missão no v2 voltam para o hangar (a missão é cancelada; o combustível não existia)
  for (const f of S.fleets || []) home = G.umap.add(home, G.convertOldShips(race, f.ships));
  // fila do estaleiro: cada pedido vira a nave equivalente com o tempo novo
  const build = [];
  for (const b of S.build || []) {
    const name = G.repShip(race, b.cls);
    if (name && b.n > 0) build.push({ id: S.nextId++, name, n: b.n, left: G.UNIT[name].ticks, total: G.UNIT[name].ticks });
  }
  // recursos: Plutonium que antes ia pro custo das naves vira combustível; patente deixa de dar bônus
  S.res = { metalium: Math.floor(S.res.metalium || 0), carbonum: Math.floor(S.res.carbonum || 0), plutonium: Math.floor(S.res.plutonium || 0) };
  // a fábrica de caças vinha pronta no v2: quem tinha continua com ela (não tira o que já foi construído)
  S.home = home;
  S.build = build;
  S.fleetSlots = 1;
  S.fleets = [{ id: S.nextId++, name: "Frota 1", units: {}, status: "base", left: 0, total: 0, fuel: 0 }];
  S.agents = {}; S.agentQueue = []; S.sabs = []; S.npc = {}; S.raids = []; S.raid = null; S.ally = null; S.allyEvents = [];
  S.morale = 100;
  (S.reports || []).forEach((r) => { if (r.battle) r.battle = null; r.legacy = true; });
  S.contracts = []; S.contractsAt = -99;
  S.v = 3;
  S.migratedFromV2 = true;
  const prev = G.S; G.S = S;
  G.refreshContracts(true);
  G.log("Seu save foi convertido para as regras do Galactic War original: naves oficiais da sua raça, 1 frota grátis, Plutonium como combustível. Monte a frota em Frotas antes de atacar.", "good");
  G.S = prev;
};
