# 💬 PROPOSTA PRA DISCUTIR — "Catch-up": quem entra tarde evolui mais rápido

Comandantes,

Surgiu uma ideia muito boa de um de vocês e eu quero debater **antes** de implementar, porque mexe no equilíbrio do jogo. Topo ouvir a galera.

---

## 🎯 O problema

Quem entra num round já adiantado — tick 300, 400, 500… — **nunca tem chance** contra quem começou no tick 0. Os veteranos já acumularam roids, tecnologia e frota desde o início, e o novato evolui na mesma velocidade que eles. Resultado: entrou tarde = vira farm = desiste.

Isso machuca principalmente jogador novo (que é quem a gente quer trazer).

## 💡 A ideia

Dar pra quem entra atrasado um **bônus de recuperação (catch-up)**: ele **produz recursos e evolui pesquisas/construções mais rápido**, proporcional a quão tarde entrou. O bônus é **congelado no momento que ele entra** (não cresce depois).

## 🧮 Eu simulei os números (round de 1000 ticks)

Primeiro testei a versão "ingênua" (bônus = % do round que já passou). **Deu problema:** quem entrava pouco atrasado (tick 100) com o bônus **ULTRAPASSAVA o veterano** — ou seja, viraria apelão. 🚩

Aí ajustei: o bônus só vale pra quem entrou **mesmo atrasado** (depois de 20% do round), é mais suave, e tem **teto**. Com isso os números ficaram assim:

| Entrou no tick | Sem catch-up (hoje) | COM catch-up | Bônus |
|---|---|---|---|
| 100 (10%) | 93% do veterano | 93% (sem bônus) | +0% |
| 300 (30%) | 74% | **80%** | +12% |
| 500 (50%) | 54% | **71%** | +37% |
| 700 (70%) | 35% | **49%** | +50% (teto) |
| 900 (90%) | 14% | 19% | +50% (teto) |

*(% = força do jogador comparada a quem começou no tick 0.)*

**O que esses números dizem:**
- ✅ **Adianta de verdade** — quem entra na metade do round sai de 54% pra 71% do veterano. Dá pra brigar.
- ✅ **Não vira apelão** — ninguém passa quem começou no tick 0. O catch-up dá **chance**, não vantagem.
- ✅ Quem entra pouco atrasado (até ~20%) não ganha nada — e não precisa, já está perto.
- ⚠️ Quem entra faltando 100 ticks pro fim ainda fica pra trás. Isso é esperado — não tem milagre em 100 ticks.

## ⚙️ É viável?

**Sim, e é tranquilo de fazer.** O jogo já sabe em que tick cada planeta entrou e quanto dura o round. O bônus entra em 2 lugares: **produção dos roids** e **tempo de pesquisa/construção**. Não precisa resetar nada, não afeta round em andamento.

---

## ❓ O que eu quero saber de vocês

1. **Acham que precisa mesmo?** Quem já entrou tarde, sentiu isso na pele?
2. **A força está boa?** (meta: quem entra no meio chega a ~70% do veterano — suficiente pra brigar sem ser injusto com quem jogou desde o começo)
3. **O bônus deve valer o round todo, ou sumir quando o cara "alcança" a média da galáxia?**
4. **Deve acelerar o quê?** Produção + pesquisa/construção? Também treino de agente?
5. Algum risco que vocês enxergam de alguém **abusar** disso? (ex: entrar de propósito tarde?) — na minha conta não compensa, porque mesmo com bônus você fica atrás, mas quero ouvir.

Comentem aí 👇 Se a galera curtir e a gente fechar os números, eu implemento.

🚀 galacticwar.com.br
