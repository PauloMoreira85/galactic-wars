# Pedido ao Grok — 22 sprites "vista de cima" de verdade

As naves reais já estão no ar (combate + Estaleiro). Ficou ótimo. Falta só o
acabamento: **22 das 30 naves jogáveis** ainda usam a arte oficial **girada (3/4)**
em vez de um render **vista de cima** de verdade. No tamanho da batalha quase não
nota, mas pra ficar perfeito queremos os 22 modelos top-down reais.

Já têm vista-de-cima real (NÃO precisa refazer): **Artemis, Tânatos, Thor, Loki,
Odin, Formiga, Escorpião, Caillech**.

## As 22 que faltam (gerar sprite top-down real)

**Humanos (4):** Perseu, Deméter, Hermes, Hércules
**Rakshasa (3):** Átila (attila), Freya, Tyr
**Daharan (6 — todas):** Osíris, Hórus, Bastet, Nut, Sekmet, Néftis
**Insecta (4):** Mosca, Mosquito, Aranha, Cupim
**c-Mech (5):** Gwynn, Lugh, Fea, Scathach, Danu

(Já prontas por raça: Humanos 1 (Artemis) → faltam 4; Rakshasa 3 (Thor/Loki/Odin)
→ faltam 3; Daharan 0 → faltam 6; Insecta 2 (Formiga/Escorpião) → faltam 4; Mech 1
(Caillech) → faltam 5. Total = 22.)

## Especificação (igual às que já ficaram boas)
- **Vista de cima**, nave **apontando pra DIREITA** (nariz em +x). O código espelha
  o lado inimigo sozinho.
- Fundo **transparente** (webp).
- ~256 px no maior lado (como as atuais).
- Mesmo nome de arquivo de hoje, em `assets/naves/top/<id>.webp` (sobrescreve).
- Se mudar a proporção (largura×altura), me manda os novos valores — a tabela
  `G.SHIP_ART` no `viewer.js` guarda `[id, largura, altura]` de cada nave e eu
  atualizo.

## O que NÃO muda
- As **fotos do Estaleiro** (`assets/naves/foto/`) estão perfeitas — não mexer.
- **Piratas (ferrugem)** e **Vazio (violeta)** ficam como estão (decisão tomada).
- `viewer.js`/`ui.js`/`engine.js`/`data.js` já estão integrados — só preciso dos
  webp novos em `top/` (e os valores de proporção se mudarem).
