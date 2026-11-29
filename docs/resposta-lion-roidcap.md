# Resposta ao relatório do Lion — limite de captura, recuo, bugs e dúvidas

Lion, obrigado pelo relatório — é o tipo de análise que faz o jogo melhorar rápido. Fui no código conferir cada ponto. Resumo: **você está certo no principal, e de quebra achei a causa exata de dois "bugs" que você levantou.** Segue item a item.

---

## 1–2. Limite de captura: o problema é real e a causa é essa

Fui na fórmula do servidor (a Calculadora usa a MESMA — não há divergência entre elas). Hoje ela é:

- `R = pontuação de combate do ataque ÷ pontuação de combate da defesa` (só naves de combate; roiders de fora, como você notou)
- `R ≤ 3` → **15%** (teto)
- `R` entre 3 e 20 → cai linear até **5%** (piso)
- `R ≥ 20` → **5%**

Ou seja: **quanto mais forte a defesa presente, menor o R, e MAIOR o cap.** Defender o planeta literalmente aumenta o % de roids que o atacante leva. Confirmei rodando os números:

| Cenário | Cap atual |
|---|---|
| Sem defesa (ataque grande) | 5% |
| Defesa igual ao ataque | 15% |
| Defesa 2× o ataque | 15% |
| Ataque 5× a defesa | 13,8% |
| Ataque 20× a defesa | 5% |

Isso bate exatamente com o que você mediu em campo: com a frota em casa você perderia ~16 roids; recuando, 6. **A regra está invertida em relação à intenção.** Recuar é quase sempre melhor, como você mostrou.

### Sua proposta (inverter a curva: novo = 20% − atual)

Rodei a sua proposta na fórmula e ela resolve o problema:

| Cenário | Atual | Proposta |
|---|---|---|
| Sem defesa | 5% | **15%** |
| Defesa igual | 15% | **5%** |
| Ataque 5× def | 13,8% | **6,2%** |
| Ataque 20× def | 5% | **15%** |

Com isso: **aumentar a defesa presente nunca eleva o cap**, e o teto de 15% só aparece quando o ataque é muito superior (ou não há defesa). É exatamente o comportamento canônico esperado — defender protege, recuar expõe. Seus testes (62%→99% dos cenários em que ficar passa a ser mais barato) batem com a lógica.

**Veredito:** concordo com a inversão. Vou aplicar `novo = CAP_MIN + CAP_MAX − atual`, mantendo os mesmos pontos de inflexão (R=3 e R=20), que é equivalente ao seu "20% − atual" com o piso/teto 5–15%. Antes de subir, quero rodar os teus cenários no meu simulador do próprio motor pra confirmar que não quebra nada em casos extremos (defesa 1/8, roiders pesadas). Os efeitos colaterais que você listou (planeta sem frota exposto a 15%, dono dormindo, coalizões aumentando R) são reais e **aceitáveis** — é o preço de fazer a defesa valer a pena; a proteção dos fracos continua no escudo de novato + alcance de 50%.

---

## 5. Os dois "bugs" do limite — achei a causa

**Tick 1033, 2 Heras contra alvo de 6 roids sem naves → 15%.** Não é regra especial: **a Hera é roider.** O cap usa só a pontuação de COMBATE, e roider não conta. Então o teu ataque tinha pontuação de combate = **0**; com defesa também 0, o cálculo vira `max(1,0)/max(1,0) = 1`, que é `R ≤ 3` → **15%**.

**Ticks 1095/96, você sem defesa atacado por frota grande → 5%.** Mesma fórmula: ataque de combate grande ÷ defesa ~0 → R gigante → **5%**.

Ou seja, os dois resultados são a MESMA fórmula; o "15% com 2 Heras" é um efeito colateral de atacar só com roiders (score de combate zero). Com a inversão da curva, isso se resolve sozinho: **sem defesa passa a ser 15% sempre**, independente do tamanho do ataque. Ótimo achado — foi o que me deu a pista.

**Central de Inteligência (descrição x Agente Padrão):** vou revisar o texto — a espionagem realmente exige o Agente de Espionagem (AE)/Padrão; a descrição está incompleta. Corrijo.

---

## 4. Aviso de recuo

Implementei em 26/11 e reforcei depois: quando um ataque **recua ou é zerado**, agora chega notícia **pro alvo e pros planetas que estão defendendo** ("o ataque recuou — sua defesa já pode recuar"). Também corrigi um bug relacionado: uma frota de defesa que **acabou de partir** recebia esse aviso no mesmo tick (falso positivo) — já ajustado.

Sobre a Andromeda (130 naves no tick 1060 que não aparecia no Tráfego): se a frota era **100% invisível** (raça Rakshasa, naves invisíveis), ela **não aparece no radar de propósito** — e, pela mesma regra, o recuo dela também não gera aviso (senão vazaria que havia uma frota invisível). Se não era Rakshasa, me manda o tick/coordenada que eu investigo o caso específico.

---

## 6. Dúvidas (todas conferidas no código)

- **Roider paralisado pelo PEM ainda rouba?** **Não.** A capacidade de saque usa só as naves ATIVAS; paralisadas ficam de fora.
- **O combate real arredonda o cap como a Calculadora?** **Sim**, usam a mesma função. A cota do tick é `floor(total de roids × cap%)`, repartida entre os recursos sem perder nada pro arredondamento.
- **Atacar cancela o escudo de novato?** **Não.** Atacar não remove a sua proteção; o código só impede atacar um alvo protegido. (Sair da proteção é só pelo tempo/tick.)
- **Tecnologias e agentes contam pontos?** **Sim.** Agentes = 50 pts cada; pesquisas+construções concluídas = nº²×200; mais naves, estoque e roids (250 cada).
- **O imposto incide sobre as minas?** Não existe "mina" separada no jogo — **a produção do planeta É a dos roids** (250/tick por roid). O imposto incide sobre essa produção, que é toda a produção que existe. Então está correto: ele pega % de tudo que o planeta produz.

---

## 7. Sugestões de interface — aceitas

- **Confirmação no Mercado Negro (mostrando o destino da troca) e no início de roids (mostrando o tipo):** boa, evita o erro que você teve. Vou colocar.
- **Na tela de Frotas, dizer ANTES do envio por que o alvo está fora de alcance:** também vou fazer — mostrar "fora de alcance (pontuação < 50% / sob proteção / aliado)" direto na prévia do envio.

---

**Resumo do que vou aplicar:** inverter a curva do cap (defender protege), corrigir o texto da Central de Inteligência, confirmações no Mercado Negro e início de roids, e o motivo de "fora de alcance" na prévia de envio. A inversão do cap muda o balanceamento do jogo todo, então sobe depois de eu rodar seus cenários no motor pra não quebrar casos extremos. Valeu demais pelo trabalho, Lion. o7
