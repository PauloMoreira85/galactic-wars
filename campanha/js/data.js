// ===== Dados estáticos do jogo (universo Galactic War) =====
window.G = window.G || {};

// Afunilamento: a Campanha Solo é o chamariz. Estes links puxam o jogador pro
// multiplayer — primeiro o RUR (round rápido), depois o round clássico.
G.LINKS = {
  rur: "https://rur.galacticwar.com.br/jogar?tab=cadastro",
  round: "https://galacticwar.com.br/",
  site: "https://galacticwar.com.br/",
  forum: "https://forum.galacticwar.com.br/",
  whatsapp: "https://chat.whatsapp.com/Jsk9vvRbLHs41oSG8YWSkT",
};

// Acrescenta UTMs a uma URL (funciona com ou sem query string já existente).
G.utm = (url, campaign) => {
  try {
    const u = new URL(url);
    u.searchParams.set("utm_source", "campanha");
    u.searchParams.set("utm_medium", "cta");
    u.searchParams.set("utm_campaign", campaign);
    return u.toString();
  } catch (e) { return url; }
};

G.RES = ["metalium", "carbonum", "plutonium"];
G.RES_NAME = { metalium: "Metalium", carbonum: "Carbonum", plutonium: "Plutonium" };
G.RES_SHORT = { metalium: "M", carbonum: "C", plutonium: "P" };

G.RACES = {
  humanos: {
    name: "Humanos", tagline: "Naves resistentes (+30% casco)",
    lore: "Engenharia robusta e blindagem pesada. A raça mais equilibrada — perfeita para começar.",
    hull: 1.3, cost: 1, firstStrike: false, disable: false, stealth: false, assimilate: false,
    color: "#5aa9ff",
  },
  daharan: {
    name: "Daharan", tagline: "PEM: paralisam o inimigo e atiram primeiro",
    lore: "Pacifistas que dominam o Pulso Eletro-Magnético. Naves paralisadas viram sucata recuperada após a vitória.",
    hull: 1, cost: 1, firstStrike: true, disable: true, stealth: false, assimilate: false,
    color: "#f3c84b",
  },
  rakshasa: {
    name: "Rakshasa", tagline: "Furtivos: emboscam no 1º turno, +15% ataque",
    lore: "Mestres da furtividade. O inimigo não os vê chegar — o primeiro turno de toda batalha é deles.",
    hull: 0.9, cost: 1, firstStrike: false, disable: false, stealth: true, assimilate: false, atk: 1.15,
    color: "#b07cff",
  },
  mech: {
    name: "c-Mech", tagline: "Assimilam naves inimigas destruídas",
    lore: "Máquinas auto-replicantes. Cada nave inimiga destruída tem chance de ser assimilada para a sua frota.",
    hull: 1, cost: 1.15, firstStrike: false, disable: false, stealth: false, assimilate: true,
    color: "#5fe0c0",
  },
  insecta: {
    name: "Insecta", tagline: "Frágeis (-40% casco) e baratíssimas (-50% custo)",
    lore: "O enxame. Cada nave é descartável, mas a força está no número esmagador.",
    hull: 0.6, cost: 0.5, firstStrike: false, disable: false, stealth: false, assimilate: false,
    color: "#8fdc4a",
  },
};
G.RACE_KEYS = Object.keys(G.RACES);

G.CLASSES = ["caca", "corveta", "fragata", "destroyer", "cruzador", "navemae"];
G.CLASS_NAME = {
  caca: "Caça", corveta: "Corveta", fragata: "Fragata",
  destroyer: "Destroyer", cruzador: "Cruzador", navemae: "Nave-mãe",
};
G.SHIP = {
  caca:      { atk: 5,   hull: 10,  shield: 2,   cost: { metalium: 1000,   carbonum: 400,   plutonium: 0 },     ticks: 1 },
  corveta:   { atk: 12,  hull: 25,  shield: 8,   cost: { metalium: 2400,   carbonum: 1200,  plutonium: 200 },   ticks: 2 },
  fragata:   { atk: 30,  hull: 60,  shield: 20,  cost: { metalium: 6000,   carbonum: 3000,  plutonium: 800 },   ticks: 3 },
  destroyer: { atk: 70,  hull: 140, shield: 50,  cost: { metalium: 14000,  carbonum: 8000,  plutonium: 2400 },  ticks: 4 },
  cruzador:  { atk: 150, hull: 320, shield: 110, cost: { metalium: 32000,  carbonum: 18000, plutonium: 6000 },  ticks: 6 },
  navemae:   { atk: 400, hull: 900, shield: 320, cost: { metalium: 100000, carbonum: 60000, plutonium: 24000 }, ticks: 10 },
};
G.SHIP_NAMES = {
  humanos:  { caca: "Hermes", corveta: "Apolo", fragata: "Ares", destroyer: "Tânatos", cruzador: "Vulcano", navemae: "Hades" },
  rakshasa: { caca: "Loki", corveta: "Heimdall", fragata: "Njord", destroyer: "Frigg", cruzador: "Thor", navemae: "Odin" },
  daharan:  { caca: "Bastet", corveta: "Tóth", fragata: "Hórus", destroyer: "Set", cruzador: "Anúbis", navemae: "Rá" },
  insecta:  { caca: "Formiga", corveta: "Vespa", fragata: "Gafanhoto", destroyer: "Louva-Deus", cruzador: "Escorpião", navemae: "Rainha" },
  mech:     { caca: "Autômato", corveta: "Sentinela", fragata: "Forja", destroyer: "Titã", cruzador: "Colosso", navemae: "Núcleo-Mãe" },
  piratas:  { caca: "Saqueador", corveta: "Corsário", fragata: "Bucaneiro", destroyer: "Flibusteiro", cruzador: "Galeão", navemae: "Leviatã" },
  vazio:    { caca: "Sombra", corveta: "Eco", fragata: "Espectro", destroyer: "Abismo", cruzador: "Eclipse", navemae: "Arauto do Vazio" },
};
G.shipName = (race, cls) => (G.SHIP_NAMES[race] || G.SHIP_NAMES.piratas)[cls];

