# Análise — Proposta bgnweb de reforma da Inteligência (fórum t=38)

> Proposta de 5 partes do bgnweb. Reforma grande do sistema de inteligência/espionagem/
> sabotagem, com **especialização por raça**, novas sabotagens, vulnerabilidades críticas,
> operações conjuntas e contraespionagem. Fundamentada nos 5 livros do GW.
> Análise feita em 29/11/2026 pela IA (Jah), comparando com o código atual.

## O que a proposta pede (resumo)

### 1. Especialização por raça (o coração da proposta)
Cada raça ganha **+50% ataque / +50% resistência** na sua especialidade + bônus complementares:

| Raça | Especialidade | Bônus complementares |
|---|---|---|
| **c-Mech** | Armamentos | +30% vírus/tech, +30% resist tech, +20% resist geral. **Vulnerabilidade crítica**: quando a sabotagem fura, efeito dobra (−40% em vez de −20%) |
| **Daharan** | Escudos/fuselagem | +30% inteligência, +25% todas sabotagens, +50% vs ocultação |
| **Insecta** | Capacidade operacional | +30% saturação/infiltração, +30% resist desorganização |
| **Rakshasa** | Ocultação | +30% roubo de recursos, +30% ocultar autoria |
| **Humanos** | Enganação/desinformação | +30% Forjar Ordem, +25% verificação |

**Regra-chave:** bônus **não acumulam** — vale só o maior aplicável.

### 2. Novas sabotagens militares (afetam o COMBATE)
- **Artilharia Naval**: −20% tiro do alvo por 3t (c-Mech crítico: −40%)
- **Escudos Defensivos**: −20% fuselagem por 3t (Daharan especialista)
- **Capacidade Operacional**: −15% das naves "não participam" do combate (Insecta)
- **Sistemas de Precisão**: −25% dos bônus de tiro contra classes específicas
- (+ vírus de pesquisa, corrupção de dados, vírus de operações secretas, etc.)

### 3. Outros princípios
- Operações **conjuntas** (vários players pequenos somam força contra um grande)
- **Não acumular** a mesma sabotagem infinitamente (diminishing returns)
- Roubo de Tecnologia **não destrói** a tech do alvo (só copia) — hoje destrói
- Contraespionagem dá informação (quem sem CE não vê quem sabotou)

---

## Comparação com o CÓDIGO ATUAL

### O que já existe e é compatível
- ✅ 11 sabotagens com pesquisa+construção (árvore de tech)
- ✅ Chance de sucesso disputa AE×CE (fórmula cúbica) — a proposta mantém esse espírito
- ✅ Cooldown entre sabotagens (hoje 5 ticks)
- ✅ Rakshasa já tem +30% em espionagem/CE; só os Roiders aparecem no radar
- ✅ Efeitos temporários (proddebuff) já existem no motor (planetEffect)

### O que NÃO existe e exigiria trabalho
- ❌ **Bônus/resistência de sabotagem por raça** — hoje a chance não olha a raça do sabotador (só a do alvo, via CE). Precisa de uma tabela raça×categoria.
- ❌ **Sabotagens que afetam o COMBATE** (tiro/fuselagem/participação) — hoje nenhuma sabotagem mexe nos atributos de combate. O motor (`combat.ts`) teria que ler debuffs de tiro/fuselagem por planeta. **É a parte mais trabalhosa.**
- ❌ **Vulnerabilidade crítica do c-Mech** (efeito dobra) — lógica nova de "sucesso crítico".
- ❌ **Operações conjuntas** (somar força de vários sabotadores) — hoje cada sabotagem é individual.
- ❌ **Diminishing returns** (sabotagem repetida rende menos) — hoje não há.
- ❌ Roubo de Tecnologia preservar a tech do alvo — hoje `tl[stolen] -= 1` DESTRÓI. Mudança fácil (1 linha).

---

## Veredito técnico (dificuldade de implementar)

### 🟢 FÁCIL (1-2h cada, baixo risco)
1. **Roubo de Tecnologia não destruir** a tech do alvo (princípio 7 do bgn) — tirar o `-= 1` do alvo. 1 linha.
2. **Bônus racial simples na CHANCE** de sabotagem — multiplicar o AE efetivo por 1.25/1.5 conforme raça×categoria. Encaixa na fórmula atual sem mexer no motor.
3. **Diminishing returns** — guardar nº de sabotagens recentes do mesmo tipo no alvo e reduzir o efeito.

### 🟡 MÉDIO (meio dia cada)
4. **Resistência racial** (c-Mech +20% geral etc.) — tabela raça×categoria aplicada no spySuccessChance.
5. **Vulnerabilidade crítica c-Mech** — chance de "crítico" que dobra o efeito, com compensação na chance total.

### 🔴 DIFÍCIL (dias, mexe no motor de combate)
6. **Sabotagens de combate** (Artilharia/Escudos/Operacional) — o `combat.ts` precisa ler um debuff de tiro/fuselagem/participação por planeta e aplicar no cálculo. É a feature central da proposta e a mais cara.
7. **Operações conjuntas** — somar sabotadores num efeito único; muda o modelo de 1-sabotador-por-ordem.

---

## Recomendação

A proposta é **excelente de design** (bem fundamentada, equilibrada em princípios), mas é **grande demais pra implementar de uma vez** — são semanas de trabalho com risco alto no motor de combate.

**Sugestão de faseamento:**
- **Fase 1 (barato, alto valor):** bônus/resistência racial na chance de sabotagem + Roubo de Tecnologia preservar a tech + diminishing returns. Já dá "especialização por raça" sem tocar no combate.
- **Fase 2 (depois):** 1 sabotagem de combate piloto (ex: Artilharia Naval = −tiro) pra testar o motor lendo debuffs.
- **Fase 3:** operações conjuntas e o resto.

Responder pro bgn: elogiar a proposta, dizer que é faseável, e propor começar pela Fase 1 (especialização racial na chance), que entrega a essência sem reescrever o combate.
