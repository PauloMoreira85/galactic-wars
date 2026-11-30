# Análise das sabotagens atuais + propostas de melhoria

> Revisão das 11 sabotagens do GW (pós Fase 1 do bgnweb). Foco: balanceamento
> custo×efeito, utilidade real e coerência. Feita em 29/11/2026.

## Quadro atual

| # | Sabotagem | Custo | Tempo | Efeito | Veredito |
|---|---|---|---|---|---|
| 1 | Explosão de Mina | 6k | 4t | zera produção roid por **1 tick** | 🟡 fraca demais |
| 2 | Blackout | 10k | 6t | atrasa naves +4t | 🟢 ok |
| 3 | Roubo de Recursos | 18k | 8t | rouba ~8% + destrói ~8% | 🟢 ok |
| 4 | Vazamento | 36k | 10t | −75% produção por 4t | 🟢 ok |
| 5 | Vírus | 70k | 12t | atrasa naves +16t | 🟢 ok |
| 6 | Forjar Ordem | 100k | 6t | **TODAS as frotas recuam** | 🔴 forte/barata demais |
| 7 | Roubo de Tecnologia | 150k | 16t | copia 1 tech | 🟢 ok (Fase 1 arrumou) |
| 8 | Boatos | 200k | 8t | **−15 moral** (≈ −4,5% prod) | 🔴 caríssima, efeito ínfimo |
| 9 | Intrigas | 280k | 10t | **−30 moral** (≈ −9% prod) | 🔴 caríssima, efeito ínfimo |
| 10 | Suborno | 380k | 12t | −50% da contra-espionagem | 🟢 ok |
| 11 | Isolamento | 500k | 14t | não recebe defesa por 8t | 🟢 ok (recém corrigida) |

**Moral:** 0–200, afeta SÓ a produção por `×(0,7 + 0,003×moral)`. Moral 100 = normal.
Então −15 de moral = só **−4,5%** de produção. −30 = **−9%**.

---

## Problemas identificados

### 🔴 1. Boatos e Intrigas são as MAIS caras e as MENOS úteis
São as sabotagens #8 e #9 em custo (200k e 280k plut), mas mexem só na **moral**, que
afeta só a produção num fator minúsculo (−4,5% e −9%). Ninguém racional gasta 280k plut
pra tirar 9% da produção por alguns ticks. **Estão mortas na prática.**

### 🔴 2. Forjar Ordem é forte demais pelo preço
Por 100k plut (meio do caminho) faz **TODAS** as frotas do alvo recuarem — cancela um
ataque inteiro ou tira toda a defesa dele. Devia custar mais ou ser limitada.

### 🟡 3. Explosão de Mina é fraca demais
Zera a produção de roid por **1 tick** só. Por 6k é barata, mas o efeito é quase nulo
(perde 1 tick de mineração). Serve só como tutorial/missão.

### 🟡 4. Curva de custo tem buracos
De Vírus (70k) pula pra Forjar Ordem (100k) e Roubo de Tech (150k), depois Boatos (200k).
O valor não acompanha o impacto — Boatos custa 3× o Vírus e faz muito menos.

---

## Propostas de melhoria

### A. Dar impacto real à moral (conserta Boatos + Intrigas)
A moral hoje é fraca porque só multiplica produção num fator pequeno. Duas saídas:
- **A1 (simples):** fazer a moral afetar também o **poder de fogo** no combate (moral
  baixa = naves atiram pior). Aí derrubar 30 de moral antes de atacar vira estratégico.
- **A2 (barata):** se não quiser mexer na moral, **baratear** Boatos/Intrigas (ex:
  40k/70k em vez de 200k/280k) e aumentar o dano de moral (−25/−50).

### B. Equilibrar Forjar Ordem
- Subir o custo pra ~250k **ou** limitar: só faz recuar frotas que estão **a caminho**
  (outbound), não as que já estão guarnecendo/defendendo. Assim cancela ataque mas não
  desmancha a defesa inteira.

### C. Reforçar Explosão de Mina
- Zerar a produção de roid por **2–3 ticks** (não 1), ou reduzir custo e manter como
  "sabotagem de novato" barata que atrapalha mineração.

### D. Novas sabotagens que FALTAM (do bgn, viáveis sem mexer no combate)
Aproveitando as categorias da Fase 1, dá pra adicionar operações baratas e úteis:
- **Sabotagem de Capacidade Operacional** (Insecta): reduz % da produção de naves —
  simples, não mexe no motor de combate.
- **Corrupção de Dados** (c-Mech): zera parte do progresso de uma pesquisa em andamento.
- **Guerra Econômica** (Rakshasa): desvia parte da renda de mineração por X ticks.

### E. Diminishing returns já entrou (Fase 1)
Repetir a mesma sabotagem no mesmo alvo em 20t já rende −25% por repetição. ✅

---

## Recomendação priorizada (do mais fácil/impactante)

1. **Baratear Boatos/Intrigas + aumentar o dano de moral** (A2) — 10 min, destrava 2 sabotagens mortas.
2. **Limitar Forjar Ordem** a frotas outbound (B) — tira o abuso sem matar a sabotagem.
3. **Explosão de Mina: 2–3 ticks** (C) — torna útil.
4. (Depois) **moral afeta combate** (A1) — muda o jogo, mas precisa mexer no `combat.ts`.
5. (Depois) novas sabotagens (D).

Quer que eu aplique os itens 1–3 agora (rápidos e de baixo risco)?
