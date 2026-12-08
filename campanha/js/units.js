// ===== Naves oficiais do Galactic War (porte de unitTable.ts + catalog.ts + travel.ts) =====
// 60 naves, 12 por raça. Custo só Metalium e Carbonum (Plutonium nunca entra no custo).
// Plutonium é combustível: cada nave gasta `comb` ao sair em missão.
window.G = window.G || {};

// Classes oficiais (códigos do original). Roider é a nave que captura roids (tipo Roider).
G.CLS = ["Ca", "Co", "Fr", "De", "Cr", "Na"];
G.CLS_LABEL = { Ca: "Caça", Co: "Corveta", Fr: "Fragata", De: "Destroyer", Cr: "Cruzador", Na: "Nave-mãe", Ro: "Roider" };
G.CLS_RANK = { Ro: 0, Ca: 1, Co: 2, Fr: 3, De: 4, Cr: 5, Na: 6 };
// Classe -> construção (trilha Naves) que habilita a fabricação.
G.CLS_FACTORY = { Ca: "fundicaoCacas", Co: "producaoCorvetas", Fr: "montagemFragatas", De: "fabricaDestroyers", Cr: "industriaCruzadores", Na: "estaleirosOrbitais" };
// Ponte com o modelo antigo de 6 classes (saves v2 e textos de missão).
G.OLD_CLS = { caca: "Ca", corveta: "Co", fragata: "Fr", destroyer: "De", cruzador: "Cr", navemae: "Na" };
G.TIPO_LABEL = { Normal: "Normal", PEM: "PEM", Invisivel: "Invisível", Assimiladora: "Assimiladora", Inseto: "Inseto", Roider: "Roider" };

