# Proposta — Catch-up: quem entra tarde evolui mais rápido

> Ideia de jogador: quem entra no round já adiantado (tick 300, 400…) nunca tem
> chance contra quem começou no tick 0. Dar um bônus proporcional ao atraso pra ele
> ter chance de disputar. **Viabilidade: ALTA** — tudo que precisa já existe no código
> (`createdTick` por planeta, `roundTicks` do round). Sem migration.

---

## O problema (real)

Num round longo (ex. 1000 ticks), quem entra no tick 500 começou **com metade do
round já corrido** contra adversários que vêm acumulando roids, tech e naves desde o
tick 0. Hoje ele evolui na mesma velocidade que todo mundo — ou seja, **nunca alcança.**
Resultado: entrou tarde = vira farm dos veteranos = desiste. Isso afasta jogador novo,
justo o público que vem dos posts/Instagram.

---

## A solução proposta

Um **bônus de recuperação (catch-up)** proporcional a quão tarde o jogador entrou,
aplicado em:

1. **Produção dos roids** — ele junta recursos mais rápido.
2. **Tempo de pesquisa e construção** — ele evolui a tech em menos ticks.

(Treino de agente fica de fora por ora — impacto pequeno, mantém a regra simples.)

### A fórmula (linear, com teto e congelada na entrada)

```
atraso% = createdTick / roundTicks        (quanto do round já tinha passado quando entrou)
bônus   = min(TETO, atraso% × FATOR)
```

- O bônus é **calculado 1 vez, com base no tick de entrada** (não cresce depois — senão
  quem entra no fim teria vantagem absurda).
- Quem entra no **tick 0** → bônus **0%** (ninguém pra alcançar).
- O bônus **só acelera**; nunca deixa ninguém mais lento que o normal.

### Números concretos (round de 1000 ticks, FATOR=1, TETO=60%)

| Entrou no tick | % do round já passado | Bônus de catch-up |
|---|---|---|
| 0 | 0% | +0% (normal) |
| 100 | 10% | +10% |
| 300 | 30% | +30% |
| 500 | 50% | +50% ← exemplo do jogador ✅ |
| 700 | 70% | +60% (teto) |
| 900 | 90% | +60% (teto) |

Na produção: +50% = seus roids rendem 1,5× por tick.
Na pesquisa/construção: +50% = o tempo cai ~1/3 (uma tech de 12 ticks vira ~8).

> O **teto** (ex. 60%) evita que quem entra faltando 50 ticks pro fim vire um foguete
> impossível de parar. E o bônus **decai sozinho** na prática: conforme o round avança,
> a vantagem relativa de quem está na frente diminui, e lá pro fim o catch-up já cumpriu
> o papel de dar a largada justa.

---

## Onde encosta no código (já mapeei)

- **Produção:** `tick.ts` linha ~104 — a produção já é multiplicada pela moral (`mm`).
  Multiplico também pelo `catchup`. 1 linha.
- **Pesquisa/construção:** `fleet.ts` linha ~48 — `completeTick = tick + upgradeTicks(...)`.
  Multiplico o `upgradeTicks` por `(1 − catchup)` (arredondando, mínimo 1 tick). 1 linha.
- **Função nova:** `catchupFactor(createdTick, roundTicks)` — pura, testável, sem banco.
- **Mostrar pro jogador:** um selo no topo tipo "🚀 Catch-up +50% (você entrou tarde)"
  pra ele saber que tem o bônus e não achar que é bug.

**Nenhuma migration.** `createdTick` e `roundTicks` já existem.

---

## Pontos de atenção / decisões

1. **Congela na entrada** (recomendado) — o bônus é fixado quando o jogador cria o
   planeta. Alternativa seria recalcular todo tick, mas aí quem entra no fim fica forte
   demais. Vou pelo congelado.
2. **O catch-up vale até quando?** Duas opções:
   - (a) **Round todo** — o bônus acompanha o jogador até o fim (mais generoso).
   - (b) **Some ao alcançar** — o bônus some quando a pontuação dele chega perto da
     média/mediana da galáxia (mais justo, um tiquinho mais de código).
   → Sugiro começar com **(a)**, é mais simples e já resolve. Dá pra evoluir pra (b).
3. **Interação com a proteção de novato (72t):** independente — a proteção protege de
   ataque, o catch-up acelera a evolução. Os dois juntos dão um começo decente ao novato.
4. **Valores (FATOR e TETO):** proponho **FATOR=1, TETO=60%**. Fáceis de ajustar depois
   com base no feedback da galera.

---

## Esforço
Pequeno-médio: a função + 2 pontos de aplicação + o selo na tela + um teste rápido.
Dá pra entregar numa leva só. **Sem migration, sem risco pro round em andamento.**

## Preciso de você
- Ok com **produção + pesquisa/construção** (deixo treino de agente de fora)?
- Ok com **FATOR=1 / TETO=60% / congela na entrada / vale o round todo (opção a)**?
Se topar esses defaults, eu implemento já.
