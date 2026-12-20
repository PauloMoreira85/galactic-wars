// =====================================================================
// Galactic War — Campanha: missões expandidas (missoes.js)
// Gerado em 07/12/2026. Carregar DEPOIS de js/data.js e js/engine.js
// (e antes de js/ui.js):
//   <script src="js/data.js"></script>
//   <script src="js/engine.js"></script>
//   <script src="js/missoes.js"></script>
//   <script src="js/viewer.js"></script>
//   <script src="js/ui.js"></script>
//
// O que este arquivo faz:
//  1. Substitui G.MISSIONS pela lista expandida (as 79 missões atuais ficam
//     com o MESMO id, título, condição e recompensa; só ganham campos novos).
//  2. Acrescenta o capítulo 8 (Aliança e galáxia), todo online.
//  3. Separa as missões em trilhas: principal (corrente em capítulos),
//     social, combate, defesa, economia, exploração, funil, diárias,
//     semanais e conquistas.
//  4. Só a corrente (story: true) decide quando a aba Missões vira Guerra.
//     Trilhas paralelas, diárias, semanais e conquistas não travam o fim.
//  5. Traz o motor de diárias/semanais (snapshot de contadores por período).
//
// Campos de cada missão (além dos que já existem: id, cap, title, type,
// link, text, guide, check, reward, online):
//   track   : principal | social | combate | defesa | economia |
//             exploracao | funil | diaria | semanal | conquista
//   verify  : solo (lê o save) | contador (precisa de contador novo em
//             S.stats) | flag (precisa de flag nova em S.flags) |
//             clique (link externo, vale o clique) | honra (botão
//             "Já fiz") | backend (precisa de servidor; online: true)
//   story   : true = faz parte da corrente principal (conta pro fim)
//   period  : daily | weekly (repetível)
//   tier    : nível dentro de uma série (ex.: 5 / 15 / 40 vitórias)
//   reward.badge : emblema cosmético (novo tipo de recompensa)
//
// check(S, O): S = G.S (save local). O = estado online vindo do servidor
// (G.ONLINE). Sem backend, O é null e as missões online ficam escondidas.
// =====================================================================
window.G = window.G || {};

