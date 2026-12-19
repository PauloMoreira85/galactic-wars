# Inteligência (espionagem) e Sabotagem

Regras atuais do Galactic War.

## Agentes
- Agentes (agents.ts):
  - CO = Coordenador de Operação (antigo AE). Permanece no planeta.
  - CE = Contraespionagem. Defende os dados do planeta.
  - P = Agente Padrão: revela raça, pontuação, roids, moral, prontidão e total de naves do alvo.
  - M = Agente Militar: revela quais e quantas naves o alvo tem (contra Rakshasa, só roiders).
  - T = Agente de Transmissão: revela as notícias recentes do alvo.
  - D = Agente Duplo: revela todas as frotas do alvo (composição/missão). Enxerga até Rakshasa.
- A pesquisa/construção de Inteligência destrava cada tipo de agente (Central de Inteligência → Serviço Secreto → Agentes Militares → Equipe de Transmissão → Agentes Duplos); o treino dá a quantidade.
- Espionar gasta 1 agente do tipo usado (dê certo ou não).
- Cada missão de espionagem gera um código. Outros jogadores abrem o código em Ferramentas → Visualizar Espionagem (vários códigos separados por ";").

## Contraespionagem
Cada lado calcula sua cobertura dividindo seus agentes pelos próprios roids (mínimo de 1 roid no divisor). CO no ataque e CE na defesa. Rakshasa ganha 30% na CE. Sem CO a chance é zero. Com CO, use a cobertura ofensiva ao cubo dividida pela soma dos cubos das duas coberturas, com teto de 95%.

## Sabotagem
O Agente Padrão (AP) revela moral e prontidão. Importe o scan em Ferramentas. A furtividade é privada. CO e CE não decidem sabotagens.
A prontidão soma 30 de base, 30% da moral arredondados, 6 por nível de construções de Inteligência, 2 por pesquisa dessa área e alerta temporário, com teto de 100. Cada sucesso renova o alerta do alvo para 15, que cai 3 por tick.
A furtividade começa em 100, recupera 2 por tick e é descontada no envio. A chance usa o valor anterior ao desconto. Cancelar só devolve o plutônio proporcional ao tempo restante.
Use a chance-base da operação, mais 0,2 vezes a diferença de moral entre autor e alvo, mais 0,3 vezes (furtividade menos 75), menos 0,5 vezes (prontidão menos 50). Os bônus raciais incidem sobre a base. Limite de 5% a 90%. Moral e prontidão são lidas na conclusão.
- Não pode ter duas sabotagens do MESMO tipo em andamento ao mesmo tempo (nem em alvos diferentes). O limite é de duas operações simultâneas.
- Sabotagem consome furtividade e Plutonium, pago no lançamento (mesmo se falhar).
- Lista de sabotagens (sabotage.ts), com tempo pra fazer efeito e custo em Plutonium:
  - Explosão de Mina: reduz a produção de recursos do alvo em 50% por 4 ticks. 4 ticks, 25.000 P.
  - Blackout Industrial: paralisa a produção de naves por 4 ticks. Preparo de 4 ticks, 20.000 P.
  - Roubo de Recursos: rouba 10% dos recursos do alvo e destrói outros 10%. 8 ticks, 18.000 P.
  - Vazamento Radioativo: reduz a produção do alvo em 75% por 6 ticks. 10 ticks, 90.000 P.
  - Vírus Industrial: paralisa a produção de naves por 10 ticks. 12 ticks, 70.000 P.
  - **Forjar Ordem** força o recuo das frotas do alvo, inclusive as que já estão defendendo. A Equipe Avançada de Produção libera Forjar Ordem e Vírus Industrial juntas. O preparo de Forjar Ordem leva 5 ticks e custa 180.000 P.
  - **Roubo de Tecnologia** leva 16 ticks e custa 150.000 P. Se a infiltração passar, o jogo sorteia uma tecnologia concluída pelo alvo. Só entram no sorteio etapas cujos pré-requisitos você cumpriu e que ainda não concluiu nem tem na fila. A verificação ocorre na conclusão da operação. O alvo mantém a tecnologia. Se nenhuma etapa atender às condições, você recebe o aviso de que não houve cópia e paga o custo da tentativa.
  - Boatos: derruba a moral do alvo em 5. 8 ticks, 40.000 P.
  - Intrigas Internas: derruba a moral do alvo em 10. 10 ticks, 70.000 P.
  - Suborno de Agentes: reduz pela metade a CE do alvo por 8 ticks. 12 ticks, 380.000 P.
  - Isolamento Militar: o alvo não recebe defesa de aliados por 8 ticks. 14 ticks, 500.000 P.

## Glossário de siglas
- CO: Coordenador de Operação.
- CE: Contra-Espionagem.
- AP = Agente Padrão. AT = Agente de Transmissão.
- AM: Ataque (Militar), na calculadora, o lado atacante.
- AD: Defesa, na calculadora, o lado defensor.
- TEC: tempo de viagem da frota em ticks. Cai com a pesquisa de Deslocamento (naves mais rápidas chegam antes).
- PEM: Pulso Eletromagnético, paralisa naves inimigas por um tick (elas sobrevivem, mas não atiram). É a arma dos Daharan.
- CMA: Capacidade Máxima de Assimilação, quanto de naves inimigas as assimiladoras conseguem converter (c-Mech).
- roid: asteroide; cada roid produz 1 recurso por tick.
- roider: nave que, em vez de atirar, rouba roids do alvo.
- CG: Comandante Geral, líder eleito da galáxia; gerencia o fundo de recursos e a defesa.
