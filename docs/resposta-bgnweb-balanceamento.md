bgnweb, análise excelente — fui no código conferir e você está certo em tudo.

**Conferi a premissa:** somei o custo real das 60 naves do catálogo e deu **615.750 de Metalium contra 465.860 de Carbonum** — Metalium 32,2% maior, exatamente o número que você calculou. A árvore tecnológica realmente custa M=C (equilibrada), e cada roid produz o recurso que o próprio jogador escolhe, então a produção não tem viés. Ou seja: a origem do acúmulo de Carbonum é **só o custo das naves**, como você concluiu. Diagnóstico certo.

**A fórmula é sólida.** Preserva o custo total, é simétrica (vale tanto pras naves de M quanto pras de C), não toca em nenhum atributo militar e é parametrizável. Já implementei ela no jogo exatamente como você propôs: `D = arredonda((M−C)·F/2); M−=D; C+=D`, com arredondamento "metade pra longe do zero". Testei e bate 100% com a sua tabela — Artemis 975/325, Zeus 56.500/29.500, Tanatos 5.000/7.000, Rainha 23.750/31.250, todas mantendo o total.

**Deixei DESLIGADA por padrão** (fator 0 = custos originais), porque mexer nisso no meio do round seria injusto: os jogadores já distribuíram roids e planejaram estoque pela regra atual. Concordo 100% com a sua recomendação do item 10 — isso entra no **começo de um round novo**, não ao vivo.

**Sobre validar o fator:** melhor que simular só na planilha é **rodar um round de teste com tick de 1 minuto** antes de botar num round oficial. Num round rápido dá pra ver na prática o acúmulo de Carbonum caindo (ou não) com fator 0,25 e 0,5, com os jogadores se adaptando de verdade — que é o ponto que você levantou no item 9 (não adianta validar só pelos estoques atuais, que foram formados com os custos antigos). Minha ideia:

- Round de teste 1: fator **0,25** (o conservador que você sugeriu).
- Round de teste 2: fator **0,50**, pra comparar.
- Olhar nos dois: estoque médio/mediano de cada recurso por raça, e se alguma raça (principalmente Insecta) ficou prejudicada na produção.

Se topar, posso montar esses rounds de teste e a gente compara os números reais antes de decidir o fator do round oficial. Valeu demais pela análise, tá no nível de documento de design. o7
