# MISSOES — Campanha do Galactic War (lista expandida)

Feito em 07/12/2026, em cima da versão que está no ar (79 missões em capítulos, tick automático de 30 s, aba Guerra no fim).

Arquivos desta entrega:
- `MISSOES.md`: este documento (pesquisa, estrutura, lista completa).
- `missoes.js`: a lista em código, no mesmo estilo do `data.js`, pronta pra integrar.
- `missoes.zip`: os dois juntos.

Regras seguidas: pt-BR casual, sempre "planeta", nenhum emoji.

---

## 0. Resumo rápido

- **Total: 302 missões** (79 já existem no jogo e continuam iguais, 223 novas).
- **Corrente principal (story): 128 missões** nos capítulos 1 a 10. Quando ela acaba, a aba Missões vira **Guerra** (só ataque e defesa).
- **Trilhas paralelas, diárias, semanais e conquistas** ficam ao lado e **não travam** o fim da corrente.
- **263 missões funcionam no cliente atual** (single-player, localStorage). **39 precisam de backend** (chat, aliança, galáxia, ataque conjunto, vínculo com RUR/clássico). Elas vêm com `online: true` e ficam escondidas até o backend existir, igual ao comportamento de hoje.
- Sobre a pergunta das missões sociais: **hoje só existe "Entre no grupo do WhatsApp" (m061, por clique)**, mais fórum, RUR e clássico por clique. **Não existe** missão de criar/entrar em aliança, mandar mensagem no chat do universo, conversar com outros players nem ataque em dupla/grupo. Agora todas estão na lista (trilha Social), mas dependem de backend, menos o WhatsApp.

| Trilha | Missões | Precisam de backend | Funcionam sem backend |
|---|---|---|---|
| Campanha principal (capítulos) | 124 | 0 | 124 |
| Social | 25 | 21 | 4 |
| Combate | 35 | 0 | 35 |
| Defesa | 13 | 2 | 11 |
| Economia | 21 | 0 | 21 |
| Exploração | 20 | 0 | 20 |
| Jogo original (funil) | 10 | 5 | 5 |
| Diárias (repetíveis) | 14 | 2 | 12 |
| Semanais (repetíveis) | 10 | 3 | 7 |
| Conquistas | 30 | 6 | 24 |
| **Total** | **302** | **39** | **263** |

---

## 1. Pesquisa: como os jogos parecidos fazem missões

