# Primeiros passos para um jogador novo (jogo original)

Fonte: painel "Primeiros passos, Comandante" do site e as "Missões de novato" do servidor (`server-src/game/missions.ts`). As Missões de novato ensinam o jogo e dão um empurrão nos primeiros ticks; a recompensa cai automaticamente ao cumprir.

## Guia "Primeiros passos, Comandante" (site)
1. Minere roids em Recursos (botão "minerar …"). Você paga pra abrir cada roid. Mais roids = mais recursos por tick.
2. Em Tecnologia, você pode construir a Fundição de Metalium e pesquisar o Sistema de Múltiplos Propulsores em Naves ao mesmo tempo. As duas ordens juntas consomem 10.000 de Metalium e 10.000 de Carbonum. Para produzir caças, construa também as Indústrias de Naves quando a fila de construção estiver livre.
3. Construa naves (em Naves) e monte uma frota em Frotas, com as coordenadas do alvo.
4. Você pode atacar por até 3 ticks ou defender por até 6. Na sua galáxia só dá pra defender (aliados); em outras galáxias dá pra atacar e defender.
5. Inteligência: treine agentes pra espionar. Pra se defender, treine Contra-Espionagem (CE).
6. Sabotagem prejudica o alvo (atrasa produção, rouba recurso/tecnologia…) e também é barrada pelo CE de quem você ataca.
7. Você tem proteção de novato por 72 ticks: ninguém te ataca. Cresça à vontade.

Dica do jogo: a raça dos inimigos é segredo; descubra com um Agente Padrão (Inteligência). Tudo detalhado na Árvore Tecnológica (Ferramentas).

## Missões de novato do jogo original (24 missões, na ordem do servidor)
1. Fundação de Metalium: Abra o menu (3 tracinhos, topo-esquerda) → Tecnologia. Na trilha 'Mineração', clique em 'Fundição de Metalium' e construa. É a base da sua economia — tudo começa por aqui.
2. Minere 5 asteroides: Menu → Recursos. Clique em 'Minerar asteroide' até chegar a 11 roids no total (você começa com 6). Cada roid rende recursos todo tick — é sua renda passiva.
3. Pesquise Carbonum: Menu → Tecnologia → trilha 'Mineração'. Pesquise 'Desenvolvimento de Carbonum' pra destravar o 2º recurso do jogo.
4. Extração de Carbonum: Tecnologia → 'Mineração'. Depois de pesquisar, construa a 'Extração de Carbonum'. A partir daí você produz Carbonum por tick (olhe o contador no topo da tela).
5. Produza Plutônium: Tecnologia → 'Mineração'. Avance até o 'Reator de geração rápida' pra produzir Plutônium — é o combustível que as frotas gastam pra viajar.
6. 15 asteroides: Menu → Recursos. Continue minerando até 15 roids no total. Quanto mais roids, mais recursos por tick e mais naves você constrói depois.
7. Mineração avançada: Tecnologia → 'Mineração'. Pesquise 'Ruptura nuclear de baixo custo' — libera as minas profundas (+25.000/tick cada). É o salto de economia do meio de jogo.
8. Use a Calculadora: Menu → Ferramentas → Calculadora. Simule quanto rende construir naves/roids ou quanto custa uma pesquisa antes de gastar. Planejar economiza recursos.
9. Indústrias de Naves: Tecnologia → trilha 'Naves'. Construa as 'Indústrias de Naves' — sem ela você não fabrica nenhuma nave.
10. Sua 1ª nave: Menu → Naves. Clique no Caça (a nave mais barata), escolha a quantidade e construa. Cada raça tem naves próprias com funções diferentes.
11. Crie uma frota: Menu → Frotas → 'Criar frota'. Depois use as setas « » pra transferir naves do hangar (base) pra frota. Só com naves numa frota você consegue enviá-las pra fora.
12. Pesquise Deslocamento: Tecnologia → trilha 'Deslocamento'. Pesquise 'Propulsores de alta velocidade' — cada nível reduz o tempo (TEC) que as frotas levam pra chegar ao alvo.
13. Explore a Galáxia: Menu → Galáxia. Veja os planetas vizinhos, suas coordenadas (setor:paralelo:slot) e quem é aliado ou inimigo. Clique numa coordenada em qualquer lugar do jogo pra abrir o planeta.
14. Mova uma frota: Menu → Frotas. Escolha a frota, digite a coordenada de destino e envie (defesa de aliado ou ataque). Acompanhe o tráfego na própria aba Frotas.
15. Primeiro combate: Envie uma frota de ataque a um inimigo, ou defenda um aliado atacado. O relatório aparece em Menu → Combates — lá você vê os tiros e as perdas de cada lado.
16. Central de Inteligência: Tecnologia → trilha 'Inteligência'. Construa a 'Central de Inteligência' — destrava treinar agentes pra espionar, sabotar e se defender.
17. Treine um agente: Menu → Inteligência. Treine seu primeiro agente. Agentes são a sua espionagem e sabotagem — e também sua defesa contra espiões inimigos.
18. Contra-Espionagem: Menu → Inteligência. Treine agentes de Contra-Espionagem (AC) — eles barram os espiões e sabotadores que o inimigo mandar contra você.
19. Espione um inimigo: Menu → Inteligência → 'Espionar'. Digite a coordenada do alvo pra ver roids, naves e tecnologia dele. O relatório fica salvo em Ferramentas → Espionagens. Saber o que o outro tem é meio caminho pra vencer.
20. Faça uma sabotagem: Menu → Inteligência → 'Sabotar'. Escolha o alvo e o que atacar (recursos, naves em construção, etc.). A sabotagem leva alguns ticks pra fazer efeito. É guerra sem enviar frota.
21. Mande uma mensagem: Menu → Mensagens → 'Nova conversa'. Digite a coordenada de outro comandante e escreva (estilo chat, Enter envia). Diplomacia vence tanto quanto frota.
22. Leia as Notícias: Menu → Notícias. É o painel onde chegam os avisos do seu planeta: ataque chegando, defesa, espionagem sofrida, pesquisa concluída. Olhe sempre.
23. Vote na galáxia: Menu → Governo. Vote para Comandante da Galáxia — ele gerencia o fundo de recursos e organiza a defesa dos aliados. Sua galáxia é seu time.
24. Entre numa aliança: Menu → Alianças. Crie uma ou entre numa existente. Alianças cruzam galáxias — é a estrutura política grande do jogo. Juntos vocês dominam o universo.