// [nome, classe, [alvos], ini, agi, varm, qarm, pfog, fusel, rp, m, c, p, ticks, comb, tec, tipo]
G._UNIT_RAW = [
  ["humanos", [
    ["Artemis", "Ca", ["Co", "Ca"], 15, 35, 35, 3, 2, 6, 45, 1300, 0, 0, 4, 10, 2, "Normal"],
    ["Perseu", "Co", ["Fr"], 37, 25, 32, 6, 3, 15, 55, 2400, 250, 0, 8, 20, 3, "Normal"],
    ["Ares", "Co", ["De", "Cr"], 41, 25, 18, 5, 5, 16, 60, 2100, 750, 0, 8, 25, 3, "Normal"],
    ["Deméter", "Fr", ["Co"], 53, 28, 40, 5, 5, 45, 65, 3200, 2500, 0, 12, 65, 4, "Normal"],
    ["Vulcano", "Fr", ["Cr", "Na"], 57, 22, 23, 4, 7, 45, 70, 4000, 1500, 0, 12, 80, 4, "Normal"],
    ["Hera", "Fr", ["Ro"], 99, 25, 1, 1, 1, 50, 55, 3200, 1700, 0, 12, 95, 4, "Roider"],
    ["Tanatos", "De", ["Ca", "Co"], 29, 23, 48, 12, 3, 67, 70, 4000, 8000, 0, 16, 135, 4, "Normal"],
    ["Netuno", "De", ["Ro"], 99, 17, 1, 2, 1, 55, 75, 10000, 2000, 0, 16, 175, 4, "Roider"],
    ["Hermes", "Cr", ["De", "Fr"], 75, 13, 22, 10, 17, 180, 70, 15000, 10000, 0, 20, 225, 5, "Normal"],
    ["Apolo", "Cr", ["Co"], 73, 10, 30, 21, 10, 200, 75, 22000, 8000, 0, 20, 350, 5, "Normal"],
    ["Hercules", "Na", ["Fr"], 83, 12, 15, 20, 27, 380, 90, 30000, 24000, 0, 24, 400, 5, "Normal"],
    ["Zeus", "Na", ["Na", "Cr"], 85, 5, 10, 20, 40, 450, 95, 70000, 16000, 0, 24, 700, 5, "Normal"],
  ]],
  ["daharan", [
    ["Osíris", "Ca", ["Co"], 2, 35, 0, 1, 0, 6, 40, 0, 1000, 0, 4, 10, 2, "PEM"],
    ["Isis", "Ca", ["Ca"], 1, 35, 0, 2, 0, 6, 45, 1000, 250, 0, 4, 10, 2, "PEM"],
    ["Hórus", "Co", ["Fr"], 4, 22, 0, 2, 0, 20, 50, 1750, 1500, 0, 8, 20, 3, "PEM"],
    ["Geb", "Co", ["De", "Cr"], 3, 22, 0, 1, 0, 20, 60, 1900, 1400, 0, 8, 40, 3, "PEM"],
    ["Seth", "Fr", ["Ro"], 99, 25, 1, 1, 1, 25, 65, 2350, 2000, 0, 12, 25, 4, "Roider"],
    ["Bastet", "Fr", ["Ca", "Co"], 5, 22, 0, 7, 0, 40, 70, 3750, 3250, 0, 12, 85, 4, "PEM"],
    ["Nut", "De", ["Fr"], 7, 20, 0, 6, 0, 55, 70, 7000, 4000, 0, 16, 160, 4, "PEM"],
    ["Sekmet", "Cr", ["Cr", "De"], 8, 14, 0, 8, 0, 185, 70, 16000, 12000, 0, 20, 320, 5, "PEM"],
    ["Anúbis", "Cr", ["Co", "Ca"], 6, 10, 0, 25, 0, 190, 75, 20000, 7000, 0, 20, 340, 5, "PEM"],
    ["Thoth", "Cr", ["Ro"], 99, 10, 1, 3, 1, 125, 80, 18000, 12500, 0, 20, 400, 5, "Roider"],
    ["Néftis", "Na", ["Na", "Cr"], 9, 5, 0, 20, 0, 300, 95, 45000, 35000, 0, 24, 700, 5, "PEM"],
    ["Amon-Rá", "Na", ["Co", "Ca"], 10, 5, 0, 95, 0, 350, 95, 50000, 36000, 0, 24, 750, 5, "PEM"],
  ]],
  ["rakshasa", [
    ["Thor", "Ca", ["Ca", "Co"], 13, 40, 45, 3, 2, 3, 30, 1200, 0, 0, 4, 10, 2, "Invisivel"],
    ["Njord", "Ca", ["Fr"], 17, 35, 30, 3, 5, 3, 25, 1200, 500, 0, 4, 10, 2, "Invisivel"],
    ["Heimdall", "Ca", ["De"], 19, 30, 30, 3, 5, 3, 30, 750, 1050, 0, 4, 10, 2, "Invisivel"],
    ["Attila", "Co", ["Co", "Ca"], 31, 28, 35, 5, 4, 12, 50, 1500, 1200, 0, 8, 20, 3, "Invisivel"],
    ["Hela", "Co", ["Ro"], 99, 32, 1, 1, 1, 9, 45, 1100, 1400, 0, 8, 25, 3, "Roider"],
    ["Fenrir", "Co", ["Cr", "Na"], 39, 32, 24, 5, 8, 10, 50, 2100, 1000, 0, 8, 35, 3, "Invisivel"],
    ["Loki", "Fr", ["De"], 49, 30, 32, 7, 7, 30, 70, 4500, 3000, 0, 12, 65, 4, "Invisivel"],
    ["Freya", "Fr", ["Cr"], 55, 25, 20, 9, 6, 35, 60, 4250, 3250, 0, 12, 75, 4, "Invisivel"],
    ["Vidar", "De", ["Ro"], 99, 20, 1, 2, 1, 50, 70, 10000, 2000, 0, 16, 175, 4, "Roider"],
    ["Baldur", "De", ["De", "Fr"], 63, 20, 35, 6, 9, 75, 65, 5000, 7000, 0, 16, 165, 4, "Invisivel"],
    ["Tyr", "Cr", ["Na", "Cr"], 69, 18, 25, 13, 25, 140, 70, 19000, 12500, 0, 20, 360, 5, "Invisivel"],
    ["Odin", "Na", ["Co", "Fr"], 79, 7, 36, 120, 4, 325, 90, 45000, 35000, 0, 24, 750, 5, "Invisivel"],
  ]],
  ["mech", [
    ["Caillech", "Ca", ["Ca"], 25, 25, 35, 3, 2, 7, 25, 800, 500, 0, 4, 10, 2, "Assimiladora"],
    ["Cerridwen", "Ca", ["Fr", "Co"], 27, 30, 30, 3, 5, 5, 25, 500, 800, 0, 4, 10, 2, "Assimiladora"],
    ["Gwynn", "Co", ["Co"], 43, 20, 30, 5, 6, 25, 60, 1750, 2500, 0, 8, 75, 3, "Assimiladora"],
    ["Badb", "Co", ["De", "Fr"], 45, 20, 22, 6, 6, 25, 65, 2500, 1750, 0, 8, 66, 3, "Assimiladora"],
    ["Smertrios", "Fr", ["Ro"], 99, 20, 1, 1, 1, 30, 65, 1800, 1800, 0, 12, 125, 4, "Roider"],
    ["Lugh", "Fr", ["Ca", "Co"], 59, 25, 30, 5, 5, 35, 55, 2750, 1750, 0, 12, 40, 4, "Assimiladora"],
    ["Morrigan", "Fr", ["Fr"], 61, 20, 34, 9, 6, 45, 65, 4000, 4000, 0, 12, 95, 4, "Assimiladora"],
    ["Fea", "De", ["Cr", "Na"], 67, 20, 17, 7, 18, 80, 75, 10000, 6000, 0, 16, 140, 4, "Assimiladora"],
    ["Macha", "De", ["De"], 65, 15, 23, 13, 8, 80, 65, 8500, 9500, 0, 16, 195, 4, "Assimiladora"],
    ["Scathach", "Cr", ["Cr"], 77, 10, 23, 7, 34, 165, 70, 11000, 13000, 0, 20, 420, 5, "Assimiladora"],
    ["Danu", "Na", ["Na", "Cr"], 89, 6, 10, 10, 35, 325, 90, 28500, 25500, 0, 24, 700, 5, "Assimiladora"],
    ["Cernunnos", "Na", ["Fr", "De"], 87, 5, 40, 45, 7, 355, 90, 35000, 32000, 0, 24, 800, 5, "Assimiladora"],
  ]],
  ["insecta", [
    ["Formiga", "Ca", ["Ca", "Co"], 11, 25, 32, 2, 1, 1, 5, 250, 250, 0, 4, 6, 2, "Inseto"],
    ["Abelha", "Ca", ["Cr", "Na"], 23, 30, 20, 1, 6, 5, 10, 200, 360, 0, 4, 15, 2, "Inseto"],
    ["Vespa", "Ca", ["De"], 21, 38, 28, 3, 3, 1, 15, 400, 400, 0, 4, 6, 2, "Inseto"],
    ["Mosca", "Co", ["Fr"], 35, 20, 35, 4, 5, 16, 35, 1000, 1500, 0, 8, 25, 3, "Inseto"],
    ["Besouro", "Co", ["Ro"], 99, 25, 1, 1, 1, 11, 45, 1000, 1250, 0, 8, 35, 3, "Roider"],
    ["Mosquito", "Co", ["Co", "Ca"], 33, 25, 35, 7, 3, 11, 40, 1250, 1000, 0, 8, 45, 3, "Inseto"],
    ["Aranha", "Fr", ["De", "Fr"], 51, 25, 30, 12, 4, 35, 65, 2000, 4000, 0, 12, 100, 4, "Inseto"],
    ["Louva-a-Deus", "Cr", ["Ro"], 99, 13, 1, 3, 1, 125, 70, 16000, 11500, 0, 20, 400, 5, "Roider"],
    ["Escorpião", "Cr", ["De"], 71, 13, 15, 15, 20, 160, 75, 10000, 13000, 0, 20, 350, 5, "Inseto"],
    ["Cupim", "Na", ["Na", "Cr"], 81, 26, 20, 15, 30, 250, 85, 12000, 20000, 0, 24, 750, 5, "Inseto"],
    ["Gafanhoto", "Na", ["Ca", "Co"], 47, 20, 35, 40, 5, 280, 90, 15000, 20000, 0, 24, 650, 5, "Inseto"],
    ["Rainha", "Na", [], 91, 7, 0, 0, 0, 300, 90, 20000, 35000, 0, 24, 1000, 5, "Inseto"],
  ]],];

