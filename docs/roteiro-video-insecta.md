# Roteiro — Vídeo da Raça INSECTA (~30s)

**Objetivo:** apresentar a raça, mostrar personagem + naves + batalha, e explicar a característica (ENXAME). Pra atrair jogador e pra tela de escolha de raça / divulgação.

**Tom:** épico, sci-fi, sombrio. Narração curta (voz off ou só texto na tela — a definir). Música de fundo tensa/épica.

**Formato:** montado de pedaços (clipes do Nim + assets existentes) com texto na tela. ~30s total, 5 cenas.

---

### Cena 1 — Abertura da raça (0–6s)
- **Visual:** personagem Insecta animado (`art/personagem/insecta.mp4` ou `animados/insecta.mp4`) surgindo das sombras, com a nebulosa ao fundo.
- **Texto na tela:** 
  > **INSECTA**
  > _Os enxames biológicos_
- **Narração/legenda:** "No vazio do espaço, nada é mais temido que o número."

### Cena 2 — A filosofia (6–12s)
- **Visual:** dezenas de naves Insecta pequenas (Abelha, Vespa, Mosquito) emergindo de um planeta-colmeia, cobrindo a tela — o **enxame** se formando.
- **Texto na tela:**
  > Cada nave é frágil. Cada nave é descartável.
  > Mas são **muitas**.
- **Narração:** "Sozinha, uma nave Insecta não é nada. Juntas, são uma praga que engole frotas inteiras."

### Cena 3 — As naves (12–18s)
- **Visual:** desfile rápido das naves reais (fotos de `ships/Insecta/`): Abelha → Vespa → Aranha → Besouro → Louva-a-Deus → **Rainha** (a maior, destaque no fim).
- **Texto na tela (aparecendo por nave):**
  > Abelha · Vespa · Aranha · Besouro · Louva-a-Deus
  > **RAINHA** — o coração da colmeia
- **Narração:** "Baratas de construir, rápidas de repor. Enquanto o inimigo perde uma nave cara, você já fez dez."

### Cena 4 — A batalha / característica (18–27s)
- **Visual:** o **enxame Insecta esmagando** uma frota inimiga (clipe de batalha — tipo `win-insecta-vs-humanos.mp4`): muitas naves cobrindo e despedaçando naves maiores.
- **Texto na tela:**
  > **ENXAME:** vença pela quantidade.
  > Até o PEM Daharan não dá conta de tantas.
- **Narração:** "Deixe-os paralisar algumas. Ainda sobram centenas."

### Cena 5 — Fecho / chamada (27–30s)
- **Visual:** logo do jogo + a Rainha ao fundo.
- **Texto na tela:**
  > Comande o enxame.
  > **GALACTIC WAR** · galacticwar.com.br
- **Narração:** "Galactic War. Qual será a sua raça?"

---

## Assets usados
- Personagem: `art/personagem/insecta.mp4` / `art/animados/insecta.mp4`
- Naves (fotos): `art/ships/Insecta/*.jpg` (Abelha, Vespa, Aranha, Besouro, Louva-a-Deus, Rainha)
- Batalha: `art/videos/win-insecta-vs-humanos.mp4` (enxame esmagando)
- Logo: `art/logo/logo.mp4` ou `logo.jpg`
- Clipes novos a gerar no Nim (se aprovado): (a) enxame emergindo do planeta-colmeia (cena 2), (b) talvez a Rainha em destaque (cena 3).

## Produção (se aprovado)
- Gerar 1–2 clipes novos no Nim (~250 cr) pras cenas que não temos.
- Montar as 5 cenas com ffmpeg (cortes, texto na tela, música).
- Narração: TTS (o Nim tem text_to_speech) ou só legenda — a definir.

## Decisões pendentes (pro usuário)
1. **Narração em voz** (TTS) ou **só texto na tela**?
2. A lore/textos acima estão certos? (baseei na lore oficial do jogo)
3. Música de fundo — tenho que buscar uma livre, ou o vídeo fica sem áudio?
