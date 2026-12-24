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
- O cálculo considera a pontuação total do planeta alvo, incluindo as vagas de frota, mais o valor das naves aliadas que o defendem.
- Frota só de roiders (sem naves de combate) pega sempre os 15%.
- Em Ferramentas → Combate, escolha um planeta no ranking para preencher os pontos e os roids do tick indicado. Monte as naves da defesa, inclusive os reforços presentes. No campo de reforços, informe só os pontos de combate das frotas aliadas. Sem o total do planeta, a calculadora estima a defesa pelas naves montadas e pelos roids informados.
- A cada tick, a simulação atualiza as naves e os roids que sobraram. O percentual exibido tem duas casas de precisão no máximo. A conta usa a taxa completa e arredonda para baixo apenas o limite em roids, respeitando a capacidade dos roiders ativos.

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
- Rankings → Planetas, Galáxia → Sistema e Frotas → Enviar frota mostram o mínimo e o motivo do bloqueio. O alvo precisa ter pelo menos 50% dos seus pontos. Com 201 pontos, por exemplo, o mínimo é 101. Não há teto para atacar planetas maiores.
- Mesmo sistema, mesma aliança, pacto de não agressão vigente, proteção ativa, férias e exclusão pendente impedem o ataque. Você também não pode atacar durante o isolamento militar ou enquanto já defende aquele planeta.
- O servidor confere as condições ao receber a ordem e novamente na partida dos ataques agendados, inclusive das fintas. Se o alvo ficar abaixo do alcance ou estiver protegido na partida, a frota fica na base e o combustível é devolvido.

## Pacto de não agressão
- Um MD propõe e o outro assina. A vigência começa com a segunda assinatura ou no início combinado. Qualquer um dos dois MDs pode romper o pacto. Ordens canceladas precisam ser dadas novamente.
- Enquanto o pacto vale, os planetas dos dois sistemas ficam impedidos de se atacar, espionar e sabotar. Defesas e operações com terceiros continuam.
- Na entrada em vigor, os ataques agendados são cancelados com devolução do combustível. As frotas atacantes em viagem ou combate recuam pelas regras normais de retorno. As perdas e conquistas já registradas são mantidas.
- As sabotagens em preparação são canceladas com reembolso proporcional ao tempo que faltava. Efeitos já aplicados continuam.

# Pontuação (ranking)

Para ver a conta, clique na sua pontuação em Planeta ou Estatísticas. Em Comunidade → Rankings → Planetas, use “Cálculo dos pontos”. Cada comandante vê apenas a composição dos próprios pontos.

Fonte histórica: [Manual de 2010](https://web.archive.org/web/20100310203952/http://www.galacticwars.com.br:80/manual.php#pontuacao). Nas vagas de frota, o GW atual conta os dois recursos cobrados, Metalium e Carbonum.

- A pontuação é um retrato do que você tem agora. O que gera pontos:
  - Naves prontas na base ou em qualquer frota rendem 10% do custo em Metalium e Carbonum mais 7,5% do custo em Plutonium. O combustível de viagem fica de fora.
  - Cada vaga de frota rende 10% do Metalium e Carbonum pagos, mesmo vazia. Os totais acumulados com 1 a 5 vagas são 1.000, 6.000, 31.000, 156.000 e 781.000 pontos. Ao criar a primeira, você ganha 1.000 pela vaga e perde 100 do estoque, para um saldo de 900 pontos.
  - Recursos guardados: 1 ponto a cada 100 (somando Metalium + Carbonum + Plutônio no estoque).
  - Asteroides (roids): 250 pontos cada.
  - Agentes de inteligência: 50 pontos cada.
  - Pesquisas e construções concluídas valem (nº concluídas)² × 200. Com 10 evoluções você tem 20.000 pontos e com 20 tem 80.000.
- Você perde pontos quando perde o que os gera: naves destruídas em combate, roids roubados num ataque, agentes gastos em espionagem/sabotagem e recursos consumidos.