// Tempo de construção: ticks oficiais ÷ 4 (tick da Campanha = 30 s). Mínimo 1.
G.SHIP_TICK_SCALE = 4;
G.slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
G.UNITS = [];
for (const [race, rows] of G._UNIT_RAW) {
  for (const d of rows) {
    G.UNITS.push({
      nome: d[0], race, classe: d[1], alvos: d[2],
      ini: d[3], agi: d[4], varm: d[5], qarm: d[6], pfog: d[7], fusel: d[8], rp: d[9],
      m: d[10], c: d[11], p: 0, // regra canônica: nave nunca custa Plutonium
      ticksOrig: d[13], ticks: Math.max(1, Math.ceil(d[13] / G.SHIP_TICK_SCALE)),
      comb: d[14], tec: d[15], tipo: d[16], roider: d[16] === "Roider", slug: G.slug(d[0]),
    });
  }
}
delete G._UNIT_RAW;
G.UNIT = Object.fromEntries(G.UNITS.map((u) => [u.nome, u]));
G.unit = (name) => G.UNIT[name];
G.unitsOfRace = (race) => G.UNITS.filter((u) => u.race === race);

// Roider nativo = roider de classe mais baixa da raça. Sempre liberado (não exige fábrica).
G.nativeRoider = (race) => {
  const r = G.unitsOfRace(race).filter((u) => u.roider).sort((a, b) => G.CLS_RANK[a.classe] - G.CLS_RANK[b.classe]);
  return r.length ? r[0].nome : null;
};
G.unitUnlocked = (u, techLevelFn) => {
  if (!u) return false;
  if (u.roider && u.nome === G.nativeRoider(u.race)) return true;
  return (techLevelFn || G.techLevel)(G.CLS_FACTORY[u.classe]) >= 1;
};

