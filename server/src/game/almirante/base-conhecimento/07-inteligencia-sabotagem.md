# Inteligência (espionagem) e Sabotagem

Fonte: `server-src/game/agents.ts`, `sabotage.ts` e `tech.ts` do servidor do jogo original, mais o Glossário do site.

## Agentes
- Agentes (agents.ts):
  - AE = Agente de Espionagem: força ofensiva de espionagem; aumenta a chance de furar a contra-espionagem do alvo. Não é gasto por missão, é a sua potência. Custa Plutonium.
  - CE/AC = Contra-Espionagem: defesa. Cada AC cobre uns 2 roids; o planeta fica protegido quando AC ≥ roids ÷ 2 (nunca 100%).
  - P = Agente Padrão: revela raça, pontuação, roids e total de naves do alvo.
  - M = Agente Militar: revela quais e quantas naves o alvo tem (contra Rakshasa, só roiders).
  - T = Agente de Transmissão: revela as notícias recentes do alvo.
  - D = Agente Duplo: revela todas as frotas do alvo (composição/missão). Enxerga até Rakshasa.
- A pesquisa/construção de Inteligência destrava cada tipo de agente (Central de Inteligência → Serviço Secreto → Agentes Militares → Equipe de Transmissão → Agentes Duplos); o treino dá a quantidade.
- Espionar gasta 1 agente do tipo usado (dê certo ou não).
- Cada missão de espionagem gera um código. Outros jogadores abrem o código em Ferramentas → Visualizar Espionagem (vários códigos separados por ";").

## Contra-espionagem
- Pra se defender de espiões e sabotadores, treine Contra-Espionagem (CE).
- A disputa é AE do atacante vs CE efetivo do alvo, com fórmula cúbica: espionagem: chance = AE³ / (AE³ + CE_ef³); sabotagem: chance = AE³ / (AE³ + 2 × CE_ef³) (na sabotagem a defesa pesa o dobro).
- Sem AE, a chance é 0. Rakshasa tem contra-espionagem +30% (cada CE rende mais).
- AE = Agente de Espionagem, força ofensiva dos seus agentes numa missão.
- AC = Agente de Contra-Espionagem, o mesmo que CE.

## Sabotagem
- Sabotagem prejudica o alvo: atrasa produção, rouba recurso/tecnologia etc. Também é barrada pelo CE de quem você ataca.
- Não pode ter duas sabotagens do MESMO tipo em andamento ao mesmo tempo (nem em alvos diferentes). O limite é de duas operações simultâneas.
- Sabotagem custa só Plutonium, pago no lançamento (mesmo se falhar).
- Lista de sabotagens (sabotage.ts), com tempo pra fazer efeito e custo em Plutonium:
  - Explosão de Mina: reduz a produção de recursos do alvo em 50% por 4 ticks. 4 ticks, 25.000 P.
  - Blackout Industrial: paralisa a produção de naves por 4 ticks. Preparo de 4 ticks, 20.000 P.
  - Roubo de Recursos: rouba 10% dos recursos do alvo e destrói outros 10%. 8 ticks, 18.000 P.
  - Vazamento Radioativo: reduz a produção do alvo em 75% por 6 ticks. 10 ticks, 90.000 P.
  - Vírus Industrial: paralisa a produção de naves por 10 ticks. 12 ticks, 70.000 P.
  - Forjar Ordem: faz TODAS as frotas do alvo recuarem (até as que já estão defendendo). 5 ticks, 180.000 P.
  - Roubo de Tecnologia: copia uma tecnologia do alvo (ele não perde a dele). 16 ticks, 150.000 P.
  - Boatos: derruba a moral do alvo em 25. 8 ticks, 40.000 P.
  - Intrigas Internas: derruba a moral do alvo em 40. 10 ticks, 70.000 P.
  - Suborno de Agentes: reduz pela metade a CE do alvo por 8 ticks. 12 ticks, 380.000 P.
  - Isolamento Militar: o alvo não recebe defesa de aliados por 8 ticks. 14 ticks, 500.000 P.

## Glossário de siglas
- AE: Agente de Espionagem.
- CE: Contra-Espionagem.
- AC: Agente de Contra-Espionagem (o mesmo que CE).
- AM: Ataque (Militar), na calculadora, o lado atacante.
- AD: Defesa, na calculadora, o lado defensor.
- TEC: tempo de viagem da frota em ticks. Cai com a pesquisa de Deslocamento (naves mais rápidas chegam antes).
- PEM: Pulso Eletromagnético, paralisa naves inimigas por um tick (elas sobrevivem, mas não atiram). É a arma dos Daharan.
- CMA: Capacidade Máxima de Assimilação, quanto de naves inimigas as assimiladoras conseguem converter (c-Mech).
- roid: asteroide; cada roid produz 1 recurso por tick.
- roider: nave que, em vez de atirar, rouba roids do alvo.
- CG: Comandante da Galáxia, líder eleito da galáxia; gerencia o fundo de recursos e a defesa.
