// ===== Dados estáticos do jogo (universo Galactic War) =====
window.G = window.G || {};

// O Clássico é a primeira experiência em equipe. Quem já usa a nuvem
// reutiliza a conta no outro domínio, sem enviar credenciais pelo link.
G.LINKS = {
  get round() {
    return "https://galacticwar.com.br/jogar?tab=" + (G.cloud?.isLogged() ? "entrar" : "cadastro");
  },
  rur: "https://rur.galacticwar.com.br/jogar?tab=cadastro",
  site: "https://galacticwar.com.br/",
  forum: "https://forum.galacticwar.com.br/",
  whatsapp: "https://chat.whatsapp.com/Jsk9vvRbLHs41oSG8YWSkT",
  instagram: "https://instagram.com/galacticwar_br",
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
    name: "Humanos", tagline: "Naves resistentes",
    lore: "Engenharia robusta e blindagem pesada. As naves humanas aguentam muito castigo antes de cair. A raça mais equilibrada do universo, boa para quem está começando.",
    strengths: ["Naves resistentes e equilibradas", "Boas no ataque e na defesa", "Ideal para iniciantes"],
    color: "#5aa9ff",
  },
  daharan: {
    name: "Daharan", tagline: "PEM paralisante, atiram primeiro",
    lore: "Civilização pacifista que domina o Pulso Eletro-Magnético. Seus tiros não destroem: paralisam as naves inimigas por um tick. Têm a menor iniciativa do universo, então disparam antes de todos.",
    strengths: ["PEM paralisa o inimigo antes dele atirar", "Ótimos defensores", "Excelentes roiders"],
    color: "#f3c84b",
  },
  rakshasa: {
    name: "Rakshasa", tagline: "Naves invisíveis",
    lore: "Mestres da furtividade. Suas frotas não aparecem no radar inimigo, exceto os roiders. Contra-espionagem 30% mais forte.",
    strengths: ["Naves invisíveis ao radar", "+30% de contra-espionagem", "Leves e rápidas"],
    color: "#b07cff",
  },
  mech: {
    name: "c-Mech", tagline: "Assimilam naves inimigas em combate",
    lore: "Seres mecânicos auto-replicantes. Quando uma nave assimiladora c-Mech abate uma nave inimiga, pode capturá-la para a própria frota, gastando assimiladoras de valor equivalente.",
    strengths: ["Capturam naves inimigas em combate", "Crescem com a frota do inimigo"],
    color: "#5fe0c0",
  },
  insecta: {
    name: "Insecta", tagline: "Frágeis e baratas, vencem na quantidade",
    lore: "Os enxames. Cada nave é frágil e descartável, mas custa muito pouco: a força está no número. Com uma Rainha viva no combate, o enxame ganha 30% de poder de fogo.",
    strengths: ["Naves baratíssimas e numerosas", "Rainha: +30% de fogo ao enxame"],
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
  insecta:  { caca: "Formiga", corveta: "Mosca", fragata: "Aranha", destroyer: "Cupim", cruzador: "Gafanhoto", navemae: "Rainha" },
  mech:     { caca: "Caillech", corveta: "Gwynn", fragata: "Lugh", destroyer: "Fea", cruzador: "Scathach", navemae: "Danu" },
  piratas:  { caca: "Saqueador", corveta: "Corsário", fragata: "Bucaneiro", destroyer: "Flibusteiro", cruzador: "Galeão", navemae: "Leviatã" },
  vazio:    { caca: "Sombra", corveta: "Eco", fragata: "Espectro", destroyer: "Abismo", cruzador: "Eclipse", navemae: "Arauto do Vazio" },
};
G.shipName = (race, cls) => { const f = G.FACTIONS && G.FACTIONS[race]; const r = f ? f.race : race; return (G.repShip && G.repShip(r, cls)) || (G.SHIP_NAMES[r] || G.SHIP_NAMES.humanos)[cls]; };

