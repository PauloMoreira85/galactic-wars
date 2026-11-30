# Prontidão (Alertness) e Furtividade (Stealth) — sistema original de sabotagem

> Recuperado do manual oficial do **Planetarion** (game.planetarion.com/manual.pl?page=covertops),
> que é a base do Galactic Wars. No GW: "alertness" = **prontidão**, "stealth" = **furtividade**.
> O manual do GW confirmava que o Agente Padrão revelava a "moral e **prontidão contra
> sabotagens**" do alvo — exatamente este atributo. Pesquisado em 29/11/2026.

## A regra central: sucesso de sabotagem NÃO usa espionagem (CE)

O sucesso de uma operação encoberta (sabotagem) depende de **3 coisas**:
1. **Furtividade (stealth)** do SEU planeta (ofensivo).
2. **Prontidão (alertness)** do planeta ALVO (defensivo) — inclui a prioridade de segurança.
3. **Número de agentes** enviados (mín. 5; algumas operações exigem mais).

> Quanto mais agentes, maior o impacto — mas maior a chance de ser descoberto.

**Fórmula do sucesso:**
```
nova_furtividade = furtividade_atual − 5 − int(nº_agentes × 0,5)
sucesso SE:  rand(1..9) + nova_furtividade − prontidão_do_alvo  >  1
```

## FURTIVIDADE (stealth) — o atacante

- Cada raça tem uma **furtividade máxima** base (varia por raça).
- **SOBE** todo tick em direção ao máximo (recuperação varia por raça).
- **DESCE** cada vez que você manda uma missão: `−5 − int(agentes×0,5)`.
- Se ficar baixa demais, os agentes **se recusam a trabalhar** até recuperar.
- Máximo = `base × (1 + bonus_governo/100) + bonus_de_sucessos_consecutivos (0 a 5)`.

## PRONTIDÃO (alertness) — o defensor (A PERGUNTA: como sobe/desce)

- **Base = 50** para toda raça.
- **SOBE (máximo de prontidão) com:**
  - **Guardas de segurança** — razão guardas/roids, limitada a 15:1.
  - **Centros de segurança** — cada centro: +2,75% na prontidão base.
    (ex.: 20 centros → 50 × (1 + 20×2,75/100) = **77**)
  - **População em segurança** — até 50% da pop.
  - **Bônus de governo**.

  Fórmula do máximo:
  ```
  (50 + 5×min(guardas/(roids+1), 15)) × (1 + (centros×2,75 + %gov + %pop_seg)/100)
  ```

- **SOBE +20 na hora** quando você É sabotado com sucesso (pra dificultar repetir logo).
  → com o tempo volta ao nível normal. **(É o "diminishing returns" original!)**

- **DESCE/SOBE em direção ao máximo** a cada tick:
  - Se está ALTA demais, cai por: `floor(5 − min(guardas/(roids+1),2) × (1+(pop_seg+gov)/100))` → entre 1 e 5.
  - Se está BAIXA demais, sobe por: `floor((5 + min(guardas/(roids+1),5)) × (1+(pop_seg+gov)/100))` → entre 5 e 17.

- Se a sabotagem **FALHA** contra você, você tem chance de **matar todos os agentes** enviados.

## Resumo pro GW (tradução direta)

| Planetarion | Galactic Wars |
|---|---|
| stealth | **furtividade** (ofensiva do sabotador) |
| alertness | **prontidão** (defesa anti-sabotagem do alvo) |
| security guards | guardas de segurança |
| security centres | centros de segurança |
| base alert 50 | prontidão base 50 |

**Como a prontidão SOBE:** guardas de segurança + centros de segurança + pop em segurança + governo; e **+20 instantâneo** ao sofrer sabotagem.
**Como a prontidão DESCE:** decai sozinha a cada tick de volta ao nível normal (1 a 5 por tick).

**O ponto-chave da reclamação dos players:** no original a sabotagem NÃO disputava
os agentes de espionagem (CE). Tinha furtividade × prontidão — um sistema **separado**,
com guardas/centros de segurança próprios. A CE era só pra espionagem.