// Nave "representante" de cada classe por raça (usada na migração v2 -> v3 e nas
// recompensas antigas de missão que davam "N fragatas"). Sempre uma nave de combate
// da própria classe. Insecta não tem Destroyer: usa a Aranha (Fragata que mira Destroyer).
G.REP_SHIP = {
  humanos:  { Ca: "Artemis", Co: "Perseu", Fr: "Deméter", De: "Tanatos", Cr: "Hermes", Na: "Hercules" },
  daharan:  { Ca: "Osíris", Co: "Hórus", Fr: "Bastet", De: "Nut", Cr: "Sekmet", Na: "Néftis" },
  rakshasa: { Ca: "Thor", Co: "Attila", Fr: "Freya", De: "Baldur", Cr: "Tyr", Na: "Odin" },
  mech:     { Ca: "Caillech", Co: "Gwynn", Fr: "Lugh", De: "Fea", Cr: "Scathach", Na: "Danu" },
  insecta:  { Ca: "Formiga", Co: "Mosca", Fr: "Aranha", De: "Aranha", Cr: "Escorpião", Na: "Cupim" },
};
G.repShip = (race, cls) => {
  const code = G.OLD_CLS[cls] || cls;
  return (G.REP_SHIP[race] || G.REP_SHIP.humanos)[code];
};

