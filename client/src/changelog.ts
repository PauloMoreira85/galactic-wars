// ===== Histórico de versões do Galactic War =====
// A cada atualização, inclua no topo a versão, a data e as mudanças para o jogador.
// Sincronize a versão nos package.json da raiz, do client e do server e no package-lock.json.
//
// Versão: MAJOR.MINOR.PATCH
//   PATCH = correção/ajuste pequeno · MINOR = feature nova · MAJOR = mudança grande/round.

export interface ChangelogEntry {
  version: string;   // "1.4.0"
  date: string;      // "2026-12-11" (ISO; exibido formatado)
  title?: string;    // título curto opcional da release
  changes: string[]; // lista do que mudou (1 linha cada)
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "2.8.2",
    date: "2026-12-26",
    title: "Leitura no tema Galactic",
    changes: [
      "Ao abrir uma mensagem por link direto, o título e o texto continuam claros no tema escuro do fórum. O título da primeira mensagem não lida também mantém o contraste.",
    ],
  },
  {
    version: "2.8.1",
    date: "2026-12-26",
    title: "Fórum do Universo mais simples",
    changes: [
      "Minha conta reúne perfil, avatar, preferências, notificações e senha. Use Mais opções para ver o painel completo.",
      "Ao responder, você já pode escrever e enviar. O título vem preenchido e continua editável nas opções da publicação.",
      "Os tópicos destacam as ações mais usadas. A lista de jogadores online e as estatísticas ficam recolhidas no início do fórum.",
      "A equipe mantém os menus completos de administração e moderação nos dois temas.",
    ],
  },
  {
    version: "2.8.0",
    date: "2026-12-26",
    title: "O Fórum do Universo no Clássico",
    changes: [
      "No Fórum do Universo, veja as discussões públicas recentes, vincule seu perfil ou comece um cadastro com o nome do comandante como sugestão.",
      "Após confirmar o vínculo no fórum, use Entrar pelo GW. Contas de moderação e administração continuam com o login do phpBB.",
      "O nome do comandante e o brasão aparecem no perfil e nas mensagens. Você pode desfazer o vínculo sem perder a conta ou as publicações.",
      "O sino do jogo avisa sobre respostas aos seus tópicos, citações e menções em áreas públicas. Os avisos do fórum podem ser marcados como lidos dentro do jogo.",
    ],
  },
  {
    version: "2.7.0",
    date: "2026-12-26",
    title: "Fórum do Universo",
    changes: [
      "O tema Galactic recebe visitantes e novas contas. Quem já usa o fórum mantém o tema escolhido e pode trocar pelo menu do perfil.",
      "Os avatares aceitam arquivos de até 512 KB e 512 × 512 pixels. Nos tópicos, a imagem mantém as proporções e se adapta à tela.",
      "A barra do fórum reúne os tópicos recentes, as mensagens não lidas, a pesquisa e o caminho de volta ao jogo.",
      "O editor destaca as ferramentas mais usadas. Outras opções de formatação, emoticons e ajustes da publicação ficam em menus expansíveis.",
    ],
  },
  {
    version: "2.6.1",
    date: "2026-12-25",
    title: "Destino fixo para sistemas privados",
    changes: [
      "A transferência administrativa de um sistema privado agora permite definir um destino único. Se ele estiver ocupado ou reservado, o sistema inteiro permanece na origem.",
      "A prévia mostra cada planeta e seu slot. A transferência preserva o governo, o fundo, os pactos e os prazos das frotas em andamento.",
    ],
  },
  {
    version: "2.6.0",
    date: "2026-12-24",
    title: "Três layouts para jogar",
    changes: [
      "O Clássico anterior à versão 2.4 voltou com o nome Compacto. Ele traz o menu aberto por seções, resumo do planeta em texto e estaleiro em tabela. A Galáxia abre na lista de planetas e o 3D fica disponível nas abas.",
      "Escolha Moderno, Clássico ou Compacto em Preferências → Aparência. A escolha de cada navegador foi mantida.",
    ],
  },
  {
    version: "2.5.2",
    date: "2026-12-24",
    title: "Transferência de sistema privado",
    changes: [
      "A ferramenta administrativa de transferência mantém juntos os planetas de um sistema privado. Preserva slots, governo, fundo, pactos, chat, fórum e operações em andamento.",
    ],
  },
  {
    version: "2.5.1",
    date: "2026-12-24",
    title: "Rotas do radar, convites e cores da conta",
    changes: [
      "A Galáxia 3D e o mapa leve mostram ataques e reforços detectados pelo radar em qualquer planeta do seu sistema. Selecione a rota para consultar o slot, a origem e as naves visíveis.",
      "O convite para sistema privado reconhece o nome do comandante com maiúsculas ou minúsculas. Quem recebe vê um aviso no topo do jogo e pode aceitar ou recusar.",
      "As cores de destaque, fundo e navegação acompanham sua conta no celular e no computador. O ícone no topo do celular segue a cor de destaque. O tema e os ajustes gráficos continuam por aparelho.",
    ],
  },
  {
    version: "2.5.0",
    date: "2026-12-24",
    title: "Jogo justo no Clássico",
    changes: [
      "A administração ganhou um painel privado para revisar possíveis padrões de automação nas jogadas do Clássico.",
      "A análise considera o contexto dos avisos e das ordens aceitas. Os indicadores servem para revisão humana, sem bloqueios ou punições automáticas.",
    ],
  },
  {
    version: "2.4.1",
    date: "2026-12-24",
    title: "Largura automática no modo Clássico",
    changes: [
      "O painel e as tabelas do Clássico agora acompanham a largura da janela. Em telas maiores, o menu, os textos e os atalhos também crescem.",
      "Você ainda pode escolher o tamanho compacto, padrão ou ampliado em Preferências → Aparência.",
    ],
  },
  {
    version: "2.4.0",
    date: "2026-12-24",
    title: "O visual clássico do Galactic War",
    changes: [
      "Em Preferências → Aparência, escolha Clássico para usar o painel preto e cinza inspirado nas capturas do Museu, com moldura metálica, menu numerado e atalhos redondos.",
      "Na Galáxia, digite o setor e o paralelo e clique em Visualizar. Na tabela, o líder abre a mensagem, o planeta abre o envio de frota e o slot mostra a órbita em 3D.",
      "Pesquisa e Construção têm entradas próprias no menu clássico. A página principal reúne os roids, a produção por tick e os estoques em uma tabela.",
      "O Tráfego clássico mostra as chegadas em uma tabela compacta. No celular, deslize as tabelas para consultar as colunas laterais.",
      "Ao mudar de sistema, o painel de envio de frota fecha para evitar que o alvo anterior apareça com a nova coordenada.",
    ],
  },
  {
    version: "2.3.3",
    date: "2026-12-24",
    title: "Pactos e ataques agendados",
    changes: [
      "Quando o pacto entra em vigor, os dois sistemas cancelam ataques agendados e recolhem as frotas atacantes, inclusive as que já estão em combate. Perdas e conquistas anteriores são mantidas. As defesas continuam.",
      "A espionagem fica bloqueada e as sabotagens em preparação são canceladas. O reembolso de Plutonium é proporcional ao tempo que faltava.",
      "Antes de partir, cada ataque agendado confere de novo a pontuação, a proteção dos dois planetas e os demais impedimentos. Se houver bloqueio, a frota fica na base, o combustível volta por inteiro e o dono recebe o motivo nas Notícias.",
      "No Beta 2, os horários dos pactos seguem o tick 1 na abertura. Horários entre dois ticks passam para a próxima virada.",
    ],
  },
  {
    version: "2.3.2",
    date: "2026-12-24",
    title: "Dois novos setores no Clássico",
    changes: [
      "O mapa do Clássico passa de 30 para 42 sistemas. Os 30 originais mantêm suas coordenadas, jogadores e bots. O RUR continua com 30 sistemas.",
      "Os setores 6 e 7 têm oito espaços para sistemas privados nos paralelos 3 a 6. Cada privada aceita até cinco jogadores, incluindo o criador. A entrada é por convite.",
      "Os sistemas 6:1, 6:2, 7:1 e 7:2 ficam reservados para as quatro equipes de IA. A tela do sistema indica quando a ativação ainda está pendente.",
    ],
  },
  {
    version: "2.3.1",
    date: "2026-12-23",
    title: "Sistemas de IA durante a proteção inicial",
    changes: [
      "Se os quatro sistemas de IA estiverem ausentes no Beta 2, a administração pode criá-los até o tick 71. Os 20 bots evoluem desde o primeiro tick com os custos e prazos normais.",
      "As filas em andamento mantêm os prazos de entrega e a proteção dos bots termina no tick 72. A recuperação preserva os planetas existentes e não gera ataques retroativos.",
    ],
  },
  {
    version: "2.3.0",
    date: "2026-12-23",
    title: "Sistema 3D e bandeiras animadas",
    changes: [
      "No Sistema 3D e no modo leve, os planetas, nomes e números estão maiores. O mapa se ajusta aos slots ocupados e tem um botão para recuperar o enquadramento.",
      "Toque no nome ou no número do planeta para consultar roids, pontuação e frotas. A faixa de atalhos sinaliza ataques visíveis no radar.",
      "Em Galáxia → Sistema 3D, use Preparar frota para abrir o formulário com o destino escolhido. Você confirma o envio no formulário.",
      "A bandeira aparece abaixo da lista do sistema também no modo clássico. O Comandante Geral pode enviar um GIF de até 43 KB e manter a animação.",
    ],
  },
  {
    version: "2.2.5",
    date: "2026-12-23",
    title: "Prazo de construção da Vulcano",
    changes: [
      "No Clássico e no RUR, novas encomendas da Vulcano levam 16 ticks, como os demais Destroyers. As encomendas que já estavam na fila mantêm o prazo registrado.",
    ],
  },
  {
    version: "2.2.4",
    date: "2026-12-23",
    title: "Alianças de 10 planetas e correção da Vulcano",
    changes: [
      "No Clássico, cada aliança pode reunir até 10 planetas, incluindo o do líder. Cada sistema continua com 5 vagas. No RUR, o limite por aliança segue em 18.",
      "Em Alianças, o Clássico lista todos os grupos com vagas. Busque por nome ou tag e envie uma apresentação opcional de até 300 caracteres. O líder e o Alto Comando podem ler e decidir sobre o pedido.",
      "O botão Sair da aliança fica ao lado do nome do grupo e pede confirmação. Se você for o último membro, a tela avisa que sua saída dissolve a aliança.",
      "No Clássico e no RUR, a Vulcano agora é um Destroyer (DE). Para construí-la, conclua a Fabricação de Destroyers. Ela continua atacando Cruzadores e mantém os mesmos custos, atributos e tempos.",
    ],
  },
  {
    version: "2.2.3",
    date: "2026-12-22",
    title: "Primeira defesa da Campanha Solo",
    changes: [
      "Quando “Defenda o planeta” for o próximo passo, o radar avisa no tick 72. Se a proteção já terminou, o alerta chega no próximo tick de jogo.",
      "Você tem 4 ticks para preparar a defesa. Se perder, pode chamar outro ataque pela missão. A mudança vale também para carreiras salvas.",
    ],
  },
  {
    version: "2.2.2",
    date: "2026-12-22",
    title: "Alianças e recompensas do Beta 2",
    changes: [
      "No Clássico, cada aliança pode reunir até 5 planetas, incluindo o do líder. O RUR continua com 18 vagas.",
      "Ao atingir o limite, a aliança sai da lista de vagas e pausa as aprovações. Membros atuais e pedidos pendentes são preservados.",
      "Às 22h de Brasília, o tick 1 credita os recursos e roids das missões cumpridas na preparação, mesmo para quem estiver offline.",
      "Se um pagamento falhar, os demais continuam. O servidor tenta de novo sem repetir os prêmios já pagos nem a produção.",
    ],
  },
  {
    version: "2.2.1",
    date: "2026-12-22",
    title: "Sistemas privados para cinco jogadores",
    changes: [
      "No Clássico, você pode criar um sistema privado a partir do tick 1 em Conta e extras → Associados → Sistema privado.",
      "Os novos sistemas privados têm cinco vagas humanas, incluindo a do criador. Os outros quatro jogadores entram por convite. Os públicos mistos continuam com três jogadores e dois bots.",
      "O mapa identifica as vagas por convite. Os sistemas privados já existentes mantêm seus ocupantes.",
    ],
  },
  {
    version: "2.2.0",
    date: "2026-12-21",
    title: "Sistemas de IA no Clássico",
    changes: [
      "O Clássico pode receber quatro sistemas só de bots. Cada um reúne um estrategista, dois Vórtices e dois Bastiões. A ativação preserva os planetas já inscritos e deixa 78 vagas humanas no mapa, incluindo as privadas.",
      "Ômega prioriza o ataque, Atlas reforça a defesa, Solaris investe em mineração e Fantasma usa espionagem e sabotagem. Os estrategistas podem combinar a chegada de duas frotas e recuar se sofrerem muitas baixas.",
      "Os bots pagam pelos recursos, naves, agentes e viagens e respeitam a proteção dos planetas. Entram no ranking ao vivo e ficam fora do Museu.",
    ],
  },
  {
    version: "2.1.1",
    date: "2026-12-20",
    title: "Da Campanha Solo para o Clássico",
    changes: [
      "A página inicial explica por onde começar. Aprenda na Campanha Solo e jogue em equipe no Clássico, com 30 minutos por tick no Beta 2.",
      "A primeira vitória, a Estação Aurora e as missões de multijogador agora levam ao round normal. Se você usa a nuvem, entre com a mesma conta. A carreira solo fica salva separadamente.",
      "O RUR continua disponível como desafio avançado, com 5 segundos por tick. As missões e recompensas já conquistadas foram mantidas.",
    ],
  },
  {
    version: "2.1.0",
    date: "2026-12-19",
    title: "Beta 2 · Ticks de 30 minutos e reforços dos bots",
    changes: [
      "O Clássico avança a cada 30 minutos. O tick 1 continua em 22/12 às 22h e o tick 1.500 está previsto para 23/01 às 3h30, no horário de Brasília. O RUR mantém os ticks de 5 segundos.",
      "Para quem está inscrito na abertura, a proteção inicial termina no tick 72, em 24/12 às 9h30. Quem entra depois tem 72 ticks de proteção a partir da criação do planeta.",
      "Os bots avaliam oportunidades de ataque, diversificam as naves que produzem e treinam contraespionagem. Os dois podem defender vizinhos do sistema por iniciativa própria.",
      "Quando houver um ataque visível contra você, abra Galáxia, localize um bot do seu sistema e toque em Defesa. Escolha a classe ou envie uma mensagem como “Preciso de defesa anti-cruzador”.",
      "O bot confere as naves, o combustível e o prazo. Ele responde por mensagem privada com o reforço e o tick de chegada ou avisa se não puder ajudar.",
    ],
  },
  {
    version: "2.0.0",
    date: "2026-12-19",
    title: "Beta 2 · Preparação do planeta, sistemas e combate",
    changes: [
      "O Beta 2 do Clássico dura 1.500 ticks. O tick 1 começa em 22/12/2026 às 22h de Brasília. Você pode entrar mesmo com o round em andamento, enquanto houver vagas públicas.",
      "Cada sistema do Clássico agora tem três vagas para jogadores e dois bots identificados como IA. O sorteio do tick 0 preservou o progresso e as alianças. Quem mudou de sistema deixou os cargos e votos do sistema anterior.",
      "Um bot ataca e o outro envia reforços. Ambos respeitam a proteção de cada planeta. Eles aparecem no ranking ao vivo, ficam fora do Museu e não votam nem ocupam cargos.",
      "No tick 0, você já pode iniciar roids e preparar as filas. A produção, o avanço das filas e o pagamento das recompensas de missões começam no tick 1.",
      "Em Preferências → Planeta, você pode trocar a raça sem perder o preparo ou reiniciar o planeta antes da partida. O reset preserva posição, aliança e auto-exílios já usados.",
      "O nome do comandante pode ser diferente do login. A distribuição das raças no ranking fica oculta até o tick 1.",
      "Tecnologia permite uma pesquisa e uma construção ao mesmo tempo, respeitando os pré-requisitos. Para pesquisar corvetas, conclua primeiro as Indústrias de Naves.",
      "A tela de Sabotagem explica como a moral dos dois planetas, a furtividade de quem envia e a prontidão do alvo influenciam a chance de sucesso.",
      "Roubo de Tecnologia só copia uma etapa concluída pelo alvo que você já pode desenvolver e ainda não iniciou. Se não houver opção válida, você recebe um aviso e o custo é mantido.",
      "A Equipe Avançada de Produção libera Vírus Industrial e Forjar Ordem. Forjar Ordem leva 5 ticks para preparar e força o recuo das frotas do alvo.",
      "O Clássico e o RUR usam a tabela de 2010. Consulte as 60 unidades em Ferramentas e compare os modelos no Hangar.",
      "No mesmo sistema, a frota gasta 50% do combustível. Em outro sistema do mesmo setor ou paralelo, gasta 75% e leva 2 ticks a mais. Se ambos mudarem, gasta 100% e leva 4 ticks a mais.",
      "A tela de Frotas voltou a mostrar as setas de transferência e o resumo de viagem, espólio e ações. No celular, ficou mais fácil comparar quantidades e conferir perdas de combate.",
      "O estaleiro preserva o progresso das naves durante a sabotagem. As filas mostram a previsão de entrega e o valor do reembolso antes do cancelamento.",
      "Em Alianças, cancelar um pedido de entrada preserva os demais. Nos scans compartilhados, use Ver para ler o relatório ou Calculadora para simular o combate.",
      "O ranking detalha os pontos das vagas de frota. Ranking, Galáxia e Frotas mostram os mesmos motivos de bloqueio de ataque.",
      "O brasão ao lado do nome do comandante mostra quantos rounds ele jogou como associado. Os pódios do Museu usam a pontuação de planetas, sistemas e alianças.",
      "Em Aparência, escolha o visual clássico ou moderno e personalize as cores. A Galáxia pode abrir em lista e os mapas têm modo leve para aparelhos sem WebGL.",
      "A Campanha Solo ganhou diário, eventos e ranking semanal. Lyra orienta a primeira frota no RUR e os primeiros 72 ticks do Clássico, onde também é possível pedir um padrinho.",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-13",
    title: "PEM (Daharan) para de desperdiçar paralisia em quem já atirou",
    changes: [
      "Combate: as naves PEM (Daharan) agora priorizam paralisar quem AINDA VAI atirar no tick. Naves inimigas que já dispararam (iniciativa menor/empate) só são paralisadas se sobrar PEM — antes o PEM podia ser gasto em naves que já tinham atirado, sem efeito útil (report do JJIM).",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-13",
    title: "Fila de naves avisa quando a produção está sabotada",
    changes: [
      "Naves: ao sofrer Blackout ou Vírus Industrial, a aba Naves mostra um aviso \"🏭🚫 Produção sabotada\" com os ticks que faltam, e cada nave na fila fica marcada \"⏸️ sabotado\". A linha de produção fica bloqueada: as naves na fila e as próximas que você mandar construir só retomam quando o congelamento acabar.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-13",
    title: "Atacar direto do Quadro de Ataque da aliança",
    changes: [
      "Alianças: cada alvo do Quadro de Ataque agora tem o botão \"⚔️ atacar\" — abre a aba Frotas já com a coordenada do alvo preenchida e a ação em Ataque. Chega de copiar a coord na mão. (O \"🔍 intel\" segue abrindo a espionagem na Calculadora.)",
    ],
  },
  {
    version: "1.6.2",
    date: "2026-12-13",
    title: "Correção: relatórios duplicados ao ser defendido",
    changes: [
      "Combates: quando seu planeta é atacado e aliados mandam defesa, você vê só o SEU relatório — não mais um relatório separado por defensor aliado. O relatório de defesa de cada aliado aparece só pra ele.",
    ],
  },
  {
    version: "1.6.1",
    date: "2026-12-12",
    title: "Correção: roiders paralisados + destruídos",
    changes: [
      "Combate: ao destruir naves, abate primeiro as ATIVAS e depois as paralisadas (PEM). Agora PEM + destruição somados zeram os roiders — não sobra roider ativo roubando quando o total paralisado + destruído cobre a frota toda.",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-12-12",
    title: "Governo, combate e inteligência",
    changes: [
      "Ministro da Economia pode definir uma alíquota de imposto POR recurso (M/C/P), além da alíquota única.",
      "Forjar Ordem agora recua TODAS as frotas (ataque e defesa) antes do combate — a sabotagem resolve no início do tick.",
      "Relatório de combate mostra o total de naves de cada lado e os pontos perdidos no ataque e na defesa.",
      "Coluna PEM do combate passa a marcar todas as naves paralisadas (inclusive as que foram paralisadas e depois destruídas).",
      "No relatório de espionagem (AT), o tráfego do planeta aparece no topo.",
      "Botão de 1 clique pra compartilhar uma espionagem com a aliança (no Intel da Tag, em Ferramentas e na Inteligência) — sem copiar/colar código.",
      "Tráfego da aliança e tráfego da galáxia mostram as mesmas frotas (fintas incluídas).",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-11",
    title: "Parceiros + rebalanceamento das sabotagens",
    changes: [
      "Nova barra de parceiros no rodapé de todas as telas (landing, login, jogo e campanha).",
      "Sabotagens rebalanceadas (estavam fortes demais): mais difíceis contra quem não tem contra-espionagem, e a CE do alvo protege muito mais.",
      "Agora você só pode ter 2 sabotagens em andamento ao mesmo tempo (antes dava pra mandar todas de uma vez num alvo só).",
      "Efeitos reduzidos: Vírus Industrial paralisa 10 ticks (era 16), Roubo de Recursos tira 20% (era 30%); Blackout e Explosão de Mina ficaram mais caros.",
      "Correção: Boatos e Intrigas Internas não derrubavam moral nenhuma (cobravam e não faziam efeito) — agora funcionam.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-11",
    title: "Balanceamento do Mech + avisos",
    changes: [
      "c-Mech: assimilação ficou mais barata — assimilar passa a custar só uma fração do valor em naves próprias (antes o Mech perdia quase o dobro do que ganhava).",
      "RUR: o aviso de fim de round agora mostra o horário (HH:MM) em que o próximo round começa.",
      "Naves invisíveis (Rakshasa) não vazam mais a quantidade na defesa (tráfego de aliança e notícias).",
      "Relatório de defesa (sem combate) mostra todas as naves que defenderam o planeta, e 1 registro por planeta (não 1 por frota).",
      "Correção: combate deixava 1 nave inimiga sobreviver por erro de arredondamento (ex.: 'sem vencedor').",
      "Sabotagem (Blackout/Vírus Industrial): agora paralisa de verdade a linha de produção, inclusive naves colocadas depois.",
      "Sabotagens ativas aparecem na tela do planeta enquanto o efeito dura; o alvo também é avisado durante uma sabotagem em andamento.",
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG[0].version;
