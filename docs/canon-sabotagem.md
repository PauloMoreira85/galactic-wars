# Sabotagem — o que o archive.org revelou (e o que não)

Varredura feita em dez/2026 no web.archive.org sobre o Galactic Wars original
(`galacticwars.com.br` e `testes.galacticwars.com.br`, 2004–2010).

## Conclusão curta
**A lista detalhada de sabotagens do original (tipos, custos, efeitos, durações)
NÃO foi arquivada.** As páginas que a continham exigiam login — o archive só
guardou a tela "você não está logado":
- `sabotagem.php` (2004) → tela de login
- `toolkit/sabocalc.php` (calculadora de sabotagem, 2008) → login
- `toolkit/bc/bc.php` (Base de Conhecimento) → redireciona pra login
- `toolkit/espionagem.php` → login
- Fóruns (`forum.wars.com.br`, `forum.galacticwars.com.br`) → sem captura
- Web/Google → nada do original (só a recriação atual)

## O que o canon arquivado CONFIRMA (manual 2008 + guia 2010)
Fontes: `manual_full_2008`, `guia_2010` (salvos no scratchpad da sessão).

1. **Sabotagem era mecânica central.** Manual: *"Você precisará de recursos para
   construir, pesquisar, produzir naves, treinar espiões e realizar sabotagens."*
   Havia uma **"calculadora de sabotagem"** listada nas Ferramentas.

2. **Prontidão contra sabotagem existia no alvo.** O **Agente Padrão (ap)** da
   espionagem revelava *"a quantidade de naves, recursos, moral e **prontidão
   contra sabotagens** do planeta alvo"*. Ou seja, o alvo tinha um atributo de
   resistência a sabotagem (hoje modelamos isso via CE / contra-espionagem).

3. **Duas sabotagens nomeadas no canon** — e AMBAS já existem no nosso código
   (`server/src/game/sabotage.ts`):
   - **"Forjar ordem"** — guia 2010 (seção Hangar): *"A sabotagem Forjar ordem irá
     influenciar no Hangar, se você for sabotado a frota no hangar voltará à base
     e estará suscetível a perdas."*
     → nosso `forjar_ordem`: "Faz TODAS as frotas do alvo recuarem". ✅ FIEL.
   - **"Intrigas Internas"** — guia 2010 (seção Moral): *"Ser sabotado por Intrigas
     Internas — Perda de 5 pontos na moral."*
     → nosso `intrigas`: "derruba a moral do alvo em 60". ⚠️ ver divergência.

## Divergência canon × código atual
- **Intrigas Internas:** no ORIGINAL tirava **5 de moral** (valor canônico exato).
  No nosso código tira **60**. O original usava escala de moral 0–100 com variações
  pequenas (ex.: terminar pesquisa = +2, criar frota = +10, perder cargo = -10).
  Nossa escala parece mais agressiva. **Decisão de balanceamento** — se quisermos
  fidelidade ao número, Intrigas = -5; se quisermos impacto de jogo, manter alto.
  (Não alterado automaticamente — é escolha de design.)

## O que NÃO é canon (expansão nossa, legítima)
O original TINHA sabotagens, mas só "Forjar Ordem" e "Intrigas Internas"
sobreviveram no archive. As demais 9 do nosso código são expansão nossa e **não
contradizem** o canon (não há fonte que as negue nem confirme):
Explosão de Mina, Blackout Industrial, Roubo de Recursos, Vazamento Radioativo,
Vírus Industrial, Roubo de Tecnologia, Boatos, Suborno de Agentes, Isolamento Militar.

## Números do canon úteis (do mesmo manual/guia, p/ coerência)
- Moral original: escala pequena. +2 pesquisa/construção, +10 criar frota,
  +1/tick por planeta atacado com sucesso, +1 por roid iniciado; −1 a cada 5 ticks,
  −10 perder cargo de comandante, **−5 Intrigas Internas**.
- Produção: roid rende **200/tick** (nosso código usa 250 — decisão nossa).
- Proteção de novato: 72 ticks. Perde até 15% roids/tick atacado + 1% a cada 24 ticks.
