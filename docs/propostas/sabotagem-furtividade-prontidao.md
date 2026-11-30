# Proposta: Sabotagem por Furtividade × Prontidão (fiel ao original)

> Substitui a regra atual (sabotagem disputa AE × CE, os mesmos agentes da espionagem)
> pelo sistema ORIGINAL do GW/Planetarion: **furtividade** (do sabotador) × **prontidão**
> (do alvo), com defesa anti-sabotagem PRÓPRIA (guardas + centros de segurança).
> Fonte: docs/tabelas-archive/prontidao-furtividade-planetarion.md. Feita em 29/11/2026.

## Por que mudar

Hoje sabotagem usa AE (ofensivo) × CE (defensivo) — os mesmos agentes da espionagem.
Reclamação dos players (procede e tem respaldo no original): quem investe em espionagem
sabota de graça, e quem se protege de espiões fica imune a sabotagem. No original eram
**dois sistemas separados**: CE defendia espionagem; **prontidão** defendia sabotagem.

## O modelo (adaptado ao GW, que não tem população/salários)

Mantemos a essência do original, cortando o que o GW não tem (pop em segurança, salário
por tick). Ficam **2 atributos novos** por planeta e **2 construções/treinos**.

### Atacante — FURTIVIDADE (stealth)
- Cada planeta tem `furtividade` (0..max). **Max depende da raça** (ver tabela abaixo).
- **Sobe** sozinha todo tick, em direção ao max (recuperação por raça).
- **Desce** a cada sabotagem enviada: `−5 − int(agentes×0,5)`.
- Furtividade baixa demais → sabotagem bloqueada ("agentes se recusam a operar").

### Defensor — PRONTIDÃO (alertness)
- Cada planeta tem `prontidao` (base **50**).
- **Max de prontidão** sobe com:
  - **Guardas de segurança** (treináveis): razão guardas/roids, limite **15:1**, dá até +75.
  - **Centros de Segurança** (construção): cada um **+2,75%**.
- **+20 instantâneo** quando é sabotado com sucesso (anti-repetição nativo).
- **Decai** a cada tick de volta ao normal (1 a 5 por tick) — o +20 some com o tempo.

Fórmula do max (simplificada, sem pop):
```
prontidao_max = (50 + 5×min(guardas/(roids+1), 15)) × (1 + centros×2,75/100)
```

### Número de agentes
- A sabotagem passa a mandar **N agentes** (mín. 5). Mais agentes = mais efeito, mais
  risco. Hoje a sabotagem não tem isso — manteríamos simples: **fixo em 5** no começo,
  ou deixar o jogador escolher depois.

### Resolução (a fórmula de sucesso)
```
nova_furtividade = furtividade_atacante − 5 − int(agentes×0,5)
SUCESSO se:  rand(1..9) + nova_furtividade − prontidao_alvo  >  1
```
- Se FALHA: o alvo tem chance de **matar os agentes** enviados (perda extra pro atacante).

## Tabela de furtividade por raça (proposta, ajustável)

| Raça | Furtividade máx | Recuperação/tick | Observação |
|---|---|---|---|
| Rakshasa | 110 | +8 | os espiões/saboteurs natos (invisíveis) |
| Daharan | 95 | +6 | inteligência forte |
| Humanos | 85 | +5 | equilibrado |
| Mech | 80 | +5 | foco em tech |
| Insecta | 75 | +4 | foco em enxame/combate |

(No original a defesa — prontidão — é igual pra todos na base 50; a vantagem racial fica
na FURTIVIDADE ofensiva. Dá pra dar à Rakshasa/Daharan bônus defensivo também se quiser.)

## O que muda no código

### 1. Schema (migration)
```prisma
model Planet {
  // ...
  stealth      Int @default(85)  // furtividade atual (ofensiva)
  alertness    Int @default(50)  // prontidão atual (defensiva anti-sabotagem)
  securityGuards Int @default(0) // guardas de segurança treinados
}
```
- Centros de Segurança podem ser uma **construção** nova na árvore (conta via `tech`),
  ou um `Int` próprio. Preferência: construção, pra reusar o sistema de build que já existe.

### 2. sabotage.ts — nova `sabotageChance`
Troca `spySuccessChance(AE, CE, ...)` por:
```ts
function sabotageSuccess(stealth, agents, alertness) {
  const newStealth = stealth - 5 - Math.floor(agents * 0.5);
  return (rand(1,9) + newStealth - alertness) > 1; // booleano, não probabilidade
}
```
- `executeSabotage`: ao lançar, desconta a furtividade do atacante; se `stealth` muito
  baixa, bloqueia. Ao ter sucesso contra o alvo: `alertness += 20`.
- Remove o uso de AE/CE da sabotagem (CE volta a ser SÓ espionagem).

### 3. tick.ts — recuperação por tick
- `stealth` sobe em direção ao max (por raça) a cada tick.
- `alertness` decai em direção ao `alertness_max` (calculado de guardas+centros) a cada tick.
- Pode entrar junto do `decayAndClampMorale` (já roda a cada N ticks).

### 4. Inteligência / Construções (UI)
- Novo treino: **Guardas de Segurança** (como os agentes, custo + tempo).
- Nova construção: **Centro de Segurança** (árvore de Sabotagem/Defesa).
- Ficha do planeta e espionagem (Agente Padrão) passam a mostrar **prontidão** do alvo
  (o original já fazia isso).

### 5. Calculadora de Sabotagem (ferramentas)
- Atualizar pra prever sucesso por furtividade × prontidão × nº de agentes.

## Esforço estimado
- Migration + 3 campos: baixo.
- Lógica de sucesso + recuperação por tick: médio (é o coração).
- Treino de guardas + construção centro + UI: médio.
- Total: ~1 sessão de trabalho. Dá pra fazer em fases (1º a fórmula + campos, depois UI).

## Decisões pendentes (pro round decidir)
1. Nº de agentes: fixo em 5, ou o jogador escolhe?
2. Centros de Segurança: construção na árvore ou campo próprio?
3. Dar bônus DEFENSIVO de prontidão a alguma raça (Rakshasa/Daharan), ou só ofensivo?
4. Manter as categorias/bônus raciais da Fase 1 (bgnweb) junto, ou substituir por isto?
5. Migrar no meio do round atual ou só no próximo reset?
