# Regras: ataque, defesa, roubo de roids e proteção

Fonte: código do servidor do jogo original (combat.ts, constants.ts, associados.ts, score.ts) e textos do site.

## Ataque e defesa
- Você pode atacar por até 3 ticks ou defender por até 6.
- Na sua galáxia só dá pra defender (os planetas da sua galáxia são aliados). Em outras galáxias dá pra atacar e defender.
- O combate (engajamento) dura no máximo 3 ticks (BATTLE_TICKS = 3). Ataque engaja no máximo 3 ticks; defesa pode guarnecer até 6 ticks.
- Resultados possíveis do combate: atacante vence (defesa aniquilada), defesa segura (atacante aniquilado), aniquilação mútua (ninguém sobra), ou sem decisão.
- A defesa gera um registro por tick (igual ao ataque); dá pra ver os outros ticks na lista de combates.
- A Calculadora de Combate (Ferramentas) simula o combate com o motor real do jogo (iniciativa, alvos por classe, CMA, PEM, assimilação).

## Roubo de roids (roidcap)
- Cada nave roider rouba Qarm roids por tick de ataque.
- O total por tick é limitado pelo roidcap (fórmula clássica): cap% = 15% × √(pontuação do alvo ÷ pontuação da sua frota de combate).
- Atacar com frota de valor igual ou menor que o alvo pega o máximo (15%). Quanto mais você esmaga (frota muito maior que o alvo), menos rouba; cai suave até o piso de 5% (combat.ts: CAP_MIN = 0,05). Exemplos com teto 15%: frota igual ao alvo = 15%; 2× = 10,6%; 4× = 7,5%; 8× = 5,3%.
- A pontuação do alvo é a dele inteira (roids, estoque, pesquisa, naves) + as defesas aliadas.
- Frota só de roiders (sem naves de combate) pega sempre os 15%.

## Proteção de novato
- Proteção de novato: 72 ticks (NEWBIE_PROTECTION_TICKS = 72). Vale também no início do round: ninguém ataca enquanto o tick do round for menor que 72.
- Sob proteção (novato ou escudo), o planeta não interage em guerra/inteligência: não ataca, não é atacado, não defende, não é defendido, não sabota, não é sabotado, não espiona e não é espionado.
- Planetas protegidos aparecem com a marca "P" ("Proteção de novato — não pode ser atacado").
- Dá pra fazer quase todas as Missões do Comandante durante a proteção de novato.

## Escudo de proteção (Associados)
- Associados têm um Escudo de proteção que dura 72 ticks (igual à proteção de novato). É de uso único (só dá pra usar 1 vez). Se você ainda estiver sob proteção de novato, o escudo começa a contar quando ela acabar.

## Modo férias
- Existe o modo férias: o planeta fica de férias (congelado). Enquanto está de férias, o planeta não evolui, não constrói, não treina agentes, não espiona e não pode ser espionado. TODO: duração/limites do modo férias.

## Alcance de ataque
- O alvo precisa ter pelo menos 50% da SUA pontuação (impede farmar planetas muito menores). Não há teto: pode atacar maiores.
- Sabotagem e espionagem não têm restrição de alcance: podem ser mandadas em qualquer planeta.

# Pontuação (ranking)

Fonte: painel "Como funciona a pontuação" do jogo original.

- A pontuação é um retrato do que você tem agora. O que gera pontos:
  - Naves: cerca de 10% do que você gastou pra construí-las (1 ponto a cada 10 de Metalium + Carbonum).
  - Recursos guardados: 1 ponto a cada 100 (somando Metalium + Carbonum + Plutônio no estoque).
  - Asteroides (roids): 250 pontos cada.
  - Agentes de inteligência: 50 pontos cada.
  - Pesquisas e construções concluídas: (nº concluídas)² × 200. É quadrático: 1 evolução = 200 pts, 5 = 5.000, 10 = 20.000, 20 = 80.000. É o que mais sobe no ranking.
- Você perde pontos quando perde o que os gera: naves destruídas em combate, roids roubados num ataque, agentes gastos em espionagem/sabotagem e recursos consumidos.
