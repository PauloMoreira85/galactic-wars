# Economia: recursos e roids

Fonte: `server-src/game/constants.ts` e `tech.ts` do servidor do jogo original.

## Recursos
- Metalium (M), Carbonum (C) e Plutonium (P).
- Roids são asteroides. Cada roid é focado em 1 recurso e produz 250 desse recurso por tick (ROID_PRODUCTION_PER_TICK = 250). É sua renda passiva.
- Produzir roid: o custo é pago SEMPRE em Metalium (não importa o recurso do roid) e escala com quantos roids daquele recurso você já tem: custo = 1.000 × (roids daquele recurso + 1).
- Planeta novo começa com 10.000 de cada recurso e 6 roids (3 de Metalium, 2 de Carbonum, 1 de Plutonium).
- Limite de estoque por recurso: 30 milhões. O que passar disso é perdido.
- Existem asteroides de Carbonum e asteroides de Plutônium (tipos de roid).

## Produção pelas construções de Mineração
- Fundição de Metalium: +3.000 Metalium por tick.
- Extração de Carbonum: +3.000 Carbonum por tick.
- Reator de geração rápida: +3.000 Plutonium por tick.
- Mini aceleradores de transmutação: +25.000 Metalium por tick.
- Extração avançada: +25.000 Carbonum por tick.
- Reator residual de Plutônium: +25.000 Plutonium por tick.

## Mercado
- Mercado Negro: troca entre recursos com taxa de 25%.
- Troca com o fundo da galáxia: a taxa é definida pela galáxia (o Ministro da Economia/CG define a taxa do mercado). O mercado da galáxia pode estar aberto ou trancado.
- Cancelar uma pesquisa/construção em andamento: o reembolso é proporcional ao tempo que ainda falta (parte dos recursos é perdida).
- O Plutonium é o combustível que as frotas gastam pra viajar (e é usado pra treinar agentes e lançar sabotagens).