// Facções da Campanha: planetas controlados pelo computador, cada um de uma raça
// oficial e com as naves oficiais dessa raça (nada de naves inventadas).
G.FACTIONS = {
  piratas:  { name: "Piratas do Cinturão", race: "humanos", color: "#ff6b5a", desc: "Desertores humanos que tomaram planetas no Cinturão de Órion. Usam naves Humanas." },
  insecta:  { name: "Enxame Insecta", race: "insecta", color: "#8fdc4a", desc: "Planetas-colmeia da Nebulosa Vespa. Naves Insecta." },
  mech:     { name: "c-Mech Renegados", race: "mech", color: "#5fe0c0", desc: "Uma mente c-Mech renegada na Fronteira de Ferro. Assimila as suas naves." },
  daharan:  { name: "Dissidentes Daharan", race: "daharan", color: "#f3c84b", desc: "Daharan que abandonaram o pacifismo. PEM e roiders." },
  rakshasa: { name: "Clã Rakshasa", race: "rakshasa", color: "#b07cff", desc: "Clã de saqueadores invisíveis ao radar." },
  humanos:  { name: "Desertores Humanos", race: "humanos", color: "#5aa9ff", desc: "Frotas humanas sem bandeira." },
  vazio:    { name: "Armada do Vazio", race: "daharan", color: "#ff3d8b", desc: "Planetas sombrios do espaço entre galáxias. Operam naves Daharan com PEM." },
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
// Mesma ordem do jogo original. Inteligência e Sabotagem funcionam contra os planetas da Campanha.
G.TECH_CATS = [
  { key: "mineracao", label: "Mineração" },
  { key: "tec", label: "Deslocamento" },
  { key: "espionagem", label: "Inteligência" },
  { key: "sabotagem", label: "Sabotagem" },
  { key: "naves", label: "Naves" },
];

// Tick em tempo real (30 s/tick): os tempos da árvore foram pensados em "ticks de
// turno" antigos. Reescala /4 na origem para que o JOGO NOVO já tenha tempos curtos
// (Fundição 12→3 ticks = ~1,5 min). Saves antigos: o rescale ficou fora da migração;
// só os jobs em andamento do v1 continuam a ser reescalados (migrateSave).
G.TICK_SCALE = 4;
G._track = (category, items) => items.map((it, i) => ({
  key: it.key, name: it.name, category, kind: it.kind, desc: it.desc,
  cost: it.cost, ticks: Math.max(1, Math.round(it.ticks / G.TICK_SCALE)),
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
    { key: "estabilizadorVortex", name: "Saltos espaciais", kind: "building", desc: "Dobras espaciais (−3 ticks de viagem, total).", cost: 75000, ticks: 48 },
    { key: "hiperespaco", name: "Estudo de buracos de minhoca", kind: "research", desc: "Controle de buracos de minhoca artificiais.", cost: 150000, ticks: 60 },
    { key: "reatorHiperespaco", name: "Travessia de buracos", kind: "building", desc: "Buracos de minhoca em frotas (−4 ticks de viagem, total).", cost: 250000, ticks: 60 },
  ]),
  ...G._track("espionagem", [
    { key: "pesqEscolaEspionagem", name: "Escola de Espionagem", kind: "research", desc: "Treinamento básico de agentes.", cost: 2500, ticks: 12 },
    { key: "centralInteligencia", name: "Central de Inteligência", kind: "building", desc: "Treina Coordenadores de Operações e Contra-Espionagem. Habilita Agentes de Espionagem (AE) e Contra-Espionagem (AC).", cost: 10000, ticks: 12 },
    { key: "pesqTreinamentoPadrao", name: "Treinamento padrão", kind: "research", desc: "Treina agentes para infiltração em planetas inimigos.", cost: 15000, ticks: 24 },
    { key: "servicoSecreto", name: "Formação do Serviço Secreto", kind: "building", desc: "Agentes Padrão: raça, pontuação, recursos, roids e total de naves.", cost: 20000, ticks: 36 },
    { key: "pesqEspecialistas", name: "Treinamento de especialistas", kind: "research", desc: "Escola de agentes especializados em capacidade militar.", cost: 35000, ticks: 48 },
    { key: "agentesMilitares", name: "Agentes Militares", kind: "building", desc: "Agentes Militares: revelam quais e quantas naves o alvo tem.", cost: 50000, ticks: 60 },
    { key: "pesqCaptacao", name: "Investimento em Captação", kind: "research", desc: "Interceptação de frequências de notícias militares.", cost: 75000, ticks: 72 },
    { key: "transmissao", name: "Equipe de Transmissão", kind: "building", desc: "Agentes de Transmissão: notícias do alvo e ataques que ele prepara.", cost: 100000, ticks: 72 },
    { key: "pesqInfiltracao", name: "Táticas de Infiltração", kind: "research", desc: "Engenharia social para infiltrar agentes em cargos de confiança.", cost: 150000, ticks: 96 },
    { key: "agentesDuplos", name: "Agentes Duplos", kind: "building", desc: "Agentes Duplos: revelam todas as frotas do alvo.", cost: 250000, ticks: 96 },
  ]),
  ...G._track("sabotagem", [
    { key: "pesqTaticasSabotagem", name: "Táticas de Sabotagem", kind: "research", desc: "Táticas básicas para sabotagens em planetas inimigos.", cost: 2500, ticks: 12 },
    { key: "sabSistemasMineracao", name: "Sistemas de Mineração", kind: "building", desc: "Explosão de Mina: reduz a produção do alvo em 50% por 4 ticks.", cost: 7500, ticks: 12 },
    { key: "pesqEstudoProducao", name: "Estudo de produção", kind: "research", desc: "Métodos para interferir na produção de naves.", cost: 10000, ticks: 12 },
    { key: "sabEquipeProducao", name: "Equipe de Produção", kind: "building", desc: "Blackout Industrial: atrasa a produção de naves do alvo em 6 ticks.", cost: 15000, ticks: 12 },
    { key: "pesqPistasFalsas", name: "Táticas de pistas falsas", kind: "research", desc: "Métodos para atrapalhar espionagem e contra-espionagem.", cost: 20000, ticks: 12 },
    { key: "sabInfiltracao", name: "Infiltração na Inteligência", kind: "building", desc: "Roubo de Recursos: rouba 15% dos recursos do alvo e destrói outros 15%.", cost: 30000, ticks: 24 },
    { key: "pesqNovasMineracao", name: "Novas táticas de mineração", kind: "research", desc: "Métodos mais eficazes para prejudicar a mineração.", cost: 40000, ticks: 24 },
    { key: "sabEquipeMineracao", name: "Equipe de Mineração", kind: "building", desc: "Vazamento Radioativo: reduz a produção do alvo em 75% por 6 ticks.", cost: 60000, ticks: 24 },
    { key: "pesqNovasProducao", name: "Novas táticas de Produção", kind: "research", desc: "Métodos mais eficazes para prejudicar a produção.", cost: 100000, ticks: 24 },
    { key: "sabProducaoAvancada", name: "Equipe Avançada de Produção", kind: "building", desc: "Vírus Industrial (atrasa naves do alvo em 16 ticks) e Forjar Ordem (frotas do alvo recuam).", cost: 125000, ticks: 36 },
    { key: "pesqRouboTec", name: "Roubo tecnológico", kind: "research", desc: "Infiltra um cientista nos laboratórios do alvo.", cost: 150000, ticks: 36 },
    { key: "sabAssimiladora", name: "Equipe Assimiladora", kind: "building", desc: "Roubo de Tecnologia: copia uma tecnologia do alvo.", cost: 250000, ticks: 48 },
    { key: "pesqGuerraPsicologica", name: "Guerra Psicológica", kind: "research", desc: "Técnicas para minar a moral de uma população inimiga.", cost: 180000, ticks: 48 },
    { key: "sabRedeBoatos", name: "Rede de Boatos", kind: "building", desc: "Boatos: derruba a moral do alvo em 30.", cost: 300000, ticks: 48 },
    { key: "pesqAgitacao", name: "Agitação Social", kind: "research", desc: "Métodos para fomentar conflitos internos no alvo.", cost: 240000, ticks: 48 },
    { key: "sabIntrigas", name: "Célula de Intrigas", kind: "building", desc: "Intrigas Internas: derruba a moral do alvo em 60.", cost: 380000, ticks: 60 },
    { key: "pesqRedeSuborno", name: "Rede de Suborno", kind: "research", desc: "Contatos para comprar a lealdade de agentes inimigos.", cost: 320000, ticks: 60 },
    { key: "sabSuborno", name: "Equipe de Suborno", kind: "building", desc: "Suborno de Agentes: corta pela metade a contra-espionagem do alvo por 8 ticks.", cost: 480000, ticks: 60 },
    { key: "pesqBloqueioOrbital", name: "Bloqueio Orbital", kind: "research", desc: "Táticas para cercar e isolar um planeta inimigo.", cost: 420000, ticks: 72 },
    { key: "sabIsolamento", name: "Equipe de Bloqueio", kind: "building", desc: "Isolamento Militar: o alvo não recebe defesa de aliados por 8 ticks.", cost: 600000, ticks: 72 },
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
// Iniciado = em andamento (na fila certa) ou já concluído. Usado pelas missões "Inicie X".
G.techStarted = (key) => {
  if (G.techDone(key)) return true;
  const S = G.S; if (!S) return false;
  const job = S[G.techQueueKey(key)];
  return !!job && job.key === key;
};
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
// Redução do tempo de viagem: ver G.travelReduction em units.js (vale a maior construção: −1/−2/−3/−4).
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

// ===== Sistema de missões (objetivos em capítulos) =====
// A aba Missões mostra um capítulo por vez. Quando a missão fica pronta, aparece
// "Coletar recompensa". Quando TODAS acabam, a aba vira "Guerra" (só ataque/defesa).
// As 20 batalhas da campanha entram como missões do tipo "batalha" (check: camp >= N).
// `online: true` = precisa de backend; fica escondida até a Fase 2/3 existir.

G.CHAPTERS = [
  { id: 1,  name: "Primeiros passos", reward: { metalium: 10000, carbonum: 6000, plutonium: 2000 } },
  { id: 2,  name: "Economia",          reward: { metalium: 40000, carbonum: 30000, plutonium: 10000 } },
  { id: 3,  name: "Estaleiro e frota", reward: { metalium: 30000, ships: { fragata: 3 } } },
  { id: 4,  name: "Cinturão e Nebulosa", reward: { metalium: 50000, carbonum: 30000, plutonium: 20000 } },
  { id: 5,  name: "Deslocamento",      reward: { plutonium: 30000, roids: 3 } },
  { id: 6,  name: "Inteligência e Sabotagem", reward: { metalium: 50000, carbonum: 50000 } },
  { id: 7,  name: "Comunidade e alianças", reward: { metalium: 50000, roids: 5 } },
  { id: 9,  name: "Fronteira e Vazio", reward: { metalium: 60000, ships: { cruzador: 1 } } },
  { id: 10, name: "Lenda",             reward: { metalium: 100000, plutonium: 50000 } },
];

// Helpers de verificação (recebem S = G.S).
G._totalShips = (cls) => { // por classe oficial (hangar + frotas + fila do estaleiro)
  const S = G.S, code = G.OLD_CLS[cls] || cls;
  let n = G.umap.byClass(S.home, code);
  for (const f of S.fleets) n += G.umap.byClass(f.units, code);
  for (const b of S.build) if (G.UNIT[b.name] && G.UNIT[b.name].classe === code) n += b.n;
  return n;
};
// "pontos de frota" = pontuação das naves (canon: (Metalium + Carbonum) × 0,1)
G._fleetPower = () => G.fleetScore(G.allPlayerShips());
G._prodTotal = () => { const p = G.production(); return G.RES.reduce((t, r) => t + p[r], 0); };
G._queueTypes = () => new Set(G.S.build.map((b) => b.name)).size;
G._f = (k) => !!(G.S.flags && G.S.flags[k]); // flag de evento

G.MISSIONS = [
  // --- Capítulo 1: Primeiros passos ---
  { id: "m001", cap: 1, title: "Seu planeta", text: "Abra a aba Recursos e conheça seu planeta.", guide: { tab: "planeta" }, check: () => G._f("visitTab_planeta"), reward: { metalium: 1000 } },
  { id: "m002", cap: 1, title: "Mais minério", text: "Produza roids até ter 5 de Metalium.", guide: { tab: "planeta" }, check: (S) => S.roids.metalium >= 5, reward: { metalium: 1500, carbonum: 1000 } },
  { id: "m003", cap: 1, title: "Primeira obra", text: "Inicie a Fundição de Metalium na aba Tecnologia.", guide: { tab: "pesquisa", tech: "centroMineracao" }, check: () => G.techStarted("centroMineracao"), reward: { carbonum: 2000 } },
  { id: "m004", cap: 1, title: "Primeiro estudo", text: "Inicie a pesquisa Propulsores de alta velocidade. Pesquisa e obra rodam ao mesmo tempo.", guide: { tab: "pesquisa", tech: "mecanicaQuantica" }, check: () => G.techStarted("mecanicaQuantica"), reward: { metalium: 1500, carbonum: 1500 } },
  { id: "m005", cap: 1, title: "Estaleiro ligado", text: "Coloque 3 Caças na fila da aba Naves.", guide: { tab: "estaleiro" }, check: () => G._totalShips("caca") >= 9, reward: { ships: { caca: 2 } } },
  { id: "m006", cap: 1, title: "Batalha: Patrulha de Rotina", type: "batalha", text: "Vença a primeira missão do Cinturão.", guide: { tab: "missoes" }, check: (S) => S.camp >= 1, reward: { metalium: 3000, carbonum: 2000 } },
  { id: "m007", cap: 1, title: "Leia o relatório", text: "Abra um relatório de batalha.", guide: { tab: "relatorios" }, check: () => G._f("readReport"), reward: { xp: 50 } },
  { id: "m008", cap: 1, title: "A obra ficou pronta", text: "Conclua a Fundição de Metalium (+3.000 Metalium/tick).", guide: { tab: "pesquisa", tech: "centroMineracao" }, check: () => G.techDone("centroMineracao"), reward: { carbonum: 2000 } },
  { id: "m009", cap: 1, title: "Linha de Carbonum", text: "Inicie o Desenvolvimento de Carbonum.", guide: { tab: "pesquisa", tech: "extracaoCristal" }, check: () => G.techStarted("extracaoCristal"), reward: { metalium: 2500 } },
  { id: "m010", cap: 1, title: "Batalha: Comboio Roubado", type: "batalha", text: "Recupere o cargueiro de Carbonum.", guide: { tab: "missoes" }, check: (S) => S.camp >= 2, reward: { carbonum: 6000 } },
  { id: "m011", cap: 1, title: "Defenda o planeta", text: "Segure um ataque ao seu planeta. Deixe naves no hangar.", check: (S) => S.stats.raidsHeld >= 1, reward: { ships: { caca: 3 }, metalium: 3000 } },
  { id: "m012", cap: 1, title: "15 roids", text: "Tenha 15 roids no total.", guide: { tab: "planeta" }, check: () => G.totalRoids() >= 15, reward: { metalium: 5000, carbonum: 3000 } },

  // --- Capítulo 2: Economia ---
  { id: "m013", cap: 2, title: "Extração de Carbonum", text: "Conclua a Extração de Carbonum.", guide: { tab: "pesquisa", tech: "minaCristal" }, check: () => G.techDone("minaCristal"), reward: { metalium: 6000 } },
  { id: "m014", cap: 2, title: "Tecnologia Taakh", text: "Inicie o Estudo da Tecnologia Nuclear Taakh.", guide: { tab: "pesquisa", tech: "fusaoEonio" }, check: () => G.techStarted("fusaoEonio"), reward: { metalium: 8000, carbonum: 8000 } },
  { id: "m015", cap: 2, title: "Reator de geração rápida", text: "Conclua o Reator de geração rápida (libera Plutônium).", guide: { tab: "pesquisa", tech: "labEonio" }, check: () => G.techDone("labEonio"), reward: { metalium: 10000, carbonum: 10000 } },
  { id: "m016", cap: 2, title: "Cofre cheio", text: "Tenha 30.000 Metalium ao mesmo tempo.", check: (S) => S.res.metalium >= 30000, reward: { roids: 2 } },
  { id: "m017", cap: 2, title: "Produção de 10 mil", text: "Chegue a 10.000 de produção total por tick.", guide: { tab: "planeta" }, check: () => G._prodTotal() >= 10000, reward: { plutonium: 8000 } },
  { id: "m018", cap: 2, title: "20 roids", text: "Tenha 20 roids no total.", guide: { tab: "planeta" }, check: () => G.totalRoids() >= 20, reward: { metalium: 12000 } },
  { id: "m019", cap: 2, title: "Ruptura nuclear", text: "Conclua a Ruptura nuclear de baixo custo.", guide: { tab: "pesquisa", tech: "recursosProfundidade" }, check: () => G.techDone("recursosProfundidade"), reward: { carbonum: 15000 } },
  { id: "m020", cap: 2, title: "Mini aceleradores", text: "Conclua os Mini aceleradores de transmutação (+25.000 Metalium/tick).", guide: { tab: "pesquisa", tech: "minaProfundaMetal" }, check: () => G.techDone("minaProfundaMetal"), reward: { carbonum: 20000, plutonium: 10000 } },
  { id: "m021", cap: 2, title: "25 roids", text: "Tenha 25 roids no total.", guide: { tab: "planeta" }, check: () => G.totalRoids() >= 25, reward: { roids: 3 } },
  { id: "m022", cap: 2, title: "Produção de 40 mil", text: "Chegue a 40.000 de produção total por tick.", check: () => G._prodTotal() >= 40000, reward: { metalium: 30000, carbonum: 20000 } },

  // --- Capítulo 3: Estaleiro e frota ---
  { id: "m023", cap: 3, title: "Múltiplos Propulsores", text: "Pesquise o Sistema de Múltiplos Propulsores.", guide: { tab: "pesquisa", tech: "pesqMultiplosPropulsores" }, check: () => G.techDone("pesqMultiplosPropulsores"), reward: { metalium: 5000, carbonum: 5000 } },
  { id: "m024", cap: 3, title: "Fábrica de Corvetas", text: "Construa a Fabricação de Corvetas.", guide: { tab: "pesquisa", tech: "producaoCorvetas" }, check: () => G.techDone("producaoCorvetas"), reward: { ships: { corveta: 2 } } },
  { id: "m025", cap: 3, title: "Esquadrão", text: "Tenha 10 Corvetas (hangar + frotas + fila).", guide: { tab: "estaleiro" }, check: () => G._totalShips("corveta") >= 10, reward: { metalium: 10000 } },
  { id: "m026", cap: 3, title: "Ampliação de Fuselagem", text: "Pesquise a Ampliação de Fuselagem.", guide: { tab: "pesquisa", tech: "pesqFuselagem" }, check: () => G.techDone("pesqFuselagem"), reward: { carbonum: 10000 } },
  { id: "m027", cap: 3, title: "Fábrica de Fragatas", text: "Construa a Fabricação de Fragatas.", guide: { tab: "pesquisa", tech: "montagemFragatas" }, check: () => G.techDone("montagemFragatas"), reward: { ships: { fragata: 2 } } },
  { id: "m028", cap: 3, title: "Frota de 500", text: "Chegue a 500 de pontos de frota (naves somadas).", check: () => G._fleetPower() >= 500, reward: { metalium: 15000, carbonum: 10000 } },
  { id: "m029", cap: 3, title: "Sistema múltiplo de armas", text: "Pesquise o Sistema múltiplo de armas.", guide: { tab: "pesquisa", tech: "pesqMultiploArmas" }, check: () => G.techDone("pesqMultiploArmas"), reward: { carbonum: 20000 } },
  { id: "m030", cap: 3, title: "Fábrica de Destroyers", text: "Construa a Fabricação de Destroyers.", guide: { tab: "pesquisa", tech: "fabricaDestroyers" }, check: () => G.techDone("fabricaDestroyers"), reward: { ships: { destroyer: 1 } } },
  { id: "m031", cap: 3, title: "Linha pesada", text: "Tenha 5 Destroyers.", guide: { tab: "estaleiro" }, check: () => G._totalShips("destroyer") >= 5, reward: { metalium: 25000, plutonium: 10000 } },
  { id: "m032", cap: 3, title: "Fila organizada", text: "Tenha 3 tipos de nave na fila do estaleiro ao mesmo tempo.", guide: { tab: "estaleiro" }, check: () => G._queueTypes() >= 3, reward: { metalium: 10000, carbonum: 10000 } },

  // --- Capítulo 4: Batalha — Cinturão de Órion e Nebulosa Vespa ---
  { id: "m033", cap: 4, title: "Batalha: O Esconderijo", type: "batalha", text: "Ataque a base pirata no asteroide.", guide: { tab: "missoes" }, check: (S) => S.camp >= 3, reward: {} },
  { id: "m034", cap: 4, title: "Batalha: Contra-ataque", type: "batalha", text: "Intercepte a frota pirata.", guide: { tab: "missoes" }, check: (S) => S.camp >= 4, reward: {} },
  { id: "m035", cap: 4, title: "Chefe: Capitão Barba-de-Ferro", type: "batalha", text: "Derrube o líder pirata.", guide: { tab: "missoes" }, check: (S) => S.camp >= 5, reward: {} },
  { id: "m036", cap: 4, title: "Caçador de contratos", text: "Vença 3 contratos (Alvos).", check: (S) => (S.stats.contractWins || 0) >= 3, reward: { metalium: 10000, carbonum: 10000 } },
  { id: "m037", cap: 4, title: "Sem baixas", text: "Vença uma batalha sem perder nenhuma nave.", check: () => G._f("flawlessWin"), reward: { plutonium: 15000 } },
  { id: "m038", cap: 4, title: "Batalha: Batedores", type: "batalha", text: "Expulse os batedores do enxame.", guide: { tab: "missoes" }, check: (S) => S.camp >= 6, reward: {} },
  { id: "m039", cap: 4, title: "Batalha: Ninho Menor", type: "batalha", text: "Destrua o ninho Insecta.", guide: { tab: "missoes" }, check: (S) => S.camp >= 7, reward: {} },
  { id: "m040", cap: 4, title: "Muralha", text: "Segure 5 ataques ao planeta no total.", check: (S) => S.stats.raidsHeld >= 5, reward: { ships: { corveta: 5 } } },
  { id: "m041", cap: 4, title: "Batalha: Chuva de Vespas", type: "batalha", text: "Segure a onda de Vespas.", guide: { tab: "missoes" }, check: (S) => S.camp >= 8, reward: {} },
  { id: "m042", cap: 4, title: "Batalha: Colmeia Mineral", type: "batalha", text: "Tome o campo de roids do enxame.", guide: { tab: "missoes" }, check: (S) => S.camp >= 9, reward: {} },
  { id: "m043", cap: 4, title: "200 abates", text: "Abata 200 naves inimigas no total.", check: (S) => S.stats.killed >= 200, reward: { metalium: 30000 } },
  { id: "m044", cap: 4, title: "Chefe: A Rainha", type: "batalha", text: "Elimine a Rainha do enxame.", guide: { tab: "missoes" }, check: (S) => S.camp >= 10, reward: {} },

  // --- Capítulo 5: Deslocamento ---
  { id: "m045", cap: 5, title: "Viagem de alta velocidade", text: "Construa a Viagem de alta velocidade (−1 tick de viagem).", guide: { tab: "pesquisa", tech: "geradorSubvacuo" }, check: () => G.techDone("geradorSubvacuo"), reward: { carbonum: 10000 } },
  { id: "m046", cap: 5, title: "Queima de anti-plutônium", text: "Pesquise a Queima de anti-plutônium.", guide: { tab: "pesquisa", tech: "geracaoPortais" }, check: () => G.techDone("geracaoPortais"), reward: { metalium: 15000 } },
  { id: "m047", cap: 5, title: "Propulsores de Anti-matéria", text: "Construa os Propulsores de Anti-matéria (−2 ticks de viagem).", guide: { tab: "pesquisa", tech: "reguladorPortais" }, check: () => G.techDone("reguladorPortais"), reward: { carbonum: 20000 } },
  { id: "m048", cap: 5, title: "Duas frentes", text: "Tenha 2 frotas fora ao mesmo tempo.", check: (S) => S.fleets.length >= 2, reward: { metalium: 20000 } },
  { id: "m049", cap: 5, title: "Hiper computadores", text: "Pesquise os Hiper computadores.", guide: { tab: "pesquisa", tech: "dobrasEspaciais" }, check: () => G.techDone("dobrasEspaciais"), reward: { plutonium: 25000 } },
  { id: "m050", cap: 5, title: "Saltos espaciais", text: "Construa os Saltos espaciais.", guide: { tab: "pesquisa", tech: "estabilizadorVortex" }, check: () => G.techDone("estabilizadorVortex"), reward: { metalium: 40000, carbonum: 40000 } },

  // --- Capítulo 6: Inteligência e Sabotagem ---
  { id: "m051", cap: 6, title: "Escola de Espionagem", text: "Pesquise a Escola de Espionagem.", guide: { tab: "pesquisa", tech: "pesqEscolaEspionagem" }, check: () => G.techDone("pesqEscolaEspionagem"), reward: { metalium: 5000, carbonum: 5000 } },
  { id: "m052", cap: 6, title: "Central de Inteligência", text: "Construa a Central de Inteligência.", guide: { tab: "pesquisa", tech: "centralInteligencia" }, check: () => G.techDone("centralInteligencia"), reward: { carbonum: 10000 } },
  { id: "m053", cap: 6, title: "Treinamento padrão", text: "Pesquise o Treinamento padrão de agentes.", guide: { tab: "pesquisa", tech: "pesqTreinamentoPadrao" }, check: () => G.techDone("pesqTreinamentoPadrao"), reward: { plutonium: 10000 } },
  { id: "m054", cap: 6, title: "Serviço Secreto", text: "Construa a Formação do Serviço Secreto.", guide: { tab: "pesquisa", tech: "servicoSecreto" }, check: () => G.techDone("servicoSecreto"), reward: { metalium: 20000 } },
  { id: "m055", cap: 6, title: "Táticas de Sabotagem", text: "Pesquise as Táticas de Sabotagem.", guide: { tab: "pesquisa", tech: "pesqTaticasSabotagem" }, check: () => G.techDone("pesqTaticasSabotagem"), reward: { metalium: 5000, carbonum: 5000 } },
  { id: "m056", cap: 6, title: "Sistemas de Mineração", text: "Construa os Sistemas de Mineração (sabotagem).", guide: { tab: "pesquisa", tech: "sabSistemasMineracao" }, check: () => G.techDone("sabSistemasMineracao"), reward: { carbonum: 10000 } },
  { id: "m057", cap: 6, title: "Estudo de produção", text: "Pesquise o Estudo de produção (sabotagem).", guide: { tab: "pesquisa", tech: "pesqEstudoProducao" }, check: () => G.techDone("pesqEstudoProducao"), reward: { plutonium: 20000 } },
  { id: "m058", cap: 6, title: "Equipe de Produção", text: "Construa a Equipe de Produção (sabotagem).", guide: { tab: "pesquisa", tech: "sabEquipeProducao" }, check: () => G.techDone("sabEquipeProducao"), reward: { metalium: 25000 } },
  { id: "m059", cap: 6, title: "Agentes Militares", text: "Construa os Agentes Militares (inteligência).", guide: { tab: "pesquisa", tech: "agentesMilitares" }, check: () => G.techDone("agentesMilitares"), reward: { carbonum: 30000 } },
  { id: "m060", cap: 6, title: "Infiltração na Inteligência", text: "Construa a Infiltração na Inteligência (sabotagem).", guide: { tab: "pesquisa", tech: "sabInfiltracao" }, check: () => G.techDone("sabInfiltracao"), reward: { metalium: 30000, carbonum: 30000 } },

  // --- Capítulo 7: Comunidade e funil (só as de clique entram na Fase 1) ---
  { id: "m061", cap: 7, title: "Entre no grupo do WhatsApp", type: "link", link: "whatsapp", text: "Entre no grupo do WhatsApp — é lá que a galera marca as partidas.", check: () => G._f("clicked_whatsapp"), reward: { metalium: 20000, carbonum: 20000, plutonium: 10000 } },
  { id: "m062", cap: 7, title: "Passe no fórum", type: "link", link: "forum", text: "Dê uma passada no fórum da comunidade.", check: () => G._f("clicked_forum"), reward: { metalium: 10000 } },
  { id: "m067", cap: 7, title: "Conheça o round normal", type: "link", link: "round", text: "Abra o Clássico para conhecer o jogo em equipe.", check: () => G._f("clicked_round"), reward: { ships: { destroyer: 3 } } },
  { id: "m063", cap: 7, title: "RUR avançado", type: "link", link: "rur", text: "Quando dominar as frotas, conheça o modo de 5 segundos por tick.", check: () => G._f("clicked_rur"), reward: { ships: { fragata: 5 } } },

  // --- Capítulo 9: Fronteira de Ferro e O Vazio ---
  { id: "m079", cap: 9, title: "Armas de alto impacto", text: "Pesquise as Armas de alto impacto.", guide: { tab: "pesquisa", tech: "pesqAltoImpacto" }, check: () => G.techDone("pesqAltoImpacto"), reward: { carbonum: 30000 } },
  { id: "m080", cap: 9, title: "Fábrica de Cruzadores", text: "Construa a Fabricação de Cruzadores.", guide: { tab: "pesquisa", tech: "industriaCruzadores" }, check: () => G.techDone("industriaCruzadores"), reward: { ships: { cruzador: 1 } } },
  { id: "m081a", cap: 9, title: "Batalha: Sinal Estranho", type: "batalha", text: "Rastreie a sonda Mech.", guide: { tab: "missoes" }, check: (S) => S.camp >= 11, reward: {} },
  { id: "m081b", cap: 9, title: "Batalha: Fábrica Abandonada", type: "batalha", text: "Desligue a fábrica Mech.", guide: { tab: "missoes" }, check: (S) => S.camp >= 12, reward: {} },
  { id: "m081c", cap: 9, title: "Batalha: Os Assimilados", type: "batalha", text: "Rompa a passagem guardada pelos Assimilados.", guide: { tab: "missoes" }, check: (S) => S.camp >= 13, reward: {} },
  { id: "m081d", cap: 9, title: "Batalha: Linha de Montagem", type: "batalha", text: "Destrua a linha de montagem Mech.", guide: { tab: "missoes" }, check: (S) => S.camp >= 14, reward: {} },
  { id: "m082", cap: 9, title: "Chefe: O Núcleo", type: "batalha", text: "Desligue o Núcleo-Mãe renegado.", guide: { tab: "missoes" }, check: (S) => S.camp >= 15, reward: {} },
  { id: "m083", cap: 9, title: "Cidades espaciais + Naves-Mãe", text: "Construa a Fabricação de Naves Mãe.", guide: { tab: "pesquisa", tech: "estaleirosOrbitais" }, check: () => G.techDone("estaleirosOrbitais"), reward: { ships: { navemae: 1 } } },
  { id: "m084a", cap: 9, title: "Batalha: Silêncio no Rádio", type: "batalha", text: "Investigue as colônias caladas.", guide: { tab: "missoes" }, check: (S) => S.camp >= 16, reward: {} },
  { id: "m084b", cap: 9, title: "Batalha: Sombras", type: "batalha", text: "Enfrente as naves do Vazio.", guide: { tab: "missoes" }, check: (S) => S.camp >= 17, reward: {} },
  { id: "m084c", cap: 9, title: "Batalha: O Portal", type: "batalha", text: "Proteja os engenheiros no portal.", guide: { tab: "missoes" }, check: (S) => S.camp >= 18, reward: {} },
  { id: "m084d", cap: 9, title: "Batalha: Eclipse", type: "batalha", text: "Enfrente a frota principal do Vazio.", guide: { tab: "missoes" }, check: (S) => S.camp >= 19, reward: {} },
  { id: "m085", cap: 9, title: "Chefe: Arauto do Vazio", type: "batalha", text: "Derrote o Arauto do Vazio.", guide: { tab: "missoes" }, check: (S) => S.camp >= 20, reward: {} },

  // --- Capítulo 10: Lenda ---
  { id: "m086", cap: 10, title: "Mineração completa", text: "Conclua o Reator residual de Plutônium (fim da linha de Mineração).", guide: { tab: "pesquisa", tech: "labReforcado" }, check: () => G.techDone("labReforcado"), reward: { plutonium: 100000 } },
  { id: "m087", cap: 10, title: "Lenda Galáctica", text: "Chegue ao nível 11.", check: (S) => S.level >= 11, reward: {} },
];

// online:true é escondida enquanto não há backend. Cap 8 (aliança) é todo online → fica fora por ora.
G.visibleMissions = () => G.MISSIONS.filter((m) => !m.online);
G.MISSION_BY_ID = Object.fromEntries(G.MISSIONS.map((m) => [m.id, m]));
G.chapterMissions = (cap) => G.visibleMissions().filter((m) => m.cap === cap);
G.CHAPTER_IDS = [...new Set(G.visibleMissions().map((m) => m.cap))].sort((a, b) => a - b);
