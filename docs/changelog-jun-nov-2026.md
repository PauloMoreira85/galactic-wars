# Galactic War — Linha do tempo (25/jun → 25/nov 2026)

**398 modificações** no total. Do primeiro commit (24/06) até agora. Resumo dos marcos.

---

## 🟢 Junho/2026 — Nascimento do jogo (127 commits)
O jogo foi construído do zero e alinhado ao **canon original** do Galactic War.

- **Universo:** coordenada `setor:paralelo:slot`; galáxia = par setor×paralelo (5×6 = **30 galáxias de 5 players**). Viagem por TEC (mesmo setor/paralelo mais perto).
- **Economia canônica:** roids custam sempre Metalium (1000×(n+1)), produzem 250/tick. Pontuação = naves + estoque + roids + agentes + evoluções.
- **Moral canônica:** 0–200 (começa 100); produção ×(0,7 + 0,003×moral).
- **Combate:** por classe, iniciativa, CMA, PEM; relatório com participantes por nome; "naves que sobraram sem atirar".
- **Inteligência:** agente AE (espionagem ofensiva) × AC/CE; sucesso pesado por roids.
- **Sabotagens do canon:** Boatos, Intrigas, Suborno de Agentes, Isolamento Militar.
- **Governo da galáxia:** CG + Ministros (Economia/Guerra/Diplomacia), imposto (teto 25%), fundo, mercado.
- **Radar:** esconde naves invisíveis (Rakshasa); construção de naves não vaza notícia (surpresa).
- **Avisos:** alvo é avisado de ataque/reforço a caminho; defendido avisado quando reforço chega.
- **Patrocínio/Anúncios:** painel de admin + banners (landing/jogo/round).
- **Landing BETA** com regras ao vivo.

## 🟡 Julho–Agosto/2026 — Estabilidade e marca (15 commits)
- **Nome oficial:** "Galactic Wars" → **"Galactic War"** (singular). Slogan "The Universe at War".
- **Correções críticas de travamento:** reset de round que nunca reiniciava (colisão de coordenadas), login travando por tabela gigante do Hall da Fama, landing pesada no celular → virou estática/leve.
- **UI mobile** reforçada; landing com "O que é / Como jogar".

## 🟠 Outubro/2026 — Preparação do round oficial (5 commits)
- **Tick de 1 HORA** (round canônico) + modo livre.
- **Logo nova** "GALACTIC WAR" + marketing (Meta Pixel, Discord, carrossel "Como jogar", artes de lançamento).

## 🔵 Novembro/2026 — Fase BETA com a comunidade (228 commits)
O round beta abriu e a galera começou a testar e pedir melhorias. A maior parte do trabalho.

**Conteúdo & imersão**
- **Trailers das 5 raças** (~30s, narração + batalhas) e **vídeos-história** (~1-1.5min) com trilha.
- **Mapa do universo** imersivo (galáxias espirais por IA, estrelas, rotas, tooltips) no lugar das bolas brancas.
- **Agentes com arte** dedicada — 6 tipos × 5 raças = 30 artes personalizadas.
- Produção com arte (naves e agentes na fila).

**Combate & Mech**
- Assimilação (Mech) corrigida: naves capturadas **voltam na frota** certo, sem esticar a estadia; relatório mostra o que cada lado assimilou.
- **Roidcap rebalanceado:** defesa forte roidada = recompensa maior pro atacante (15% até 3× de vantagem).
- Calculadora de combate: pontuação por lado, pontos perdidos, roidcap rápido.
- Aviso às **defesas** quando o ataque termina/recua (pode recuar a frota).

**Tráfego & Guerra**
- **Tráfego** refeito fiel ao original (por slot, "Comandante de Planeta", ataque/defesa por TEC).
- **Informação de Guerra** (MG + CG): ataques e defesas por planeta; força só pro MG.
- **Relações** no ranking: mesma galáxia / aliado / estados de combate (só pro próprio jogador).

**Galáxia & alocação**
- **Galáxia privada:** liberada pra todos, sorteada no universo (sem setores reservados), com opção de recriar as antigas.
- **Alocação junta** os jogadores (enche a galáxia antes de abrir outra) + script pra reagrupar os sozinhos.

**Outros sistemas**
- **Escudo de proteção** manual (72 ticks, 1 uso).
- **Sabotagem:** histórico, cooldown travado, avisos.
- **Alianças:** mudar nome e tag; trava anti multi-conta revista.
- **Segurança:** não vazar o AC (contra-espionagem) do alvo nas falhas.
- **Backups** (dados + código) e infra de deploy/DNS.
- Coordenadas clicáveis em todo o jogo; menu reorganizado; dezenas de ajustes de UI mobile.

---

> Resumo: **jun** = construção do jogo canônico · **jul-ago** = estabilizar · **out** = round oficial + marketing · **nov** = beta com a comunidade, polimento pesado.
