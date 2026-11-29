# Espionagem / Contra-Espionagem — canon recuperado (manual oficial)

> Fonte: manual oficial do Galactic Wars original, snapshot archive.org
> `web.archive.org/.../galacticwars.com.br/?ref=manual.php` (2008-06-18), seção Inteligência.
> Recuperado pelo browser interno (o WebFetch bloqueia web.archive.org).

## Agentes de inteligência (oficial)

- **Informantes** — fornecem a RAÇA de todos os planetas de uma galáxia escolhida.
- **Coordenadores de Operação (co)** — **determinam a eficiência das espionagens**.
  *"Quanto mais coordenadores maior a chance de se espionar um alvo. A quantidade de
  roids também influencia, quanto mais roids você tiver, menos eficiência terá."*
  → No nosso código isso é o **AE** (força de espionagem).
- **Contra-Espionagem (ce)** — impede ser espionado. *"Funciona no mesmo esquema dos
  Coordenadores de Operação, porém ao invés de fornecer eficiência para espionar,
  fornece para não ser espionado."* **Rakshasa: +30% de eficiência em CE.**
  → É o nosso **AC/CE**.

### Os 4 tipos de missão (= nossos P/M/T/D)
- **Agente Padrão (ap)** = **P** — naves (qtd), recursos, moral, prontidão contra sabotagem.
- **Agente Militar (am)** = **M** — QUAIS naves e quantidade + até onde evoluiu em tech.
  (naves Rakshasa não aparecem, exceto roiders.)
- **Agente de Transmissão (at)** = **T** — notícias/tráfego do alvo nos últimos ticks.
- **Agente Duplo (ad)** = **D** — naves em CADA frota do alvo + TEC de chegada/retorno.
  **Os agentes duplos conseguem ver as naves Rakshasa (invisíveis).**

## A fórmula exata (co × ce)
A fórmula numérica NÃO foi publicada (ficava no servidor). O que o manual garante:
- chance de espionar **sobe com os co (AE)** do atacante;
- **cai com os roids** do alvo;
- os **ce (AC)** do alvo puxam a chance pra baixo, no mesmo esquema;
- Rakshasa tem +30% de CE.
→ **A nossa fórmula atual `AE³/(AE³+AC³)` com escala por roids e +30% Rakshasa está
FIEL ao que o manual descreve.** (O expoente cúbico é escolha nossa de balanceamento;
o original pode ter sido mais suave, mas a direção está certa.)

## Espionagem "anônima" (sem mostrar a coordenada do espião)
**O manual NÃO descreve espionagem anônima.** Pelo contrário, na seção Notícias:
> *"Espionagem: aqui são listados todos os agentes inimigos enviados contra o seu planeta."*
Ou seja, no canon o alvo **sempre** era avisado de que foi espionado.

O que existe e pode ter gerado a lembrança de "não aparecia a coordenada":
1. **Justificativa narrativa:** *"os agentes enviados são da mesma raça, podendo passar
   despercebido"* — isso explica por que dá pra espiar outras raças, não que o espião
   fique oculto.
2. **Invisibilidade Rakshasa:** as naves Rakshasa não aparecem no tráfego/relatório (só
   roiders); pra vê-las, precisa de **Agente Duplo**. Isso é sobre NAVES, não sobre a
   origem do espião.

→ Conclusão: no original a coordenada do espião **aparecia** (hoje o nosso jogo já faz
isso: a notícia de espionagem mostra a coord de quem espionou). Se a galera quer uma
espionagem **anônima** de verdade, seria uma FEATURE NOVA (não um resgate do canon) —
ex.: um tipo de agente/especialização que oculta a origem. Decidir com o usuário.

## Outros números úteis achados no mesmo manual/guia
- Roid rende **200/tick** (versão do manual; nosso jogo usa 250 — decisão nossa).
- Perde-se **até 15% dos roids por tick** num ataque mal defendido + **1% a cada 24 ticks** (decaimento natural).
- Proteção de novato: **72 ticks**. Fundo fecha: round 1200→tick 1000.
- Pontuação: 50 pts por agente de inteligência; pesquisa/construção = evoluções² × 200.