// ---------- mapas de unidades {nome: qtd} ----------
G.umap = {
  total: (m) => Object.values(m || {}).reduce((t, n) => t + (n > 0 ? n : 0), 0),
  add: (a, b) => { const o = { ...(a || {}) }; for (const k in b || {}) o[k] = (o[k] || 0) + (b[k] || 0); return G.umap.clean(o); },
  sub: (a, b) => { const o = { ...(a || {}) }; for (const k in b || {}) o[k] = (o[k] || 0) - (b[k] || 0); return G.umap.clean(o); },
  clean: (m) => { const o = {}; for (const k in m || {}) if ((m[k] || 0) > 0) o[k] = Math.floor(m[k]); return o; },
  has: (a, b) => Object.keys(b || {}).every((k) => (a[k] || 0) >= (b[k] || 0)),
  // nomes ordenados por classe (caça -> nave-mãe) e depois pelo nome
  names: (m) => Object.keys(m || {}).filter((k) => m[k] > 0 && G.UNIT[k]).sort((a, b) => G.CLS_RANK[G.UNIT[a].classe] - G.CLS_RANK[G.UNIT[b].classe] || a.localeCompare(b)),
  byClass: (m, code) => Object.keys(m || {}).reduce((t, k) => t + (G.UNIT[k] && G.UNIT[k].classe === code ? m[k] : 0), 0),
  list: (m) => G.umap.names(m).map((k) => `${G.fmt(m[k])} ${k}`).join(", ") || "nenhuma",
};
// pontuação das naves (canon: (m+c) × 0,1). combat = sem roiders.
G.fleetScore = (m) => Object.keys(m || {}).reduce((t, k) => t + (G.UNIT[k] ? (m[k] || 0) * (G.UNIT[k].m + G.UNIT[k].c) * 0.1 : 0), 0);
G.combatScore = (m) => Object.keys(m || {}).reduce((t, k) => t + (G.UNIT[k] && !G.UNIT[k].roider ? (m[k] || 0) * (G.UNIT[k].m + G.UNIT[k].c) * 0.1 : 0), 0);
// combustível (Plutonium) de uma frota = soma de comb × quantidade
G.fuelCost = (m) => Object.keys(m || {}).reduce((t, k) => t + (G.UNIT[k] ? (m[k] || 0) * G.UNIT[k].comb : 0), 0);
// capacidade de captura: cada roider ativo carrega `qarm` roids por tick
G.raidCapacity = (m) => Object.keys(m || {}).reduce((t, k) => t + (G.UNIT[k] && G.UNIT[k].roider ? (m[k] || 0) * G.UNIT[k].qarm : 0), 0);
// naves invisíveis (Rakshasa) não aparecem no radar
G.radarVisible = (m) => Object.keys(m || {}).reduce((t, k) => t + (G.UNIT[k] && G.UNIT[k].tipo !== "Invisivel" ? m[k] || 0 : 0), 0);

// ---------- viagem (travel.ts, com os 4 níveis de Deslocamento) ----------
// Redução TOTAL: vale a maior construção que o jogador tem (não soma).
G.TRAVEL_STEPS = [["reatorHiperespaco", 4], ["estabilizadorVortex", 3], ["reguladorPortais", 2], ["geradorSubvacuo", 1]];
G.travelReduction = () => { for (const [k, r] of G.TRAVEL_STEPS) if (G.techLevel(k) >= 1) return r; return 0; };
// TEC base = TEC da tabela + 4: com as 4 construções a nave chega no TEC oficial.
G.BASE_TEC = { Ca: 6, Co: 7, Fr: 8, De: 8, Cr: 9, Na: 9 };
G.effectiveTec = (classe, red) => Math.max(1, G.BASE_TEC[classe] - Math.min(4, Math.max(0, red)));
G.fleetTec = (m, red = G.travelReduction()) => {
  let mx = 0;
  for (const k of Object.keys(m || {})) if (m[k] > 0 && G.UNIT[k]) mx = Math.max(mx, G.effectiveTec(G.UNIT[k].classe, red));
  return mx || 1;
};
// distância dentro da Campanha: mesmo setor do seu planeta 0, setor vizinho +2, longe +4
G.distPenalty = (sectorIdx) => (sectorIdx <= 0 ? 0 : sectorIdx === 1 ? 2 : 4);

// ---------- arte ----------
// Todas as 60 naves têm sprite visto de cima em assets/naves/top/<slug>.webp (nariz para a direita)
// e foto em assets/naves/foto/<slug>.webp. 30 vieram do viewer 2D; as outras 30 foram geradas
// a partir da arte oficial (galacticwar.com.br/art/ships/<slug>.png), giradas para o nariz ficar à frente.
G.SHIP_ART_BASE = "assets/naves/";
G.shipFotoUrl = (name) => (G.UNIT[name] ? `${G.SHIP_ART_BASE}foto/${G.UNIT[name].slug}.webp` : "");
G.shipTop = (name) => (G.UNIT[name] ? `${G.SHIP_ART_BASE}top/${G.UNIT[name].slug}.webp` : "");
G.shipOfficialArt = (name) => (G.UNIT[name] ? `https://galacticwar.com.br/art/ships/${G.UNIT[name].slug}.png` : "");
