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
// Nomes CANÔNICOS por classe (docs/tabela_naves_canon_av.csv): 1 nave por classe
// de cada raça, na ordem de poder. Humanos = mitologia grega; Rakshasa = nórdica
// (Thor é CAÇA, Loki é DESTROYER, Odin é NAVE-MÃE); Daharan = egípcia; mech = celta.
G.SHIP_NAMES = {
  humanos:  { caca: "Artemis", corveta: "Perseu", fragata: "Deméter", destroyer: "Tânatos", cruzador: "Hermes", navemae: "Hércules" },
  rakshasa: { caca: "Thor", corveta: "Átila", fragata: "Freya", destroyer: "Loki", cruzador: "Tyr", navemae: "Odin" },
  daharan:  { caca: "Osíris", corveta: "Hórus", fragata: "Bastet", destroyer: "Nut", cruzador: "Sekmet", navemae: "Néftis" },
  insecta:  { caca: "Formiga", corveta: "Mosca", fragata: "Mosquito", destroyer: "Aranha", cruzador: "Escorpião", navemae: "Cupim" },
  mech:     { caca: "Caillech", corveta: "Gwynn", fragata: "Lugh", destroyer: "Fea", cruzador: "Scathach", navemae: "Danu" },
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

// ===== Árvore de tecnologia CANÔNICA (portada do round multiplayer) =====
// 52 techs em 5 categorias. Cadeia ESTRITAMENTE SEQUENCIAL: cada item exige o
// item imediatamente anterior da mesma categoria (o 1º é livre). Cada item é
// único (max 1). Custo M = C = `cost`, plutonium 0. `ticks` = tempo de pesquisa.
// Mineração e Naves começam construindo; Deslocamento/Inteligência/Sabotagem,
// pesquisando. Fonte: server/src/game/tech.ts.
G.SHIP_FACTORY = {
  caca: "fundicaoCacas", corveta: "producaoCorvetas", fragata: "montagemFragatas",
  destroyer: "fabricaDestroyers", cruzador: "industriaCruzadores", navemae: "estaleirosOrbitais",
};

// Rótulos PT das categorias, na ordem de exibição.
G.TECH_CATS = [
  { key: "mineracao", label: "Mineração" },
  { key: "tec", label: "Deslocamento" },
  { key: "espionagem", label: "Inteligência" },
  { key: "sabotagem", label: "Sabotagem" },
  { key: "naves", label: "Naves" },
];

// Monta uma cadeia sequencial a partir de itens {key,name,kind,desc,cost,ticks}.
G._track = (category, items) => items.map((it, i) => ({
  key: it.key, name: it.name, category, kind: it.kind, desc: it.desc,
  cost: it.cost, ticks: it.ticks,
  requires: i > 0 ? [items[i - 1].key] : [],
}));

G.TECH = [
  ...G._track("mineracao", [
    { key: "centroMineracao", name: "Fundição de Metalium", kind: "building", desc: "Extração e fundição de Metalium (+3.000 por tick).", cost: 2500, ticks: 12 },
    { key: "extracaoCristal", name: "Desenvolvimento de Carbonum", kind: "research", desc: "Estudo para extração de Carbonum da natureza.", cost: 7500, ticks: 12 },
    { key: "minaCristal", name: "Extração de Carbonum", kind: "building", desc: "Estruturas de extração de Carbonum (+3.000 por tick).", cost: 12500, ticks: 12 },
    { key: "fusaoEonio", name: "Estudo da Tecnologia Nuclear Taakh", kind: "research", desc: "Fissão nuclear Taakh, liberando resíduos de Plutônium.", cost: 20000, ticks: 24 },
    { key: "labEonio", name: "Reator de geração rápida", kind: "building", desc: "Produção de Plutônium por fissões nucleares (+3.000 por tick).", cost: 30000, ticks: 24 },
    { key: "recursosProfundidade", name: "Ruptura nuclear de baixo custo", kind: "research", desc: "Transmutação de metais comuns em Metalium.", cost: 45000, ticks: 36 },
    { key: "minaProfundaMetal", name: "Mini aceleradores de transmutação", kind: "building", desc: "Produção de Metalium em laboratórios (+25.000 por tick).", cost: 80000, ticks: 36 },
    { key: "armasPlasma", name: "Extrativismo de alto rendimento", kind: "research", desc: "Extração de grandes volumes de Carbonum.", cost: 135000, ticks: 48 },
    { key: "minaProfundaCristal", name: "Extração avançada", kind: "building", desc: "Extração de grandes quantidades de Carbonum (+25.000 por tick).", cost: 135000, ticks: 48 },
    { key: "materiaisReforcados", name: "Reatores auto-sustentáveis", kind: "research", desc: "Reatores alimentados por Plutônium com alto índice de resíduos.", cost: 150000, ticks: 60 },
    { key: "labReforcado", name: "Reator residual de Plutônium", kind: "building", desc: "Reatores auto-sustentáveis de Plutônium (+25.000 por tick).", cost: 250000, ticks: 60 },
  ]),
  ...G._track("tec", [
    { key: "mecanicaQuantica", name: "Propulsores de alta velocidade", kind: "research", desc: "Melhoria no sistema de propulsão padrão.", cost: 2500, ticks: 12 },
    { key: "geradorSubvacuo", name: "Viagem de alta velocidade", kind: "building", desc: "Propulsores mais poderosos (−1 tick de viagem).", cost: 10000, ticks: 12 },
    { key: "geracaoPortais", name: "Queima de anti-plutônium", kind: "research", desc: "Amplia a capacidade dos propulsores neutralizando plutônium.", cost: 15000, ticks: 12 },
    { key: "reguladorPortais", name: "Propulsores de Anti-matéria", kind: "building", desc: "Queima matéria/anti-matéria (−2 ticks de viagem, total).", cost: 30000, ticks: 24 },
    { key: "dobrasEspaciais", name: "Hiper computadores", kind: "research", desc: "Calcula rotas para Saltos espaciais seguros.", cost: 50000, ticks: 36 },
    { key: "estabilizadorVortex", name: "Saltos espaciais", kind: "building", desc: "Dobras espaciais (efeito no multiplayer).", cost: 75000, ticks: 48 },
    { key: "hiperespaco", name: "Estudo de buracos de minhoca", kind: "research", desc: "Controle de buracos de minhoca artificiais.", cost: 150000, ticks: 60 },
    { key: "reatorHiperespaco", name: "Travessia de buracos", kind: "building", desc: "Buracos de minhoca em frotas (efeito no multiplayer).", cost: 250000, ticks: 60 },
  ]),
  ...G._track("espionagem", [
    { key: "pesqEscolaEspionagem", name: "Escola de Espionagem", kind: "research", desc: "Treinamento básico de agentes.", cost: 2500, ticks: 12 },
    { key: "centralInteligencia", name: "Central de Inteligência", kind: "building", desc: "Treina Coordenadores de Operações e Contra-Espionagem. Habilita espionagem (efeito no multiplayer).", cost: 10000, ticks: 12 },
    { key: "pesqTreinamentoPadrao", name: "Treinamento padrão", kind: "research", desc: "Treina agentes para infiltração em planetas inimigos.", cost: 15000, ticks: 24 },
    { key: "servicoSecreto", name: "Formação do Serviço Secreto", kind: "building", desc: "Agentes Padrão: raça, pontuação, recursos, roids e naves (efeito no multiplayer).", cost: 20000, ticks: 36 },
    { key: "pesqEspecialistas", name: "Treinamento de especialistas", kind: "research", desc: "Escola de agentes especializados em capacidade militar.", cost: 35000, ticks: 48 },
    { key: "agentesMilitares", name: "Agentes Militares", kind: "building", desc: "Revelam quais e quantas naves o alvo tem (efeito no multiplayer).", cost: 50000, ticks: 60 },
    { key: "pesqCaptacao", name: "Investimento em Captação", kind: "research", desc: "Interceptação de frequências de notícias militares.", cost: 75000, ticks: 72 },
    { key: "transmissao", name: "Equipe de Transmissão", kind: "building", desc: "Notícias do alvo e tráfego de frotas (efeito no multiplayer).", cost: 100000, ticks: 72 },
    { key: "pesqInfiltracao", name: "Táticas de Infiltração", kind: "research", desc: "Engenharia social para infiltrar agentes em cargos de confiança.", cost: 150000, ticks: 96 },
    { key: "agentesDuplos", name: "Agentes Duplos", kind: "building", desc: "Revelam todas as frotas do alvo (efeito no multiplayer).", cost: 250000, ticks: 96 },
  ]),
  ...G._track("sabotagem", [
    { key: "pesqTaticasSabotagem", name: "Táticas de Sabotagem", kind: "research", desc: "Táticas básicas para sabotagens em planetas inimigos.", cost: 2500, ticks: 12 },
    { key: "sabSistemasMineracao", name: "Sistemas de Mineração", kind: "building", desc: "Explosão de Mina: reduz a produção do alvo (efeito no multiplayer).", cost: 7500, ticks: 12 },
    { key: "pesqEstudoProducao", name: "Estudo de produção", kind: "research", desc: "Métodos para interferir na produção de naves.", cost: 10000, ticks: 12 },
    { key: "sabEquipeProducao", name: "Equipe de Produção", kind: "building", desc: "Blackout Industrial: atrasa a produção do alvo (efeito no multiplayer).", cost: 15000, ticks: 12 },
    { key: "pesqPistasFalsas", name: "Táticas de pistas falsas", kind: "research", desc: "Métodos para atrapalhar espionagem e contra-espionagem.", cost: 20000, ticks: 12 },
    { key: "sabInfiltracao", name: "Infiltração na Inteligência", kind: "building", desc: "Roubo de Recursos (efeito no multiplayer).", cost: 30000, ticks: 24 },
    { key: "pesqNovasMineracao", name: "Novas táticas de mineração", kind: "research", desc: "Métodos mais eficazes para prejudicar a mineração.", cost: 40000, ticks: 24 },
    { key: "sabEquipeMineracao", name: "Equipe de Mineração", kind: "building", desc: "Vazamento Radioativo (efeito no multiplayer).", cost: 60000, ticks: 24 },
    { key: "pesqNovasProducao", name: "Novas táticas de Produção", kind: "research", desc: "Métodos mais eficazes para prejudicar a produção.", cost: 100000, ticks: 24 },
    { key: "sabProducaoAvancada", name: "Equipe Avançada de Produção", kind: "building", desc: "Vírus Industrial e Forjar Ordem (efeito no multiplayer).", cost: 125000, ticks: 36 },
    { key: "pesqRouboTec", name: "Roubo tecnológico", kind: "research", desc: "Infiltra um cientista nos laboratórios do alvo.", cost: 150000, ticks: 36 },
    { key: "sabAssimiladora", name: "Equipe Assimiladora", kind: "building", desc: "Roubo de Tecnologia (efeito no multiplayer).", cost: 250000, ticks: 48 },
    { key: "pesqGuerraPsicologica", name: "Guerra Psicológica", kind: "research", desc: "Técnicas para minar a moral de uma população inimiga.", cost: 180000, ticks: 48 },
    { key: "sabRedeBoatos", name: "Rede de Boatos", kind: "building", desc: "Boatos: derruba a moral do alvo (efeito no multiplayer).", cost: 300000, ticks: 48 },
    { key: "pesqAgitacao", name: "Agitação Social", kind: "research", desc: "Métodos para fomentar conflitos internos no alvo.", cost: 240000, ticks: 48 },
    { key: "sabIntrigas", name: "Célula de Intrigas", kind: "building", desc: "Intrigas Internas (efeito no multiplayer).", cost: 380000, ticks: 60 },
    { key: "pesqRedeSuborno", name: "Rede de Suborno", kind: "research", desc: "Contatos para comprar a lealdade de agentes inimigos.", cost: 320000, ticks: 60 },
    { key: "sabSuborno", name: "Equipe de Suborno", kind: "building", desc: "Suborno de Agentes (efeito no multiplayer).", cost: 480000, ticks: 60 },
    { key: "pesqBloqueioOrbital", name: "Bloqueio Orbital", kind: "research", desc: "Táticas para cercar e isolar um planeta inimigo.", cost: 420000, ticks: 72 },
    { key: "sabIsolamento", name: "Equipe de Bloqueio", kind: "building", desc: "Isolamento Militar (efeito no multiplayer).", cost: 600000, ticks: 72 },
  ]),
  ...G._track("naves", [
    { key: "fundicaoCacas", name: "Indústrias de Naves", kind: "building", desc: "Cria indústrias que constroem naves. Permite produzir Caças.", cost: 2500, ticks: 12 },
    { key: "pesqMultiplosPropulsores", name: "Sistema de Múltiplos Propulsores", kind: "research", desc: "Permite que naves maiores naveguem pelo espaço.", cost: 7500, ticks: 12 },
    { key: "producaoCorvetas", name: "Fabricação de Corvetas", kind: "building", desc: "Permite produzir Corvetas.", cost: 10000, ticks: 24 },
    { key: "pesqFuselagem", name: "Ampliação de Fuselagem", kind: "research", desc: "Novas ligas: naves maiores e mais resistentes.", cost: 15000, ticks: 24 },
    { key: "montagemFragatas", name: "Fabricação de Fragatas", kind: "building", desc: "Permite produzir Fragatas.", cost: 25000, ticks: 36 },
    { key: "pesqMultiploArmas", name: "Sistema múltiplo de armas", kind: "research", desc: "Alocação e controle de várias armas em uma única nave.", cost: 45000, ticks: 36 },
    { key: "fabricaDestroyers", name: "Fabricação de Destroyers", kind: "building", desc: "Permite produzir Destroyers.", cost: 80000, ticks: 36 },
    { key: "pesqAltoImpacto", name: "Armas de alto impacto", kind: "research", desc: "Armas de alto impacto para naves maiores.", cost: 135000, ticks: 48 },
    { key: "industriaCruzadores", name: "Fabricação de Cruzadores", kind: "building", desc: "Permite produzir Cruzadores.", cost: 135000, ticks: 48 },
    { key: "pesqCidadesEspaciais", name: "Cidades espaciais", kind: "research", desc: "Naves gigantescas com numerosos sistemas de defesa.", cost: 150000, ticks: 60 },
    { key: "estaleirosOrbitais", name: "Fabricação de Naves Mãe", kind: "building", desc: "Permite produzir Naves-Mãe.", cost: 250000, ticks: 60 },
  ]),
];

G.TECH_BY_KEY = Object.fromEntries(G.TECH.map((t) => [t.key, t]));

// ---- helpers de tech ----
G.techLevel = (key) => (G.S && G.S.tech && G.S.tech[key]) ? G.S.tech[key] : 0;
G.techReqsMet = (key) => {
  const t = G.TECH_BY_KEY[key];
  return !!t && t.requires.every((r) => G.techLevel(r) >= 1);
};
G.techCost = (key) => {
  const c = G.TECH_BY_KEY[key].cost;
  return { metalium: c, carbonum: c, plutonium: 0 };
};
G.techTicks = (key) => G.TECH_BY_KEY[key].ticks;
G.techDone = (key) => G.techLevel(key) >= 1;
G.techIsBuilding = (key) => { const t = G.TECH_BY_KEY[key]; return !!t && t.kind === "building"; };
// Fila usada por este item: construção e pesquisa correm em paralelo (filas separadas).
G.techQueueKey = (key) => (G.techIsBuilding(key) ? "building" : "research");
G.techBusy = (key) => !!(G.S && G.S[G.techQueueKey(key)]);
// Pode iniciar? reqs atendidos, ainda não feito, e a fila DESSE tipo está livre.
G.canResearchTech = (key) => !!G.TECH_BY_KEY[key] && !G.techDone(key) && G.techReqsMet(key) && !G.techBusy(key);

// ---- efeitos ----
// Bônus FLAT de produção por recurso (construções de mineração), por tick.
G.miningBonus = () => ({
  metalium: (G.techDone("centroMineracao") ? 3000 : 0) + (G.techDone("minaProfundaMetal") ? 25000 : 0),
  carbonum: (G.techDone("minaCristal") ? 3000 : 0) + (G.techDone("minaProfundaCristal") ? 25000 : 0),
  plutonium: (G.techDone("labEonio") ? 3000 : 0) + (G.techDone("labReforcado") ? 25000 : 0),
});
// Redução do tempo de viagem (ticks): 1 por construção de deslocamento (máx −2).
G.travelReduction = () => ["geradorSubvacuo", "reguladorPortais"].filter((k) => G.techDone(k)).length;
// Nave liberada no estaleiro quando a fábrica correspondente está construída.
G.canBuildShip = (cls) => G.techDone(G.SHIP_FACTORY[cls]);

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
