# Tecnologia: pesquisas e construções (árvore canônica)

Fonte: `server-src/game/tech.ts` (árvore canônica do servidor do jogo original, recuperada do site original).

Regras da árvore:
- São 5 categorias: Mineração, Deslocamento, Inteligência, Sabotagem e Naves. Total de 60 itens.
- Há duas filas independentes. Você pode manter uma pesquisa e uma construção ao mesmo tempo. Cada fila aceita uma única ordem.
- Cada etapa exige a conclusão da anterior na mesma categoria. Colocar a ordem na fila ainda não libera a etapa seguinte.
- Só duas construções estão disponíveis de início, Fundição de Metalium e Indústrias de Naves. As pesquisas iniciais são Propulsores de alta velocidade, Escola de Espionagem e Táticas de Sabotagem.
- Em Naves, conclua Indústrias de Naves para liberar os caças e a pesquisa Sistema de Múltiplos Propulsores. Conclua essa pesquisa para iniciar a Fabricação de Corvetas. Não é preciso produzir um caça.
- Custo: Metalium e Carbonum iguais (M = C). Plutonium é só combustível (as tecnologias não custam Plutonium).

## Categoria: Mineração (11 itens, em ordem)
| # | Item | Tipo | O que faz | Custo (M = C) | Ticks |
|---|---|---|---|---|---|
| 1 | Fundição de Metalium | Construção | Extração e fundição de Metalium (+3.000 por tick). | 2.500 | 12 |
| 2 | Desenvolvimento de Carbonum | Pesquisa | Estudo para extração de Carbonum da natureza. | 7.500 | 12 |
| 3 | Extração de Carbonum | Construção | Estruturas de extração de Carbonum (+3.000 por tick). | 12.500 | 12 |
| 4 | Estudo da Tecnologia Nuclear Taakh | Pesquisa | Fissão nuclear Taakh. liberando resíduos de Plutônium. | 20.000 | 24 |
| 5 | Reator de geração rápida | Construção | Produção de Plutônium por fissões nucleares (+3.000 por tick). | 30.000 | 24 |
| 6 | Ruptura nuclear de baixo custo | Pesquisa | Transmutação de metais comuns em Metalium. | 45.000 | 36 |
| 7 | Mini aceleradores de transmutação | Construção | Produção de Metalium em laboratórios (+25.000 por tick). | 80.000 | 36 |
| 8 | Extrativismo de alto rendimento | Pesquisa | Extração de grandes volumes de Carbonum. | 135.000 | 48 |
| 9 | Extração avançada | Construção | Extração de grandes quantidades de Carbonum (+25.000 por tick). | 135.000 | 48 |
| 10 | Reatores auto-sustentáveis | Pesquisa | Reatores alimentados por Plutônium com alto índice de resíduos. | 150.000 | 60 |
| 11 | Reator residual de Plutônium | Construção | Reatores auto-sustentáveis de Plutônium (+25.000 por tick). | 250.000 | 60 |

## Categoria: Deslocamento (8 itens, em ordem)
| # | Item | Tipo | O que faz | Custo (M = C) | Ticks |
|---|---|---|---|---|---|
| 1 | Propulsores de alta velocidade | Pesquisa | Melhoria no sistema de propulsão padrão. | 2.500 | 12 |
| 2 | Viagem de alta velocidade | Construção | Propulsores mais poderosos (−1 tick de viagem). | 10.000 | 12 |
| 3 | Queima de anti-plutônium | Pesquisa | Amplia a capacidade dos propulsores neutralizando plutônium. | 15.000 | 12 |
| 4 | Propulsores de Anti-matéria | Construção | Queima matéria/anti-matéria (−2 ticks de viagem, total). | 30.000 | 24 |
| 5 | Hiper computadores | Pesquisa | Calcula rotas para Saltos espaciais seguros. | 50.000 | 36 |
| 6 | Saltos espaciais | Construção | Dobras espaciais (−3 ticks de viagem, total). | 75.000 | 48 |
| 7 | Estudo de buracos de minhoca | Pesquisa | Controle de buracos de minhoca artificiais. | 150.000 | 60 |
| 8 | Travessia de buracos | Construção | Buracos de minhoca em frotas (−4 ticks de viagem, total). | 250.000 | 60 |

## Categoria: Inteligência (10 itens, em ordem)
| # | Item | Tipo | O que faz | Custo (M = C) | Ticks |
|---|---|---|---|---|---|
| 1 | Escola de Espionagem | Pesquisa | Treinamento básico de agentes. | 2.500 | 12 |
| 2 | Central de Inteligência | Construção | Treina CO e CE. A missão consome apenas o agente enviado. | 10.000 | 12 |
| 3 | Treinamento padrão | Pesquisa | Treina agentes para infiltração em planetas inimigos. | 15.000 | 24 |
| 4 | Formação do Serviço Secreto | Construção | Agentes Padrão: raça. pontuação. recursos. roids e qtd de naves + status online. | 20.000 | 36 |
| 5 | Treinamento de especialistas | Pesquisa | Escola de agentes especializados em capacidade militar. | 35.000 | 48 |
| 6 | Agentes Militares | Construção | Revelam QUAIS e quantas naves o alvo tem (Rakshasa: só roiders). | 50.000 | 60 |
| 7 | Investimento em Captação | Pesquisa | Interceptação de frequências de notícias militares. | 75.000 | 72 |
| 8 | Equipe de Transmissão | Construção | Notícias do alvo e tráfego (ataques/defesas chegando). | 100.000 | 72 |
| 9 | Táticas de Infiltração | Pesquisa | Engenharia social para infiltrar agentes em cargos de confiança. | 150.000 | 96 |
| 10 | Agentes Duplos | Construção | Revelam todas as frotas do alvo (composição/missão). Enxergam até Rakshasa. | 250.000 | 96 |

