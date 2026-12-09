# Raças do Galactic War

Fonte: `server-src/game/races.ts` (servidor do jogo original) e `GET /api/auth/races`. A escolha da raça é feita no registro e é permanente. No RUR com ciclo diário, a raça é escolhida de novo a cada round (tela obrigatória de escolha de raça).

São 5 raças jogáveis: Humanos, Daharan, Rakshasa, c-Mech e Insecta.

## Raça: Humanos
- Lema: Naves resistentes
- Descrição: Engenharia robusta e blindagem pesada. As naves humanas aguentam muito mais castigo antes de cair — confiaveis na linha de frente. A raça mais equilibrada do universo, perfeita para quem está começando.
- Pontos fortes: Naves resistentes e equilibradas; Boas no ataque E na defesa; Ideal para iniciantes
- Pontos fracos: Não se destaca em nenhuma frente extrema; Sem 'truque' especial como as outras raças
- Efeito mecânico no servidor: Casco/resistência das naves ×1,3 (+30%).
- Naves: Artemis (Caça), Perseu (Corveta), Ares (Corveta), Deméter (Fragata), Vulcano (Fragata), Hera (Fragata, roider), Tanatos (Destroyer), Netuno (Destroyer, roider), Hermes (Cruzador), Apolo (Cruzador), Hercules (Nave-mãe), Zeus (Nave-mãe)

## Raça: Daharan
- Lema: Pacíficos — PEM paralisante, atiram primeiro
- Descrição: Civilizacao pacifista que dominou o Pulso Eletro-Magnetico (PEM). Seus tiros nao destroem: paralisam as naves inimigas. Reflexos superiores garantem que disparam antes de qualquer outra raca.
- Pontos fortes: PEM paralisa o inimigo antes dele atirar; Os melhores defensores; Excelentes roidadores
- Pontos fracos: NÃO destroem naves (só paralisam); Um Daharan sozinho é alvo cobiçado
- Efeito mecânico no servidor: Atira primeiro na rodada de combate. Tiro PEM: paralisa a nave inimiga sem destruir.
- Naves: Osíris (Caça), Isis (Caça), Hórus (Corveta), Geb (Corveta), Seth (Fragata, roider), Bastet (Fragata), Nut (Destroyer), Sekmet (Cruzador), Anúbis (Cruzador), Thoth (Cruzador, roider), Néftis (Nave-mãe), Amon-Rá (Nave-mãe)

## Raça: Rakshasa
- Lema: Naves invisíveis
- Descrição: Mestres da furtividade. Suas frotas nao aparecem no radar inimigo — exceto as que saem para roubar roids, que se revelam ao atacar.
- Pontos fortes: Naves invisíveis ao radar inimigo; +30% de contra-espionagem; Leves e rápidas
- Pontos fracos: A pesquisa 'Agentes Duplos' inimiga revela suas frotas; Os roiders NÃO são invisíveis; Cascos frágeis
- Efeito mecânico no servidor: Naves invisíveis no radar inimigo (exceto frotas que roubam roids). Contra-espionagem +30%.
- Naves: Thor (Caça), Njord (Caça), Heimdall (Caça), Attila (Corveta), Hela (Corveta, roider), Fenrir (Corveta), Loki (Fragata), Freya (Fragata), Vidar (Destroyer, roider), Baldur (Destroyer), Tyr (Cruzador), Odin (Nave-mãe)

## Raça: c-Mech
- Lema: Assimilam a nave inimiga ao destruí-la em combate
- Descrição: Seres mecanicos auto-replicantes. Quando uma nave c-Mech destroi uma nave inimiga, ela e ASSIMILADA para a frota c-Mech. E assim que os c-Mech acabam com naves de todas as racas: nao constroem, capturam assimilando em pleno combate.
- Pontos fortes: Assimilam (roubam) naves inimigas em combate; Ganham pontuação assimilando; Crescem com a frota do inimigo
- Pontos fracos: Difícil de dominar; Perdem a própria nave ao assimilar
- Efeito mecânico no servidor: Ao destruir uma nave inimiga, a assimila para a própria frota. A assimilação consome a assimiladora e é equilibrada por valor (custo): pra assimilar naves de valor V, gasta V em assimiladoras.
- Naves: Caillech (Caça), Cerridwen (Caça), Gwynn (Corveta), Badb (Corveta), Smertrios (Fragata, roider), Lugh (Fragata), Morrigan (Fragata), Fea (Destroyer), Macha (Destroyer), Scathach (Cruzador), Danu (Nave-mãe), Cernunnos (Nave-mãe)

## Raça: Insecta
- Lema: Frágeis e baratas — vencem na quantidade
- Descrição: Os enxames. Cada nave é frágil e descartável, mas custa muito pouco: a força está no número esmagador.
- Pontos fortes: Naves baratíssimas e numerosas; Difíceis de parar — sempre sobram naves; Boas defensoras e versáteis
- Pontos fracos: Naves muito frágeis; Fracas individualmente — dependem da quantidade
- Efeito mecânico no servidor: Casco ×0,6 (−40%). Custo das naves ×0,5 (−50%).
- Naves: Formiga (Caça), Abelha (Caça), Vespa (Caça), Mosca (Corveta), Besouro (Corveta, roider), Mosquito (Corveta), Aranha (Fragata), Cupim (Destroyer), Louva-a-Deus (Cruzador, roider), Escorpião (Cruzador), Gafanhoto (Cruzador), Rainha (Nave-mãe). Só a Rainha é Nave-mãe; o Cupim é o único Destroyer (canon 2010).

## Qual raça escolher pra começar
- A descrição oficial dos Humanos diz que é "a raça mais equilibrada do universo, perfeita para quem está começando".
- O c-Mech é descrito como "difícil de dominar".
- TODO: recomendação oficial da equipe, se tiver uma diferente.
