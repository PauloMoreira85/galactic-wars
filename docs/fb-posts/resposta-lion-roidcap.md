Fala, Lion. Testes certíssimos — confirmando tudo pelo código:

**Roidcap (captura por tick)**
Exatamente como você mediu:

    captura = 15% × √(valor do alvo ÷ valor do ataque)   · teto 15% · PISO 5%

Teto 15% confirmado. **Um ajuste no piso: é 5%, não 2%** — overkill extremo nunca cai abaixo de 5% por tick. Os dois últimos casos da sua tabela (que deram 2%) agora travam em 5%. O resto bate linha por linha.

**A frase do manual saiu invertida mesmo.** O certo é o que você mediu: **mais ataque REDUZ o percentual** (o ataque está embaixo, no divisor). Vou corrigir o texto do manual. Overkill = saque menor por tick (mas você destrói mais naves). Menos ataque relativo = percentual maior, até o teto.

**O que entra no "valor do alvo" (defesa)**
Não é só naves de combate — é a **pontuação TOTAL do planeta alvo**:
- naves (base + todas as frotas dele)
- estoque guardado (M+C+P) ÷ 100
- roids iniciados × 250
- agentes × 50
- pesquisas/construções: nº² × 200

**+ a pontuação de combate das frotas ALIADAS que vieram defender (guarnição).**

Ou seja: a pontuação dele conta mesmo com a base vazia — por isso um planeta grande/bem pesquisado segura mais o saque mesmo sem frota parada. Entra roids, recursos, agentes e tech, igual à razão do Planetarion.

**O que entra no "valor do ataque"**
Só a **frota enviada** (somando todos os atacantes do mesmo bando), e só **naves de combate** — roider NÃO conta. Frota só de roiders tem valor de combate 0 → cai no teto (15%).

**Ficar ou retirar a frota:** como só contam as naves presentes + a pontuação do planeta na defesa, deixar frota defendendo aumenta o valor do alvo e derruba o percentual do atacante; retirar baixa o valor e o atacante captura mais (até o teto/piso). Você entendeu exatamente certo.

**Piso de 50%:** esse é outro número — é a regra de **ALCANCE de ataque** (só pode atacar quem tem ≥50% da sua pontuação), não um piso da razão do roidcap. São coisas separadas.

**Pontuação (confirmado)**
- agente pronto: **50** ✓
- nave: **(M+C)×0,1 + P×0,075** (as naves da tabela custam 0 de plutônio, então na prática é (M+C)/10) ✓
- roid: **250** ✓
- estoque: **1 ponto a cada 100** (M+C+P somados) ✓
- **tecnologia: SIM, conta** — é `nº de evoluções² × 200` (pesquisas + construções concluídas). Cresce ao quadrado, por isso o salto de +10.400 quando duas terminaram juntas. Esse era o trecho entre colchetes que ficou pela metade na minha resposta anterior, desculpa — a regra é essa.

**Imposto:** fechado, mantenho **só sobre os roids** e deixo escrito na tela da galáxia. Mina continua sendo renda garantida de quem pesquisou.

**Perfil claro/escuro:** boa, vou implementar o toggle de tema.

Valeu demais pelos testes, Lion — teu relatório é ouro. Abraço.
