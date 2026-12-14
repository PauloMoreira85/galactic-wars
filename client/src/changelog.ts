// ===== Histórico de versões do Galactic War =====
// FONTE ÚNICA da versão e do changelog. Pra lançar uma atualização: adicione uma nova
// entrada NO TOPO do array (a primeira é sempre a "atual") e descreva o que mudou.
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
    version: "1.10.0",
    date: "2026-12-13",
    title: "Recuo do atacante avisa o alvo e os defensores",
    changes: [
      "Notícias: quando o atacante recua DURANTE o combate (a frota já tinha chegado), o planeta atacado e os defensores dele agora recebem o aviso de que o ataque desengajou e está voltando. Antes só avisava o recuo antes da chegada. Também passamos a avisar os defensores que partiram no mesmo tick do recuo. (Frotas invisíveis/fake seguem sem vazar.)",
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