G.MISSIONS_V2 = [

  // ===== PRINCIPAL — capítulos 1 a 10 (a corrente que termina na aba Guerra) =====
  // --- Capítulo 1: Primeiros passos ---
  { id: "m001", track: "principal", cap: 1, title: "Seu planeta", text: "Abra a aba Recursos e conheça seu planeta.", guide: { tab: "planeta" }, verify: "solo", story: true, check: () => G._f("visitTab_planeta"), reward: { metalium: 1000 } }, // já existe no jogo
  { id: "p101", track: "principal", cap: 1, title: "Assuma o comando", text: "Conclua a introdução da sua carreira.", verify: "solo", story: true, check: (S) => !!S.tutorialDone, reward: { metalium: 1000 } },
  { id: "p102", track: "principal", cap: 1, title: "Conheça a aba Naves", text: "Abra a aba Naves. É lá que suas naves são construídas.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._f("visitTab_estaleiro"), reward: { metalium: 1000 } },
  { id: "m002", track: "principal", cap: 1, title: "Mais minério", text: "Produza roids até ter 5 de Metalium.", guide: { tab: "planeta" }, verify: "solo", story: true, check: (S) => S.roids.metalium >= 5, reward: { metalium: 1500, carbonum: 1000 } }, // já existe no jogo
  { id: "m003", track: "principal", cap: 1, title: "Primeira obra", text: "Inicie a Fundição de Metalium na aba Tecnologia.", guide: { tab: "pesquisa", tech: "centroMineracao" }, verify: "solo", story: true, check: () => G.techStarted("centroMineracao"), reward: { carbonum: 2000 } }, // já existe no jogo
  { id: "m004", track: "principal", cap: 1, title: "Primeiro estudo", text: "Inicie a pesquisa Propulsores de alta velocidade. Pesquisa e obra rodam ao mesmo tempo.", guide: { tab: "pesquisa", tech: "mecanicaQuantica" }, verify: "solo", story: true, check: () => G.techStarted("mecanicaQuantica"), reward: { metalium: 1500, carbonum: 1500 } }, // já existe no jogo
  { id: "p103", track: "principal", cap: 1, title: "Duas filas ao mesmo tempo", text: "Deixe uma pesquisa e uma obra rodando juntas. As duas filas andam em paralelo.", guide: { tab: "pesquisa" }, verify: "flag", story: true, check: () => G._f("bothQueues") || (G.techDone("mecanicaQuantica") && G.techDone("centroMineracao")), reward: { metalium: 1500, carbonum: 1500 } },
  { id: "p107", track: "principal", cap: 1, title: "Indústrias de Naves", text: "Construa as Indústrias de Naves (linha Naves, na aba Tecnologia). Sem elas você só fabrica o roider da sua raça.", guide: { tab: "pesquisa", tech: "fundicaoCacas" }, verify: "solo", story: true, check: () => G.techDone("fundicaoCacas"), reward: { metalium: 2000, carbonum: 1000 } },
  { id: "m005", track: "principal", cap: 1, title: "Primeiros caças", text: "Tenha pelo menos três caças prontos. Veja a formação indicada para a primeira patrulha em Naves.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._totalShips("caca") >= 3, reward: { ships: { caca: 2 } } }, // já existe no jogo
  { id: "p108", track: "principal", cap: 1, title: "Monte uma frota", text: "Na aba Frotas, crie a Frota 1 e transfira naves do hangar para ela. Só frotas saem em missão.", guide: { tab: "frota" }, verify: "solo", story: true, check: (S) => (S.fleets || []).some((f) => G.umap.total(f.units) > 0), reward: { plutonium: 2000 } },
  { id: "m006", track: "principal", cap: 1, title: "Batalha: Patrulha de Rotina", type: "batalha", text: "Elimine a patrulha. Com Daharan, paralise toda a defesa por uma rodada com uma roider ativa.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 1, reward: { metalium: 3000, carbonum: 2000 } }, // já existe no jogo
  { id: "m007", track: "principal", cap: 1, title: "Leia o relatório", text: "Abra um relatório de batalha.", guide: { tab: "relatorios" }, verify: "solo", story: true, check: () => G._f("readReport"), reward: { xp: 50 } }, // já existe no jogo
  { id: "m008", track: "principal", cap: 1, title: "A obra ficou pronta", text: "Conclua a Fundição de Metalium (+3.000 Metalium/tick).", guide: { tab: "pesquisa", tech: "centroMineracao" }, verify: "solo", story: true, check: () => G.techDone("centroMineracao"), reward: { carbonum: 2000 } }, // já existe no jogo
  { id: "p104", track: "principal", cap: 1, title: "Mais roids", text: "Chegue a 10 roids no total (compre roids na aba Recursos ou ganhe em batalha).", guide: { tab: "planeta" }, verify: "solo", story: true, check: () => G.totalRoids() >= 10, reward: { carbonum: 1500 } },
  { id: "m009", track: "principal", cap: 1, title: "Linha de Carbonum", text: "Inicie o Desenvolvimento de Carbonum.", guide: { tab: "pesquisa", tech: "extracaoCristal" }, verify: "solo", story: true, check: () => G.techStarted("extracaoCristal"), reward: { metalium: 2500 } }, // já existe no jogo
  { id: "p105", track: "principal", cap: 1, title: "Propulsores prontos", text: "Conclua a pesquisa Propulsores de alta velocidade.", guide: { tab: "pesquisa", tech: "mecanicaQuantica" }, verify: "solo", story: true, check: () => G.techDone("mecanicaQuantica"), reward: { metalium: 2000 } },
  { id: "m010", track: "principal", cap: 1, title: "Batalha: Comboio Roubado", type: "batalha", text: "Recupere o cargueiro de Carbonum.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 2, reward: { carbonum: 6000 } }, // já existe no jogo
  { id: "m011", guide: { tab: "frota" }, track: "principal", cap: 1, title: "Defenda o planeta", text: "Segure 1 ataque ao seu planeta sem perder roids. Os ataques ao planeta chegam sozinhos, de tempos em tempos, depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Quem defende são as naves no hangar e as frotas paradas no planeta, e ninguém rouba seus recursos: só os roids, se o ataque trouxer roiders.", verify: "roteiro", story: true, check: (S) => S.stats.raidsHeld >= 1, reward: { ships: { caca: 3 }, metalium: 3000 } }, // já existe no jogo
  { id: "m012", track: "principal", cap: 1, title: "15 roids", text: "Tenha 15 roids no total.", guide: { tab: "planeta" }, verify: "solo", story: true, check: () => G.totalRoids() >= 15, reward: { metalium: 5000, carbonum: 3000 } }, // já existe no jogo
  { id: "p106", track: "principal", cap: 1, title: "Alferes", text: "Chegue ao nível 2 (patente Alferes).", verify: "solo", story: true, check: (S) => S.level >= 2, reward: { xp: 50, metalium: 2000 } },
  // --- Capítulo 2: Economia ---
  { id: "m013", track: "principal", cap: 2, title: "Extração de Carbonum", text: "Conclua a Extração de Carbonum.", guide: { tab: "pesquisa", tech: "minaCristal" }, verify: "solo", story: true, check: () => G.techDone("minaCristal"), reward: { metalium: 6000 } }, // já existe no jogo
  { id: "p201", track: "principal", cap: 2, title: "Desenvolvimento de Carbonum", text: "Conclua a pesquisa Desenvolvimento de Carbonum.", guide: { tab: "pesquisa", tech: "extracaoCristal" }, verify: "solo", story: true, check: () => G.techDone("extracaoCristal"), reward: { metalium: 2500, carbonum: 2500 } },
  { id: "m014", track: "principal", cap: 2, title: "Tecnologia Taakh", text: "Inicie o Estudo da Tecnologia Nuclear Taakh.", guide: { tab: "pesquisa", tech: "fusaoEonio" }, verify: "solo", story: true, check: () => G.techStarted("fusaoEonio"), reward: { metalium: 8000, carbonum: 8000 } }, // já existe no jogo
  { id: "p202", track: "principal", cap: 2, title: "Tecnologia Nuclear Taakh", text: "Conclua o Estudo da Tecnologia Nuclear Taakh (abre o caminho do Plutonium).", guide: { tab: "pesquisa", tech: "fusaoEonio" }, verify: "solo", story: true, check: () => G.techDone("fusaoEonio"), reward: { metalium: 8000, carbonum: 8000 } },
  { id: "m015", track: "principal", cap: 2, title: "Reator de geração rápida", text: "Conclua o Reator de geração rápida (libera Plutônium).", guide: { tab: "pesquisa", tech: "labEonio" }, verify: "solo", story: true, check: () => G.techDone("labEonio"), reward: { metalium: 10000, carbonum: 10000 } }, // já existe no jogo
  { id: "m016", track: "principal", cap: 2, title: "Cofre cheio", text: "Tenha 30.000 Metalium ao mesmo tempo.", verify: "solo", story: true, check: (S) => S.res.metalium >= 30000, reward: { roids: 2 } }, // já existe no jogo
  { id: "m017", track: "principal", cap: 2, title: "Produção de 10 mil", text: "Chegue a 10.000 de produção total por tick.", guide: { tab: "planeta" }, verify: "solo", story: true, check: () => G._prodTotal() >= 10000, reward: { plutonium: 8000 } }, // já existe no jogo
  { id: "m018", track: "principal", cap: 2, title: "20 roids", text: "Tenha 20 roids no total.", guide: { tab: "planeta" }, verify: "solo", story: true, check: () => G.totalRoids() >= 20, reward: { metalium: 12000 } }, // já existe no jogo
  { id: "p203", track: "principal", cap: 2, title: "Roids equilibrados", text: "Tenha pelo menos 5 roids de cada recurso (Metalium, Carbonum e Plutonium).", guide: { tab: "planeta" }, verify: "solo", story: true, check: (S) => G.RES.every((r) => S.roids[r] >= 5), reward: { metalium: 6000, carbonum: 6000, plutonium: 2000 } },
  { id: "m019", track: "principal", cap: 2, title: "Ruptura nuclear", text: "Conclua a Ruptura nuclear de baixo custo.", guide: { tab: "pesquisa", tech: "recursosProfundidade" }, verify: "solo", story: true, check: () => G.techDone("recursosProfundidade"), reward: { carbonum: 15000 } }, // já existe no jogo
  { id: "m020", track: "principal", cap: 2, title: "Mini aceleradores", text: "Conclua os Mini aceleradores de transmutação (+25.000 Metalium/tick).", guide: { tab: "pesquisa", tech: "minaProfundaMetal" }, verify: "solo", story: true, check: () => G.techDone("minaProfundaMetal"), reward: { carbonum: 20000, plutonium: 10000 } }, // já existe no jogo
  { id: "m021", track: "principal", cap: 2, title: "25 roids", text: "Tenha 25 roids no total.", guide: { tab: "planeta" }, verify: "solo", story: true, check: () => G.totalRoids() >= 25, reward: { roids: 3 } }, // já existe no jogo
  { id: "m022", track: "principal", cap: 2, title: "Produção de 40 mil", text: "Chegue a 40.000 de produção total por tick.", verify: "solo", story: true, check: () => G._prodTotal() >= 40000, reward: { metalium: 30000, carbonum: 20000 } }, // já existe no jogo
  { id: "p204", track: "principal", cap: 2, title: "Pesquise: Extrativismo de alto rendimento", text: "Pesquise \"Extrativismo de alto rendimento\" (linha Mineração).", guide: { tab: "pesquisa", tech: "armasPlasma" }, verify: "solo", story: true, check: () => G.techDone("armasPlasma"), reward: { metalium: 30000, carbonum: 30000 } },
  { id: "p205", track: "principal", cap: 2, title: "Construa: Extração avançada", text: "Construa a Extração avançada (+25.000 Carbonum/tick).", guide: { tab: "pesquisa", tech: "minaProfundaCristal" }, verify: "solo", story: true, check: () => G.techDone("minaProfundaCristal"), reward: { metalium: 30000, carbonum: 30000 } },
  // --- Capítulo 3: Estaleiro e frota ---
  { id: "p301", track: "principal", cap: 3, title: "Primeiro roider", text: "Fabrique o roider da sua raça (liberado desde o início). Roiders capturam roids do planeta atacado.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G.umap.total(G.umap.clean(Object.fromEntries(Object.entries(G.allPlayerShips()).filter(([k]) => G.UNIT[k] && G.UNIT[k].roider)))) >= 1, reward: { ships: { caca: 3 } } },
  { id: "p302", track: "principal", cap: 3, title: "Esquadrão de Caças", text: "Tenha 20 Caças (hangar + frotas + fila).", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._totalShips("caca") >= 20, reward: { metalium: 5000, carbonum: 3000 } },
  { id: "m023", track: "principal", cap: 3, title: "Múltiplos Propulsores", text: "Pesquise o Sistema de Múltiplos Propulsores.", guide: { tab: "pesquisa", tech: "pesqMultiplosPropulsores" }, verify: "solo", story: true, check: () => G.techDone("pesqMultiplosPropulsores"), reward: { metalium: 5000, carbonum: 5000 } }, // já existe no jogo
  { id: "m024", track: "principal", cap: 3, title: "Fábrica de Corvetas", text: "Construa a Fabricação de Corvetas.", guide: { tab: "pesquisa", tech: "producaoCorvetas" }, verify: "solo", story: true, check: () => G.techDone("producaoCorvetas"), reward: { ships: { corveta: 2 } } }, // já existe no jogo
  { id: "m025", track: "principal", cap: 3, title: "Esquadrão", text: "Tenha 10 Corvetas (hangar + frotas + fila).", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._totalShips("corveta") >= 10, reward: { metalium: 10000 } }, // já existe no jogo
  { id: "m026", track: "principal", cap: 3, title: "Ampliação de Fuselagem", text: "Pesquise a Ampliação de Fuselagem.", guide: { tab: "pesquisa", tech: "pesqFuselagem" }, verify: "solo", story: true, check: () => G.techDone("pesqFuselagem"), reward: { carbonum: 10000 } }, // já existe no jogo
  { id: "m027", track: "principal", cap: 3, title: "Fábrica de Fragatas", text: "Construa a Fabricação de Fragatas.", guide: { tab: "pesquisa", tech: "montagemFragatas" }, verify: "solo", story: true, check: () => G.techDone("montagemFragatas"), reward: { ships: { fragata: 2 } } }, // já existe no jogo
  { id: "p303", track: "principal", cap: 3, title: "Ala de Fragatas", text: "Tenha 5 Fragatas.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._totalShips("fragata") >= 5, reward: { metalium: 15000, carbonum: 10000 } },
  { id: "m028", track: "principal", cap: 3, title: "Frota de 500", text: "Chegue a 500 de pontos de frota (naves somadas).", verify: "solo", story: true, check: () => G._fleetPower() >= 500, reward: { metalium: 15000, carbonum: 10000 } }, // já existe no jogo
  { id: "m029", track: "principal", cap: 3, title: "Sistema múltiplo de armas", text: "Pesquise o Sistema múltiplo de armas.", guide: { tab: "pesquisa", tech: "pesqMultiploArmas" }, verify: "solo", story: true, check: () => G.techDone("pesqMultiploArmas"), reward: { carbonum: 20000 } }, // já existe no jogo
  { id: "m030", track: "principal", cap: 3, title: "Fábrica de Destroyers", text: "Construa a Fabricação de Destroyers.", guide: { tab: "pesquisa", tech: "fabricaDestroyers" }, verify: "solo", story: true, check: () => G.techDone("fabricaDestroyers"), reward: { ships: { destroyer: 1 } } }, // já existe no jogo
  { id: "m031", track: "principal", cap: 3, title: "Linha pesada", text: "Tenha 5 Destroyers.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._totalShips("destroyer") >= 5, reward: { metalium: 25000, plutonium: 10000 } }, // já existe no jogo
  { id: "m032", track: "principal", cap: 3, title: "Fila organizada", text: "Tenha 3 tipos de nave na fila do estaleiro ao mesmo tempo.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._queueTypes() >= 3, reward: { metalium: 10000, carbonum: 10000 } }, // já existe no jogo
  { id: "p304", track: "principal", cap: 3, title: "Frota de 1.500", text: "Chegue a 1.500 de pontos de frota (naves somadas).", guide: { tab: "frota" }, verify: "solo", story: true, check: () => G._fleetPower() >= 1500, reward: { metalium: 20000, carbonum: 15000, plutonium: 5000 } },
  // --- Capítulo 4: Cinturão e Nebulosa ---
  { id: "p401", track: "principal", cap: 4, title: "Primeira vitória", text: "Vença qualquer batalha (campanha ou Alvo).", verify: "solo", story: true, check: (S) => (S.stats.wins || 0) >= 1, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "m033", track: "principal", cap: 4, title: "Batalha: O Esconderijo", type: "batalha", text: "Ataque a base pirata no asteroide.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 3, reward: {  } }, // já existe no jogo
  { id: "m034", track: "principal", cap: 4, title: "Batalha: Contra-ataque", type: "batalha", text: "Intercepte a frota pirata.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 4, reward: {  } }, // já existe no jogo
  { id: "m035", track: "principal", cap: 4, title: "Chefe: Capitão Barba-de-Ferro", type: "batalha", text: "Derrube o líder pirata.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 5, reward: {  } }, // já existe no jogo
  { id: "p402", track: "principal", cap: 4, title: "Primeiro Alvo", text: "Vença 1 Alvo (contrato).", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => ((S.stats && S.stats.contractWins) || 0) >= 1, reward: { metalium: 5000, carbonum: 5000 } },
  { id: "m036", track: "principal", cap: 4, title: "Caçador de contratos", text: "Vença 3 contratos (Alvos).", verify: "solo", story: true, check: (S) => (S.stats.contractWins || 0) >= 3, reward: { metalium: 10000, carbonum: 10000 } }, // já existe no jogo
  { id: "m037", track: "principal", cap: 4, title: "Sem baixas", text: "Vença uma batalha sem perder nenhuma nave.", verify: "solo", story: true, check: () => G._f("flawlessWin"), reward: { plutonium: 15000 } }, // já existe no jogo
  { id: "p403", track: "principal", cap: 4, title: "Sem baixas x3", text: "Vença 3 batalhas sem perder nenhuma nave.", verify: "solo", story: true, check: (S) => ((S.stats && S.stats.flawlessWins) || 0) >= 3, reward: { plutonium: 20000 } },
  { id: "m038", track: "principal", cap: 4, title: "Batalha: Batedores", type: "batalha", text: "Expulse os batedores do enxame.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 6, reward: {  } }, // já existe no jogo
  { id: "m039", track: "principal", cap: 4, title: "Batalha: Ninho Menor", type: "batalha", text: "Destrua o ninho Insecta.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 7, reward: {  } }, // já existe no jogo
  { id: "m040", track: "principal", cap: 4, title: "Muralha", text: "Segure 5 ataques ao planeta no total.", verify: "solo", story: true, check: (S) => S.stats.raidsHeld >= 5, reward: { ships: { corveta: 5 } } }, // já existe no jogo
  { id: "p404", track: "principal", cap: 4, title: "Frotas em movimento", text: "Envie 5 frotas (campanha ou Alvos).", verify: "solo", story: true, check: (S) => ((S.stats && S.stats.fleetsSent) || 0) >= 5, reward: { metalium: 10000, carbonum: 8000 } },
  { id: "m041", track: "principal", cap: 4, title: "Batalha: Chuva de Vespas", type: "batalha", text: "Segure a onda de Vespas.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 8, reward: {  } }, // já existe no jogo
  { id: "m042", track: "principal", cap: 4, title: "Batalha: Colmeia Mineral", type: "batalha", text: "Tome o campo de roids do enxame.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 9, reward: {  } }, // já existe no jogo
  { id: "m043", track: "principal", cap: 4, title: "200 neutralizações", text: "Some 200 abates. Para Daharan também conta o maior número de naves paralisadas em uma única rodada de cada operação ofensiva.", verify: "solo", story: true, check: (S) => (S.stats.killed || 0) + (S.race === "daharan" ? S.stats.neutralized || 0 : 0) >= 200, reward: { metalium: 30000 } }, // já existe no jogo
  { id: "m044", track: "principal", cap: 4, title: "Chefe: A Rainha", type: "batalha", text: "Elimine a Rainha do enxame.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 10, reward: {  } }, // já existe no jogo
  // --- Capítulo 5: Deslocamento ---
  { id: "m045", track: "principal", cap: 5, title: "Viagem de alta velocidade", text: "Construa a Viagem de alta velocidade (−1 tick de viagem).", guide: { tab: "pesquisa", tech: "geradorSubvacuo" }, verify: "solo", story: true, check: () => G.techDone("geradorSubvacuo"), reward: { carbonum: 10000 } }, // já existe no jogo
  { id: "m046", track: "principal", cap: 5, title: "Queima de anti-plutônium", text: "Pesquise a Queima de anti-plutônium.", guide: { tab: "pesquisa", tech: "geracaoPortais" }, verify: "solo", story: true, check: () => G.techDone("geracaoPortais"), reward: { metalium: 15000 } }, // já existe no jogo
  { id: "m047", track: "principal", cap: 5, title: "Propulsores de Anti-matéria", text: "Construa os Propulsores de Anti-matéria (−2 ticks de viagem).", guide: { tab: "pesquisa", tech: "reguladorPortais" }, verify: "solo", story: true, check: () => G.techDone("reguladorPortais"), reward: { carbonum: 20000 } }, // já existe no jogo
  { id: "m048", track: "principal", cap: 5, title: "Duas frentes", text: "Tenha 2 frotas fora ao mesmo tempo.", verify: "solo", story: true, check: () => G.fleetsOut().length >= 2, reward: { metalium: 20000 } }, // já existe no jogo
  { id: "p503", track: "principal", cap: 5, title: "Três frentes", text: "Tenha 3 frotas fora ao mesmo tempo.", guide: { tab: "frota" }, verify: "solo", story: true, check: () => G.fleetsOut().length >= 3, reward: { metalium: 30000, carbonum: 20000 } },
  { id: "m049", track: "principal", cap: 5, title: "Hiper computadores", text: "Pesquise os Hiper computadores.", guide: { tab: "pesquisa", tech: "dobrasEspaciais" }, verify: "solo", story: true, check: () => G.techDone("dobrasEspaciais"), reward: { plutonium: 25000 } }, // já existe no jogo
  { id: "m050", track: "principal", cap: 5, title: "Saltos espaciais", text: "Construa os Saltos espaciais.", guide: { tab: "pesquisa", tech: "estabilizadorVortex" }, verify: "solo", story: true, check: () => G.techDone("estabilizadorVortex"), reward: { metalium: 40000, carbonum: 40000 } }, // já existe no jogo
  { id: "p501", track: "principal", cap: 5, title: "Pesquise: Estudo de buracos de minhoca", text: "Pesquise \"Estudo de buracos de minhoca\" (linha Deslocamento).", guide: { tab: "pesquisa", tech: "hiperespaco" }, verify: "solo", story: true, check: () => G.techDone("hiperespaco"), reward: { metalium: 45000, carbonum: 45000, plutonium: 18000 } },
  { id: "p502", track: "principal", cap: 5, title: "Construa: Travessia de buracos", text: "Construa \"Travessia de buracos\" (linha Deslocamento).", guide: { tab: "pesquisa", tech: "reatorHiperespaco" }, verify: "solo", story: true, check: () => G.techDone("reatorHiperespaco"), reward: { metalium: 50000, carbonum: 50000, plutonium: 20000 } },
  { id: "p504", track: "principal", cap: 5, title: "Capitão", text: "Chegue ao nível 4 (patente Capitão).", verify: "solo", story: true, check: (S) => S.level >= 4, reward: { metalium: 20000, carbonum: 15000, plutonium: 5000 } },
  // --- Capítulo 6: Inteligência e Sabotagem ---
  { id: "m051", track: "principal", cap: 6, title: "Escola de Espionagem", text: "Pesquise a Escola de Espionagem.", guide: { tab: "pesquisa", tech: "pesqEscolaEspionagem" }, verify: "solo", story: true, check: () => G.techDone("pesqEscolaEspionagem"), reward: { metalium: 5000, carbonum: 5000 } }, // já existe no jogo
  { id: "m052", track: "principal", cap: 6, title: "Central de Inteligência", text: "Construa a Central de Inteligência.", guide: { tab: "pesquisa", tech: "centralInteligencia" }, verify: "solo", story: true, check: () => G.techDone("centralInteligencia"), reward: { carbonum: 10000 } }, // já existe no jogo
  { id: "m053", track: "principal", cap: 6, title: "Treinamento padrão", text: "Pesquise o Treinamento padrão de agentes.", guide: { tab: "pesquisa", tech: "pesqTreinamentoPadrao" }, verify: "solo", story: true, check: () => G.techDone("pesqTreinamentoPadrao"), reward: { plutonium: 10000 } }, // já existe no jogo
  { id: "m054", track: "principal", cap: 6, title: "Serviço Secreto", text: "Construa a Formação do Serviço Secreto.", guide: { tab: "pesquisa", tech: "servicoSecreto" }, verify: "solo", story: true, check: () => G.techDone("servicoSecreto"), reward: { metalium: 20000 } }, // já existe no jogo
  { id: "p601", track: "principal", cap: 6, title: "Pesquise: Treinamento de especialistas", text: "Pesquise \"Treinamento de especialistas\" (linha Inteligência).", guide: { tab: "pesquisa", tech: "pesqEspecialistas" }, verify: "solo", story: true, check: () => G.techDone("pesqEspecialistas"), reward: { metalium: 10500, carbonum: 10500 } },
  { id: "m055", track: "principal", cap: 6, title: "Táticas de Sabotagem", text: "Pesquise as Táticas de Sabotagem.", guide: { tab: "pesquisa", tech: "pesqTaticasSabotagem" }, verify: "solo", story: true, check: () => G.techDone("pesqTaticasSabotagem"), reward: { metalium: 5000, carbonum: 5000 } }, // já existe no jogo
  { id: "m056", track: "principal", cap: 6, title: "Sistemas de Mineração", text: "Construa os Sistemas de Mineração (sabotagem).", guide: { tab: "pesquisa", tech: "sabSistemasMineracao" }, verify: "solo", story: true, check: () => G.techDone("sabSistemasMineracao"), reward: { carbonum: 10000 } }, // já existe no jogo
  { id: "m057", track: "principal", cap: 6, title: "Estudo de produção", text: "Pesquise o Estudo de produção (sabotagem).", guide: { tab: "pesquisa", tech: "pesqEstudoProducao" }, verify: "solo", story: true, check: () => G.techDone("pesqEstudoProducao"), reward: { plutonium: 20000 } }, // já existe no jogo
  { id: "m058", track: "principal", cap: 6, title: "Equipe de Produção", text: "Construa a Equipe de Produção (sabotagem).", guide: { tab: "pesquisa", tech: "sabEquipeProducao" }, verify: "solo", story: true, check: () => G.techDone("sabEquipeProducao"), reward: { metalium: 25000 } }, // já existe no jogo
  { id: "m059", track: "principal", cap: 6, title: "Agentes Militares", text: "Construa os Agentes Militares (inteligência).", guide: { tab: "pesquisa", tech: "agentesMilitares" }, verify: "solo", story: true, check: () => G.techDone("agentesMilitares"), reward: { carbonum: 30000 } }, // já existe no jogo
  { id: "m060", track: "principal", cap: 6, title: "Infiltração na Inteligência", text: "Construa a Infiltração na Inteligência (sabotagem).", guide: { tab: "pesquisa", tech: "sabInfiltracao" }, verify: "solo", story: true, check: () => G.techDone("sabInfiltracao"), reward: { metalium: 30000, carbonum: 30000 } }, // já existe no jogo
  { id: "p602", track: "principal", cap: 6, title: "Pesquise: Táticas de pistas falsas", text: "Pesquise \"Táticas de pistas falsas\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqPistasFalsas" }, verify: "solo", story: true, check: () => G.techDone("pesqPistasFalsas"), reward: { metalium: 6000, carbonum: 6000 } },
  { id: "p603", track: "principal", cap: 6, title: "Pesquise: Novas táticas de mineração", text: "Pesquise \"Novas táticas de mineração\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqNovasMineracao" }, verify: "solo", story: true, check: () => G.techDone("pesqNovasMineracao"), reward: { metalium: 12000, carbonum: 12000 } },
  { id: "p604", track: "principal", cap: 6, title: "Construa: Equipe de Mineração", text: "Construa \"Equipe de Mineração\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "sabEquipeMineracao" }, verify: "solo", story: true, check: () => G.techDone("sabEquipeMineracao"), reward: { metalium: 18000, carbonum: 18000 } },
  { id: "p605", track: "principal", cap: 6, title: "Pesquise: Investimento em Captação", text: "Pesquise \"Investimento em Captação\" (linha Inteligência).", guide: { tab: "pesquisa", tech: "pesqCaptacao" }, verify: "solo", story: true, check: () => G.techDone("pesqCaptacao"), reward: { metalium: 22500, carbonum: 22500 } },
  { id: "p606", track: "principal", cap: 6, title: "Construa: Equipe de Transmissão", text: "Construa \"Equipe de Transmissão\" (linha Inteligência).", guide: { tab: "pesquisa", tech: "transmissao" }, verify: "solo", story: true, check: () => G.techDone("transmissao"), reward: { metalium: 30000, carbonum: 30000 } },
  { id: "p607", track: "principal", cap: 6, title: "Pesquise: Novas táticas de Produção", text: "Pesquise \"Novas táticas de Produção\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqNovasProducao" }, verify: "solo", story: true, check: () => G.techDone("pesqNovasProducao"), reward: { metalium: 30000, carbonum: 30000 } },
  { id: "p608", track: "principal", cap: 6, title: "Construa: Equipe Avançada de Produção", text: "Construa \"Equipe Avançada de Produção\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "sabProducaoAvancada" }, verify: "solo", story: true, check: () => G.techDone("sabProducaoAvancada"), reward: { metalium: 37500, carbonum: 37500 } },
  { id: "p609", track: "principal", cap: 6, title: "Pesquise: Táticas de Infiltração", text: "Pesquise \"Táticas de Infiltração\" (linha Inteligência).", guide: { tab: "pesquisa", tech: "pesqInfiltracao" }, verify: "solo", story: true, check: () => G.techDone("pesqInfiltracao"), reward: { metalium: 40000, carbonum: 40000, plutonium: 16000 } },
  { id: "p610", track: "principal", cap: 6, title: "Construa: Agentes Duplos", text: "Construa \"Agentes Duplos\" (linha Inteligência).", guide: { tab: "pesquisa", tech: "agentesDuplos" }, verify: "solo", story: true, check: () => G.techDone("agentesDuplos"), reward: { metalium: 40000, carbonum: 40000, plutonium: 16000 } },
  { id: "p611", track: "principal", cap: 6, title: "Pesquise: Roubo tecnológico", text: "Pesquise \"Roubo tecnológico\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqRouboTec" }, verify: "solo", story: true, check: () => G.techDone("pesqRouboTec"), reward: { metalium: 40000, carbonum: 40000, plutonium: 16000 } },
  { id: "p612", track: "principal", cap: 6, title: "Construa: Equipe Assimiladora", text: "Construa \"Equipe Assimiladora\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "sabAssimiladora" }, verify: "solo", story: true, check: () => G.techDone("sabAssimiladora"), reward: { metalium: 40000, carbonum: 40000, plutonium: 16000 } },
  // --- Capítulo 9: Fronteira e Vazio ---
  { id: "m079", track: "principal", cap: 9, title: "Armas de alto impacto", text: "Pesquise as Armas de alto impacto.", guide: { tab: "pesquisa", tech: "pesqAltoImpacto" }, verify: "solo", story: true, check: () => G.techDone("pesqAltoImpacto"), reward: { carbonum: 30000 } }, // já existe no jogo
  { id: "m080", track: "principal", cap: 9, title: "Fábrica de Cruzadores", text: "Construa a Fabricação de Cruzadores.", guide: { tab: "pesquisa", tech: "industriaCruzadores" }, verify: "solo", story: true, check: () => G.techDone("industriaCruzadores"), reward: { ships: { cruzador: 1 } } }, // já existe no jogo
  { id: "p902", track: "principal", cap: 9, title: "Primeiro Cruzador", text: "Tenha 1 Cruzador.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._totalShips("cruzador") >= 1, reward: { metalium: 40000, carbonum: 30000, plutonium: 10000 } },
  { id: "p901", track: "principal", cap: 9, title: "Pesquise: Cidades espaciais", text: "Pesquise \"Cidades espaciais\" (linha Naves).", guide: { tab: "pesquisa", tech: "pesqCidadesEspaciais" }, verify: "solo", story: true, check: () => G.techDone("pesqCidadesEspaciais"), reward: { metalium: 45000, carbonum: 45000, plutonium: 18000 } },
  { id: "m081a", track: "principal", cap: 9, title: "Batalha: Sinal Estranho", type: "batalha", text: "Rastreie a sonda Mech.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 11, reward: {  } }, // já existe no jogo
  { id: "m081b", track: "principal", cap: 9, title: "Batalha: Fábrica Abandonada", type: "batalha", text: "Desligue a fábrica Mech.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 12, reward: {  } }, // já existe no jogo
  { id: "m081c", track: "principal", cap: 9, title: "Batalha: Os Assimilados", type: "batalha", text: "Rompa a passagem guardada pelos Assimilados.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 13, reward: {  } }, // já existe no jogo
  { id: "m081d", track: "principal", cap: 9, title: "Batalha: Linha de Montagem", type: "batalha", text: "Destrua a linha de montagem Mech.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 14, reward: {  } }, // já existe no jogo
  { id: "m082", track: "principal", cap: 9, title: "Chefe: O Núcleo", type: "batalha", text: "Desligue o Núcleo-Mãe renegado.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 15, reward: {  } }, // já existe no jogo
  { id: "m083", track: "principal", cap: 9, title: "Cidades espaciais + Naves-Mãe", text: "Construa a Fabricação de Naves Mãe.", guide: { tab: "pesquisa", tech: "estaleirosOrbitais" }, verify: "solo", story: true, check: () => G.techDone("estaleirosOrbitais"), reward: { ships: { navemae: 1 } } }, // já existe no jogo
  { id: "p904", track: "principal", cap: 9, title: "Nave-mãe na frota", text: "Tenha 1 Nave-mãe.", guide: { tab: "estaleiro" }, verify: "solo", story: true, check: () => G._totalShips("navemae") >= 1, reward: { metalium: 80000, carbonum: 50000, plutonium: 20000 } },
  { id: "p905", track: "principal", cap: 9, title: "Frota de 10 mil", text: "Chegue a 10.000 de pontos de frota (naves somadas).", guide: { tab: "frota" }, verify: "solo", story: true, check: () => G._fleetPower() >= 10000, reward: { metalium: 100000, carbonum: 60000, plutonium: 30000 } },
  { id: "m084a", track: "principal", cap: 9, title: "Batalha: Silêncio no Rádio", type: "batalha", text: "Investigue as colônias caladas.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 16, reward: {  } }, // já existe no jogo
  { id: "m084b", track: "principal", cap: 9, title: "Batalha: Sombras", type: "batalha", text: "Enfrente as naves do Vazio.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 17, reward: {  } }, // já existe no jogo
  { id: "m084c", track: "principal", cap: 9, title: "Batalha: O Portal", type: "batalha", text: "Proteja os engenheiros no portal.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 18, reward: {  } }, // já existe no jogo
  { id: "m084d", track: "principal", cap: 9, title: "Batalha: Eclipse", type: "batalha", text: "Enfrente a frota principal do Vazio.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 19, reward: {  } }, // já existe no jogo
  { id: "m085", track: "principal", cap: 9, title: "Chefe: Arauto do Vazio", type: "batalha", text: "Derrote o Arauto do Vazio.", guide: { tab: "missoes" }, verify: "solo", story: true, check: (S) => S.camp >= 20, reward: {  } }, // já existe no jogo
  // --- Capítulo 10: Lenda ---
  { id: "p1001", track: "principal", cap: 10, title: "Pesquise: Reatores auto-sustentáveis", text: "Pesquise \"Reatores auto-sustentáveis\" (linha Mineração).", guide: { tab: "pesquisa", tech: "materiaisReforcados" }, verify: "solo", story: true, check: () => G.techDone("materiaisReforcados"), reward: { metalium: 45000, carbonum: 45000, plutonium: 18000 } },
  { id: "m086", track: "principal", cap: 10, title: "Mineração completa", text: "Conclua o Reator residual de Plutônium (fim da linha de Mineração).", guide: { tab: "pesquisa", tech: "labReforcado" }, verify: "solo", story: true, check: () => G.techDone("labReforcado"), reward: { plutonium: 100000 } }, // já existe no jogo
  { id: "p1002", track: "principal", cap: 10, title: "Pesquise: Guerra Psicológica", text: "Pesquise \"Guerra Psicológica\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqGuerraPsicologica" }, verify: "solo", story: true, check: () => G.techDone("pesqGuerraPsicologica"), reward: { metalium: 54000, carbonum: 54000, plutonium: 21500 } },
  { id: "p1003", track: "principal", cap: 10, title: "Construa: Rede de Boatos", text: "Construa \"Rede de Boatos\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "sabRedeBoatos" }, verify: "solo", story: true, check: () => G.techDone("sabRedeBoatos"), reward: { metalium: 90000, carbonum: 90000, plutonium: 36000 } },
  { id: "p1004", track: "principal", cap: 10, title: "Pesquise: Agitação Social", text: "Pesquise \"Agitação Social\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqAgitacao" }, verify: "solo", story: true, check: () => G.techDone("pesqAgitacao"), reward: { metalium: 72000, carbonum: 72000, plutonium: 29000 } },
  { id: "p1005", track: "principal", cap: 10, title: "Construa: Célula de Intrigas", text: "Construa \"Célula de Intrigas\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "sabIntrigas" }, verify: "solo", story: true, check: () => G.techDone("sabIntrigas"), reward: { metalium: 114000, carbonum: 114000, plutonium: 45500 } },
  { id: "p1006", track: "principal", cap: 10, title: "Pesquise: Rede de Suborno", text: "Pesquise \"Rede de Suborno\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqRedeSuborno" }, verify: "solo", story: true, check: () => G.techDone("pesqRedeSuborno"), reward: { metalium: 96000, carbonum: 96000, plutonium: 38500 } },
  { id: "p1007", track: "principal", cap: 10, title: "Construa: Equipe de Suborno", text: "Construa \"Equipe de Suborno\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "sabSuborno" }, verify: "solo", story: true, check: () => G.techDone("sabSuborno"), reward: { metalium: 120000, carbonum: 120000, plutonium: 48000 } },
  { id: "p1008", track: "principal", cap: 10, title: "Pesquise: Bloqueio Orbital", text: "Pesquise \"Bloqueio Orbital\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "pesqBloqueioOrbital" }, verify: "solo", story: true, check: () => G.techDone("pesqBloqueioOrbital"), reward: { metalium: 120000, carbonum: 120000, plutonium: 48000 } },
  { id: "p1009", track: "principal", cap: 10, title: "Construa: Equipe de Bloqueio", text: "Construa \"Equipe de Bloqueio\" (linha Sabotagem).", guide: { tab: "pesquisa", tech: "sabIsolamento" }, verify: "solo", story: true, check: () => G.techDone("sabIsolamento"), reward: { metalium: 120000, carbonum: 120000, plutonium: 48000 } },
  { id: "p1010", track: "principal", cap: 10, title: "Mestre de todas as linhas", text: "Conclua os 60 itens da árvore de tecnologia.", guide: { tab: "pesquisa" }, verify: "solo", story: true, check: () => G.TECH.every((t) => G.techDone(t.key)), reward: { metalium: 250000, carbonum: 250000, plutonium: 100000, badge: "Mestre da Árvore" } },
  { id: "m087", track: "principal", cap: 10, title: "Lenda Galáctica", text: "Chegue ao nível 11.", verify: "solo", story: true, check: (S) => S.level >= 11, reward: {  } }, // já existe no jogo

  // ===== TRILHA SOCIAL — WhatsApp, chat, aliança, galáxia, ataque em dupla/grupo =====
  { id: "m061", track: "social", cap: 7, title: "Veja o convite do WhatsApp", type: "link", link: "whatsapp", text: "Entre no grupo do WhatsApp — é lá que a galera marca as partidas.", verify: "clique", check: () => G._f("clicked_whatsapp"), reward: { metalium: 20000, carbonum: 20000, plutonium: 10000 } }, // já existe no jogo
  { id: "s101", track: "social", cap: 7, title: "Diga que entrou no grupo", type: "honra", link: "whatsapp", text: "Entrou no grupo do WhatsApp? Toque em \"Já entrei\" pra confirmar. É lá que a galera marca as partidas do RUR e do clássico.", verify: "honra", check: () => G._f("honra_whatsapp"), reward: { metalium: 10000, carbonum: 10000, plutonium: 5000 } },
  { id: "m062", track: "social", cap: 7, title: "Passe no fórum", type: "link", link: "forum", text: "Dê uma passada no fórum da comunidade.", verify: "clique", check: () => G._f("clicked_forum"), reward: { metalium: 10000 } }, // já existe no jogo
  { id: "s102", track: "social", cap: 7, title: "Siga o Instagram", type: "link", link: "instagram", text: "Siga o Galactic War no Instagram pra ver novidades e eventos.", verify: "clique", check: () => G._f("clicked_instagram"), reward: { metalium: 8000, carbonum: 5000 } },
  { id: "s201", track: "social", cap: 7, title: "Comandante online", text: "Crie sua conta online da Campanha (ou entre com a conta do Galactic War). Seu save vai pro servidor.", verify: "backend", online: true, check: (S, O) => !!O && (O.account), reward: { plutonium: 30000, badge: "Pioneiro" } },
  { id: "s202", track: "social", cap: 7, title: "Diga oi ao universo", text: "Mande 1 mensagem no chat do universo. Apresente-se pra galera.", guide: { tab: "chat" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.chatUniverseMsgs || 0) >= 1), reward: { metalium: 20000 } },
  { id: "s203", track: "social", cap: 7, title: "Puxe conversa", text: "Responda a mensagem de outro jogador no chat do universo.", guide: { tab: "chat" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.chatReplies || 0) >= 1), reward: { carbonum: 20000 } },
  { id: "s204", track: "social", cap: 7, title: "Papo firme", text: "Converse com 3 jogadores diferentes no chat do universo (responda ou seja respondido).", guide: { tab: "chat" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.chatPartners || 0) >= 3), reward: { metalium: 25000, carbonum: 25000, plutonium: 10000 } },
  { id: "s301", track: "social", cap: 8, title: "Conheça sua galáxia", text: "Abra o painel da galáxia. Toda conta nova entra numa galáxia de 3 a 5 jogadores.", guide: { tab: "galaxia" }, verify: "backend", online: true, check: (S, O) => !!O && (O.galaxyPanelOpened), reward: { metalium: 10000 } },
  { id: "s302", track: "social", cap: 8, title: "Galáxia com gente", text: "Esteja numa galáxia com 3 ou mais jogadores.", guide: { tab: "galaxia" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.galaxySize || 0) >= 3), reward: { metalium: 20000, carbonum: 20000 } },
  { id: "s303", track: "social", cap: 8, title: "Oi, vizinhos", text: "Mande 1 mensagem no chat da galáxia.", guide: { tab: "galaxia" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.chatGalaxyMsgs || 0) >= 1), reward: { carbonum: 15000 } },
  { id: "s304", track: "social", cap: 8, title: "Crie uma aliança", text: "Crie sua própria aliança (escolha a TAG de 3 ou 4 letras).", guide: { tab: "alianca" }, verify: "backend", online: true, check: (S, O) => !!O && (O.allianceFounded), reward: { metalium: 30000, carbonum: 30000, badge: "Fundador" } },
  { id: "s305", track: "social", cap: 8, title: "Entre numa aliança", text: "Entre numa aliança existente (aceite um convite ou tenha seu pedido aceito).", guide: { tab: "alianca" }, verify: "backend", online: true, check: (S, O) => !!O && (O.allianceJoined), reward: { metalium: 30000, carbonum: 30000 } },
  { id: "s306", track: "social", cap: 8, title: "Voz da aliança", text: "Mande 1 mensagem no chat da aliança.", guide: { tab: "alianca" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.chatAllianceMsgs || 0) >= 1), reward: { plutonium: 15000 } },
  { id: "s307", track: "social", cap: 8, title: "Recrutador", text: "Convide 1 jogador pra sua aliança (o convite precisa ser aceito).", guide: { tab: "alianca" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.recruitsAccepted || 0) >= 1), reward: { roids: 2 } },
  { id: "s308", track: "social", cap: 8, title: "Aliança de 3", text: "Sua aliança tem 3 ou mais membros.", guide: { tab: "alianca" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.allianceMembers || 0) >= 3), reward: { roids: 3 } },
  { id: "s309", track: "social", cap: 8, title: "Chame um amigo", text: "Compartilhe seu link de convite. Vale quando o amigo cria a conta e joga.", verify: "backend", online: true, check: (S, O) => !!O && ((O.friendsInvited || 0) >= 1), reward: { metalium: 30000, carbonum: 20000, ships: { fragata: 3 } } },
  { id: "s310", track: "social", cap: 8, title: "Ataque em dupla", text: "Participe de 1 ataque conjunto com outro jogador (2 jogadores no mesmo alvo, mesmo tick).", guide: { tab: "guerra" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.jointAttacks2 || 0) >= 1), reward: { ships: { destroyer: 3 } } },
  { id: "s311", track: "social", cap: 8, title: "Dupla vencedora", text: "Vença 1 ataque em dupla.", guide: { tab: "guerra" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.jointWins2 || 0) >= 1), reward: { metalium: 40000, carbonum: 30000, plutonium: 10000 } },
  { id: "s312", track: "social", cap: 8, title: "Ataque em grupo", text: "Participe de 1 ataque conjunto com 3 ou mais jogadores.", guide: { tab: "guerra" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.groupAttacks3 || 0) >= 1), reward: { ships: { cruzador: 1 } } },
  { id: "s313", track: "social", cap: 8, title: "Líder de ataque", text: "Organize (seja o líder de) 1 ataque conjunto que termine em vitória.", guide: { tab: "guerra" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.ledJointWins || 0) >= 1), reward: { plutonium: 50000, badge: "Estrategista" } },
  { id: "s314", track: "social", cap: 8, title: "Defenda um aliado", text: "Mande frota pra defender o planeta de alguém da sua galáxia ou aliança, e ela lute.", guide: { tab: "galaxia" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.allyDefenses || 0) >= 1), reward: { metalium: 40000, carbonum: 40000 } },
  { id: "s315", track: "social", cap: 8, title: "Galáxia forte", text: "Os roids somados de todos os jogadores da sua galáxia chegam a 150.", guide: { tab: "galaxia" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.galaxyRoids || 0) >= 150), reward: { roids: 3 } },
  { id: "s316", track: "social", cap: 8, title: "Irmandade", text: "Sua aliança vence 5 ataques conjuntos.", guide: { tab: "alianca" }, verify: "backend", online: true, check: (S, O) => !!O && ((O.allianceJointWins || 0) >= 5), reward: { badge: "Irmandade" } },
  { id: "s317", track: "social", cap: 8, title: "Veterano social", text: "Mande 25 mensagens somando os chats do universo, da galáxia e da aliança.", guide: { tab: "chat" }, verify: "backend", online: true, check: (S, O) => !!O && (((O.chatUniverseMsgs || 0) + (O.chatGalaxyMsgs || 0) + (O.chatAllianceMsgs || 0)) >= 25), reward: { metalium: 50000, carbonum: 50000, plutonium: 20000 } },

  // ===== TRILHA COMBATE =====
  { id: "c11", track: "combate", cap: 4, tier: 1, title: "5 vitórias", text: "Vença 5 batalhas no total (campanha, Alvos e Zona Infinita).", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 5, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "c12", track: "combate", cap: 4, tier: 2, title: "15 vitórias", text: "Vença 15 batalhas no total (campanha, Alvos e Zona Infinita).", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 15, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c13", track: "combate", cap: 4, tier: 3, title: "40 vitórias", text: "Vença 40 batalhas no total (campanha, Alvos e Zona Infinita).", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 40, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c14", track: "combate", cap: 4, tier: 4, title: "100 vitórias", text: "Vença 100 batalhas no total (campanha, Alvos e Zona Infinita).", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 100, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "c15", track: "combate", cap: 4, tier: 5, title: "250 vitórias", text: "Vença 250 batalhas no total (campanha, Alvos e Zona Infinita).", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 250, reward: { metalium: 150000, carbonum: 100000, plutonium: 40000 } },
  { id: "c21", track: "combate", cap: 4, tier: 1, title: "50 abates", text: "Abata 50 naves inimigas no total.", verify: "solo", check: (S) => ((S.stats && S.stats.killed) || 0) >= 50, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c22", track: "combate", cap: 4, tier: 2, title: "500 abates", text: "Abata 500 naves inimigas no total.", verify: "solo", check: (S) => ((S.stats && S.stats.killed) || 0) >= 500, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c23", track: "combate", cap: 4, tier: 3, title: "2.000 abates", text: "Abata 2.000 naves inimigas no total.", verify: "solo", check: (S) => ((S.stats && S.stats.killed) || 0) >= 2000, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "c24", track: "combate", cap: 4, tier: 4, title: "10.000 abates", text: "Abata 10.000 naves inimigas no total.", verify: "solo", check: (S) => ((S.stats && S.stats.killed) || 0) >= 10000, reward: { metalium: 150000, carbonum: 100000, plutonium: 40000 } },
  { id: "c31", track: "combate", cap: 4, tier: 1, title: "Vitória limpa", text: "Vença 1 batalha sem perder nenhuma nave.", verify: "contador", check: (S) => ((S.stats && S.stats.flawlessWins) || 0) >= 1, reward: { metalium: 4000, carbonum: 3000, plutonium: 2000 } },
  { id: "c32", track: "combate", cap: 4, tier: 2, title: "5 vitórias sem baixas", text: "Vença 5 batalhas sem perder nenhuma nave.", verify: "contador", check: (S) => ((S.stats && S.stats.flawlessWins) || 0) >= 5, reward: { metalium: 12000, carbonum: 9000, plutonium: 7000 } },
  { id: "c33", track: "combate", cap: 4, tier: 3, title: "15 vitórias sem baixas", text: "Vença 15 batalhas sem perder nenhuma nave.", verify: "contador", check: (S) => ((S.stats && S.stats.flawlessWins) || 0) >= 15, reward: { metalium: 30000, carbonum: 22000, plutonium: 14000 } },
  { id: "c34", track: "combate", cap: 4, tier: 4, title: "40 vitórias sem baixas", text: "Vença 40 batalhas sem perder nenhuma nave.", verify: "contador", check: (S) => ((S.stats && S.stats.flawlessWins) || 0) >= 40, reward: { metalium: 70000, carbonum: 50000, plutonium: 28000 } },
  { id: "c41", track: "combate", cap: 4, tier: 1, title: "5 Alvos vencidos", text: "Vença 5 Alvos (contratos).", guide: { tab: "missoes" }, verify: "solo", check: (S) => ((S.stats && S.stats.contractWins) || 0) >= 5, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "c42", track: "combate", cap: 4, tier: 2, title: "15 Alvos vencidos", text: "Vença 15 Alvos (contratos).", guide: { tab: "missoes" }, verify: "solo", check: (S) => ((S.stats && S.stats.contractWins) || 0) >= 15, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c43", track: "combate", cap: 4, tier: 3, title: "40 Alvos vencidos", text: "Vença 40 Alvos (contratos).", guide: { tab: "missoes" }, verify: "solo", check: (S) => ((S.stats && S.stats.contractWins) || 0) >= 40, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c44", track: "combate", cap: 4, tier: 4, title: "100 Alvos vencidos", text: "Vença 100 Alvos (contratos).", guide: { tab: "missoes" }, verify: "solo", check: (S) => ((S.stats && S.stats.contractWins) || 0) >= 100, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "c51", track: "combate", cap: 9, tier: 1, title: "Caçador de chefes", text: "Vença 1 chefe de setor.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.campBossWins) || 0) >= 1, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c52", track: "combate", cap: 9, tier: 2, title: "2 chefes derrotados", text: "Vença 2 chefes de setor.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.campBossWins) || 0) >= 2, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c53", track: "combate", cap: 9, tier: 3, title: "3 chefes derrotados", text: "Vença 3 chefes de setor.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.campBossWins) || 0) >= 3, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "c54", track: "combate", cap: 9, tier: 4, title: "4 chefes derrotados", text: "Vença 4 chefes de setor.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.campBossWins) || 0) >= 4, reward: { metalium: 150000, carbonum: 100000, plutonium: 40000, badge: "Matador de Chefes" } },
  { id: "c61", track: "combate", cap: 10, tier: 1, title: "Zona Infinita: 5 vitórias", text: "Vença 5 batalhas na Zona de Guerra Infinita.", guide: { tab: "guerra" }, verify: "solo", check: (S) => (S.endlessWins || 0) >= 5, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c62", track: "combate", cap: 10, tier: 2, title: "Zona Infinita: 20 vitórias", text: "Vença 20 batalhas na Zona de Guerra Infinita.", guide: { tab: "guerra" }, verify: "solo", check: (S) => (S.endlessWins || 0) >= 20, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c63", track: "combate", cap: 10, tier: 3, title: "Zona Infinita: 50 vitórias", text: "Vença 50 batalhas na Zona de Guerra Infinita.", guide: { tab: "guerra" }, verify: "solo", check: (S) => (S.endlessWins || 0) >= 50, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "c64", track: "combate", cap: 10, tier: 4, title: "Zona Infinita: 150 vitórias", text: "Vença 150 batalhas na Zona de Guerra Infinita.", guide: { tab: "guerra" }, verify: "solo", check: (S) => (S.endlessWins || 0) >= 150, reward: { metalium: 150000, carbonum: 100000, plutonium: 40000 } },
  { id: "c71", track: "combate", cap: 5, tier: 1, title: "2 frotas fora", text: "Tenha 2 frotas fora ao mesmo tempo.", guide: { tab: "frota" }, verify: "contador", check: (S) => ((S.stats && S.stats.maxFleetsOut) || 0) >= 2, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c72", track: "combate", cap: 5, tier: 2, title: "3 frotas fora", text: "Tenha 3 frotas fora ao mesmo tempo.", guide: { tab: "frota" }, verify: "contador", check: (S) => ((S.stats && S.stats.maxFleetsOut) || 0) >= 3, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c73", track: "combate", cap: 5, tier: 3, title: "4 frotas fora", text: "Tenha 4 frotas fora ao mesmo tempo.", guide: { tab: "frota" }, verify: "contador", check: (S) => ((S.stats && S.stats.maxFleetsOut) || 0) >= 4, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "c81", track: "combate", cap: 4, title: "Derrote: Piratas do Cinturão", text: "Vença 3 batalhas contra Piratas do Cinturão.", verify: "contador", check: (S) => ((S.stats && S.stats.factionWins_piratas) || 0) >= 3, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c82", track: "combate", cap: 4, title: "Derrote: Enxame Insecta", text: "Vença 3 batalhas contra Enxame Insecta.", verify: "contador", check: (S) => ((S.stats && S.stats.factionWins_insecta) || 0) >= 3, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "c83", track: "combate", cap: 9, title: "Derrote: c-Mech Renegados", text: "Vença 3 batalhas contra c-Mech Renegados.", verify: "contador", check: (S) => ((S.stats && S.stats.factionWins_mech) || 0) >= 3, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c84", track: "combate", cap: 9, title: "Derrote: Dissidentes Daharan", text: "Vença 3 batalhas contra Dissidentes Daharan.", verify: "contador", check: (S) => ((S.stats && S.stats.factionWins_daharan) || 0) >= 3, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c85", track: "combate", cap: 9, title: "Derrote: Clã Rakshasa", text: "Vença 3 batalhas contra Clã Rakshasa.", verify: "contador", check: (S) => ((S.stats && S.stats.factionWins_rakshasa) || 0) >= 3, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c86", track: "combate", cap: 9, title: "Derrote: Desertores Humanos", text: "Vença 3 batalhas contra Desertores Humanos.", verify: "contador", check: (S) => ((S.stats && S.stats.factionWins_humanos) || 0) >= 3, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "c87", track: "combate", cap: 9, title: "Derrote: Armada do Vazio", text: "Vença 3 batalhas contra Armada do Vazio.", verify: "contador", check: (S) => ((S.stats && S.stats.factionWins_vazio) || 0) >= 3, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },

  // ===== TRILHA DEFESA =====
  { id: "d11", guide: { tab: "frota" }, track: "defesa", cap: 4, tier: 1, title: "3 defesas", text: "Segure 3 ataques ao seu planeta sem perder roids. Os ataques ao planeta chegam sozinhos, de tempos em tempos, depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Quem defende são as naves no hangar e as frotas paradas no planeta, e ninguém rouba seus recursos: só os roids, se o ataque trouxer roiders.", verify: "solo", check: (S) => ((S.stats && S.stats.raidsHeld) || 0) >= 3, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "d12", guide: { tab: "frota" }, track: "defesa", cap: 4, tier: 2, title: "10 defesas", text: "Segure 10 ataques ao seu planeta sem perder roids. Os ataques ao planeta chegam sozinhos, de tempos em tempos, depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Quem defende são as naves no hangar e as frotas paradas no planeta, e ninguém rouba seus recursos: só os roids, se o ataque trouxer roiders.", verify: "solo", check: (S) => ((S.stats && S.stats.raidsHeld) || 0) >= 10, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "d13", guide: { tab: "frota" }, track: "defesa", cap: 4, tier: 3, title: "25 defesas", text: "Segure 25 ataques ao seu planeta sem perder roids. Os ataques ao planeta chegam sozinhos, de tempos em tempos, depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Quem defende são as naves no hangar e as frotas paradas no planeta, e ninguém rouba seus recursos: só os roids, se o ataque trouxer roiders.", verify: "solo", check: (S) => ((S.stats && S.stats.raidsHeld) || 0) >= 25, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "d14", guide: { tab: "frota" }, track: "defesa", cap: 4, tier: 4, title: "60 defesas", text: "Segure 60 ataques ao seu planeta sem perder roids. Os ataques ao planeta chegam sozinhos, de tempos em tempos, depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Quem defende são as naves no hangar e as frotas paradas no planeta, e ninguém rouba seus recursos: só os roids, se o ataque trouxer roiders.", verify: "solo", check: (S) => ((S.stats && S.stats.raidsHeld) || 0) >= 60, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "d21", guide: { tab: "frota" }, track: "defesa", cap: 4, tier: 1, title: "Defesa intacta", text: "Segure 1 ataque ao planeta sem perder nenhuma nave. Os ataques chegam sozinhos depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Deixe naves suficientes no hangar ou em frotas no planeta.", verify: "contador", check: (S) => ((S.stats && S.stats.raidsHeldNoLoss) || 0) >= 1, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "d22", guide: { tab: "frota" }, track: "defesa", cap: 4, tier: 2, title: "5 defesas intactas", text: "Segure 5 ataques ao planeta sem perder nenhuma nave. Os ataques chegam sozinhos depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Deixe naves suficientes no hangar ou em frotas no planeta.", verify: "contador", check: (S) => ((S.stats && S.stats.raidsHeldNoLoss) || 0) >= 5, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "d23", guide: { tab: "frota" }, track: "defesa", cap: 4, tier: 3, title: "20 defesas intactas", text: "Segure 20 ataques ao planeta sem perder nenhuma nave. Os ataques chegam sozinhos depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Deixe naves suficientes no hangar ou em frotas no planeta.", verify: "contador", check: (S) => ((S.stats && S.stats.raidsHeldNoLoss) || 0) >= 20, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "d31", track: "defesa", cap: 5, tier: 1, title: "Guarnição: 20 ticks", text: "Deixe pelo menos 5 naves no hangar durante 20 ticks (conta enquanto a condição vale).", guide: { tab: "frota" }, verify: "contador", check: (S) => ((S.stats && S.stats.homeGuardTicks) || 0) >= 20, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "d32", track: "defesa", cap: 5, tier: 2, title: "Guarnição: 100 ticks", text: "Deixe pelo menos 5 naves no hangar durante 100 ticks (conta enquanto a condição vale).", guide: { tab: "frota" }, verify: "contador", check: (S) => ((S.stats && S.stats.homeGuardTicks) || 0) >= 100, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "d33", track: "defesa", cap: 5, tier: 3, title: "Guarnição: 400 ticks", text: "Deixe pelo menos 5 naves no hangar durante 400 ticks (conta enquanto a condição vale).", guide: { tab: "frota" }, verify: "contador", check: (S) => ((S.stats && S.stats.homeGuardTicks) || 0) >= 400, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "d401", track: "defesa", cap: 4, title: "Radar ligado", text: "Receba o aviso do radar de um ataque chegando ao seu planeta.", verify: "flag", check: (S) => G._f("radarSeen") || ((S.stats && S.stats.raidsHeld) || 0) + ((S.stats && S.stats.raidsLost) || 0) >= 1, reward: { metalium: 5000, carbonum: 3000 } },
  { id: "d501", track: "defesa", cap: 8, title: "Escudo da galáxia", text: "Ajude a defender 3 vezes o planeta de um vizinho de galáxia ou aliado.", verify: "backend", online: true, check: (S, O) => !!O && ((O.allyDefenses || 0) >= 3), reward: { metalium: 60000, carbonum: 60000, plutonium: 20000 } },
  { id: "d502", track: "defesa", cap: 8, title: "Muralha da aliança", text: "Sua aliança segura 10 defesas conjuntas.", verify: "backend", online: true, check: (S, O) => !!O && ((O.allianceDefenseWins || 0) >= 10), reward: { badge: "Muralha" } },

  // ===== TRILHA ECONOMIA =====
  { id: "e11", track: "economia", cap: 2, tier: 1, title: "30 roids", text: "Tenha 30 roids no total.", guide: { tab: "planeta" }, verify: "solo", check: () => G.totalRoids() >= 30, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "e12", track: "economia", cap: 2, tier: 2, title: "40 roids", text: "Tenha 40 roids no total.", guide: { tab: "planeta" }, verify: "solo", check: () => G.totalRoids() >= 40, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "e13", track: "economia", cap: 2, tier: 3, title: "60 roids", text: "Tenha 60 roids no total.", guide: { tab: "planeta" }, verify: "solo", check: () => G.totalRoids() >= 60, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000, roids: 2 } },
  { id: "e14", track: "economia", cap: 2, tier: 4, title: "80 roids", text: "Tenha 80 roids no total.", guide: { tab: "planeta" }, verify: "solo", check: () => G.totalRoids() >= 80, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000, roids: 2 } },
  { id: "e21", track: "economia", cap: 2, tier: 1, title: "5 roids comprados", text: "Compre 5 roids no total.", guide: { tab: "planeta" }, verify: "contador", check: (S) => ((S.stats && S.stats.roidBuys) || 0) >= 5, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "e22", track: "economia", cap: 2, tier: 2, title: "15 roids comprados", text: "Compre 15 roids no total.", guide: { tab: "planeta" }, verify: "contador", check: (S) => ((S.stats && S.stats.roidBuys) || 0) >= 15, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "e23", track: "economia", cap: 2, tier: 3, title: "40 roids comprados", text: "Compre 40 roids no total.", guide: { tab: "planeta" }, verify: "contador", check: (S) => ((S.stats && S.stats.roidBuys) || 0) >= 40, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "e31", track: "economia", cap: 2, tier: 1, title: "Produção de 20 mil", text: "Chegue a 20.000 de produção total por tick.", guide: { tab: "planeta" }, verify: "solo", check: () => G._prodTotal() >= 20000, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "e32", track: "economia", cap: 2, tier: 2, title: "Produção de 60 mil", text: "Chegue a 60.000 de produção total por tick.", guide: { tab: "planeta" }, verify: "solo", check: () => G._prodTotal() >= 60000, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "e33", track: "economia", cap: 2, tier: 3, title: "Produção de 100 mil", text: "Chegue a 100.000 de produção total por tick.", guide: { tab: "planeta" }, verify: "solo", check: () => G._prodTotal() >= 100000, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "e34", track: "economia", cap: 2, tier: 4, title: "Produção de 160 mil", text: "Chegue a 160.000 de produção total por tick.", guide: { tab: "planeta" }, verify: "solo", check: () => G._prodTotal() >= 160000, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "e41", track: "economia", cap: 3, tier: 1, title: "Cofre de 100 mil", text: "Tenha 100.000 em recursos somados (M + C + P) ao mesmo tempo.", verify: "solo", check: (S) => G.RES.reduce((t, r) => t + S.res[r], 0) >= 100000, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "e42", track: "economia", cap: 3, tier: 2, title: "Cofre de 500 mil", text: "Tenha 500.000 em recursos somados (M + C + P) ao mesmo tempo.", verify: "solo", check: (S) => G.RES.reduce((t, r) => t + S.res[r], 0) >= 500000, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "e43", track: "economia", cap: 3, tier: 3, title: "Cofre de 2 milhões", text: "Tenha 2.000.000 em recursos somados (M + C + P) ao mesmo tempo.", verify: "solo", check: (S) => G.RES.reduce((t, r) => t + S.res[r], 0) >= 2000000, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "e51", track: "economia", cap: 3, title: "Especialista em Metalium", text: "Tenha 15 roids de Metalium.", guide: { tab: "planeta" }, verify: "solo", check: (S) => S.roids.metalium >= 15, reward: { metalium: 30000 } },
  { id: "e52", track: "economia", cap: 3, title: "Especialista em Carbonum", text: "Tenha 15 roids de Carbonum.", guide: { tab: "planeta" }, verify: "solo", check: (S) => S.roids.carbonum >= 15, reward: { carbonum: 30000 } },
  { id: "e53", track: "economia", cap: 3, title: "Especialista em Plutonium", text: "Tenha 15 roids de Plutonium.", guide: { tab: "planeta" }, verify: "solo", check: (S) => S.roids.plutonium >= 15, reward: { plutonium: 30000 } },
  { id: "e61", track: "economia", cap: 3, tier: 1, title: "25 naves construídas", text: "Construa 25 naves na aba Naves (total).", guide: { tab: "estaleiro" }, verify: "solo", check: (S) => ((S.stats && S.stats.built) || 0) >= 25, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "e62", track: "economia", cap: 3, tier: 2, title: "100 naves construídas", text: "Construa 100 naves na aba Naves (total).", guide: { tab: "estaleiro" }, verify: "solo", check: (S) => ((S.stats && S.stats.built) || 0) >= 100, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "e63", track: "economia", cap: 3, tier: 3, title: "300 naves construídas", text: "Construa 300 naves na aba Naves (total).", guide: { tab: "estaleiro" }, verify: "solo", check: (S) => ((S.stats && S.stats.built) || 0) >= 300, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "e64", track: "economia", cap: 3, tier: 4, title: "1.000 naves construídas", text: "Construa 1.000 naves na aba Naves (total).", guide: { tab: "estaleiro" }, verify: "solo", check: (S) => ((S.stats && S.stats.built) || 0) >= 1000, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },

  // ===== TRILHA EXPLORAÇÃO =====
  { id: "x21", track: "exploracao", cap: 4, title: "Alvo: Caçada", text: "Vença 1 Alvo do tipo Caçada. Elimine uma frota uma facção inimiga que ataca rotas comerciais.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.contractType_caca) || 0) >= 1, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "x22", track: "exploracao", cap: 4, title: "Alvo: Escolta", text: "Vença 1 Alvo do tipo Escolta. Proteja um comboio contra uma emboscada de uma facção inimiga.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.contractType_escolta) || 0) >= 1, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "x23", track: "exploracao", cap: 4, title: "Alvo: Disputa de Roids", text: "Vença 1 Alvo do tipo Disputa de Roids. Um campo de roids guardado por uma facção inimiga. Tome-o.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.contractType_roids) || 0) >= 1, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "x24", track: "exploracao", cap: 4, title: "Alvo: Assalto a Base", text: "Vença 1 Alvo do tipo Assalto a Base. Uma base avançada de uma facção inimiga. Alto risco, alta recompensa.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.contractType_base) || 0) >= 1, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "x25", track: "exploracao", cap: 4, title: "Alvo: Resgate", text: "Vença 1 Alvo do tipo Resgate. Cientistas presos por uma facção inimiga. Traga-os de volta (rende Plutonium).", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.contractType_resgate) || 0) >= 1, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "x31", track: "exploracao", cap: 1, title: "Conheça a aba Frotas", text: "Abra a aba Frotas.", guide: { tab: "frota" }, verify: "solo", check: () => G._f("visitTab_frota"), reward: { metalium: 1500, carbonum: 1000 } },
  { id: "x32", track: "exploracao", cap: 1, title: "Conheça a aba Combates", text: "Abra a aba Combates.", guide: { tab: "relatorios" }, verify: "solo", check: () => G._f("visitTab_relatorios"), reward: { metalium: 1500, carbonum: 1000 } },
  { id: "x33", track: "exploracao", cap: 1, title: "Conheça a aba Comandante", text: "Abra a aba Comandante.", guide: { tab: "comandante" }, verify: "solo", check: () => G._f("visitTab_comandante"), reward: { metalium: 1500, carbonum: 1000 } },
  { id: "x34", track: "exploracao", cap: 1, title: "Conheça a aba Tecnologia", text: "Abra a aba Tecnologia.", guide: { tab: "pesquisa" }, verify: "solo", check: () => G._f("visitTab_pesquisa"), reward: { metalium: 1500, carbonum: 1000 } },
  { id: "x401", track: "exploracao", cap: 1, title: "Reveja a batalha", text: "Use o botão Rever na animação da batalha.", verify: "flag", check: () => G._f("replayBattle"), reward: { xp: 50 } },
  { id: "x402", track: "exploracao", cap: 2, title: "Guarde seu progresso", text: "Exporte seu save na aba Comandante.", guide: { tab: "comandante" }, verify: "flag", check: () => G._f("exportedSave"), reward: { metalium: 3000, carbonum: 2000 } },
  { id: "x51", track: "exploracao", cap: 5, tier: 1, title: "5 relatórios lidos", text: "Abra 5 relatórios de batalha diferentes.", guide: { tab: "relatorios" }, verify: "contador", check: (S) => ((S.stats && S.stats.reportsRead) || 0) >= 5, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "x52", track: "exploracao", cap: 5, tier: 2, title: "20 relatórios lidos", text: "Abra 20 relatórios de batalha diferentes.", guide: { tab: "relatorios" }, verify: "contador", check: (S) => ((S.stats && S.stats.reportsRead) || 0) >= 20, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "x53", track: "exploracao", cap: 5, tier: 3, title: "50 relatórios lidos", text: "Abra 50 relatórios de batalha diferentes.", guide: { tab: "relatorios" }, verify: "contador", check: (S) => ((S.stats && S.stats.reportsRead) || 0) >= 50, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "x61", track: "exploracao", cap: 9, tier: 1, title: "5 batalhas da campanha sem perder nave", text: "Vença 5 batalhas da campanha sem perder nenhuma nave.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.campNoLoss) || 0) >= 5, reward: { metalium: 12000, carbonum: 9000, plutonium: 3000 } },
  { id: "x62", track: "exploracao", cap: 9, tier: 2, title: "10 batalhas da campanha sem perder nave", text: "Vença 10 batalhas da campanha sem perder nenhuma nave.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.campNoLoss) || 0) >= 10, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "x63", track: "exploracao", cap: 9, tier: 3, title: "20 batalhas da campanha sem perder nave", text: "Vença 20 batalhas da campanha sem perder nenhuma nave.", guide: { tab: "missoes" }, verify: "contador", check: (S) => ((S.stats && S.stats.campNoLoss) || 0) >= 20, reward: { metalium: 70000, carbonum: 50000, plutonium: 20000 } },
  { id: "x701", track: "exploracao", cap: 9, title: "Conheça todas as facções", text: "Enfrente as 7 facções inimigas pelo menos uma vez (vitória ou derrota).", verify: "contador", check: (S) => ((S.stats && S.stats.factionsFaced) || 0) >= 7, reward: { metalium: 30000, carbonum: 22000, plutonium: 8000 } },
  { id: "x702", track: "exploracao", cap: 5, title: "Outra raça, outra carreira", text: "Comece uma carreira com outra raça em outro espaço de save.", verify: "solo", check: () => G._racesPlayed() >= 2, reward: { metalium: 15000, carbonum: 10000 } },
  { id: "x703", track: "exploracao", cap: 10, title: "Cinco raças", text: "Tenha carreiras com as 5 raças (Humanos, Daharan, Rakshasa, c-Mech e Insecta) nos espaços de save.", verify: "solo", check: () => G._racesPlayed() >= 5, reward: { badge: "Explorador de Raças", plutonium: 50000 } },

  // Multijogador. Mantemos os IDs das missões e das recompensas já coletadas.
  { id: "m067", track: "funil", cap: 7, title: "Conheça o round normal", type: "link", link: "round", text: "Abra a página do Clássico. Você tem 30 minutos por tick para planejar com seus aliados.", verify: "clique", check: () => G._f("clicked_round"), reward: { ships: { destroyer: 3 } } }, // já existe no jogo
  { id: "f105", track: "funil", cap: 7, title: "Sua conta no Clássico", type: "honra", link: "round", text: "Crie sua conta ou use a que já salva sua campanha. Depois, confirme em “Já fiz”.", verify: "honra", check: () => G._f("honra_round_conta"), reward: { ships: { destroyer: 2 } } },
  { id: "f201", track: "funil", cap: 7, title: "Vincule sua conta", text: "Vincule a Campanha à sua conta do Galactic War. Uma conta só pra tudo.", verify: "backend", online: true, check: (S, O) => !!O && (O.linkedClassic || O.linkedRur), reward: { plutonium: 40000, badge: "Veterano" } },
  { id: "f204", track: "funil", cap: 9, title: "Entre num round clássico", text: "Entre num round do clássico com a conta vinculada.", verify: "backend", online: true, check: (S, O) => !!O && ((O.classicRoundsJoined || 0) >= 1), reward: { ships: { cruzador: 1 } } },
  { id: "f205", track: "funil", cap: 9, title: "Aliança no clássico", text: "Entre numa aliança no round clássico.", verify: "backend", online: true, check: (S, O) => !!O && (O.classicAlliance), reward: { metalium: 80000, carbonum: 80000, plutonium: 30000 } },
  { id: "f301", track: "funil", cap: 10, title: "Pronto para o Clássico", type: "link", link: "round", text: "Conclua a história da Campanha e visite o round normal para receber a insígnia.", verify: "clique", check: (S) => G._f("clicked_round") && G.storyMissions().every((m) => G.mState().claimed[m.id]), reward: { badge: "Pronto pro Clássico" } },
  { id: "m063", track: "funil", cap: 7, title: "Conheça o RUR avançado", type: "link", link: "rur", text: "Já domina as frotas? Abra a partida rápida, com ticks de 5 segundos.", verify: "clique", check: () => G._f("clicked_rur"), reward: { ships: { fragata: 5 } } }, // já existe no jogo
  { id: "f104", track: "funil", cap: 7, title: "Primeiro acesso ao RUR", type: "honra", link: "rur", text: "Entre no RUR e confirme em “Já fiz”.", verify: "honra", check: () => G._f("honra_rur_conta"), reward: { ships: { fragata: 5 } } },
  { id: "f202", track: "funil", link: "rur", cap: 7, title: "Termine uma partida do RUR", text: "Jogue e termine 1 partida do RUR com a conta vinculada.", verify: "backend", online: true, check: (S, O) => !!O && ((O.rurGamesFinished || 0) >= 1), reward: { ships: { fragata: 10 }, badge: "RUR" } },
  { id: "f203", track: "funil", link: "rur", cap: 9, title: "RUR veterano", text: "Termine 5 partidas do RUR.", verify: "backend", online: true, check: (S, O) => !!O && ((O.rurGamesFinished || 0) >= 5), reward: { ships: { destroyer: 5 }, roids: 3 } },

  // ===== DIÁRIAS (repetíveis, 3 sorteadas por dia) =====
  { id: "t01", track: "diaria", title: "Presença", period: "daily", text: "Abra o jogo hoje.", verify: "solo", check: S => S.stats.lastLoginDay === G.localDayKey(), reward: { metalium: 3000, carbonum: 2000 } },
  { id: "t02", track: "diaria", title: "Ciência do dia", period: "daily", text: "Conclua 1 pesquisa hoje.", verify: "contador", check: () => G.periodCount("daily", "researchDone") >= 1, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "t03", track: "diaria", title: "Obra do dia", period: "daily", text: "Conclua 1 construção hoje.", verify: "contador", check: () => G.periodCount("daily", "buildingDone") >= 1, reward: { metalium: 4000, carbonum: 3000 } },
  { id: "t04", track: "diaria", title: "Estaleiro ativo", period: "daily", text: "Construa 10 naves hoje.", verify: "contador", check: () => G.periodCount("daily", "built") >= 10, reward: { metalium: 5000, carbonum: 3000 } },
  { id: "t05", track: "diaria", title: "Caçada do dia", period: "daily", text: "Vença 2 batalhas hoje (campanha ou Alvos).", verify: "contador", check: () => G.periodCount("daily", "wins") >= 2, reward: { metalium: 6000, carbonum: 4000 } },
  { id: "t06", track: "diaria", title: "Alvo do dia", period: "daily", text: "Vença 1 Alvo hoje.", verify: "contador", check: () => G.periodCount("daily", "contractWins") >= 1, reward: { metalium: 5000, carbonum: 4000 } },
  { id: "t07", track: "diaria", title: "Guarda do dia", period: "daily", text: "Segure 1 ataque ao seu planeta hoje.", verify: "contador", check: () => G.periodCount("daily", "raidsHeld") >= 1, reward: { metalium: 5000, carbonum: 3000 } },
  { id: "t08", track: "diaria", title: "Minerador do dia", period: "daily", text: "Compre 1 roid hoje.", verify: "contador", check: () => G.periodCount("daily", "roidBuys") >= 1, reward: { carbonum: 4000 } },
  { id: "t09", track: "diaria", title: "Filas ocupadas", period: "daily", text: "Tenha pesquisa e obra rodando ao mesmo tempo em algum momento do dia.", verify: "flag", check: () => G.periodCount("daily", "parallelQueues") >= 1, reward: { metalium: 3000, carbonum: 3000 } },
  { id: "t10", track: "diaria", title: "Relatório do dia", period: "daily", text: "Leia 1 relatório de batalha hoje.", verify: "contador", check: () => G.periodCount("daily", "reportsRead") >= 1, reward: { metalium: 2000, carbonum: 2000 } },
  { id: "t11", track: "diaria", title: "Coletor", period: "daily", text: "Colete 3 recompensas de missão hoje.", verify: "contador", check: () => G.periodCount("daily", "missionsClaimed") >= 3, reward: { metalium: 3000, carbonum: 2000 } },
  { id: "t12", track: "diaria", title: "Vitória limpa do dia", period: "daily", text: "Vença 1 batalha sem perder nave hoje.", verify: "contador", check: () => G.periodCount("daily", "flawlessWins") >= 1, reward: { plutonium: 4000 } },
  { id: "t13", track: "diaria", title: "Oi, universo", period: "daily", text: "Mande 1 mensagem no chat do universo hoje.", verify: "backend", online: true, check: (S, O) => G.periodCount("daily", "chatMsgs", O) >= 1, reward: { metalium: 5000, carbonum: 5000 } },
  { id: "t14", track: "diaria", title: "Ajude a aliança", period: "daily", text: "Participe de 1 ataque ou defesa conjunta hoje.", verify: "backend", online: true, check: (S, O) => G.periodCount("daily", "jointAny", O) >= 1, reward: { metalium: 8000, carbonum: 6000 } },

  // ===== SEMANAIS (repetíveis) =====
  { id: "w01", track: "semanal", title: "Semana de guerra", period: "weekly", text: "Vença 15 batalhas nesta semana.", verify: "contador", check: () => G.periodCount("weekly", "wins") >= 15, reward: { metalium: 40000, carbonum: 30000, plutonium: 10000 } },
  { id: "w02", track: "semanal", title: "Semana de Alvos", period: "weekly", text: "Vença 10 Alvos nesta semana.", verify: "contador", check: () => G.periodCount("weekly", "contractWins") >= 10, reward: { metalium: 40000, carbonum: 30000, plutonium: 10000 } },
  { id: "w03", guide: { tab: "frota" }, track: "semanal", title: "Semana de defesa", period: "weekly", text: "Segure 5 ataques ao seu planeta nesta semana sem perder roids. Os ataques chegam sozinhos, de tempos em tempos, depois da proteção de novato (72 ticks); o radar avisa 4 ticks antes. Quem defende são as naves no hangar e as frotas paradas no planeta.", verify: "contador", check: () => G.periodCount("weekly", "raidsHeld") >= 5, reward: { metalium: 30000, carbonum: 30000 } },
  { id: "w04", track: "semanal", title: "Semana de ciência", period: "weekly", text: "Conclua 5 itens da árvore nesta semana.", verify: "contador", check: () => G.periodCount("weekly", "techDone") >= 5, reward: { metalium: 50000, carbonum: 40000, plutonium: 15000 } },
  { id: "w05", track: "semanal", title: "Semana de estaleiro", period: "weekly", text: "Construa 60 naves nesta semana.", verify: "contador", check: () => G.periodCount("weekly", "built") >= 60, reward: { metalium: 40000, carbonum: 30000 } },
  { id: "w06", track: "semanal", title: "Presença na semana", period: "weekly", text: "Abra o jogo em 5 dias diferentes nesta semana.", verify: "contador", check: () => G.periodCount("weekly", "loginDays") >= 5, reward: { metalium: 30000, carbonum: 20000, plutonium: 10000 } },
  { id: "w07", track: "semanal", title: "Semana de abates", period: "weekly", text: "Abata 1.000 naves inimigas nesta semana.", verify: "contador", check: () => G.periodCount("weekly", "killed") >= 1000, reward: { metalium: 50000, carbonum: 30000, plutonium: 10000 } },
  { id: "w08", track: "semanal", title: "Semana em dupla", period: "weekly", text: "Participe de 2 ataques conjuntos nesta semana.", verify: "backend", online: true, check: (S, O) => G.periodCount("weekly", "jointAny", O) >= 2, reward: { metalium: 50000, carbonum: 40000, plutonium: 20000 } },
  { id: "w09", track: "semanal", title: "Semana de conversa", period: "weekly", text: "Mande 10 mensagens nos chats nesta semana.", verify: "backend", online: true, check: (S, O) => G.periodCount("weekly", "chatMsgs", O) >= 10, reward: { metalium: 30000, carbonum: 30000 } },
  { id: "w10", track: "semanal", title: "RUR da semana", period: "weekly", text: "Termine 1 partida do RUR nesta semana.", verify: "backend", online: true, check: (S, O) => G.periodCount("weekly", "rurGames", O) >= 1, reward: { ships: { fragata: 5 }, roids: 2 } },

  // ===== CONQUISTAS (emblemas permanentes) =====
  { id: "a01", track: "conquista", title: "Primeiro sangue", text: "Vença sua primeira batalha.", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 1, reward: { badge: "Primeiro sangue" } },
  { id: "a02", track: "conquista", title: "Veterano de guerra", text: "Vença 100 batalhas.", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 100, reward: { badge: "Veterano de guerra" } },
  { id: "a03", track: "conquista", title: "Lenda do campo de batalha", text: "Vença 500 batalhas.", verify: "solo", check: (S) => ((S.stats && S.stats.wins) || 0) >= 500, reward: { badge: "Lenda do campo de batalha" } },
  { id: "a04", track: "conquista", title: "Exterminador", text: "Abata 5.000 naves inimigas.", verify: "solo", check: (S) => ((S.stats && S.stats.killed) || 0) >= 5000, reward: { badge: "Exterminador" } },
  { id: "a05", track: "conquista", title: "Intocável", text: "Vença 25 batalhas sem perder nave.", verify: "solo", check: (S) => ((S.stats && S.stats.flawlessWins) || 0) >= 25, reward: { badge: "Intocável" } },
  { id: "a06", track: "conquista", title: "Muralha viva", text: "Segure 50 ataques ao seu planeta.", verify: "solo", check: (S) => ((S.stats && S.stats.raidsHeld) || 0) >= 50, reward: { badge: "Muralha viva" } },
  { id: "a07", track: "conquista", title: "Planeta blindado", text: "Fique 7 dias seguidos sem ter o planeta saqueado.", verify: "solo", check: (S) => G.daysSinceLastSack() >= 7, reward: { badge: "Planeta blindado" } },
  { id: "a08", track: "conquista", title: "Magnata", text: "Tenha 100 roids no total.", verify: "solo", check: () => G.totalRoids() >= 100, reward: { badge: "Magnata" } },
  { id: "a09", track: "conquista", title: "Industrial", text: "Construa 2.000 naves.", verify: "solo", check: (S) => ((S.stats && S.stats.built) || 0) >= 2000, reward: { badge: "Industrial" } },
  { id: "a10", track: "conquista", title: "Cientista-chefe", text: "Conclua 30 itens da árvore.", verify: "solo", check: () => G.TECH.filter((t) => G.techDone(t.key)).length >= 30, reward: { badge: "Cientista-chefe" } },
  { id: "a11", track: "conquista", title: "Árvore completa", text: "Conclua os 60 itens da árvore.", verify: "solo", check: () => G.TECH.every((t) => G.techDone(t.key)), reward: { badge: "Árvore completa" } },
  { id: "a12", track: "conquista", title: "Primeira Nave-mãe", text: "Tenha 1 Nave-mãe.", verify: "solo", check: () => G._totalShips("navemae") >= 1, reward: { badge: "Primeira Nave-mãe" } },
  { id: "a13", track: "conquista", title: "Esquadra de Naves-mãe", text: "Tenha 3 Naves-mãe.", verify: "solo", check: () => G._totalShips("navemae") >= 3, reward: { badge: "Esquadra de Naves-mãe" } },
  { id: "a14", track: "conquista", title: "Comandante", text: "Chegue à patente Comandante (nível 6).", verify: "solo", check: (S) => S.level >= 6, reward: { badge: "Comandante" } },
  { id: "a15", track: "conquista", title: "Almirante", text: "Chegue à patente Almirante (nível 9).", verify: "solo", check: (S) => S.level >= 9, reward: { badge: "Almirante" } },
  { id: "a16", track: "conquista", title: "Patente máxima", text: "Chegue à patente Lenda Galáctica (nível 11).", verify: "solo", check: (S) => S.level >= 11, reward: { badge: "Patente máxima" } },
  { id: "a17", track: "conquista", title: "Conquistador", text: "Conquiste os 4 setores da campanha.", verify: "solo", check: (S) => S.camp >= 20, reward: { badge: "Conquistador" } },
  { id: "a18", track: "conquista", title: "Caçador do Vazio", text: "Vença 10 batalhas contra a Armada do Vazio.", verify: "solo", check: (S) => ((S.stats && S.stats.factionWins_vazio) || 0) >= 10, reward: { badge: "Caçador do Vazio" } },
  { id: "a19", track: "conquista", title: "Incansável", text: "Vença 100 batalhas na Zona de Guerra Infinita.", verify: "solo", check: (S) => (S.endlessWins || 0) >= 100, reward: { badge: "Incansável" } },
  { id: "a20", track: "conquista", title: "Fiel", text: "Abra o jogo em 7 dias diferentes.", verify: "solo", check: (S) => ((S.stats && S.stats.loginDaysTotal) || 0) >= 7, reward: { badge: "Fiel" } },
  { id: "a21", track: "conquista", title: "Assíduo", text: "Abra o jogo em 30 dias diferentes.", verify: "solo", check: (S) => ((S.stats && S.stats.loginDaysTotal) || 0) >= 30, reward: { badge: "Assíduo" } },
  { id: "a22", track: "conquista", title: "Colecionador", text: "Colete 100 missões.", verify: "solo", check: (S) => Object.keys(G.mState().claimed).length >= 100, reward: { badge: "Colecionador" } },
  { id: "a23", track: "conquista", title: "Completista", text: "Colete todas as missões únicas (principal + trilhas).", verify: "solo", check: () => G.allUniqueMissionsClaimed(), reward: { badge: "Completista" } },
  { id: "a24", track: "conquista", title: "Da Campanha pro RUR", text: "Termine 1 partida do RUR com a conta vinculada.", verify: "backend", online: true, check: (S, O) => !!O && ((O.rurGamesFinished || 0) >= 1), reward: { badge: "Da Campanha pro RUR" } },
  { id: "a25", track: "conquista", title: "Membro da Tropa", text: "Entre no grupo do WhatsApp (clique no link).", verify: "clique", check: () => G._f("clicked_whatsapp"), reward: { badge: "Membro da Tropa" } },
  { id: "a26", track: "conquista", title: "Diplomata", text: "Esteja numa aliança.", verify: "backend", online: true, check: (S, O) => !!O && (O.allianceId), reward: { badge: "Diplomata" } },
  { id: "a27", track: "conquista", title: "Irmão de armas", text: "Vença 5 ataques conjuntos.", verify: "backend", online: true, check: (S, O) => !!O && (((O.jointWins2 || 0) + (O.groupWins3 || 0)) >= 5), reward: { badge: "Irmão de armas" } },
  { id: "a28", track: "conquista", title: "Guardião", text: "Defenda aliados 5 vezes.", verify: "backend", online: true, check: (S, O) => !!O && ((O.allyDefenses || 0) >= 5), reward: { badge: "Guardião" } },
  { id: "a29", track: "conquista", title: "Voz do universo", text: "Mande 100 mensagens nos chats.", verify: "backend", online: true, check: (S, O) => !!O && (((O.chatUniverseMsgs || 0) + (O.chatGalaxyMsgs || 0) + (O.chatAllianceMsgs || 0)) >= 100), reward: { badge: "Voz do universo" } },
  { id: "a30", track: "conquista", title: "Recrutador galáctico", text: "Traga 3 amigos pelo seu link de convite.", verify: "backend", online: true, check: (S, O) => !!O && ((O.friendsInvited || 0) >= 3), reward: { badge: "Recrutador galáctico" } },
];

// =====================================================================
// Capítulos e trilhas
// =====================================================================
// Mantém os capítulos atuais e acrescenta o 8 (Aliança e galáxia).
G.CHAPTERS = [
  { id: 1,  name: "Primeiros passos", reward: { metalium: 10000, carbonum: 6000, plutonium: 2000 } },
  { id: 2,  name: "Economia",          reward: { metalium: 40000, carbonum: 30000, plutonium: 10000 } },
  { id: 3,  name: "Estaleiro e frota", reward: { metalium: 30000, ships: { fragata: 3 } } },
  { id: 4,  name: "Cinturão e Nebulosa", reward: { metalium: 50000, carbonum: 30000, plutonium: 20000 } },
  { id: 5,  name: "Deslocamento",      reward: { plutonium: 30000, roids: 3 } },
  { id: 6,  name: "Inteligência e Sabotagem", reward: { metalium: 50000, carbonum: 50000 } },
  { id: 7,  name: "Comunidade e alianças", reward: { metalium: 50000, roids: 5 } },
  { id: 8,  name: "Aliança e galáxia", online: true, reward: { ships: { cruzador: 2 }, badge: "Aliado" } },
  { id: 9,  name: "Fronteira e Vazio", reward: { metalium: 60000, ships: { cruzador: 1 } } },
  { id: 10, name: "Lenda",             reward: { metalium: 100000, plutonium: 50000, badge: "Lenda da Campanha" } },
];

G.TRACKS = [
  { key: "principal",  name: "Campanha",       desc: "Passo a passo em capítulos. Quando acaba, a aba vira Guerra." },
  { key: "social",     name: "Social",         desc: "WhatsApp, chat, alianças, galáxias, ataques em dupla e em grupo." },
  { key: "combate",    name: "Combate",        desc: "Vitórias, abates, chefes e Zona Infinita." },
  { key: "defesa",     name: "Defesa",         desc: "Segure os ataques ao seu planeta e ajude aliados." },
  { key: "economia",   name: "Economia",       desc: "Roids, produção e cofre." },
  { key: "exploracao", name: "Exploração",     desc: "Alvos, relatórios, facções e raças." },
  { key: "funil",      name: "Multijogador", desc: "Comece no Clássico. Crie seu planeta e encontre aliados." },
  { key: "diaria",     name: "Diárias",        desc: "3 por dia, renovam à meia-noite." },
  { key: "semanal",    name: "Semanais",       desc: "Renovam toda segunda-feira." },
  { key: "conquista",  name: "Conquistas",     desc: "Emblemas permanentes no perfil." },
];

// Troca a lista de missões pela expandida.
G.MISSIONS = G.MISSIONS_V2;

// Liga o backend aqui quando existir (Fase 2/3). Enquanto for false, as
// missões online: true ficam escondidas, igual ao comportamento atual.
G.ONLINE_ENABLED = false;
G.ONLINE = null; // o cliente online preenche: { account, allianceId, chatUniverseMsgs, ... }

// Links extras (os atuais continuam em G.LINKS).
G.LINKS = G.LINKS || {};
// Instagram oficial do Galactic War (@galacticwar_br). Fallback caso o data.js não traga.
if (!G.LINKS.instagram) G.LINKS.instagram = "https://instagram.com/galacticwar_br";

// online: true escondida enquanto não há backend (igual hoje).
G.visibleMissions = () => G.MISSIONS.filter((m) => !m.online || G.ONLINE_ENABLED);
G.MISSION_BY_ID = Object.fromEntries(G.MISSIONS.map((m) => [m.id, m]));

// Links são opcionais. Os IDs e resgates antigos continuam nas trilhas extras.
G.storyMissions = () => G.visibleMissions().filter((m) => m.story);
G.chapterMissions = (cap) => G.storyMissions().filter((m) => m.cap === cap);
G.CHAPTER_IDS = [...new Set(G.storyMissions().map((m) => m.cap))].sort((a, b) => a - b);
G.trackMissions = (track) => G.visibleMissions().filter((m) => m.track === track && !m.story);

// A aba Missões vira Guerra quando a CORRENTE acaba (trilhas paralelas,
// diárias, semanais e conquistas não travam).
G.allMissionsDone = () => {
  if (!G.S) return false;
  const m = G.mState();
  return G.storyMissions().every((mi) => m.claimed[mi.id]);
};
G.allUniqueMissionsClaimed = () => {
  if (!G.S) return false;
  const m = G.mState();
  return G.visibleMissions().filter((mi) => !mi.period).every((mi) => m.claimed[mi.id]);
};

// checkMissions: igual ao atual, mas passa o estado online (O) pro check.
G.checkMissions = () => {
  if (!G.S) return [];
  const m = G.mState(), S = G.S, novas = [];
  for (const mi of G.visibleMissions()) {
    if (mi.period) continue; // diárias/semanais: ver G.checkPeriodMissions
    if (m.done[mi.id] != null) continue;
    let ok = false;
    try { ok = !!mi.check(S, G.ONLINE); } catch (e) { ok = false; }
    if (ok) { m.done[mi.id] = S.tick; if (!S.offline) novas.push(mi); }
  }
  G.checkPeriodMissions();
  return novas;
};

// Recompensa com emblema.
const _applyRewardV1 = G.applyReward;
G.applyReward = (rw) => {
  _applyRewardV1(rw);
  if (rw && rw.badge) {
    const S = G.S;
    if (!S.badges) S.badges = [];
    if (!S.badges.includes(rw.badge)) S.badges.push(rw.badge);
  }
};

// Missões de honra (botão "Já fiz") e links: o botão grava a flag.
//   type: "honra" → mostrar botão "Já fiz" ao lado do link.
//   ex.: G.setFlag("honra_whatsapp")
G.setFlag = (k) => {
  if (!G.S) return;
  if (!G.S.flags) G.S.flags = {};
  G.S.flags[k] = true;
  G.checkMissions();
  G.save();
};

// =====================================================================
// Diárias e semanais
// =====================================================================
// S.periods = {
//   daily:  { key: "2026-12-07", base: { wins: 3, ... }, picks: ["t01","t05","t07"], claimed: {} },
//   weekly: { key: "2026-W50",   base: { ... }, claimed: {} },
// }
// base = valor dos contadores no começo do período. Progresso = atual - base.
G.DAILY_PICKS = 3;

G.localDayKey = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
G.localWeekKey = (d = new Date()) => {
  // semana começa na segunda-feira
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dow + 3); // quinta-feira da semana ISO
  const firstThu = new Date(x.getFullYear(), 0, 4);
  const week = 1 + Math.round(((x - firstThu) / 86400000 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  return `${x.getFullYear()}-W${String(week).padStart(2, "0")}`;
};

// Lê um contador pelo nome, olhando S.stats, S e o estado online.
G.counterValue = (name, O = G.ONLINE) => {
  const S = G.S;
  if (!S) return 0;
  if (name === "sessions" || name === "loginDays") name = "loginDays";
  if (S.stats && S.stats[name] != null) return S.stats[name];
  if (typeof S[name] === "number") return S[name];
  if (name === "techDone") return G.TECH.filter((t) => G.techDone(t.key)).length;
  if (O) {
    if (name === "chatMsgs") return (O.chatUniverseMsgs || 0) + (O.chatGalaxyMsgs || 0) + (O.chatAllianceMsgs || 0);
    if (name === "jointAny") return (O.jointAttacks2 || 0) + (O.groupAttacks3 || 0) + (O.allyDefenses || 0);
    if (name === "rurGames") return O.rurGamesFinished || 0;
    if (O[name] != null) return O[name];
  }
  if (S.flags && S.flags[name]) return 1;
  return 0;
};

G.periodState = (period) => {
  const S = G.S;
  if (!S.periods) S.periods = {};
  const key = period === "daily" ? G.localDayKey() : G.localWeekKey();
  let p = S.periods[period];
  if (!p || p.key !== key) {
    const base = {};
    for (const mi of G.MISSIONS) if (mi.period === period) {
      let c = G.periodCounterName(mi);
      if (c === "sessions") c = "loginDays";
      if (c) base[c] = G.counterValue(c);
    }
    p = S.periods[period] = { key, base, claimed: {}, picks: null };
    if (period === "daily") p.picks = G.pickDailyMissions();
  }
  // presença: conta 1 por dia real diferente (independe do reset de período)
  if (!S.stats) S.stats = {};
  const today = G.localDayKey();
  if (S.stats.lastLoginDay !== today) {
    S.stats.lastLoginDay = today;
    S.stats.loginDaysTotal = (S.stats.loginDaysTotal || 0) + 1;
    S.stats.loginDays = (S.stats.loginDays || 0) + 1; // acumulado; diária/semanal usam o delta
  }

  return p;
};
// nome do contador usado pela missão de período (extraído do check)
G.periodCounterName = (mi) => {
  const mm = /periodCount\("[a-z]+", "([A-Za-z_]+)"/.exec(mi.check.toString());
  return mm ? mm[1] : null;
};
G.periodCount = (period, name) => {
  const p = G.periodState(period);
  const key = name === "sessions" ? "loginDays" : name;
  return Math.max(0, G.counterValue(key) - (p.base[key] || 0));
};
// Sorteia 3 diárias do dia (determinístico pela data, só entre as visíveis).
G.pickDailyMissions = () => {
  const pool = G.visibleMissions().filter(m => {
    if (m.period !== "daily") return false;
    if (!G.S) return true;
    if (m.id==="t07" && G.novatoShield()) return false;
    if (m.id==="t11" && G.allMissionsDone()) return false;
    if (["t05","t06","t10","t12"].includes(m.id) && !G.S.camp) return false;
    if (m.id==="t02" && !G.TECH.some(t=>t.kind!=="building" && !G.techDone(t.key))) return false;
    if (m.id==="t03" && !G.TECH.some(t=>t.kind==="building" && !G.techDone(t.key))) return false;
    if (m.id==="t09" && !["building","research"].every(kind=>G.TECH.some(t=>t.kind===kind && !G.techDone(t.key)))) return false;
    return true;
  });
  const key = G.localDayKey();
  let h = 2166136261;
  for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const arr = pool.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const j = h % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  // garante a "Presença" como uma das 3
  const picks = arr.slice(0, G.DAILY_PICKS);
  if (!picks.some((m) => m.id === "t01") && pool.some((m) => m.id === "t01")) picks[picks.length - 1] = pool.find((m) => m.id === "t01");
  return picks.map((m) => m.id);
};
G.dailyMissionsToday = () => {
  const p = G.periodState("daily");
  return (p.picks || []).map((id) => G.MISSION_BY_ID[id]).filter(Boolean);
};
G.weeklyMissions = () => G.visibleMissions().filter((m) => m.period === "weekly");
G.periodMissionDone = (mi) => {
  let ok = false;
  try { ok = !!mi.check(G.S, G.ONLINE); } catch (e) { ok = false; }
  return ok;
};
G.periodMissionClaimed = (mi) => !!G.periodState(mi.period).claimed[mi.id];
// A sequência conta dias de resgate manual. Um tick offline nunca paga presença.
G.nextStreak = (now=new Date()) => {
  const s=G.S.stats;
  if(s.lastVisitReward===G.localDayKey(now)) return s.visitStreak || 1;
  const previous=new Date(now);
  previous.setDate(previous.getDate()-1);
  return s.lastVisitReward===G.localDayKey(previous) ? (s.visitStreak||0)+1 : 1;
};
G.visitBonus = days => Math.min(6,Math.max(0,days-1))*500;
G.claimPeriodMission = (id) => {
  const mi = G.MISSION_BY_ID[id];
  if (!mi || !mi.period) return false;
  const p = G.periodState(mi.period);
  if (mi.period==="daily" && !p.picks?.includes(id)) return false;
  if (p.claimed[id] || !G.periodMissionDone(mi)) return false;
  p.claimed[id] = true;
  G._st("missionsClaimed");
  if (id==="t01") {
    const s=G.S.stats;
    s.visitStreak = G.nextStreak();
    s.lastVisitReward = p.key;
    const bonus = G.visitBonus(s.visitStreak);
    if (bonus) {
      G.gain({plutonium:bonus});
      G.log("Bônus de presença · "+s.visitStreak+" dias seguidos · +"+G.fmt(bonus)+" de Plutonium.","good");
      G.toast("Sequência de "+s.visitStreak+" dias · +"+G.fmt(bonus)+" de Plutonium","good");
    }
  }
  G.applyReward(mi.reward);
  G.save();
  return true;
};
G.checkPeriodMissions = () => { if (G.S) { G.periodState("daily"); G.periodState("weekly"); } };

// =====================================================================
// Helpers usados pelas condições
// =====================================================================
// Quantas raças diferentes já foram jogadas nos espaços de save (inclui a atual).
G._racesPlayed = () => {
  const races = new Set();
  if (G.S && G.S.race) races.add(G.S.race);
  for (let n = 1; n <= 3; n++) {
    try { const i = G.slotInfo(n); if (i && i.race) races.add(i.race); } catch (e) { /* sem localStorage */ }
  }
  return races.size;
};
// Dias desde o último saque (ou desde a criação da conta).
G.daysSinceLastSack = () => {
  const S = G.S;
  if (!S) return 0;
  const t = (S.stats && S.stats.lastSackAt) || S.createdAt || Date.now();
  return (Date.now() - t) / 86400000;
};

// No carregamento/migração do save: se a missão "Presença" do dia já foi
// sorteada antes do contador de dias existir, garante o dia de hoje contado.
const _migrateSaveV2 = G.migrateSave;
G.migrateSave = (S) => {
  _migrateSaveV2(S);
  if (S.missions && !G.CHAPTER_IDS.includes(S.missions.chapter)) {
    S.missions.chapter = G.CHAPTER_IDS.find(cap => G.chapterMissions(cap).some(mi => !S.missions.claimed?.[mi.id])) || G.CHAPTER_IDS.at(-1);
  }
  if (!S.stats) S.stats = {};
  if (!S.periods) S.periods = {};
  if (!S.badges) S.badges = [];
};

// rewardEmpty: passa a considerar emblema (senão missão só com emblema aparece sem recompensa).
const _rewardEmptyV1 = G.rewardEmpty;
G.rewardEmpty = (rw) => _rewardEmptyV1(rw) && !(rw && rw.badge);

// =====================================================================
// Contadores novos (embrulha as funções atuais; não precisa mexer no engine.js)
// Todos ficam em S.stats. Saves antigos começam do zero nesses contadores.
// =====================================================================
G._st = (k, n = 1) => {
  const S = G.S; if (!S) return;
  if (!S.stats) S.stats = {};
  S.stats[k] = (S.stats[k] || 0) + n;
};
const _buyRoidV1 = G.buyRoid;
G.buyRoid = (r) => { const ok = _buyRoidV1(r); if (ok) G._st("roidBuys"); return ok; };

const _startResearchV1 = G.startResearch;
G.startResearch = (key) => {
  const ok = _startResearchV1(key);
  if (ok && G.S.research && G.S.building) {
    G.setFlagNoCheck("bothQueues");
    G._st("parallelQueues");
    G.save();
  }
  return ok;
};
G.setFlagNoCheck = (k) => { if (!G.S.flags) G.S.flags = {}; G.S.flags[k] = true; };

const _sendFleetV1 = G.sendFleet;
G.sendFleet = (mission, ships) => {
  // o ui.js monta o Alvo sem o campo type; recupera pelo id antes de sair da lista
  if (mission && mission.kind === "contract" && !mission.type) {
    const c = (G.S.contracts || []).find((x) => x.id === mission.id);
    if (c) mission.type = c.type;
  }
  const ok = _sendFleetV1(mission, ships);
  if (ok) {
    G._st("fleetsSent");
    const S = G.S;
    S.stats.maxFleetsOut = Math.max(S.stats.maxFleetsOut || 0, G.fleetsOut().length);
  }
  return ok;
};

// resolveMission: vitória sem baixas, chefe, facção, tipo de Alvo, facções enfrentadas.
const _resolveMissionV1 = G.resolveMission;
G.resolveMission = (fl) => {
  const S = G.S;
  const m = fl.mission;
  const rep = _resolveMissionV1(fl);
  const win = !!(rep && rep.win);
  const lost = rep && rep.summary ? (rep.summary.lost || 0) : 0;
  if (!S.stats.factionsSeen) S.stats.factionsSeen = {};
  if (m.faction) S.stats.factionsSeen[m.faction] = 1;
  S.stats.factionsFaced = Object.keys(S.stats.factionsSeen).length;
  if (win) {
    if (lost === 0) {
      G._st("flawlessWins");
      if (m.kind === "camp") G._st("campNoLoss");
    }
    if (m.kind === "camp" && m.boss) G._st("campBossWins");
    if (m.faction) G._st("factionWins_" + m.faction);
    if (m.kind === "contract" && m.type) G._st("contractType_" + m.type);
  }
  return rep;
};

// maybeRaid: defesa intacta, radar, saque.
const _maybeRaidV1 = G.maybeRaid;
G.maybeRaid = () => {
  const S = G.S;
  const hadRaid = !!S.raid;
  const raidFaction = S.raid ? S.raid.faction : null;
  const homeBefore = G.countShips(S.home);
  const rep = _maybeRaidV1();
  if (!S.stats) S.stats = {};
  if (!hadRaid && S.raid) G.setFlagNoCheck("radarSeen"); // ataque acabou de ser lançado
  if (raidFaction) {
    if (!S.stats.factionsSeen) S.stats.factionsSeen = {};
    S.stats.factionsSeen[raidFaction] = 1;
    S.stats.factionsFaced = Object.keys(S.stats.factionsSeen).length;
  }
  if (rep && rep.summary && rep.summary.defense) {
    if (rep.win && G.countShips(S.home) >= homeBefore) G._st("raidsHeldNoLoss");
    if (!rep.win) S.stats.lastSackAt = Date.now();
  }
  return rep;
};

// advance: filas concluídas, guarnição no hangar.
const _advanceV1 = G.advance;
G.advance = () => {
  const S = G.S;
  const rKey = S.research && S.research.key, rLeft = S.research && S.research.left;
  const bKey = S.building && S.building.key, bLeft = S.building && S.building.left;
  G.checkPeriodMissions();
  const reports = _advanceV1();
  if (rKey && rLeft === 1 && G.techDone(rKey)) G._st("researchDone");
  if (bKey && bLeft === 1 && G.techDone(bKey)) G._st("buildingDone");
  if (G.countShips(S.home) >= 5) G._st("homeGuardTicks");
  return reports;
};

// claimMission: conta coletas (diária "Coletor") e missões de honra.
const _claimMissionV1 = G.claimMission;
G.claimMission = (id) => { const ok = _claimMissionV1(id); if (ok) { G._st("missionsClaimed"); G.save(); } return ok; };

// A leitura é contada em ui-fiel.js, que carrega depois deste arquivo.
if (typeof G.openExport === "function") {
  const _openExportV1 = G.openExport;
  G.openExport = () => { G.setFlagNoCheck("exportedSave"); return _openExportV1(); };
}
// Botão "Rever" da animação de batalha (listener delegado, não mexe no ui.js).
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-v="replay"]');
    if (b && G.S) { G.setFlagNoCheck("replayBattle"); G.checkMissions(); }
  }, true);
}