// Facções inimigas (controladas pelo computador)
G.FACTIONS = {
  piratas:  { name: "Piratas do Cinturão", hull: 1, disable: false, firstStrike: false, stealth: false, assimilate: false, color: "#ff6b5a" },
  insecta:  { name: "Enxame Insecta", hull: 0.6, disable: false, firstStrike: false, stealth: false, assimilate: false, color: "#8fdc4a", swarm: 1.8 },
  mech:     { name: "c-Mech Renegados", hull: 1, disable: false, firstStrike: false, stealth: false, assimilate: true, color: "#5fe0c0" },
  daharan:  { name: "Dissidentes Daharan", hull: 1, disable: true, firstStrike: true, stealth: false, assimilate: false, color: "#f3c84b" },
  rakshasa: { name: "Clã Rakshasa", hull: 0.9, disable: false, firstStrike: false, stealth: true, assimilate: false, atk: 1.15, color: "#b07cff" },
  humanos:  { name: "Desertores Humanos", hull: 1.3, disable: false, firstStrike: false, stealth: false, assimilate: false, color: "#5aa9ff" },
  vazio:    { name: "Armada do Vazio", hull: 1.2, disable: false, firstStrike: true, stealth: false, assimilate: false, atk: 1.1, color: "#ff3d8b" },
};

// Pesquisas / melhorias por nível
G.UPGRADES = {
  mineracao: { name: "Mineração", desc: "+8% de produção dos roids por nível", base: { metalium: 2000, carbonum: 1500, plutonium: 600 }, mult: 1.7, ticks: 2 },
  armamento: { name: "Armamento", desc: "+6% de ataque das naves por nível", base: { metalium: 2500, carbonum: 1000, plutonium: 1200 }, mult: 1.75, ticks: 3 },
  blindagem: { name: "Blindagem", desc: "+6% de casco das naves por nível", base: { metalium: 3000, carbonum: 2000, plutonium: 800 }, mult: 1.75, ticks: 3 },
  propulsao: { name: "Propulsão", desc: "-1 tick de viagem a cada 2 níveis (mín. 1)", base: { metalium: 1500, carbonum: 2500, plutonium: 1000 }, mult: 2.0, ticks: 3, max: 6 },
  hangares:  { name: "Estaleiro", desc: "+1 linha de produção simultânea por nível", base: { metalium: 4000, carbonum: 3000, plutonium: 1500 }, mult: 2.2, ticks: 4, max: 5 },
};

// Pesquisa de classes de nave (tier). Caça já vem liberado.
G.tierCost = (tier) => {
  const f = Math.pow(3, tier - 2);
  return { metalium: Math.round(3000 * f), carbonum: Math.round(2000 * f), plutonium: Math.round(1500 * f) };
};
G.tierTicks = (tier) => tier * 2;

G.RANKS = ["Cadete", "Alferes", "Tenente", "Capitão", "Major", "Comandante", "Coronel", "Comodoro", "Almirante", "Grão-Almirante", "Lenda Galáctica"];