## Ordem sugerida de pesquisa e construção
- Pelas missões de novato: Fundição de Metalium (Mineração) → minerar roids → Desenvolvimento de Carbonum → Extração de Carbonum → Reator de geração rápida (Plutonium) → Indústrias de Naves → 1ª nave → criar frota → Propulsores de alta velocidade (Deslocamento) → Central de Inteligência → agentes.
- A ordem detalhada passo a passo abaixo vem da Campanha Solo (MISSOES.md). TODO: confirmar se a equipe recomenda a mesma ordem no clássico/RUR.

| Passo | Fila de obras (construção) | Fila do laboratório (pesquisa) |
|---|---|---|
| 1 | Fundição de Metalium [Mineração] | Propulsores de alta velocidade [Deslocamento] |
| 2 | Viagem de alta velocidade [Deslocamento] | Desenvolvimento de Carbonum [Mineração] |
| 3 | Extração de Carbonum [Mineração] | Sistema de Múltiplos Propulsores [Naves] |
| 4 | Fabricação de Corvetas [Naves] | Estudo da Tecnologia Nuclear Taakh [Mineração] |
| 5 | Reator de geração rápida [Mineração] | Ampliação de Fuselagem [Naves] |
| 6 | Fabricação de Fragatas [Naves] | Queima de anti-plutônium [Deslocamento] |
| 7 | Propulsores de Anti-matéria [Deslocamento] | Sistema múltiplo de armas [Naves] |
| 8 | Fabricação de Destroyers [Naves] | Ruptura nuclear de baixo custo [Mineração] |
| 9 | Mini aceleradores de transmutação [Mineração] | Escola de Espionagem [Inteligência] |
| 10 | Central de Inteligência [Inteligência] | Extrativismo de alto rendimento [Mineração] |
| 11 | Formação do Serviço Secreto [Inteligência] | Táticas de Sabotagem [Sabotagem] |
| 12 | Fabricação de Cruzadores [Naves] | Armas de alto impacto [Naves] |
| 13 | Fabricação de Naves Mãe [Naves] | Reatores auto-sustentáveis [Mineração] |
