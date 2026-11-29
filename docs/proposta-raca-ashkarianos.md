# Proposta — 6ª raça: ASHKARIANOS 🜂

> Baseado no canon dos livros (Livro I). Documento pra APROVAR antes de implementar.
> Nada codado ainda — isso é o desenho.

---

## 1. Quem são (canon dos livros)

Os **Ashkarianos** são a raça **mentalmente superior** do planeta **Ashkar** (sistema de
sete mundos). No Livro I:

- **Intelecto é a arma deles** — mentalmente superiores a todas as outras raças.
- **Manipulam espaço e distância** — arquitetura "sem juntas", **corredores que mudam
  de tamanho**, dobram o espaço. Movem-se pelo universo como ninguém.
- Foram os **senhores dos Rakshasa** — escravizavam os répteis de 4 braços por uma
  **rede de controle mental/tecnológica**.
- Quando os **Daharan** chegaram e ensinaram tecnologia, plantaram sem querer o ideal
  de liberdade nos Rakshasa. Com **medo**, os Ashkarianos **expulsaram os Daharan**.
- Depois um pulso Daharan rompeu a rede → os Rakshasa se libertaram e **se voltaram
  contra os mestres**, torturando cientistas Ashkarianos pra roubar a tecnologia de naves.

**Personalidade pro jogo:** uma raça **arrogante, controladora e sofisticada** — que
vence pela mente e pela mobilidade, não pela força bruta. "Enquanto você calcula a rota,
o Ashkariano já chegou."

---

## 2. O GIMMICK — o que os torna ÚNICOS (diferente das 5 atuais)

As 5 raças hoje: Humanos (equilíbrio/aço), Daharan (PEM paralisa), Rakshasa (invisível),
c-Mech (assimila), Insecta (enxame barato). Os Ashkarianos precisam de algo **novo**.
Proposta — **dois pilares canônicos**:

### 🌀 Pilar 1 — DOBRA ESPACIAL (mobilidade imbatível)
Manipulam distância → as frotas Ashkarianas viajam **muito mais rápido e barato** que
qualquer raça. No código isso é **TEC e combustível reduzidos** (eles "encurtam" o
espaço). Mecanicamente:
- Viagem (TEC) **−1 a −2 ticks** base sobre todas as outras raças.
- Combustível por viagem **bem menor**.
- → A raça do **ataque-relâmpago e da defesa que chega na hora**. Chegam antes, batem e
  somem antes de você reagir. É o oposto da Insecta (que é lenta e numerosa).

### 🧠 Pilar 2 — DOMÍNIO PSÍQUICO (tipo de combate novo: "Psi")
Em vez de destruir (Humano), paralisar (PEM/Daharan) ou assimilar (Mech), a nave Psi
**reduz a eficácia da nave inimiga naquele tick** — "domina a mente da tripulação".
Efeito no combate: as naves inimigas atingidas por Psi **atiram com pontaria/dano
reduzidos** naquele tick (um debuff), em vez de serem abatidas.
- Fiel ao canon (superioridade mental, controlavam mentes).
- Mecânica NOVA (nenhuma raça faz debuff) → identidade própria.
- Balanceia com a mobilidade: são frágeis no casco (não é raça de tanque), mas
  **desorganizam o inimigo** antes da tropa pesada deles chegar.

> Alternativa mais simples de Pilar 2, se "debuff" for muito trabalhoso no motor:
> **"Controle"** = versão do PEM que, em vez de só desligar, tem **chance de virar a
> nave inimiga pro seu lado por 1 tick** (ela atira no dono). Alinha com "controlavam os
> Rakshasa". Me diz qual dos dois você prefere.

---

## 3. Espionagem / Inteligência

Canon: mente superior. Então os Ashkarianos são **os melhores na guerra de inteligência**:
- Bônus de **AE** (espionagem) e/ou **AC** (contra-espionagem) — difíceis de espionar e
  ótimos espiões. (Espelha o bônus de CE que os Rakshasa têm hoje.)
- Encaixa com "controlavam tudo pela informação".

---