### OGame
- Não tem uma campanha de missões fixa. O que existe é o **evento de recompensas**: tarefas diárias (começar uma construção, lançar uma pesquisa, construir naves, expedições) que dão uma moeda (trítio). O trítio acumulado libera **níveis de recompensa**, e em cada nível o jogador escolhe 1 de 3 prêmios.
- O jogo só mostra tarefa que o jogador consegue fazer (quem não tem colônia não recebe tarefa de colônia).
- O **ACS (Alliance Combat System)** junta frotas de vários jogadores num ataque ou numa defesa. É o modelo de "ataque em grupo".
- Fontes: [OGame Rewards (wiki)](https://ogame.fandom.com/wiki/Rewards), [guia do sistema de recompensas (fórum FR)](https://board.fr.ogame.gameforge.com/index.php?thread%2F737510-le-guide-du-syst%C3%A8me-de-r%C3%A9compenses%2F=), [ACS (wiki)](https://ogame.fandom.com/wiki/Alliance_Combat_System).

### Travian
- **Sistema de tarefas** com níveis: cada prédio tem tarefas "nível 1, 3, 7, 12, 20". Tem tarefas da vila inicial, de vilas novas e tarefas gerais da conta.
- A recompensa cresce a cada tarefa nova do mesmo tipo e ainda ganha bônus pelo nível do herói.
- Tem **tarefas diárias** que somem se não forem coletadas até o reset.
- Aliança: precisa de Embaixada. O guia oficial recomenda **entrar numa aliança ativa em vez de criar a sua** no começo.
- Fontes: [Task System (suporte Travian)](https://support.travian.com/en/articles/17-task-system), [First steps](https://support.travian.com/en/articles/142-first-steps-in-the-game).

### Ikariam
- A ilha tem até 16 jogadores e uma **ágora** (mural de mensagens só da ilha). É um bom modelo pra "galáxia de 3 a 5 jogadores" com chat local.
- Aliança pela Embaixada, com pontos de diplomacia. Os conselheiros avisam o que mudou enquanto o jogador estava fora.
- Fontes: [Ikariam (Wikipedia)](https://en.wikipedia.org/wiki/Ikariam), [Alliance (wiki)](https://ikariam.fandom.com/wiki/Alliance).

### Galaxy Life
- Cerca de **80 missões** dadas por NPCs, em **árvore** (uma destrava a próxima), com diálogo e dica de onde clicar. Cada missão ensina uma mecânica (construir, treinar, atacar).
- Fonte: [Quests (Galaxy Life wiki)](https://galaxylife.wiki.gg/wiki/Quests).

### Star Trek Fleet Command
- **História principal com 315 missões**, do primeiro estaleiro até o fim do jogo. As primeiras ensinam estação e naves.
- **Daily Goals**: objetivos curtos que dão **pontos**, e os pontos abrem **baús de marco** (30, 60, 100, 150 pontos). Tem objetivo social de aliança ("ajude aliados 10 vezes").
- Fontes: [Missions & Daily Goals (ajuda oficial)](https://scopely.helpshift.com/hc/en/19-star-trek-fleet-command/faq/3735-missions-daily-goals-guide/?l=en&p=web&s=web-portal), [Main Storyline: 315 missões](https://star-trek-fleet-command.1337wiki.com/main-storyline-missions/), [Daily Goals](https://www.gamesguideinfo.com/star-trek-fleet-command/guide/daily-goals).

### Rise of Kingdoms / Evony (4X de celular)
- A **missão principal mostra só 1 missão ativa por vez**, mas o progresso das próximas já é contado. É o mesmo espírito do card "Próximo passo".
- **Daily Objectives** com pontos de atividade e baús em 20/40/60/80/100 pontos.
- **Entrar numa aliança dá recompensa** (gemas). O chat fica na tela inicial.
- **Rally** = ataque conjunto: vários membros mandam tropa sob um líder, e **todos os participantes ganham recompensa**.
- Evony: "Routine Quest" guia o começo; convite de amigo por código dá presente pros dois.
- Fontes: [Main Quest Line (RoK wiki)](https://riseofkingdoms.fandom.com/wiki/Quests/Main_Quest_Line), [Daily Objectives (RoK wiki)](https://riseofkingdoms.fandom.com/wiki/Quests/Daily_Objectives), [RoK retenção e aliança](https://www.blog.udonis.co/mobile-marketing/mobile-games/rise-of-kingdoms-monetization), [Rallies](https://mobilegamesguide.com/rise-of-kingdoms-alliance-guide/).

### As 5 ideias que mais valem copiar
1. **Uma missão ativa por vez + progresso escondido das próximas** (RoK). O card "Próximo passo" mostra uma ação só, mas as missões seguintes já contam se o jogador adiantou.
2. **Missões em níveis do mesmo objetivo** (Travian: 5, 15, 40, 100...). Rende muitas missões sem inventar mecânica nova, e a recompensa cresce a cada nível.
3. **Diárias com pontos e baú de marco** (STFC, RoK). 3 diárias por dia, cada uma dá pontos, e fechar as 3 dá um bônus. Dá motivo pra voltar todo dia.
4. **Recompensar o social cedo** (RoK dá gemas pra entrar em aliança; STFC tem "ajude aliados"). Aqui: WhatsApp, chat do universo, aliança e ataque em dupla viram missão com recompensa boa.
5. **Ataque conjunto com prêmio pra todos** (rally do RoK, ACS do OGame). Todo participante ganha, e o líder ganha um extra/emblema.

---

## 2. Estrutura proposta

### 2.1 Duas camadas: corrente principal e trilhas paralelas
- **Corrente principal** (`story: true`): os capítulos 1 a 10, em ordem. É o passo a passo de pesquisa, construção e batalhas. **Quando todas forem coletadas, a aba Missões vira Guerra.**
- **Trilhas paralelas**: Social, Combate, Defesa, Economia, Exploração e Jogo original. Aparecem como abas secundárias dentro da aba Missões. Não travam o fim.
- **Diárias e semanais**: repetíveis. Também não travam o fim.
- **Conquistas**: emblemas permanentes no perfil do Comandante.

**Por que separar:** se as 300 missões fossem todas obrigatórias, o jogador nunca chegaria na fase "só ataque e defesa". Assim a corrente continua sendo o caminho guiado (agora com 128 missões), e quem quer mais tem as trilhas.

**Sugestão pra aba Guerra:** quando a corrente acabar, as trilhas paralelas, diárias e conquistas que sobraram podem aparecer como um bloco recolhido "Extras" no fim da aba Guerra, ou ir pro perfil do Comandante. Nada de "próximo passo" obrigatório. Decisão sua.

### 2.2 Capítulos

| Cap. | Nome | Missões da corrente | Missões paralelas que destravam nesse cap. |
|---|---|---|---|
| 1 | Primeiros passos | 18 | 5 |
| 2 | Economia | 15 | 12 |
| 3 | Estaleiro e frota | 14 | 10 |
| 4 | Cinturão e Nebulosa | 16 | 32 |
| 5 | Deslocamento | 10 | 10 |
| 6 | Inteligência e Sabotagem | 22 | 0 |
| 7 | Comunidade e funil | 4 | 10 |
| 8 | Aliança e galáxia (online) | 0 | 19 |
| 9 | Fronteira e Vazio | 17 | 16 |
| 10 | Lenda | 12 | 6 |

O capítulo 8 (Aliança e galáxia) é todo online, então fica escondido até o backend existir.

### 2.3 Como cada missão é verificada

| Tipo | Como funciona | Precisa de quê |
|---|---|---|
| Solo (já funciona) | Lê o save local (tech, roids, stats que já existem) | Nada |
| Solo, contador/flag nova | Lê contadores novos em `S.stats` / `S.flags` | Os contadores já vêm embrulhados no `missoes.js` (seção 5) |
| Clique no link | Vale quando o jogador clica no link externo (WhatsApp, fórum, RUR, clássico) | Nada (já existe `clicked_<link>`) |
| Honra | Botão "Já fiz" ao lado do link, pro jogador confirmar | Botão novo no ui.js |
| Backend | Lê o estado online `O` (conta, aliança, chat, ataque conjunto) | Servidor (Fase 2/3 do briefing) |

### 2.4 Recompensas
- Crescem com o capítulo: cap. 1 ~1.000–3.000 por missão; cap. 2–3 ~5.000–25.000; cap. 4–6 ~10.000–60.000; cap. 9–10 ~40.000–150.000.
- Missões de item da árvore pagam ~30% do custo do item, com teto por capítulo, pra não inflar o fim da árvore (a Sabotagem tem itens de 600.000).
- As 79 missões atuais mantêm a recompensa de hoje.
- Novo tipo: **emblema** (`reward.badge`), cosmético, aparece no perfil e (com backend) no chat.
- Diárias pagam pouco (2.000–8.000). Semanais pagam médio (30.000–50.000).
- Atenção: o `rewardHtml` do `ui.js` hoje só desenha recursos e roids. **Naves, XP e emblema não aparecem na lista de missões**, apesar de serem entregues. Corrigir junto.

### 2.5 Diárias e semanais
- **Diárias:** 3 sorteadas por dia (sorteio fixo pela data), sempre incluindo "Presença". Renovam à meia-noite local.
- **Semanais:** todas as visíveis, renovam na segunda-feira.
- Progresso = contador atual − valor no começo do período (`S.periods`).
- Sugestão de baú de marco (ideia do STFC/RoK): completar as 3 diárias dá +1 baú (ex.: 10.000 M + 10.000 C). Não está no código ainda.

---

## 3. Passo a passo de pesquisa e construção

As duas filas (obra e pesquisa) andam juntas. A regra é simples: **nunca deixe uma fila parada**. Prioridade sugerida: Mineração e Naves primeiro (dão produção e frota), depois Deslocamento, e Inteligência/Sabotagem por último (hoje quase não têm efeito solo; ver seção 4.3 do briefing do redesign).

As Indústrias de Naves (Caças) já vêm prontas no começo.

| Passo | Fila de obras (construção) | Fila do laboratório (pesquisa) | Onde entra na corrente |
|---|---|---|---|
| 1 | Fundição de Metalium [Mineração] | Propulsores de alta velocidade [Deslocamento] | Cap. 1. Ensina que obra e pesquisa andam juntas. |
| 2 | Viagem de alta velocidade [Deslocamento] | Desenvolvimento de Carbonum [Mineração] | Cap. 1–2. Viagem −1 tick e caminho do Carbonum. |
| 3 | Extração de Carbonum [Mineração] | Sistema de Múltiplos Propulsores [Naves] | Cap. 2–3. |
| 4 | Fabricação de Corvetas [Naves] | Estudo da Tecnologia Nuclear Taakh [Mineração] | Cap. 2–3. Corvetas e caminho do Plutonium. |
| 5 | Reator de geração rápida [Mineração] | Ampliação de Fuselagem [Naves] | Cap. 2–3. Plutonium liberado. |
| 6 | Fabricação de Fragatas [Naves] | Queima de anti-plutônium [Deslocamento] | Cap. 3 e 5. |
| 7 | Propulsores de Anti-matéria [Deslocamento] | Sistema múltiplo de armas [Naves] | Cap. 3 e 5. Viagem −2 ticks. |
| 8 | Fabricação de Destroyers [Naves] | Ruptura nuclear de baixo custo [Mineração] | Cap. 2–3. Destroyers. |
| 9 | Mini aceleradores de transmutação [Mineração] | Escola de Espionagem [Inteligência] | Cap. 2 e 6. +25.000 Metalium/tick. |
| 10 | Central de Inteligência [Inteligência] | Extrativismo de alto rendimento [Mineração] | Cap. 2 e 6. |
| 11 | Extração avançada [Mineração] | Treinamento padrão [Inteligência] | Cap. 2 e 6. |
| 12 | Formação do Serviço Secreto [Inteligência] | Táticas de Sabotagem [Sabotagem] | Cap. 6. |
| 13 | Sistemas de Mineração [Sabotagem] | Hiper computadores [Deslocamento] | Cap. 5–6. |
| 14 | Saltos espaciais [Deslocamento] | Treinamento de especialistas [Inteligência] | Cap. 5–6. |
| 15 | Agentes Militares [Inteligência] | Estudo de produção [Sabotagem] | Cap. 6. |
| 16 | Equipe de Produção [Sabotagem] | Armas de alto impacto [Naves] | Cap. 6 e 9. |
| 17 | Fabricação de Cruzadores [Naves] | Táticas de pistas falsas [Sabotagem] | Cap. 6 e 9. Cruzadores. |
| 18 | Infiltração na Inteligência [Sabotagem] | Cidades espaciais [Naves] | Cap. 6 e 9. |
| 19 | Fabricação de Naves Mãe [Naves] | Reatores auto-sustentáveis [Mineração] | Cap. 9–10. Naves-mãe. |
| 20 | Reator residual de Plutônium [Mineração] | Estudo de buracos de minhoca [Deslocamento] | Cap. 5 e 10. |
| 21 | Travessia de buracos [Deslocamento] | Investimento em Captação [Inteligência] | Cap. 5–6. |
| 22 | Equipe de Transmissão [Inteligência] | Novas táticas de mineração [Sabotagem] | Cap. 6. |
| 23 | Equipe de Mineração [Sabotagem] | Táticas de Infiltração [Inteligência] | Cap. 6. |
| 24 | Agentes Duplos [Inteligência] | Novas táticas de Produção [Sabotagem] | Cap. 6. Inteligência completa. |
| 25 | Equipe Avançada de Produção [Sabotagem] | livre | Cap. 6. Daqui pra frente só sobra a Sabotagem, que alterna pesquisa e obra na mesma linha: uma fila fica livre. |
| 26 | livre | Roubo tecnológico [Sabotagem] | Cap. 6. |
| 27 | Equipe Assimiladora [Sabotagem] | livre | Cap. 6. |
| 28 | livre | Guerra Psicológica [Sabotagem] | Cap. 10. |
| 29 | Rede de Boatos [Sabotagem] | livre | Cap. 10. |
| 30 | livre | Agitação Social [Sabotagem] | Cap. 10. |
| 31 | Célula de Intrigas [Sabotagem] | livre | Cap. 10. |
| 32 | livre | Rede de Suborno [Sabotagem] | Cap. 10. |
| 33 | Equipe de Suborno [Sabotagem] | livre | Cap. 10. |
| 34 | livre | Bloqueio Orbital [Sabotagem] | Cap. 10. |
| 35 | Equipe de Bloqueio [Sabotagem] | livre | Cap. 10. Fim da árvore. |

Obs.: os tempos são os ticks já reescalados (/4) do jogo atual, 30 s por tick.

---

## 4. Lista completa (302 missões)

Legenda:
- **(já existe)** = missão que já está no jogo ao vivo, com o mesmo id, condição e recompensa.
- **Cap.** = capítulo em que a missão aparece/destrava.
- M/C/P = Metalium/Carbonum/Plutonium.

### 4.1 Corrente principal (capítulos 1 a 10)

#### Capítulo 1: Primeiros passos

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m001 (já existe) | 1 | Seu planeta | Abra a aba Roids e conheça seu planeta. | `() => G._f("visitTab_planeta")` | Solo (já funciona) | 1.000 M |
| p101 | 1 | Feche o tutorial | Termine (ou pule) o tutorial de boas-vindas. | `(S) => !!S.tutorialDone` | Solo (já funciona) | 1.000 M |
| p102 | 1 | Conheça o Estaleiro | Abra a aba Estaleiro. É lá que suas naves são construídas. | `() => G._f("visitTab_estaleiro")` | Solo (já funciona) | 1.000 M |
| m002 (já existe) | 1 | Mais minério | Produza roids até ter 5 de Metalium. | `(S) => S.roids.metalium >= 5` | Solo (já funciona) | 1.500 M, 1.000 C |
| m003 (já existe) | 1 | Primeira obra | Inicie a Fundição de Metalium na aba Pesquisa. | `() => G.techStarted("centroMineracao")` | Solo (já funciona) | 2.000 C |
| m004 (já existe) | 1 | Primeiro estudo | Inicie a pesquisa Propulsores de alta velocidade. Pesquisa e obra rodam ao mesmo tempo. | `() => G.techStarted("mecanicaQuantica")` | Solo (já funciona) | 1.500 M, 1.500 C |
| p103 | 1 | Duas filas ao mesmo tempo | Deixe uma pesquisa e uma obra rodando juntas. As duas filas andam em paralelo. | `() => G._f("bothQueues") || (G.techDone("mecanicaQuantica") && G.techDone("centroMineracao"))` | Solo (flag nova, já no missoes.js) | 1.500 M, 1.500 C |
| m005 (já existe) | 1 | Estaleiro ligado | Coloque 3 Caças na fila do Estaleiro. | `() => G._totalShips("caca") >= 9` | Solo (já funciona) | 2 Caças |
| m006 (já existe) | 1 | Batalha: Patrulha de Rotina | Vença a primeira missão do Cinturão. | `(S) => S.camp >= 1` | Solo (já funciona) | 3.000 M, 2.000 C |
| m007 (já existe) | 1 | Leia o relatório | Abra um relatório de batalha. | `() => G._f("readReport")` | Solo (já funciona) | 50 XP |
| m008 (já existe) | 1 | A obra ficou pronta | Conclua a Fundição de Metalium (+3.000 Metalium/tick). | `() => G.techDone("centroMineracao")` | Solo (já funciona) | 2.000 C |
| p104 | 1 | Mais roids | Chegue a 13 roids no total (compre roids na aba Roids ou ganhe em batalha). | `() => G.totalRoids() >= 13` | Solo (já funciona) | 1.500 C |
| m009 (já existe) | 1 | Linha de Carbonum | Inicie o Desenvolvimento de Carbonum. | `() => G.techStarted("extracaoCristal")` | Solo (já funciona) | 2.500 M |
| p105 | 1 | Propulsores prontos | Conclua a pesquisa Propulsores de alta velocidade. | `() => G.techDone("mecanicaQuantica")` | Solo (já funciona) | 2.000 M |
| m010 (já existe) | 1 | Batalha: Comboio Roubado | Recupere o cargueiro de Carbonum. | `(S) => S.camp >= 2` | Solo (já funciona) | 6.000 C |
| m011 (já existe) | 1 | Defenda o planeta | Segure um ataque ao seu planeta. Deixe naves em casa. | `(S) => S.stats.raidsHeld >= 1` | Solo (depende do ataque roteirizado) | 3.000 M, 3 Caças |
| m012 (já existe) | 1 | 15 roids | Tenha 15 roids no total. | `() => G.totalRoids() >= 15` | Solo (já funciona) | 5.000 M, 3.000 C |
| p106 | 1 | Alferes | Chegue ao nível 2 (patente Alferes). | `(S) => S.level >= 2` | Solo (já funciona) | 2.000 M, 50 XP |

Recompensa de fim de capítulo: 10.000 M, 6.000 C, 2.000 P.

#### Capítulo 2: Economia

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m013 (já existe) | 2 | Extração de Carbonum | Conclua a Extração de Carbonum. | `() => G.techDone("minaCristal")` | Solo (já funciona) | 6.000 M |
| p201 | 2 | Desenvolvimento de Carbonum | Conclua a pesquisa Desenvolvimento de Carbonum. | `() => G.techDone("extracaoCristal")` | Solo (já funciona) | 2.500 M, 2.500 C |
| m014 (já existe) | 2 | Tecnologia Taakh | Inicie o Estudo da Tecnologia Nuclear Taakh. | `() => G.techStarted("fusaoEonio")` | Solo (já funciona) | 8.000 M, 8.000 C |
| p202 | 2 | Tecnologia Nuclear Taakh | Conclua o Estudo da Tecnologia Nuclear Taakh (abre o caminho do Plutonium). | `() => G.techDone("fusaoEonio")` | Solo (já funciona) | 8.000 M, 8.000 C |
| m015 (já existe) | 2 | Reator de geração rápida | Conclua o Reator de geração rápida (libera Plutônium). | `() => G.techDone("labEonio")` | Solo (já funciona) | 10.000 M, 10.000 C |
| m016 (já existe) | 2 | Cofre cheio | Tenha 30.000 Metalium ao mesmo tempo. | `(S) => S.res.metalium >= 30000` | Solo (já funciona) | 2 roids |
| m017 (já existe) | 2 | Produção de 10 mil | Chegue a 10.000 de produção total por tick. | `() => G._prodTotal() >= 10000` | Solo (já funciona) | 8.000 P |
| m018 (já existe) | 2 | 20 roids | Tenha 20 roids no total. | `() => G.totalRoids() >= 20` | Solo (já funciona) | 12.000 M |
| p203 | 2 | Roids equilibrados | Tenha pelo menos 5 roids de cada recurso (Metalium, Carbonum e Plutonium). | `(S) => G.RES.every((r) => S.roids[r] >= 5)` | Solo (já funciona) | 6.000 M, 6.000 C, 2.000 P |
| m019 (já existe) | 2 | Ruptura nuclear | Conclua a Ruptura nuclear de baixo custo. | `() => G.techDone("recursosProfundidade")` | Solo (já funciona) | 15.000 C |
| m020 (já existe) | 2 | Mini aceleradores | Conclua os Mini aceleradores de transmutação (+25.000 Metalium/tick). | `() => G.techDone("minaProfundaMetal")` | Solo (já funciona) | 20.000 C, 10.000 P |
| m021 (já existe) | 2 | 25 roids | Tenha 25 roids no total. | `() => G.totalRoids() >= 25` | Solo (já funciona) | 3 roids |
| m022 (já existe) | 2 | Produção de 40 mil | Chegue a 40.000 de produção total por tick. | `() => G._prodTotal() >= 40000` | Solo (já funciona) | 30.000 M, 20.000 C |
| p204 | 2 | Pesquise: Extrativismo de alto rendimento | Pesquise "Extrativismo de alto rendimento" (linha Mineração). | `() => G.techDone("armasPlasma")` | Solo (já funciona) | 30.000 M, 30.000 C |
| p205 | 2 | Construa: Extração avançada | Construa a Extração avançada (+25.000 Carbonum/tick). | `() => G.techDone("minaProfundaCristal")` | Solo (já funciona) | 30.000 M, 30.000 C |

Recompensa de fim de capítulo: 40.000 M, 30.000 C, 10.000 P.

#### Capítulo 3: Estaleiro e frota

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| p301 | 3 | As Indústrias de Naves | Confira: as Indústrias de Naves já vêm prontas e liberam os Caças. | `() => G.techDone("fundicaoCacas")` | Solo (já funciona) | 3 Caças |
| p302 | 3 | Esquadrão de Caças | Tenha 20 Caças (casa + frotas + fila). | `() => G._totalShips("caca") >= 20` | Solo (já funciona) | 5.000 M, 3.000 C |
| m023 (já existe) | 3 | Múltiplos Propulsores | Pesquise o Sistema de Múltiplos Propulsores. | `() => G.techDone("pesqMultiplosPropulsores")` | Solo (já funciona) | 5.000 M, 5.000 C |
| m024 (já existe) | 3 | Fábrica de Corvetas | Construa a Fabricação de Corvetas. | `() => G.techDone("producaoCorvetas")` | Solo (já funciona) | 2 Corvetas |
| m025 (já existe) | 3 | Esquadrão | Tenha 10 Corvetas (casa + frotas + fila). | `() => G._totalShips("corveta") >= 10` | Solo (já funciona) | 10.000 M |
| m026 (já existe) | 3 | Ampliação de Fuselagem | Pesquise a Ampliação de Fuselagem. | `() => G.techDone("pesqFuselagem")` | Solo (já funciona) | 10.000 C |
| m027 (já existe) | 3 | Fábrica de Fragatas | Construa a Fabricação de Fragatas. | `() => G.techDone("montagemFragatas")` | Solo (já funciona) | 2 Fragatas |
| p303 | 3 | Ala de Fragatas | Tenha 5 Fragatas. | `() => G._totalShips("fragata") >= 5` | Solo (já funciona) | 15.000 M, 10.000 C |
| m028 (já existe) | 3 | Frota de 500 | Chegue a 500 de poder de frota total. | `() => G._fleetPower() >= 500` | Solo (já funciona) | 15.000 M, 10.000 C |
| m029 (já existe) | 3 | Sistema múltiplo de armas | Pesquise o Sistema múltiplo de armas. | `() => G.techDone("pesqMultiploArmas")` | Solo (já funciona) | 20.000 C |
| m030 (já existe) | 3 | Fábrica de Destroyers | Construa a Fabricação de Destroyers. | `() => G.techDone("fabricaDestroyers")` | Solo (já funciona) | 1 Destroyer |
| m031 (já existe) | 3 | Linha pesada | Tenha 5 Destroyers. | `() => G._totalShips("destroyer") >= 5` | Solo (já funciona) | 25.000 M, 10.000 P |
| m032 (já existe) | 3 | Fila organizada | Tenha 3 tipos de nave na fila do estaleiro ao mesmo tempo. | `() => G._queueTypes() >= 3` | Solo (já funciona) | 10.000 M, 10.000 C |
| p304 | 3 | Frota de 1.500 | Chegue a 1.500 de poder de frota total. | `() => G._fleetPower() >= 1500` | Solo (já funciona) | 20.000 M, 15.000 C, 5.000 P |

Recompensa de fim de capítulo: 30.000 M, 3 fragata.

#### Capítulo 4: Cinturão e Nebulosa

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| p401 | 4 | Primeira vitória | Vença qualquer batalha (campanha ou Alvo). | `(S) => (S.stats.wins || 0) >= 1` | Solo (já funciona) | 4.000 M, 3.000 C |
| m033 (já existe) | 4 | Batalha: O Esconderijo | Ataque a base pirata no asteroide. | `(S) => S.camp >= 3` | Solo (já funciona) | — |
| m034 (já existe) | 4 | Batalha: Contra-ataque | Intercepte a frota pirata. | `(S) => S.camp >= 4` | Solo (já funciona) | — |
| m035 (já existe) | 4 | Chefe: Capitão Barba-de-Ferro | Derrube o líder pirata. | `(S) => S.camp >= 5` | Solo (já funciona) | — |
| p402 | 4 | Primeiro Alvo | Vença 1 Alvo (contrato). | `(S) => ((S.stats && S.stats.contractWins) || 0) >= 1` | Solo (já funciona) | 5.000 M, 5.000 C |
| m036 (já existe) | 4 | Caçador de contratos | Vença 3 contratos (Alvos). | `(S) => (S.stats.contractWins || 0) >= 3` | Solo (já funciona) | 10.000 M, 10.000 C |
| m037 (já existe) | 4 | Sem baixas | Vença uma batalha sem perder nenhuma nave. | `() => G._f("flawlessWin")` | Solo (já funciona) | 15.000 P |
| p403 | 4 | Sem baixas x3 | Vença 3 batalhas sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.flawlessWins) || 0) >= 3` | Solo (já funciona) | 20.000 P |
| m038 (já existe) | 4 | Batalha: Batedores | Expulse os batedores do enxame. | `(S) => S.camp >= 6` | Solo (já funciona) | — |
| m039 (já existe) | 4 | Batalha: Ninho Menor | Destrua o ninho Insecta. | `(S) => S.camp >= 7` | Solo (já funciona) | — |
| m040 (já existe) | 4 | Muralha | Segure 5 ataques ao planeta no total. | `(S) => S.stats.raidsHeld >= 5` | Solo (já funciona) | 5 Corvetas |
| p404 | 4 | Frotas em movimento | Envie 5 frotas (campanha ou Alvos). | `(S) => ((S.stats && S.stats.fleetsSent) || 0) >= 5` | Solo (já funciona) | 10.000 M, 8.000 C |
| m041 (já existe) | 4 | Batalha: Chuva de Vespas | Segure a onda de Vespas. | `(S) => S.camp >= 8` | Solo (já funciona) | — |
| m042 (já existe) | 4 | Batalha: Colmeia Mineral | Tome o campo de roids do enxame. | `(S) => S.camp >= 9` | Solo (já funciona) | — |
| m043 (já existe) | 4 | 200 abates | Abata 200 naves inimigas no total. | `(S) => S.stats.killed >= 200` | Solo (já funciona) | 30.000 M |
| m044 (já existe) | 4 | Chefe: A Rainha | Elimine a Rainha do enxame. | `(S) => S.camp >= 10` | Solo (já funciona) | — |

Recompensa de fim de capítulo: 50.000 M, 30.000 C, 20.000 P.

#### Capítulo 5: Deslocamento

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m045 (já existe) | 5 | Viagem de alta velocidade | Construa a Viagem de alta velocidade (−1 tick de viagem). | `() => G.techDone("geradorSubvacuo")` | Solo (já funciona) | 10.000 C |
| m046 (já existe) | 5 | Queima de anti-plutônium | Pesquise a Queima de anti-plutônium. | `() => G.techDone("geracaoPortais")` | Solo (já funciona) | 15.000 M |
| m047 (já existe) | 5 | Propulsores de Anti-matéria | Construa os Propulsores de Anti-matéria (−2 ticks de viagem). | `() => G.techDone("reguladorPortais")` | Solo (já funciona) | 20.000 C |
| m048 (já existe) | 5 | Duas frentes | Tenha 2 frotas fora ao mesmo tempo. | `(S) => S.fleets.length >= 2` | Solo (já funciona) | 20.000 M |
| p503 | 5 | Três frentes | Tenha 3 frotas fora ao mesmo tempo. | `(S) => S.fleets.length >= 3` | Solo (já funciona) | 30.000 M, 20.000 C |
| m049 (já existe) | 5 | Hiper computadores | Pesquise os Hiper computadores. | `() => G.techDone("dobrasEspaciais")` | Solo (já funciona) | 25.000 P |
| m050 (já existe) | 5 | Saltos espaciais | Construa os Saltos espaciais. | `() => G.techDone("estabilizadorVortex")` | Solo (já funciona) | 40.000 M, 40.000 C |
| p501 | 5 | Pesquise: Estudo de buracos de minhoca | Pesquise "Estudo de buracos de minhoca" (linha Deslocamento). | `() => G.techDone("hiperespaco")` | Solo (já funciona) | 45.000 M, 45.000 C, 18.000 P |
| p502 | 5 | Construa: Travessia de buracos | Construa "Travessia de buracos" (linha Deslocamento). | `() => G.techDone("reatorHiperespaco")` | Solo (já funciona) | 50.000 M, 50.000 C, 20.000 P |
| p504 | 5 | Capitão | Chegue ao nível 4 (patente Capitão). | `(S) => S.level >= 4` | Solo (já funciona) | 20.000 M, 15.000 C, 5.000 P |

Recompensa de fim de capítulo: 30.000 P, 3 roids.

#### Capítulo 6: Inteligência e Sabotagem

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m051 (já existe) | 6 | Escola de Espionagem | Pesquise a Escola de Espionagem. | `() => G.techDone("pesqEscolaEspionagem")` | Solo (já funciona) | 5.000 M, 5.000 C |
| m052 (já existe) | 6 | Central de Inteligência | Construa a Central de Inteligência. | `() => G.techDone("centralInteligencia")` | Solo (já funciona) | 10.000 C |
| m053 (já existe) | 6 | Treinamento padrão | Pesquise o Treinamento padrão de agentes. | `() => G.techDone("pesqTreinamentoPadrao")` | Solo (já funciona) | 10.000 P |
| m054 (já existe) | 6 | Serviço Secreto | Construa a Formação do Serviço Secreto. | `() => G.techDone("servicoSecreto")` | Solo (já funciona) | 20.000 M |
| p601 | 6 | Pesquise: Treinamento de especialistas | Pesquise "Treinamento de especialistas" (linha Inteligência). | `() => G.techDone("pesqEspecialistas")` | Solo (já funciona) | 10.500 M, 10.500 C |
| m055 (já existe) | 6 | Táticas de Sabotagem | Pesquise as Táticas de Sabotagem. | `() => G.techDone("pesqTaticasSabotagem")` | Solo (já funciona) | 5.000 M, 5.000 C |
| m056 (já existe) | 6 | Sistemas de Mineração | Construa os Sistemas de Mineração (sabotagem). | `() => G.techDone("sabSistemasMineracao")` | Solo (já funciona) | 10.000 C |
| m057 (já existe) | 6 | Estudo de produção | Pesquise o Estudo de produção (sabotagem). | `() => G.techDone("pesqEstudoProducao")` | Solo (já funciona) | 20.000 P |
| m058 (já existe) | 6 | Equipe de Produção | Construa a Equipe de Produção (sabotagem). | `() => G.techDone("sabEquipeProducao")` | Solo (já funciona) | 25.000 M |
| m059 (já existe) | 6 | Agentes Militares | Construa os Agentes Militares (inteligência). | `() => G.techDone("agentesMilitares")` | Solo (já funciona) | 30.000 C |
| m060 (já existe) | 6 | Infiltração na Inteligência | Construa a Infiltração na Inteligência (sabotagem). | `() => G.techDone("sabInfiltracao")` | Solo (já funciona) | 30.000 M, 30.000 C |
| p602 | 6 | Pesquise: Táticas de pistas falsas | Pesquise "Táticas de pistas falsas" (linha Sabotagem). | `() => G.techDone("pesqPistasFalsas")` | Solo (já funciona) | 6.000 M, 6.000 C |
| p603 | 6 | Pesquise: Novas táticas de mineração | Pesquise "Novas táticas de mineração" (linha Sabotagem). | `() => G.techDone("pesqNovasMineracao")` | Solo (já funciona) | 12.000 M, 12.000 C |
| p604 | 6 | Construa: Equipe de Mineração | Construa "Equipe de Mineração" (linha Sabotagem). | `() => G.techDone("sabEquipeMineracao")` | Solo (já funciona) | 18.000 M, 18.000 C |
| p605 | 6 | Pesquise: Investimento em Captação | Pesquise "Investimento em Captação" (linha Inteligência). | `() => G.techDone("pesqCaptacao")` | Solo (já funciona) | 22.500 M, 22.500 C |
| p606 | 6 | Construa: Equipe de Transmissão | Construa "Equipe de Transmissão" (linha Inteligência). | `() => G.techDone("transmissao")` | Solo (já funciona) | 30.000 M, 30.000 C |
| p607 | 6 | Pesquise: Novas táticas de Produção | Pesquise "Novas táticas de Produção" (linha Sabotagem). | `() => G.techDone("pesqNovasProducao")` | Solo (já funciona) | 30.000 M, 30.000 C |
| p608 | 6 | Construa: Equipe Avançada de Produção | Construa "Equipe Avançada de Produção" (linha Sabotagem). | `() => G.techDone("sabProducaoAvancada")` | Solo (já funciona) | 37.500 M, 37.500 C |
| p609 | 6 | Pesquise: Táticas de Infiltração | Pesquise "Táticas de Infiltração" (linha Inteligência). | `() => G.techDone("pesqInfiltracao")` | Solo (já funciona) | 40.000 M, 40.000 C, 16.000 P |
| p610 | 6 | Construa: Agentes Duplos | Construa "Agentes Duplos" (linha Inteligência). | `() => G.techDone("agentesDuplos")` | Solo (já funciona) | 40.000 M, 40.000 C, 16.000 P |
| p611 | 6 | Pesquise: Roubo tecnológico | Pesquise "Roubo tecnológico" (linha Sabotagem). | `() => G.techDone("pesqRouboTec")` | Solo (já funciona) | 40.000 M, 40.000 C, 16.000 P |
| p612 | 6 | Construa: Equipe Assimiladora | Construa "Equipe Assimiladora" (linha Sabotagem). | `() => G.techDone("sabAssimiladora")` | Solo (já funciona) | 40.000 M, 40.000 C, 16.000 P |

Recompensa de fim de capítulo: 50.000 M, 50.000 C.

#### Capítulo 7: Comunidade e funil

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m061 (já existe) | 7 | Entre no grupo do WhatsApp | Entre no grupo do WhatsApp — é lá que a galera marca as partidas. | `() => G._f("clicked_whatsapp")` | Clique no link (já funciona) | 20.000 M, 20.000 C, 10.000 P |
| m062 (já existe) | 7 | Passe no fórum | Dê uma passada no fórum da comunidade. | `() => G._f("clicked_forum")` | Clique no link (já funciona) | 10.000 M |
| m063 (já existe) | 7 | Experimente o RUR | Jogue uma partida do RUR, o round rápido do multiplayer. | `() => G._f("clicked_rur")` | Clique no link (já funciona) | 5 Fragatas |
| m067 (já existe) | 7 | Conta no round clássico | Crie sua conta no round clássico do Galactic War. | `() => G._f("clicked_round")` | Clique no link (já funciona) | 3 Destroyers |

Recompensa de fim de capítulo: 50.000 M, 5 roids.

#### Capítulo 9: Fronteira e Vazio

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m079 (já existe) | 9 | Armas de alto impacto | Pesquise as Armas de alto impacto. | `() => G.techDone("pesqAltoImpacto")` | Solo (já funciona) | 30.000 C |
| m080 (já existe) | 9 | Fábrica de Cruzadores | Construa a Fabricação de Cruzadores. | `() => G.techDone("industriaCruzadores")` | Solo (já funciona) | 1 Cruzador |
| p902 | 9 | Primeiro Cruzador | Tenha 1 Cruzador. | `() => G._totalShips("cruzador") >= 1` | Solo (já funciona) | 40.000 M, 30.000 C, 10.000 P |
| p901 | 9 | Pesquise: Cidades espaciais | Pesquise "Cidades espaciais" (linha Naves). | `() => G.techDone("pesqCidadesEspaciais")` | Solo (já funciona) | 45.000 M, 45.000 C, 18.000 P |
| m081a (já existe) | 9 | Batalha: Sinal Estranho | Rastreie a sonda Mech. | `(S) => S.camp >= 11` | Solo (já funciona) | — |
| m081b (já existe) | 9 | Batalha: Fábrica Abandonada | Desligue a fábrica Mech. | `(S) => S.camp >= 12` | Solo (já funciona) | — |
| m081c (já existe) | 9 | Batalha: Os Assimilados | Rompa a passagem guardada pelos Assimilados. | `(S) => S.camp >= 13` | Solo (já funciona) | — |
| m081d (já existe) | 9 | Batalha: Linha de Montagem | Destrua a linha de montagem Mech. | `(S) => S.camp >= 14` | Solo (já funciona) | — |
| m082 (já existe) | 9 | Chefe: O Núcleo | Desligue o Núcleo-Mãe renegado. | `(S) => S.camp >= 15` | Solo (já funciona) | — |
| m083 (já existe) | 9 | Cidades espaciais + Naves-Mãe | Construa a Fabricação de Naves Mãe. | `() => G.techDone("estaleirosOrbitais")` | Solo (já funciona) | 1 Nave-mãe |
| p904 | 9 | Nave-mãe na frota | Tenha 1 Nave-mãe. | `() => G._totalShips("navemae") >= 1` | Solo (já funciona) | 80.000 M, 50.000 C, 20.000 P |
| p905 | 9 | Frota de 10 mil | Chegue a 10.000 de poder de frota total. | `() => G._fleetPower() >= 10000` | Solo (já funciona) | 100.000 M, 60.000 C, 30.000 P |
| m084a (já existe) | 9 | Batalha: Silêncio no Rádio | Investigue as colônias caladas. | `(S) => S.camp >= 16` | Solo (já funciona) | — |
| m084b (já existe) | 9 | Batalha: Sombras | Enfrente as naves do Vazio. | `(S) => S.camp >= 17` | Solo (já funciona) | — |
| m084c (já existe) | 9 | Batalha: O Portal | Proteja os engenheiros no portal. | `(S) => S.camp >= 18` | Solo (já funciona) | — |
| m084d (já existe) | 9 | Batalha: Eclipse | Enfrente a frota principal do Vazio. | `(S) => S.camp >= 19` | Solo (já funciona) | — |
| m085 (já existe) | 9 | Chefe: Arauto do Vazio | Derrote o Arauto do Vazio. | `(S) => S.camp >= 20` | Solo (já funciona) | — |

Recompensa de fim de capítulo: 60.000 M, 1 cruzador.

#### Capítulo 10: Lenda

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| p1001 | 10 | Pesquise: Reatores auto-sustentáveis | Pesquise "Reatores auto-sustentáveis" (linha Mineração). | `() => G.techDone("materiaisReforcados")` | Solo (já funciona) | 45.000 M, 45.000 C, 18.000 P |
| m086 (já existe) | 10 | Mineração completa | Conclua o Reator residual de Plutônium (fim da linha de Mineração). | `() => G.techDone("labReforcado")` | Solo (já funciona) | 100.000 P |
| p1002 | 10 | Pesquise: Guerra Psicológica | Pesquise "Guerra Psicológica" (linha Sabotagem). | `() => G.techDone("pesqGuerraPsicologica")` | Solo (já funciona) | 54.000 M, 54.000 C, 21.500 P |
| p1003 | 10 | Construa: Rede de Boatos | Construa "Rede de Boatos" (linha Sabotagem). | `() => G.techDone("sabRedeBoatos")` | Solo (já funciona) | 90.000 M, 90.000 C, 36.000 P |
| p1004 | 10 | Pesquise: Agitação Social | Pesquise "Agitação Social" (linha Sabotagem). | `() => G.techDone("pesqAgitacao")` | Solo (já funciona) | 72.000 M, 72.000 C, 29.000 P |
| p1005 | 10 | Construa: Célula de Intrigas | Construa "Célula de Intrigas" (linha Sabotagem). | `() => G.techDone("sabIntrigas")` | Solo (já funciona) | 114.000 M, 114.000 C, 45.500 P |
| p1006 | 10 | Pesquise: Rede de Suborno | Pesquise "Rede de Suborno" (linha Sabotagem). | `() => G.techDone("pesqRedeSuborno")` | Solo (já funciona) | 96.000 M, 96.000 C, 38.500 P |
| p1007 | 10 | Construa: Equipe de Suborno | Construa "Equipe de Suborno" (linha Sabotagem). | `() => G.techDone("sabSuborno")` | Solo (já funciona) | 120.000 M, 120.000 C, 48.000 P |
| p1008 | 10 | Pesquise: Bloqueio Orbital | Pesquise "Bloqueio Orbital" (linha Sabotagem). | `() => G.techDone("pesqBloqueioOrbital")` | Solo (já funciona) | 120.000 M, 120.000 C, 48.000 P |
| p1009 | 10 | Construa: Equipe de Bloqueio | Construa "Equipe de Bloqueio" (linha Sabotagem). | `() => G.techDone("sabIsolamento")` | Solo (já funciona) | 120.000 M, 120.000 C, 48.000 P |
| p1010 | 10 | Mestre de todas as linhas | Conclua os 60 itens da árvore de tecnologia. | `() => G.TECH.every((t) => G.techDone(t.key))` | Solo (já funciona) | 250.000 M, 250.000 C, 100.000 P, emblema "Mestre da Árvore" |
| m087 (já existe) | 10 | Lenda Galáctica | Chegue ao nível 11. | `(S) => S.level >= 11` | Solo (já funciona) | — |

Recompensa de fim de capítulo: 100.000 M, 50.000 P, emblema "Lenda da Campanha".

### 4.2 Trilha Social (25)

Inclui o que você perguntou:
- **Criar aliança:** s304. **Entrar numa aliança:** s305.
- **Entrar no grupo do WhatsApp:** m061 (já existe, por clique) + s101 (confirmação por honra). A m061 e a m062 são da corrente (cap. 7), por isso também aparecem na seção 4.1.
- **Mandar mensagem no chat do universo:** s202. **Conversar com outros players:** s203 (responder) e s204 (3 jogadores diferentes).
- **Ataque em dupla:** s310 e s311. **Ataque em grupo (3+):** s312. **Líder de ataque:** s313.
- **Defender aliado:** s314 (e d501/d502 na trilha Defesa).
- **Galáxia de 3+ jogadores:** s302.

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m061 (já existe) | 7 | Entre no grupo do WhatsApp | Entre no grupo do WhatsApp — é lá que a galera marca as partidas. | `() => G._f("clicked_whatsapp")` | Clique no link (já funciona) | 20.000 M, 20.000 C, 10.000 P |
| s101 | 7 | Diga que entrou no grupo | Entrou no grupo do WhatsApp? Toque em "Já entrei" pra confirmar. É lá que a galera marca as partidas do RUR e do clássico. | `() => G._f("honra_whatsapp")` | Honra (botão "Já fiz") | 10.000 M, 10.000 C, 5.000 P |
| m062 (já existe) | 7 | Passe no fórum | Dê uma passada no fórum da comunidade. | `() => G._f("clicked_forum")` | Clique no link (já funciona) | 10.000 M |
| s102 | 7 | Siga o Instagram | Siga o Galactic War no Instagram pra ver novidades e eventos. | `() => G._f("clicked_instagram")` | Clique no link (já funciona) | 8.000 M, 5.000 C |
| s201 | 7 | Comandante online | Crie sua conta online da Campanha (ou entre com a conta do Galactic War). Seu save vai pro servidor. | `(S, O) => !!O && (O.account)` | Backend | 30.000 P, emblema "Pioneiro" |
| s202 | 7 | Diga oi ao universo | Mande 1 mensagem no chat do universo. Apresente-se pra galera. | `(S, O) => !!O && ((O.chatUniverseMsgs || 0) >= 1)` | Backend | 20.000 M |
| s203 | 7 | Puxe conversa | Responda a mensagem de outro jogador no chat do universo. | `(S, O) => !!O && ((O.chatReplies || 0) >= 1)` | Backend | 20.000 C |
| s204 | 7 | Papo firme | Converse com 3 jogadores diferentes no chat do universo (responda ou seja respondido). | `(S, O) => !!O && ((O.chatPartners || 0) >= 3)` | Backend | 25.000 M, 25.000 C, 10.000 P |
| s301 | 8 | Conheça sua galáxia | Abra o painel da galáxia. Toda conta nova entra numa galáxia de 3 a 5 jogadores. | `(S, O) => !!O && (O.galaxyPanelOpened)` | Backend | 10.000 M |
| s302 | 8 | Galáxia com gente | Esteja numa galáxia com 3 ou mais jogadores. | `(S, O) => !!O && ((O.galaxySize || 0) >= 3)` | Backend | 20.000 M, 20.000 C |
| s303 | 8 | Oi, vizinhos | Mande 1 mensagem no chat da galáxia. | `(S, O) => !!O && ((O.chatGalaxyMsgs || 0) >= 1)` | Backend | 15.000 C |
| s304 | 8 | Crie uma aliança | Crie sua própria aliança (escolha a TAG de 3 ou 4 letras). | `(S, O) => !!O && (O.allianceFounded)` | Backend | 30.000 M, 30.000 C, emblema "Fundador" |
| s305 | 8 | Entre numa aliança | Entre numa aliança existente (aceite um convite ou tenha seu pedido aceito). | `(S, O) => !!O && (O.allianceJoined)` | Backend | 30.000 M, 30.000 C |
| s306 | 8 | Voz da aliança | Mande 1 mensagem no chat da aliança. | `(S, O) => !!O && ((O.chatAllianceMsgs || 0) >= 1)` | Backend | 15.000 P |
| s307 | 8 | Recrutador | Convide 1 jogador pra sua aliança (o convite precisa ser aceito). | `(S, O) => !!O && ((O.recruitsAccepted || 0) >= 1)` | Backend | 2 roids |
| s308 | 8 | Aliança de 3 | Sua aliança tem 3 ou mais membros. | `(S, O) => !!O && ((O.allianceMembers || 0) >= 3)` | Backend | 3 roids |
| s309 | 8 | Chame um amigo | Compartilhe seu link de convite. Vale quando o amigo cria a conta e joga. | `(S, O) => !!O && ((O.friendsInvited || 0) >= 1)` | Backend | 30.000 M, 20.000 C, 3 Fragatas |
| s310 | 8 | Ataque em dupla | Participe de 1 ataque conjunto com outro jogador (2 jogadores no mesmo alvo, mesmo tick). | `(S, O) => !!O && ((O.jointAttacks2 || 0) >= 1)` | Backend | 3 Destroyers |
| s311 | 8 | Dupla vencedora | Vença 1 ataque em dupla. | `(S, O) => !!O && ((O.jointWins2 || 0) >= 1)` | Backend | 40.000 M, 30.000 C, 10.000 P |
| s312 | 8 | Ataque em grupo | Participe de 1 ataque conjunto com 3 ou mais jogadores. | `(S, O) => !!O && ((O.groupAttacks3 || 0) >= 1)` | Backend | 1 Cruzador |
| s313 | 8 | Líder de ataque | Organize (seja o líder de) 1 ataque conjunto que termine em vitória. | `(S, O) => !!O && ((O.ledJointWins || 0) >= 1)` | Backend | 50.000 P, emblema "Estrategista" |
| s314 | 8 | Defenda um aliado | Mande frota pra defender o planeta de alguém da sua galáxia ou aliança, e ela lute. | `(S, O) => !!O && ((O.allyDefenses || 0) >= 1)` | Backend | 40.000 M, 40.000 C |
| s315 | 8 | Galáxia forte | Os roids somados de todos os jogadores da sua galáxia chegam a 150. | `(S, O) => !!O && ((O.galaxyRoids || 0) >= 150)` | Backend | 3 roids |
| s316 | 8 | Irmandade | Sua aliança vence 5 ataques conjuntos. | `(S, O) => !!O && ((O.allianceJointWins || 0) >= 5)` | Backend | emblema "Irmandade" |
| s317 | 8 | Veterano social | Mande 25 mensagens somando os chats do universo, da galáxia e da aliança. | `(S, O) => !!O && (((O.chatUniverseMsgs || 0) + (O.chatGalaxyMsgs || 0) + (O.chatAllianceMsgs || 0)) >= 25)` | Backend | 50.000 M, 50.000 C, 20.000 P |

### 4.3 Trilha Combate (35)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| c11 | 4 | 5 vitórias | Vença 5 batalhas no total (campanha, Alvos e Zona Infinita). | `(S) => ((S.stats && S.stats.wins) || 0) >= 5` | Solo (já funciona) | 4.000 M, 3.000 C |
| c12 | 4 | 15 vitórias | Vença 15 batalhas no total (campanha, Alvos e Zona Infinita). | `(S) => ((S.stats && S.stats.wins) || 0) >= 15` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| c13 | 4 | 40 vitórias | Vença 40 batalhas no total (campanha, Alvos e Zona Infinita). | `(S) => ((S.stats && S.stats.wins) || 0) >= 40` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| c14 | 4 | 100 vitórias | Vença 100 batalhas no total (campanha, Alvos e Zona Infinita). | `(S) => ((S.stats && S.stats.wins) || 0) >= 100` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |
| c15 | 4 | 250 vitórias | Vença 250 batalhas no total (campanha, Alvos e Zona Infinita). | `(S) => ((S.stats && S.stats.wins) || 0) >= 250` | Solo (já funciona) | 150.000 M, 100.000 C, 40.000 P |
| c21 | 4 | 50 abates | Abata 50 naves inimigas no total. | `(S) => ((S.stats && S.stats.killed) || 0) >= 50` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| c22 | 4 | 500 abates | Abata 500 naves inimigas no total. | `(S) => ((S.stats && S.stats.killed) || 0) >= 500` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| c23 | 4 | 2.000 abates | Abata 2.000 naves inimigas no total. | `(S) => ((S.stats && S.stats.killed) || 0) >= 2000` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |
| c24 | 4 | 10.000 abates | Abata 10.000 naves inimigas no total. | `(S) => ((S.stats && S.stats.killed) || 0) >= 10000` | Solo (já funciona) | 150.000 M, 100.000 C, 40.000 P |
| c31 | 4 | Vitória limpa | Vença 1 batalha sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.flawlessWins) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 4.000 M, 3.000 C, 2.000 P |
| c32 | 4 | 5 vitórias sem baixas | Vença 5 batalhas sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.flawlessWins) || 0) >= 5` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 7.000 P |
| c33 | 4 | 15 vitórias sem baixas | Vença 15 batalhas sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.flawlessWins) || 0) >= 15` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 14.000 P |
| c34 | 4 | 40 vitórias sem baixas | Vença 40 batalhas sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.flawlessWins) || 0) >= 40` | Solo (contador novo, já no missoes.js) | 70.000 M, 50.000 C, 28.000 P |
| c41 | 4 | 5 Alvos vencidos | Vença 5 Alvos (contratos). | `(S) => ((S.stats && S.stats.contractWins) || 0) >= 5` | Solo (já funciona) | 4.000 M, 3.000 C |
| c42 | 4 | 15 Alvos vencidos | Vença 15 Alvos (contratos). | `(S) => ((S.stats && S.stats.contractWins) || 0) >= 15` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| c43 | 4 | 40 Alvos vencidos | Vença 40 Alvos (contratos). | `(S) => ((S.stats && S.stats.contractWins) || 0) >= 40` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| c44 | 4 | 100 Alvos vencidos | Vença 100 Alvos (contratos). | `(S) => ((S.stats && S.stats.contractWins) || 0) >= 100` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |
| c51 | 9 | Caçador de chefes | Vença 1 chefe de setor. | `(S) => ((S.stats && S.stats.campBossWins) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| c52 | 9 | 2 chefes derrotados | Vença 2 chefes de setor. | `(S) => ((S.stats && S.stats.campBossWins) || 0) >= 2` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| c53 | 9 | 3 chefes derrotados | Vença 3 chefes de setor. | `(S) => ((S.stats && S.stats.campBossWins) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 70.000 M, 50.000 C, 20.000 P |
| c54 | 9 | 4 chefes derrotados | Vença 4 chefes de setor. | `(S) => ((S.stats && S.stats.campBossWins) || 0) >= 4` | Solo (contador novo, já no missoes.js) | 150.000 M, 100.000 C, 40.000 P, emblema "Matador de Chefes" |
| c61 | 10 | Zona Infinita: 5 vitórias | Vença 5 batalhas na Zona de Guerra Infinita. | `(S) => (S.endlessWins || 0) >= 5` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| c62 | 10 | Zona Infinita: 20 vitórias | Vença 20 batalhas na Zona de Guerra Infinita. | `(S) => (S.endlessWins || 0) >= 20` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| c63 | 10 | Zona Infinita: 50 vitórias | Vença 50 batalhas na Zona de Guerra Infinita. | `(S) => (S.endlessWins || 0) >= 50` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |
| c64 | 10 | Zona Infinita: 150 vitórias | Vença 150 batalhas na Zona de Guerra Infinita. | `(S) => (S.endlessWins || 0) >= 150` | Solo (já funciona) | 150.000 M, 100.000 C, 40.000 P |
| c71 | 5 | 2 frotas fora | Tenha 2 frotas fora ao mesmo tempo. | `(S) => ((S.stats && S.stats.maxFleetsOut) || 0) >= 2` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| c72 | 5 | 3 frotas fora | Tenha 3 frotas fora ao mesmo tempo. | `(S) => ((S.stats && S.stats.maxFleetsOut) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| c73 | 5 | 4 frotas fora | Tenha 4 frotas fora ao mesmo tempo. | `(S) => ((S.stats && S.stats.maxFleetsOut) || 0) >= 4` | Solo (contador novo, já no missoes.js) | 70.000 M, 50.000 C, 20.000 P |
| c81 | 4 | Derrote: Piratas do Cinturão | Vença 3 batalhas contra Piratas do Cinturão. | `(S) => ((S.stats && S.stats.factionWins_piratas) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| c82 | 4 | Derrote: Enxame Insecta | Vença 3 batalhas contra Enxame Insecta. | `(S) => ((S.stats && S.stats.factionWins_insecta) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| c83 | 9 | Derrote: c-Mech Renegados | Vença 3 batalhas contra c-Mech Renegados. | `(S) => ((S.stats && S.stats.factionWins_mech) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| c84 | 9 | Derrote: Dissidentes Daharan | Vença 3 batalhas contra Dissidentes Daharan. | `(S) => ((S.stats && S.stats.factionWins_daharan) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| c85 | 9 | Derrote: Clã Rakshasa | Vença 3 batalhas contra Clã Rakshasa. | `(S) => ((S.stats && S.stats.factionWins_rakshasa) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| c86 | 9 | Derrote: Desertores Humanos | Vença 3 batalhas contra Desertores Humanos. | `(S) => ((S.stats && S.stats.factionWins_humanos) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| c87 | 9 | Derrote: Armada do Vazio | Vença 3 batalhas contra Armada do Vazio. | `(S) => ((S.stats && S.stats.factionWins_vazio) || 0) >= 3` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |

### 4.4 Trilha Defesa (13)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| d11 | 4 | 3 defesas | Segure 3 ataques ao seu planeta. | `(S) => ((S.stats && S.stats.raidsHeld) || 0) >= 3` | Solo (já funciona) | 4.000 M, 3.000 C |
| d12 | 4 | 10 defesas | Segure 10 ataques ao seu planeta. | `(S) => ((S.stats && S.stats.raidsHeld) || 0) >= 10` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| d13 | 4 | 25 defesas | Segure 25 ataques ao seu planeta. | `(S) => ((S.stats && S.stats.raidsHeld) || 0) >= 25` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| d14 | 4 | 60 defesas | Segure 60 ataques ao seu planeta. | `(S) => ((S.stats && S.stats.raidsHeld) || 0) >= 60` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |
| d21 | 4 | Defesa intacta | Segure 1 ataque ao planeta sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.raidsHeldNoLoss) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| d22 | 4 | 5 defesas intactas | Segure 5 ataques ao planeta sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.raidsHeldNoLoss) || 0) >= 5` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| d23 | 4 | 20 defesas intactas | Segure 20 ataques ao planeta sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.raidsHeldNoLoss) || 0) >= 20` | Solo (contador novo, já no missoes.js) | 70.000 M, 50.000 C, 20.000 P |
| d31 | 5 | Guarnição: 20 ticks | Deixe pelo menos 5 naves em casa durante 20 ticks (conta enquanto a condição vale). | `(S) => ((S.stats && S.stats.homeGuardTicks) || 0) >= 20` | Solo (contador novo, já no missoes.js) | 4.000 M, 3.000 C |
| d32 | 5 | Guarnição: 100 ticks | Deixe pelo menos 5 naves em casa durante 100 ticks (conta enquanto a condição vale). | `(S) => ((S.stats && S.stats.homeGuardTicks) || 0) >= 100` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| d33 | 5 | Guarnição: 400 ticks | Deixe pelo menos 5 naves em casa durante 400 ticks (conta enquanto a condição vale). | `(S) => ((S.stats && S.stats.homeGuardTicks) || 0) >= 400` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| d401 | 4 | Radar ligado | Receba o aviso do radar de um ataque chegando ao seu planeta. | `(S) => G._f("radarSeen") || ((S.stats && S.stats.raidsHeld) || 0) + ((S.stats && S.stats.raidsLost) || 0) >= 1` | Solo (flag nova, já no missoes.js) | 5.000 M, 3.000 C |
| d501 | 8 | Escudo da galáxia | Ajude a defender 3 vezes o planeta de um vizinho de galáxia ou aliado. | `(S, O) => !!O && ((O.allyDefenses || 0) >= 3)` | Backend | 60.000 M, 60.000 C, 20.000 P |
| d502 | 8 | Muralha da aliança | Sua aliança segura 10 defesas conjuntas. | `(S, O) => !!O && ((O.allianceDefenseWins || 0) >= 10)` | Backend | emblema "Muralha" |

### 4.5 Trilha Economia (21)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| e11 | 2 | 30 roids | Tenha 30 roids no total. | `() => G.totalRoids() >= 30` | Solo (já funciona) | 4.000 M, 3.000 C |
| e12 | 2 | 40 roids | Tenha 40 roids no total. | `() => G.totalRoids() >= 40` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| e13 | 2 | 60 roids | Tenha 60 roids no total. | `() => G.totalRoids() >= 60` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P, 2 roids |
| e14 | 2 | 80 roids | Tenha 80 roids no total. | `() => G.totalRoids() >= 80` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P, 2 roids |
| e21 | 2 | 5 roids comprados | Compre 5 roids no total. | `(S) => ((S.stats && S.stats.roidBuys) || 0) >= 5` | Solo (contador novo, já no missoes.js) | 4.000 M, 3.000 C |
| e22 | 2 | 15 roids comprados | Compre 15 roids no total. | `(S) => ((S.stats && S.stats.roidBuys) || 0) >= 15` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| e23 | 2 | 40 roids comprados | Compre 40 roids no total. | `(S) => ((S.stats && S.stats.roidBuys) || 0) >= 40` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| e31 | 2 | Produção de 20 mil | Chegue a 20.000 de produção total por tick. | `() => G._prodTotal() >= 20000` | Solo (já funciona) | 4.000 M, 3.000 C |
| e32 | 2 | Produção de 60 mil | Chegue a 60.000 de produção total por tick. | `() => G._prodTotal() >= 60000` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| e33 | 2 | Produção de 100 mil | Chegue a 100.000 de produção total por tick. | `() => G._prodTotal() >= 100000` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| e34 | 2 | Produção de 160 mil | Chegue a 160.000 de produção total por tick. | `() => G._prodTotal() >= 160000` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |
| e41 | 3 | Cofre de 100 mil | Tenha 100.000 em recursos somados (M + C + P) ao mesmo tempo. | `(S) => G.RES.reduce((t, r) => t + S.res[r], 0) >= 100000` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| e42 | 3 | Cofre de 500 mil | Tenha 500.000 em recursos somados (M + C + P) ao mesmo tempo. | `(S) => G.RES.reduce((t, r) => t + S.res[r], 0) >= 500000` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| e43 | 3 | Cofre de 2 milhões | Tenha 2.000.000 em recursos somados (M + C + P) ao mesmo tempo. | `(S) => G.RES.reduce((t, r) => t + S.res[r], 0) >= 2000000` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |
| e51 | 3 | Especialista em Metalium | Tenha 15 roids de Metalium. | `(S) => S.roids.metalium >= 15` | Solo (já funciona) | 30.000 M |
| e52 | 3 | Especialista em Carbonum | Tenha 15 roids de Carbonum. | `(S) => S.roids.carbonum >= 15` | Solo (já funciona) | 30.000 C |
| e53 | 3 | Especialista em Plutonium | Tenha 15 roids de Plutonium. | `(S) => S.roids.plutonium >= 15` | Solo (já funciona) | 30.000 P |
| e61 | 3 | 25 naves construídas | Construa 25 naves no Estaleiro (total). | `(S) => ((S.stats && S.stats.built) || 0) >= 25` | Solo (já funciona) | 4.000 M, 3.000 C |
| e62 | 3 | 100 naves construídas | Construa 100 naves no Estaleiro (total). | `(S) => ((S.stats && S.stats.built) || 0) >= 100` | Solo (já funciona) | 12.000 M, 9.000 C, 3.000 P |
| e63 | 3 | 300 naves construídas | Construa 300 naves no Estaleiro (total). | `(S) => ((S.stats && S.stats.built) || 0) >= 300` | Solo (já funciona) | 30.000 M, 22.000 C, 8.000 P |
| e64 | 3 | 1.000 naves construídas | Construa 1.000 naves no Estaleiro (total). | `(S) => ((S.stats && S.stats.built) || 0) >= 1000` | Solo (já funciona) | 70.000 M, 50.000 C, 20.000 P |

### 4.6 Trilha Exploração (20)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| x21 | 4 | Alvo: Caçada | Vença 1 Alvo do tipo Caçada. Elimine uma frota uma facção inimiga que ataca rotas comerciais. | `(S) => ((S.stats && S.stats.contractType_caca) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| x22 | 4 | Alvo: Escolta | Vença 1 Alvo do tipo Escolta. Proteja um comboio contra uma emboscada de uma facção inimiga. | `(S) => ((S.stats && S.stats.contractType_escolta) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| x23 | 4 | Alvo: Disputa de Roids | Vença 1 Alvo do tipo Disputa de Roids. Um campo de roids guardado por uma facção inimiga. Tome-o. | `(S) => ((S.stats && S.stats.contractType_roids) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| x24 | 4 | Alvo: Assalto a Base | Vença 1 Alvo do tipo Assalto a Base. Uma base avançada de uma facção inimiga. Alto risco, alta recompensa. | `(S) => ((S.stats && S.stats.contractType_base) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| x25 | 4 | Alvo: Resgate | Vença 1 Alvo do tipo Resgate. Cientistas presos por uma facção inimiga. Traga-os de volta (rende Plutonium). | `(S) => ((S.stats && S.stats.contractType_resgate) || 0) >= 1` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| x31 | 1 | Conheça a aba Frota | Abra a aba Frota. | `() => G._f("visitTab_frota")` | Solo (já funciona) | 1.500 M, 1.000 C |
| x32 | 1 | Conheça a aba Relatórios | Abra a aba Relatórios. | `() => G._f("visitTab_relatorios")` | Solo (já funciona) | 1.500 M, 1.000 C |
| x33 | 1 | Conheça a aba Comandante | Abra a aba Comandante. | `() => G._f("visitTab_comandante")` | Solo (já funciona) | 1.500 M, 1.000 C |
| x34 | 1 | Conheça a aba Pesquisa | Abra a aba Pesquisa. | `() => G._f("visitTab_pesquisa")` | Solo (já funciona) | 1.500 M, 1.000 C |
| x401 | 1 | Reveja a batalha | Use o botão Rever na animação da batalha. | `() => G._f("replayBattle")` | Solo (flag nova, já no missoes.js) | 50 XP |
| x402 | 2 | Guarde seu progresso | Exporte seu save na aba Comandante. | `() => G._f("exportedSave")` | Solo (flag nova, já no missoes.js) | 3.000 M, 2.000 C |
| x51 | 5 | 5 relatórios lidos | Abra 5 relatórios de batalha diferentes. | `(S) => ((S.stats && S.stats.reportsRead) || 0) >= 5` | Solo (contador novo, já no missoes.js) | 4.000 M, 3.000 C |
| x52 | 5 | 20 relatórios lidos | Abra 20 relatórios de batalha diferentes. | `(S) => ((S.stats && S.stats.reportsRead) || 0) >= 20` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| x53 | 5 | 50 relatórios lidos | Abra 50 relatórios de batalha diferentes. | `(S) => ((S.stats && S.stats.reportsRead) || 0) >= 50` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| x61 | 9 | 5 batalhas da campanha sem perder nave | Vença 5 batalhas da campanha sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.campNoLoss) || 0) >= 5` | Solo (contador novo, já no missoes.js) | 12.000 M, 9.000 C, 3.000 P |
| x62 | 9 | 10 batalhas da campanha sem perder nave | Vença 10 batalhas da campanha sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.campNoLoss) || 0) >= 10` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| x63 | 9 | 20 batalhas da campanha sem perder nave | Vença 20 batalhas da campanha sem perder nenhuma nave. | `(S) => ((S.stats && S.stats.campNoLoss) || 0) >= 20` | Solo (contador novo, já no missoes.js) | 70.000 M, 50.000 C, 20.000 P |
| x701 | 9 | Conheça todas as facções | Enfrente as 7 facções inimigas pelo menos uma vez (vitória ou derrota). | `(S) => ((S.stats && S.stats.factionsFaced) || 0) >= 7` | Solo (contador novo, já no missoes.js) | 30.000 M, 22.000 C, 8.000 P |
| x702 | 5 | Outra raça, outra carreira | Comece uma carreira com outra raça em outro espaço de save. | `() => G._racesPlayed() >= 2` | Solo (já funciona) | 15.000 M, 10.000 C |
| x703 | 10 | Cinco raças | Tenha carreiras com as 5 raças (Humanos, Daharan, Rakshasa, c-Mech e Insecta) nos espaços de save. | `() => G._racesPlayed() >= 5` | Solo (já funciona) | 50.000 P, emblema "Explorador de Raças" |

### 4.7 Trilha Jogo original / funil (10)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| m063 (já existe) | 7 | Experimente o RUR | Jogue uma partida do RUR, o round rápido do multiplayer. | `() => G._f("clicked_rur")` | Clique no link (já funciona) | 5 Fragatas |
| f104 | 7 | Conta criada no RUR | Crie sua conta no RUR e toque em "Já criei". Fase 2: a conta vinculada confirma sozinha. | `() => G._f("honra_rur_conta")` | Honra (botão "Já fiz") | 5 Fragatas |
| m067 (já existe) | 7 | Conta no round clássico | Crie sua conta no round clássico do Galactic War. | `() => G._f("clicked_round")` | Clique no link (já funciona) | 3 Destroyers |
| f105 | 7 | Conta criada no clássico | Crie sua conta no round clássico e toque em "Já criei". Fase 2: a conta vinculada confirma sozinha. | `() => G._f("honra_round_conta")` | Honra (botão "Já fiz") | 2 Destroyers |
| f201 | 7 | Vincule sua conta | Vincule a Campanha à sua conta do Galactic War. Uma conta só pra tudo. | `(S, O) => !!O && (O.linkedClassic || O.linkedRur)` | Backend | 40.000 P, emblema "Veterano" |
| f202 | 7 | Termine uma partida do RUR | Jogue e termine 1 partida do RUR com a conta vinculada. | `(S, O) => !!O && ((O.rurGamesFinished || 0) >= 1)` | Backend | 10 Fragatas, emblema "RUR" |
| f203 | 9 | RUR veterano | Termine 5 partidas do RUR. | `(S, O) => !!O && ((O.rurGamesFinished || 0) >= 5)` | Backend | 3 roids, 5 Destroyers |
| f204 | 9 | Entre num round clássico | Entre num round do clássico com a conta vinculada. | `(S, O) => !!O && ((O.classicRoundsJoined || 0) >= 1)` | Backend | 1 Cruzador |
| f205 | 9 | Aliança no clássico | Entre numa aliança no round clássico. | `(S, O) => !!O && (O.classicAlliance)` | Backend | 80.000 M, 80.000 C, 30.000 P |
| f301 | 10 | Próximo nível | Você zerou a Campanha. O próximo nível é o round clássico, contra comandantes de verdade. | `(S) => G._f("clicked_round") && G.storyMissions().every((m) => G.mState().claimed[m.id])` | Clique no link (já funciona) | emblema "Pronto pro Clássico" |

### 4.8 Diárias (14 no sorteio, 3 por dia)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| t01 | — | Presença | Abra o jogo hoje. | `() => G.periodCount("daily", "sessions") >= 1` | Solo (já funciona) | 3.000 M, 2.000 C |
| t02 | — | Ciência do dia | Conclua 1 pesquisa hoje. | `() => G.periodCount("daily", "researchDone") >= 1` | Solo (contador novo, já no missoes.js) | 4.000 M, 3.000 C |
| t03 | — | Obra do dia | Conclua 1 construção hoje. | `() => G.periodCount("daily", "buildingDone") >= 1` | Solo (contador novo, já no missoes.js) | 4.000 M, 3.000 C |
| t04 | — | Estaleiro ativo | Construa 10 naves hoje. | `() => G.periodCount("daily", "built") >= 10` | Solo (contador novo, já no missoes.js) | 5.000 M, 3.000 C |
| t05 | — | Caçada do dia | Vença 2 batalhas hoje (campanha ou Alvos). | `() => G.periodCount("daily", "wins") >= 2` | Solo (contador novo, já no missoes.js) | 6.000 M, 4.000 C |
| t06 | — | Alvo do dia | Vença 1 Alvo hoje. | `() => G.periodCount("daily", "contractWins") >= 1` | Solo (contador novo, já no missoes.js) | 5.000 M, 4.000 C |
| t07 | — | Guarda do dia | Segure 1 ataque ao seu planeta hoje. | `() => G.periodCount("daily", "raidsHeld") >= 1` | Solo (contador novo, já no missoes.js) | 5.000 M, 3.000 C |
| t08 | — | Minerador do dia | Compre 1 roid hoje. | `() => G.periodCount("daily", "roidBuys") >= 1` | Solo (contador novo, já no missoes.js) | 4.000 C |
| t09 | — | Filas ocupadas | Tenha pesquisa e obra rodando ao mesmo tempo em algum momento do dia. | `() => G.periodCount("daily", "bothQueues") >= 1` | Solo (flag nova, já no missoes.js) | 3.000 M, 3.000 C |
| t10 | — | Relatório do dia | Leia 1 relatório de batalha hoje. | `() => G.periodCount("daily", "reportsRead") >= 1` | Solo (contador novo, já no missoes.js) | 2.000 M, 2.000 C |
| t11 | — | Coletor | Colete 3 recompensas de missão hoje. | `() => G.periodCount("daily", "missionsClaimed") >= 3` | Solo (contador novo, já no missoes.js) | 3.000 M, 2.000 C |
| t12 | — | Vitória limpa do dia | Vença 1 batalha sem perder nave hoje. | `() => G.periodCount("daily", "flawlessWins") >= 1` | Solo (contador novo, já no missoes.js) | 4.000 P |
| t13 | — | Oi, universo | Mande 1 mensagem no chat do universo hoje. | `(S, O) => G.periodCount("daily", "chatMsgs", O) >= 1` | Backend | 5.000 M, 5.000 C |
| t14 | — | Ajude a aliança | Participe de 1 ataque ou defesa conjunta hoje. | `(S, O) => G.periodCount("daily", "jointAny", O) >= 1` | Backend | 8.000 M, 6.000 C |

### 4.9 Semanais (10)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| w01 | — | Semana de guerra | Vença 15 batalhas nesta semana. | `() => G.periodCount("weekly", "wins") >= 15` | Solo (contador novo, já no missoes.js) | 40.000 M, 30.000 C, 10.000 P |
| w02 | — | Semana de Alvos | Vença 10 Alvos nesta semana. | `() => G.periodCount("weekly", "contractWins") >= 10` | Solo (contador novo, já no missoes.js) | 40.000 M, 30.000 C, 10.000 P |
| w03 | — | Semana de defesa | Segure 5 ataques ao planeta nesta semana. | `() => G.periodCount("weekly", "raidsHeld") >= 5` | Solo (contador novo, já no missoes.js) | 30.000 M, 30.000 C |
| w04 | — | Semana de ciência | Conclua 5 itens da árvore nesta semana. | `() => G.periodCount("weekly", "techDone") >= 5` | Solo (contador novo, já no missoes.js) | 50.000 M, 40.000 C, 15.000 P |
| w05 | — | Semana de estaleiro | Construa 60 naves nesta semana. | `() => G.periodCount("weekly", "built") >= 60` | Solo (contador novo, já no missoes.js) | 40.000 M, 30.000 C |
| w06 | — | Presença na semana | Abra o jogo em 5 dias diferentes nesta semana. | `() => G.periodCount("weekly", "loginDays") >= 5` | Solo (contador novo, já no missoes.js) | 30.000 M, 20.000 C, 10.000 P |
| w07 | — | Semana de abates | Abata 1.000 naves inimigas nesta semana. | `() => G.periodCount("weekly", "killed") >= 1000` | Solo (contador novo, já no missoes.js) | 50.000 M, 30.000 C, 10.000 P |
| w08 | — | Semana em dupla | Participe de 2 ataques conjuntos nesta semana. | `(S, O) => G.periodCount("weekly", "jointAny", O) >= 2` | Backend | 50.000 M, 40.000 C, 20.000 P |
| w09 | — | Semana de conversa | Mande 10 mensagens nos chats nesta semana. | `(S, O) => G.periodCount("weekly", "chatMsgs", O) >= 10` | Backend | 30.000 M, 30.000 C |
| w10 | — | RUR da semana | Termine 1 partida do RUR nesta semana. | `(S, O) => G.periodCount("weekly", "rurGames", O) >= 1` | Backend | 2 roids, 5 Fragatas |

### 4.10 Conquistas (30)

| ID | Cap. | Missão | Descrição | Condição | Verificação | Recompensa |
|---|---|---|---|---|---|---|
| a01 | — | Primeiro sangue | Vença sua primeira batalha. | `(S) => ((S.stats && S.stats.wins) || 0) >= 1` | Solo (já funciona) | emblema "Primeiro sangue" |
| a02 | — | Veterano de guerra | Vença 100 batalhas. | `(S) => ((S.stats && S.stats.wins) || 0) >= 100` | Solo (já funciona) | emblema "Veterano de guerra" |
| a03 | — | Lenda do campo de batalha | Vença 500 batalhas. | `(S) => ((S.stats && S.stats.wins) || 0) >= 500` | Solo (já funciona) | emblema "Lenda do campo de batalha" |
| a04 | — | Exterminador | Abata 5.000 naves inimigas. | `(S) => ((S.stats && S.stats.killed) || 0) >= 5000` | Solo (já funciona) | emblema "Exterminador" |
| a05 | — | Intocável | Vença 25 batalhas sem perder nave. | `(S) => ((S.stats && S.stats.flawlessWins) || 0) >= 25` | Solo (já funciona) | emblema "Intocável" |
| a06 | — | Muralha viva | Segure 50 ataques ao seu planeta. | `(S) => ((S.stats && S.stats.raidsHeld) || 0) >= 50` | Solo (já funciona) | emblema "Muralha viva" |
| a07 | — | Planeta blindado | Fique 7 dias seguidos sem ter o planeta saqueado. | `(S) => G.daysSinceLastSack() >= 7` | Solo (já funciona) | emblema "Planeta blindado" |
| a08 | — | Magnata | Tenha 100 roids no total. | `() => G.totalRoids() >= 100` | Solo (já funciona) | emblema "Magnata" |
| a09 | — | Industrial | Construa 2.000 naves. | `(S) => ((S.stats && S.stats.built) || 0) >= 2000` | Solo (já funciona) | emblema "Industrial" |
| a10 | — | Cientista-chefe | Conclua 30 itens da árvore. | `() => G.TECH.filter((t) => G.techDone(t.key)).length >= 30` | Solo (já funciona) | emblema "Cientista-chefe" |
| a11 | — | Árvore completa | Conclua os 60 itens da árvore. | `() => G.TECH.every((t) => G.techDone(t.key))` | Solo (já funciona) | emblema "Árvore completa" |
| a12 | — | Primeira Nave-mãe | Tenha 1 Nave-mãe. | `() => G._totalShips("navemae") >= 1` | Solo (já funciona) | emblema "Primeira Nave-mãe" |
| a13 | — | Esquadra de Naves-mãe | Tenha 3 Naves-mãe. | `() => G._totalShips("navemae") >= 3` | Solo (já funciona) | emblema "Esquadra de Naves-mãe" |
| a14 | — | Comandante | Chegue à patente Comandante (nível 6). | `(S) => S.level >= 6` | Solo (já funciona) | emblema "Comandante" |
| a15 | — | Almirante | Chegue à patente Almirante (nível 9). | `(S) => S.level >= 9` | Solo (já funciona) | emblema "Almirante" |
| a16 | — | Patente máxima | Chegue à patente Lenda Galáctica (nível 11). | `(S) => S.level >= 11` | Solo (já funciona) | emblema "Patente máxima" |
| a17 | — | Conquistador | Conquiste os 4 setores da campanha. | `(S) => S.camp >= 20` | Solo (já funciona) | emblema "Conquistador" |
| a18 | — | Caçador do Vazio | Vença 10 batalhas contra a Armada do Vazio. | `(S) => ((S.stats && S.stats.factionWins_vazio) || 0) >= 10` | Solo (já funciona) | emblema "Caçador do Vazio" |
| a19 | — | Incansável | Vença 100 batalhas na Zona de Guerra Infinita. | `(S) => (S.endlessWins || 0) >= 100` | Solo (já funciona) | emblema "Incansável" |
| a20 | — | Fiel | Abra o jogo em 7 dias diferentes. | `(S) => ((S.stats && S.stats.loginDaysTotal) || 0) >= 7` | Solo (já funciona) | emblema "Fiel" |
| a21 | — | Assíduo | Abra o jogo em 30 dias diferentes. | `(S) => ((S.stats && S.stats.loginDaysTotal) || 0) >= 30` | Solo (já funciona) | emblema "Assíduo" |
| a22 | — | Colecionador | Colete 100 missões. | `(S) => Object.keys(G.mState().claimed).length >= 100` | Solo (já funciona) | emblema "Colecionador" |
| a23 | — | Completista | Colete todas as missões únicas (principal + trilhas). | `() => G.allUniqueMissionsClaimed()` | Solo (já funciona) | emblema "Completista" |
| a24 | — | Da Campanha pro RUR | Termine 1 partida do RUR com a conta vinculada. | `(S, O) => !!O && ((O.rurGamesFinished || 0) >= 1)` | Backend | emblema "Da Campanha pro RUR" |
| a25 | — | Membro da Tropa | Entre no grupo do WhatsApp (clique no link). | `() => G._f("clicked_whatsapp")` | Clique no link (já funciona) | emblema "Membro da Tropa" |
| a26 | — | Diplomata | Esteja numa aliança. | `(S, O) => !!O && (O.allianceId)` | Backend | emblema "Diplomata" |
| a27 | — | Irmão de armas | Vença 5 ataques conjuntos. | `(S, O) => !!O && (((O.jointWins2 || 0) + (O.groupWins3 || 0)) >= 5)` | Backend | emblema "Irmão de armas" |
| a28 | — | Guardião | Defenda aliados 5 vezes. | `(S, O) => !!O && ((O.allyDefenses || 0) >= 5)` | Backend | emblema "Guardião" |
| a29 | — | Voz do universo | Mande 100 mensagens nos chats. | `(S, O) => !!O && (((O.chatUniverseMsgs || 0) + (O.chatGalaxyMsgs || 0) + (O.chatAllianceMsgs || 0)) >= 100)` | Backend | emblema "Voz do universo" |
| a30 | — | Recrutador galáctico | Traga 3 amigos pelo seu link de convite. | `(S, O) => !!O && ((O.friendsInvited || 0) >= 3)` | Backend | emblema "Recrutador galáctico" |

---

## 5. O que precisa de backend

Tudo que envolve outro jogador de verdade:
- Conta online da Campanha (s201) e vínculo com a conta do Galactic War (f201).
- Chat do universo, da galáxia e da aliança (s202–s204, s303, s306, s317, diária t13, semanal w09, conquistas a29).
- Galáxias de 3 a 5 (s301, s302, s315).
- Alianças (s304–s308, s316, a26) e aliança no clássico (f205).
- Convite de amigo (s309, a30).
- Ataque conjunto em dupla/grupo (s310–s313, a27, t14, w08) e defesa de aliado (s314, d501, d502, a28).
- Confirmação real de partida no RUR / round clássico (f202–f204, a24, w10). Sem API, essas viram honra.

O modelo de dados e as opções de servidor (A: servidor do clássico, B: Supabase, C: Node próprio) estão na seção 5 do briefing do redesign.

**WhatsApp:** é link externo, não dá pra confirmar que o jogador entrou. Por isso: m061 vale o clique, e s101 é honra (botão "Já entrei"). Recompensa pequena na honra pra não valer a pena mentir.

---

## 6. Contadores e flags novos

Os contadores abaixo já são preenchidos pelo próprio `missoes.js`, que embrulha as funções atuais (`buyRoid`, `sendFleet`, `resolveMission`, `maybeRaid`, `advance`, `claimMission`, `startResearch`, `openReport`, `openExport`). Não precisa mexer no `engine.js`.

| Contador | Onde fica | Como é preenchido |
|---|---|---|
| `bothQueues` | S.flags | o wrapper do missoes.js marca S.flags.bothQueues = true no startResearch quando a fila de construção estiver ocupada (e vice-versa). A condição aceita também as duas concluídas, então save antigo não trava. |
| `roidBuys` | S.stats | o wrapper soma 1 no G.buyRoid |
| `flawlessWins` | S.stats | o wrapper soma 1 no resolveMission quando win && lost === 0 (hoje só existe a flag flawlessWin) |
| `fleetsSent` | S.stats | o wrapper soma 1 no G.sendFleet |
| `campBossWins` | S.stats | o wrapper soma 1 no resolveMission quando win && m.kind === 'camp' && m.boss |
| `maxFleetsOut` | S.stats | o wrapper do G.sendFleet faz: S.stats.maxFleetsOut = Math.max(S.stats.maxFleetsOut \|\| 0, S.fleets.length) |
| `factionWins_<faccao>` | S.stats | no wrapper do resolveMission, se win: somar 1 em S.stats['factionWins_' + m.faction] |
| `raidsHeldNoLoss` | S.stats | o wrapper soma 1 no maybeRaid quando held && nenhuma nave da casa destruída |
| `homeGuardTicks` | S.stats | o wrapper do G.advance faz: se G.countShips(S.home) >= 5, somar 1 |
| `radarSeen` | S.flags | o wrapper do missoes.js marca S.flags.radarSeen = true no maybeRaid quando lança o ataque (S.raid criado) |
| `contractType_<tipo>` | S.stats | no wrapper do resolveMission, se win && m.kind === 'contract': somar 1 em S.stats['contractType_' + m.type] |
| `replayBattle` | S.flags | o wrapper do missoes.js marca S.flags.replayBattle = true no clique do botão Rever (viewer-ctl data-v=replay) |
| `exportedSave` | S.flags | o wrapper do missoes.js marca S.flags.exportedSave = true no case 'export' |
| `reportsRead` | S.stats | o wrapper soma 1 quando abre um relatório com seen === false |
| `campNoLoss` | S.stats | o wrapper soma 1 no resolveMission quando win && lost === 0 && m.kind === 'camp' |
| `factionsFaced` | S.stats | o wrapper guarda S.stats.factionsSeen = {faccao: 1} no resolveMission e no maybeRaid; factionsFaced = nº de chaves |
| `loginDaysTotal` | S.stats | no carregamento do jogo (wrapper do migrateSave): se a data de hoje (local) for diferente de S.stats.lastLoginDay, somar 1 e atualizar |
| `daysSinceLastSack` | S.stats.lastSackAt | o wrapper guarda S.stats.lastSackAt = Date.now() quando o planeta é saqueado; G.daysSinceLastSack() = dias desde então (ou desde createdAt) |

Estado online `O` (vem do servidor, Fase 2/3): `account`, `allianceId`, `allianceFounded`, `allianceJoined`, `allianceMembers`, `recruitsAccepted`, `galaxySize`, `galaxyRoids`, `galaxyPanelOpened`, `chatUniverseMsgs`, `chatReplies`, `chatPartners`, `chatGalaxyMsgs`, `chatAllianceMsgs`, `friendsInvited`, `jointAttacks2`, `jointWins2`, `groupAttacks3`, `groupWins3`, `ledJointWins`, `allyDefenses`, `allianceJointWins`, `allianceDefenseWins`, `linkedClassic`, `linkedRur`, `rurGamesFinished`, `classicRoundsJoined`, `classicAlliance`.

---

## 7. Como integrar o `missoes.js` (pro Claude)

1. **Colocar o arquivo** em `js/missoes.js` e carregar no `jogar.html` depois do `engine.js` e antes do `ui.js`:
   ```html
   <script src="js/data.js"></script>
   <script src="js/engine.js"></script>
   <script src="js/missoes.js"></script>
   <script src="js/viewer.js"></script>
   <script src="js/ui.js"></script>
   ```
2. **Não precisa mexer no `data.js` nem no `engine.js`.** O `missoes.js` substitui `G.MISSIONS` e `G.CHAPTERS`, redefine `G.visibleMissions`, `G.chapterMissions`, `G.CHAPTER_IDS`, `G.checkMissions` e `G.allMissionsDone`, e embrulha as funções que geram contadores.
3. **Saves antigos:** os ids m001–m087 continuam iguais, então o progresso coletado continua valendo. As missões novas aparecem como pendentes ou prontas pra coletar, conforme o estado.
4. **Mudanças no `ui.js` (só interface):**
   - **Abas secundárias na aba Missões:** "Campanha" (capítulos, `G.storyMissions()`), "Social", "Combate", "Defesa", "Economia", "Exploração", "Jogo original" (`G.trackMissions(track)`), "Diárias" (`G.dailyMissionsToday()`), "Semanais" (`G.weeklyMissions()`), "Conquistas".
   - **Diárias/semanais:** usar `G.periodMissionDone(mi)`, `G.periodMissionClaimed(mi)` e `G.claimPeriodMission(id)` em vez de `G.missionReady`/`G.claimMission`. Mostrar o tempo até renovar.
   - **Missões de honra (`type: "honra"`):** botão "Já fiz" que chama `G.setFlag("honra_whatsapp")`, `G.setFlag("honra_rur_conta")` ou `G.setFlag("honra_round_conta")`.
   - **Link do Instagram:** o botão "Abrir" das missões `type: "link"` já grava `clicked_<link>`.
   - **Recompensas:** o `rewardHtml` só mostra recursos e roids. Acrescentar naves, XP e emblema.
   - **Emblemas:** mostrar `S.badges` no perfil (aba Comandante).
5. **Backend (Fase 2/3):** preencher `G.ONLINE` com o estado do servidor e ligar `G.ONLINE_ENABLED = true`. As missões `online: true` passam a aparecer na trilha certa.
6. **Fim da corrente:** `G.allMissionsDone()` agora olha só `story: true`. Quando der true, a aba Missões vira Guerra, como hoje.

## 8. Pontos de atenção
- **m011 "Defenda o planeta" (cap. 1)** depende de um ataque ao planeta, mas o **escudo de novato bloqueia ataques nos 2 primeiros dias** da conta. Isso já está no jogo hoje e trava o cap. 1 pra quem joga no primeiro dia. Sugestão: ataque roteirizado no cap. 1 mesmo com escudo, ou tirar o escudo pros ataques fracos de tutorial.
- **Save antigo:** os contadores novos começam do zero. Missões como "5 vitórias sem baixas" não contam vitórias antigas (a flag `flawlessWin` antiga continua valendo pra m037).
- **Recompensa "—" nas batalhas e chefes da campanha (m033–m035, m038, m039, m041, m042, m044, m081a–d, m082, m084a–b, m085) e na m087:** essas missões antigas não têm recompensa própria; o prêmio vem da própria batalha da campanha e da recompensa de fim de capítulo. Deixei como está pra não mexer no balanceamento atual.
- **Instagram (s102):** o link está como `https://www.instagram.com/`. Falta colocar o @ oficial do Galactic War.