## Categoria: Sabotagem (20 itens, em ordem)
As 10 pesquisas e 10 construções liberam 11 operações. A quinta construção, Equipe Avançada de Produção, libera duas delas.

| # | Item | Tipo | O que faz | Custo (M = C) | Ticks |
|---|---|---|---|---|---|
| 1 | Táticas de Sabotagem | Pesquisa | Táticas básicas para sabotagens em planetas inimigos. | 2.500 | 12 |
| 2 | Sistemas de Mineração | Construção | Explosão de Mina: reduz a produção de recursos do alvo em 50% por 4 ticks. | 7.500 | 12 |
| 3 | Estudo de produção | Pesquisa | Métodos para interferir na produção de naves. | 10.000 | 12 |
| 4 | Equipe de Produção | Construção | Blackout Industrial: atrasa a produção de naves do alvo. | 15.000 | 12 |
| 5 | Táticas de pistas falsas | Pesquisa | Métodos para atrapalhar espionagem e contra-espionagem. | 20.000 | 12 |
| 6 | Infiltração na Inteligência | Construção | Roubo de Recursos: rouba e destrói parte dos recursos do alvo. | 30.000 | 24 |
| 7 | Novas táticas de mineração | Pesquisa | Métodos mais eficazes para prejudicar a mineração. | 40.000 | 24 |
| 8 | Equipe de Mineração | Construção | Vazamento Radioativo: −75% de produção por 6 ticks. | 60.000 | 24 |
| 9 | Novas táticas de Produção | Pesquisa | Métodos mais eficazes para prejudicar a produção. | 100.000 | 24 |
| 10 | Equipe Avançada de Produção | Construção | Libera Vírus Industrial e Forjar Ordem. Forjar Ordem leva 5 ticks para forçar o recuo das frotas do alvo. | 125.000 | 36 |
| 11 | Roubo tecnológico | Pesquisa | Infiltra um cientista nos laboratórios do alvo. | 150.000 | 36 |
| 12 | Equipe Assimiladora | Construção | Libera Roubo de Tecnologia. Copia uma etapa que o alvo concluiu e você ainda não iniciou, respeitando os pré-requisitos. | 250.000 | 48 |
| 13 | Guerra Psicológica | Pesquisa | Técnicas para minar a moral de uma população inimiga. | 180.000 | 48 |
| 14 | Rede de Boatos | Construção | Boatos: espalha rumores e derruba a moral do alvo (−5). | 300.000 | 48 |
| 15 | Agitação Social | Pesquisa | Métodos para fomentar conflitos internos no alvo. | 240.000 | 48 |
| 16 | Célula de Intrigas | Construção | Intrigas Internas: instala conflito interno e derruba a moral do alvo (−10). | 380.000 | 60 |
| 17 | Rede de Suborno | Pesquisa | Contatos para comprar a lealdade de agentes inimigos. | 320.000 | 60 |
| 18 | Equipe de Suborno | Construção | Suborno de Agentes: reduz pela metade a contra-espionagem (CE) do alvo por 8 ticks (depois os agentes voltam). | 480.000 | 60 |
| 19 | Bloqueio Orbital | Pesquisa | Táticas para cercar e isolar um planeta inimigo. | 420.000 | 72 |
| 20 | Equipe de Bloqueio | Construção | Isolamento Militar: isola o alvo — ele não recebe defesa de aliados por 8 ticks. | 600.000 | 72 |

## Categoria: Naves (11 itens, em ordem)
| # | Item | Tipo | O que faz | Custo (M = C) | Ticks |
|---|---|---|---|---|---|
| 1 | Indústrias de Naves | Construção | Cria indústrias que constroem naves. Permite produzir Caças. | 2.500 | 12 |
| 2 | Sistema de Múltiplos Propulsores | Pesquisa | Permite que naves maiores naveguem pelo espaço. | 7.500 | 12 |
| 3 | Fabricação de Corvetas | Construção | Permite produzir Corvetas. | 10.000 | 24 |
| 4 | Ampliação de Fuselagem | Pesquisa | Novas ligas: naves maiores e mais resistentes. | 15.000 | 24 |
| 5 | Fabricação de Fragatas | Construção | Permite produzir Fragatas. | 25.000 | 36 |
| 6 | Sistema múltiplo de armas | Pesquisa | Alocação e controle de várias armas em uma única nave. | 45.000 | 36 |
| 7 | Fabricação de Destroyers | Construção | Permite produzir Destroyers. | 80.000 | 36 |
| 8 | Armas de alto impacto | Pesquisa | Armas de alto impacto para naves maiores. | 135.000 | 48 |
| 9 | Fabricação de Cruzadores | Construção | Permite produzir Cruzadores. | 135.000 | 48 |
| 10 | Cidades espaciais | Pesquisa | Naves gigantescas com numerosos sistemas de defesa. | 150.000 | 60 |
| 11 | Fabricação de Naves Mãe | Construção | Permite produzir Naves-Mãe. | 250.000 | 60 |