## 4. As 12 naves (nomes + conceito)

Tema visual **egípcio-mesopotâmico / cristal flutuante** (arquitetura sem juntas, geometria
impossível). Nomes de divindades/entidades da mitologia **suméria/acádia** (pra não repetir
o Egito dos Daharan nem a mitologia nórdica dos Rakshasa):

| # | Nome | Classe | Papel | Tipo |
|---|------|--------|-------|------|
| 1 | **Anu** | Caça | interceptor rápido | Psi |
| 2 | **Enlil** | Caça | caça-corveta | Psi |
| 3 | **Enki** | Corveta | domínio de fragatas | Psi |
| 4 | **Nabu** | Corveta | anti-destroyer | Psi |
| 5 | **Ninurta** | Fragata | linha de frente psíquica | Psi |
| 6 | **Sabitu** | Fragata | **Roider** (coletor) | Roider |
| 7 | **Nergal** | Destroyer | dano pesado | Psi |
| 8 | **Ereshkigal** | Destroyer | **Roider** pesado | Roider |
| 9 | **Marduk** | Cruzador | o "campeão" psíquico | Psi |
| 10 | **Tiamat** | Cruzador | anti-nave-mãe | Psi |
| 11 | **Anshar** | Nave-mãe | controle de área | Psi |
| 12 | **Kingu** | Nave-mãe | o ápice: domínio total | Psi |

Stats (ini/agi/varm/qarm/pfog/fusel/rp/custo/tec): eu derivo equilibrando contra as 5
tabelas existentes — **casco mais fraco** (frágeis), **agilidade alta** (difíceis de
acertar) e **TEC baixíssimo** (dobra espacial). Monto a tabela completa na implementação.

---

## 5. Árvore tecnológica

Reaproveita as 5 trilhas que já existem (Mineração, Deslocamento, Inteligência, Sabotagem,
Naves). O diferencial Ashkariano aparece em:
- **Deslocamento** — bônus próprio de dobra (reduz TEC ainda mais).
- **Inteligência** — trilha reforçada (são os mestres da mente).
- **Naves** — desbloqueiam as naves Psi na ordem canônica.

---

## 6. Arte e vídeo (como fiz pras outras)

- **Imagem da raça** (card de cadastro) + **personagem** no estilo das outras 5.
- **Vídeo-história** (~1-1.5min) narrado, no mesmo padrão: origem (senhores de Ashkar),
  a chegada dos Daharan, o medo, a expulsão, a queda (os Rakshasa se voltam contra eles).
  Lore pronta, é só roteirizar.
- **Vídeos de combate** da raça (a biblioteca atacante×defensor cresce).

---

## 7. Esforço de implementação (pra você dimensionar)

| Parte | Tamanho |
|-------|---------|
| Tabela das 12 naves (stats balanceados) | médio |
| Tipo de combate novo "Psi" (debuff) no motor | **grande** — mexe no coração do combate |
| Bônus de dobra (TEC/combustível) | pequeno |
| Bônus de inteligência (AE/AC) | pequeno |
| Lore + textos + tech | médio |
| Arte (card + personagem) no Nim | médio |
| Vídeo-história + vídeos de combate | grande (mas é "mais do mesmo" que já domino) |
| Balanceamento/testes | médio |

→ **O item mais pesado é o tipo "Psi"** no motor de combate. Se quiser um caminho mais
rápido, a alternativa "Controle" (variação do PEM) reaproveita muito do código do PEM.

---

## 8. Decisões que preciso de você (antes de codar)

1. **Pilar 2:** "Psi/debuff" (mais original, mais trabalho) **ou** "Controle" (variação do
   PEM, mais rápido)?
2. **Tema das naves:** mitologia suméria (Anu, Enki, Marduk…) tá bom, ou prefere outro?
3. **Entra como raça jogável normal** (qualquer um escolhe no cadastro) **ou** quer algo
   especial (ex.: raça "lendária", desbloqueável)?
4. **Prioridade:** faço agora ou depois das outras melhorias na fila?

Me responde esses 4 e eu parto pra implementação na ordem certa.