// ===== Campanha =====
// diff = dificuldade (escala o poder do inimigo); reward = recompensa única
G.CAMPAIGN = [
  {
    id: "s1", name: "Cinturão de Órion", faction: "piratas",
    intro: "Seu planeta acaba de ser colonizado num canto esquecido do Cinturão de Órion. Piratas dominam as rotas. Hora de mostrar quem manda.",
    missions: [
      { name: "Patrulha de Rotina", diff: 1, travel: 1, text: "Uma dupla de saqueadores ronda o seu cinturão. Expulse-os.", reward: { metalium: 3000, carbonum: 2000 } },
      { name: "Comboio Roubado", diff: 2, travel: 1, text: "Piratas levaram um cargueiro de Carbonum. Recupere a carga.", reward: { carbonum: 6000 } },
      { name: "O Esconderijo", diff: 3, travel: 2, text: "Descobrimos uma base pirata num asteroide oco. Ataque-a.", reward: { metalium: 6000, carbonum: 4000, roids: 2 } },
      { name: "Contra-ataque", diff: 4, travel: 1, text: "Os piratas querem vingança. Intercepte a frota antes que chegue ao seu planeta.", reward: { metalium: 8000, plutonium: 3000 } },
      { name: "Capitão Barba-de-Ferro", diff: 6, travel: 2, boss: true, text: "O líder pirata em pessoa, a bordo do seu Galeão. Derrube-o e o Cinturão é seu.", reward: { metalium: 15000, carbonum: 10000, plutonium: 5000, roids: 3 } },
    ],
  },
  {
    id: "s2", name: "Nebulosa Vespa", faction: "insecta",
    intro: "Além do Cinturão, uma nebulosa esverdeada esconde ninhos de um enxame Insecta selvagem que devora tudo no caminho.",
    missions: [
      { name: "Batedores", diff: 7, travel: 2, text: "Pequenos grupos de batedores do enxame estão testando nossas defesas.", reward: { metalium: 12000, carbonum: 8000 } },
      { name: "Ninho Menor", diff: 8, travel: 2, text: "Destrua um ninho antes que os ovos eclodam.", reward: { plutonium: 8000, roids: 2 } },
      { name: "Chuva de Vespas", diff: 9, travel: 2, text: "Uma onda inteira de Vespas avança. Segure a linha.", reward: { metalium: 18000, carbonum: 12000 } },
      { name: "Colmeia Mineral", diff: 10, travel: 3, text: "O enxame protege um campo de roids riquíssimo. Tome-o.", reward: { metalium: 10000, roids: 5 } },
      { name: "A Rainha", diff: 12, travel: 3, boss: true, text: "A Rainha do enxame desperta. Elimine-a e a nebulosa se acalma.", reward: { metalium: 30000, carbonum: 20000, plutonium: 12000, roids: 4 } },
    ],
  },
  {
    id: "s3", name: "Fronteira de Ferro", faction: "mech",
    intro: "Uma inteligência c-Mech renegada assimila tudo o que encontra na fronteira. Cuidado: ela cresce com as suas perdas.",
    missions: [
      { name: "Sinal Estranho", diff: 13, travel: 2, text: "Uma sonda Mech foi vista copiando nossos sinais.", reward: { plutonium: 15000 } },
      { name: "Fábrica Abandonada", diff: 14, travel: 3, text: "Uma fábrica Mech ainda funciona. Desligue-a.", reward: { metalium: 35000, carbonum: 15000 } },
      { name: "Os Assimilados", diff: 15, travel: 3, text: "Naves de outras raças, agora Mech, guardam a passagem.", reward: { carbonum: 30000, roids: 3 } },
      { name: "Linha de Montagem", diff: 16, travel: 3, text: "Destrua a linha de montagem antes que produza um Colosso.", reward: { metalium: 40000, plutonium: 15000 } },
      { name: "O Núcleo", diff: 18, travel: 4, boss: true, text: "O Núcleo-Mãe renegado. Desligue a mente que controla a fronteira.", reward: { metalium: 60000, carbonum: 40000, plutonium: 25000, roids: 5 } },
    ],
  },
  {
    id: "s4", name: "O Vazio", faction: "vazio",
    intro: "Do espaço entre as galáxias surge uma armada que ninguém conhece. Todas as raças estão em perigo — e só você está pronto.",
    missions: [
      { name: "Silêncio no Rádio", diff: 19, travel: 3, text: "Colônias inteiras pararam de responder. Investigue.", reward: { plutonium: 30000 } },
      { name: "Sombras", diff: 20, travel: 3, text: "Naves que parecem feitas de escuridão. Elas sangram como qualquer outra.", reward: { metalium: 60000, carbonum: 40000 } },
      { name: "O Portal", diff: 21, travel: 4, text: "Encontramos o portal por onde eles chegam. Proteja os engenheiros.", reward: { metalium: 50000, roids: 5 } },
      { name: "Eclipse", diff: 23, travel: 4, text: "A frota principal do Vazio se aproxima. Esta é a batalha da sua vida.", reward: { metalium: 90000, carbonum: 60000, plutonium: 40000 } },
      { name: "Arauto do Vazio", diff: 25, travel: 5, boss: true, text: "O Arauto em pessoa. Vença e o seu nome será lembrado em todas as galáxias.", reward: { metalium: 150000, carbonum: 100000, plutonium: 70000, roids: 8 } },
    ],
  },
];

// Contratos repetíveis (jogo infinito)
G.CONTRACT_TYPES = [
  { key: "caca", name: "Caçada", text: "Elimine uma frota {f} que ataca rotas comerciais.", res: 1.0, roids: 0 },
  { key: "escolta", name: "Escolta", text: "Proteja um comboio contra uma emboscada de {f}.", res: 1.2, roids: 0 },
  { key: "roids", name: "Disputa de Roids", text: "Um campo de roids guardado por {f}. Tome-o.", res: 0.6, roids: 1 },
  { key: "base", name: "Assalto a Base", text: "Uma base avançada de {f}. Alto risco, alta recompensa.", res: 1.8, roids: 1, harder: 1.4 },
  { key: "resgate", name: "Resgate", text: "Cientistas presos por {f}. Traga-os de volta (rende Plutonium).", res: 1.0, roids: 0, plut: true },
];
