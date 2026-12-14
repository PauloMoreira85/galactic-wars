# Naves: tabela de unidades oficial

Fonte: `server-src/game/unitTable.ts` ("TABELA DE UNIDADES OFICIAL do Galactic War", dado canônico). Legenda:
- Alvos: classes que a nave consegue atingir (Ca Caça, Co Corveta, Fr Fragata, De Destroyer, Cr Cruzador, Na Nave-mãe, Ro Roider).
- Ini = iniciativa (menor atira primeiro). Agi = agilidade (maior = mais difícil de ser atingida). Varm = velocidade das armas (maior = acerta mais fácil).
- Qarm = quantidade de armas (tiros por tick). Nas roiders, Qarm = roids roubados por tick de ataque.
- Pfog = poder de fogo (dano por tiro). As naves PEM (Daharan) têm pfog 0: paralisam em vez de destruir.
- Fusel = fuselagem (quanto dano aguenta por tick). RP = resistência ao PEM (% de chance de um tiro PEM falhar).
- M/C/P = custo em Metalium/Carbonum/Plutonium. Ticks = tempo de construção. TEC = tempo de viagem dentro da galáxia.

Regras de desbloqueio (catalog.ts):
- O roider de classe mais baixa de cada raça é NATIVO: já vem liberado desde o início.
- Todas as outras naves (inclusive o roider avançado) exigem a FÁBRICA da própria classe na árvore de Naves.

## Naves da raça Humana (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | TEC | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Artemis | Caça | Corveta, Caça | 15 | 35 | 35 | 3 | 2 | 6 | 45 | 1.300 | 0 | 0 | 4 | 2 | Normal |
| Perseu | Corveta | Fragata | 37 | 25 | 32 | 6 | 3 | 15 | 55 | 2.400 | 250 | 0 | 8 | 3 | Normal |
| Ares | Corveta | Destroyer, Cruzador | 41 | 25 | 18 | 5 | 5 | 16 | 60 | 2.100 | 750 | 0 | 8 | 3 | Normal |
| Deméter | Fragata | Corveta | 53 | 28 | 40 | 5 | 5 | 45 | 65 | 3.200 | 2.500 | 0 | 12 | 4 | Normal |
| Vulcano | Fragata | Cruzador, Nave-mãe | 57 | 22 | 23 | 4 | 7 | 45 | 70 | 4.000 | 1.500 | 0 | 12 | 4 | Normal |
| Hera | Fragata | Roider | 99 | 25 | 1 | 1 | 1 | 50 | 55 | 3.200 | 1.700 | 0 | 12 | 4 | Roider |
| Tanatos | Destroyer | Caça, Corveta | 29 | 23 | 48 | 12 | 3 | 67 | 70 | 4.000 | 8.000 | 0 | 16 | 4 | Normal |
| Netuno | Destroyer | Roider | 99 | 17 | 1 | 2 | 1 | 55 | 75 | 10.000 | 2.000 | 0 | 16 | 4 | Roider |
| Hermes | Cruzador | Destroyer, Fragata | 75 | 13 | 22 | 10 | 17 | 180 | 70 | 15.000 | 10.000 | 0 | 20 | 5 | Normal |
| Apolo | Cruzador | Corveta | 73 | 10 | 30 | 21 | 10 | 200 | 75 | 22.000 | 8.000 | 0 | 20 | 5 | Normal |
| Hercules | Nave-mãe | Fragata | 83 | 12 | 15 | 20 | 27 | 380 | 90 | 30.000 | 24.000 | 0 | 24 | 5 | Normal |
| Zeus | Nave-mãe | Nave-mãe, Cruzador | 85 | 5 | 10 | 20 | 40 | 450 | 95 | 70.000 | 16.000 | 0 | 24 | 5 | Normal |
Roiders: Hera (Fragata, Qarm 1); Netuno (Destroyer, Qarm 2)

## Naves da raça Daharan (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | TEC | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Osíris | Caça | Corveta | 2 | 35 | 0 | 1 | 0 | 6 | 40 | 0 | 1.000 | 0 | 4 | 2 | PEM |
| Isis | Caça | Caça | 1 | 35 | 0 | 2 | 0 | 6 | 45 | 1.000 | 250 | 0 | 4 | 2 | PEM |
| Hórus | Corveta | Fragata | 4 | 22 | 0 | 2 | 0 | 20 | 50 | 1.750 | 1.500 | 0 | 8 | 3 | PEM |
| Geb | Corveta | Destroyer, Cruzador | 3 | 22 | 0 | 1 | 0 | 20 | 60 | 1.900 | 1.400 | 0 | 8 | 3 | PEM |
| Seth | Fragata | Roider | 99 | 25 | 1 | 1 | 1 | 25 | 65 | 2.350 | 2.000 | 0 | 12 | 4 | Roider |
| Bastet | Fragata | Caça, Corveta | 5 | 22 | 0 | 7 | 0 | 40 | 70 | 3.750 | 3.250 | 0 | 12 | 4 | PEM |
| Nut | Destroyer | Fragata | 7 | 20 | 0 | 6 | 0 | 55 | 70 | 7.000 | 4.000 | 0 | 16 | 4 | PEM |
| Sekmet | Cruzador | Cruzador, Destroyer | 8 | 14 | 0 | 8 | 0 | 185 | 70 | 16.000 | 12.000 | 0 | 20 | 5 | PEM |
| Anúbis | Cruzador | Corveta, Caça | 6 | 10 | 0 | 25 | 0 | 190 | 75 | 20.000 | 7.000 | 0 | 20 | 5 | PEM |
| Thoth | Cruzador | Roider | 99 | 10 | 1 | 3 | 1 | 125 | 80 | 18.000 | 12.500 | 0 | 20 | 5 | Roider |
| Néftis | Nave-mãe | Nave-mãe, Cruzador | 9 | 5 | 0 | 20 | 0 | 300 | 95 | 45.000 | 35.000 | 0 | 24 | 5 | PEM |
| Amon-Rá | Nave-mãe | Corveta, Caça | 10 | 5 | 0 | 95 | 0 | 350 | 95 | 50.000 | 36.000 | 0 | 24 | 5 | PEM |
Roiders: Seth (Fragata, Qarm 1); Thoth (Cruzador, Qarm 3)

## Naves da raça Rakshasa (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | TEC | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Thor | Caça | Caça, Corveta | 13 | 40 | 45 | 3 | 2 | 3 | 30 | 1.200 | 0 | 0 | 4 | 2 | Invisivel |
| Njord | Caça | Fragata | 17 | 35 | 30 | 3 | 5 | 3 | 25 | 1.200 | 500 | 0 | 4 | 2 | Invisivel |
| Heimdall | Caça | Destroyer | 19 | 30 | 30 | 3 | 5 | 3 | 30 | 750 | 1.050 | 0 | 4 | 2 | Invisivel |
| Attila | Corveta | Corveta, Caça | 31 | 28 | 35 | 5 | 4 | 12 | 50 | 1.500 | 1.200 | 0 | 8 | 3 | Invisivel |
| Hela | Corveta | Roider | 99 | 32 | 1 | 1 | 1 | 9 | 45 | 1.100 | 1.400 | 0 | 8 | 3 | Roider |
| Fenrir | Corveta | Cruzador, Nave-mãe | 39 | 32 | 24 | 5 | 8 | 10 | 50 | 2.100 | 1.000 | 0 | 8 | 3 | Invisivel |
| Loki | Fragata | Destroyer | 49 | 30 | 32 | 7 | 7 | 30 | 70 | 4.500 | 3.000 | 0 | 12 | 4 | Invisivel |
| Freya | Fragata | Cruzador | 55 | 25 | 20 | 9 | 6 | 35 | 60 | 4.250 | 3.250 | 0 | 12 | 4 | Invisivel |
| Vidar | Destroyer | Roider | 99 | 20 | 1 | 2 | 1 | 50 | 70 | 10.000 | 2.000 | 0 | 16 | 4 | Roider |
| Baldur | Destroyer | Destroyer, Fragata | 63 | 20 | 35 | 6 | 9 | 75 | 65 | 5.000 | 7.000 | 0 | 16 | 4 | Invisivel |
| Tyr | Cruzador | Nave-mãe, Cruzador | 69 | 18 | 25 | 13 | 25 | 140 | 70 | 19.000 | 12.500 | 0 | 20 | 5 | Invisivel |
| Odin | Nave-mãe | Corveta, Fragata | 79 | 7 | 36 | 120 | 4 | 325 | 90 | 45.000 | 35.000 | 0 | 24 | 5 | Invisivel |
Roiders: Hela (Corveta, Qarm 1); Vidar (Destroyer, Qarm 2)

## Naves da raça c-Mech (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | TEC | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Caillech | Caça | Caça | 25 | 25 | 35 | 3 | 2 | 7 | 25 | 800 | 500 | 0 | 4 | 2 | Assimiladora |
| Cerridwen | Caça | Fragata, Corveta | 27 | 30 | 30 | 3 | 5 | 5 | 25 | 500 | 800 | 0 | 4 | 2 | Assimiladora |
| Gwynn | Corveta | Corveta | 43 | 20 | 30 | 5 | 6 | 25 | 60 | 1.750 | 2.500 | 0 | 8 | 3 | Assimiladora |
| Badb | Corveta | Destroyer, Fragata | 45 | 20 | 22 | 6 | 6 | 25 | 65 | 2.500 | 1.750 | 0 | 8 | 3 | Assimiladora |
| Smertrios | Fragata | Roider | 99 | 20 | 1 | 1 | 1 | 30 | 65 | 1.800 | 1.800 | 0 | 12 | 4 | Roider |
| Lugh | Fragata | Caça, Corveta | 59 | 25 | 30 | 5 | 5 | 35 | 55 | 2.750 | 1.750 | 0 | 12 | 4 | Assimiladora |
| Morrigan | Fragata | Fragata | 61 | 20 | 34 | 9 | 6 | 45 | 65 | 4.000 | 4.000 | 0 | 12 | 4 | Assimiladora |
| Fea | Destroyer | Cruzador, Nave-mãe | 67 | 20 | 17 | 7 | 18 | 80 | 75 | 10.000 | 6.000 | 0 | 16 | 4 | Assimiladora |
| Macha | Destroyer | Destroyer | 65 | 15 | 23 | 13 | 8 | 80 | 65 | 8.500 | 9.500 | 0 | 16 | 4 | Assimiladora |
| Scathach | Cruzador | Cruzador | 77 | 10 | 23 | 7 | 34 | 165 | 70 | 11.000 | 13.000 | 0 | 20 | 5 | Assimiladora |
| Danu | Nave-mãe | Nave-mãe, Cruzador | 89 | 6 | 10 | 10 | 35 | 325 | 90 | 28.500 | 25.500 | 0 | 24 | 5 | Assimiladora |
| Cernunnos | Nave-mãe | Fragata, Destroyer | 87 | 5 | 40 | 45 | 7 | 355 | 90 | 35.000 | 32.000 | 0 | 24 | 5 | Assimiladora |
Roiders: Smertrios (Fragata, Qarm 1)

## Naves da raça Insecta (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | TEC | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Formiga | Caça | Caça, Corveta | 11 | 25 | 32 | 2 | 1 | 1 | 5 | 250 | 250 | 0 | 4 | 2 | Inseto |
| Abelha | Caça | Cruzador, Nave-mãe | 23 | 30 | 20 | 1 | 6 | 5 | 10 | 200 | 360 | 0 | 4 | 2 | Inseto |
| Vespa | Caça | Destroyer | 21 | 38 | 28 | 3 | 3 | 1 | 15 | 400 | 400 | 0 | 4 | 2 | Inseto |
| Mosca | Corveta | Fragata | 35 | 20 | 35 | 4 | 5 | 16 | 35 | 1.000 | 1.500 | 0 | 8 | 3 | Inseto |
| Besouro | Corveta | Roider | 99 | 25 | 1 | 1 | 1 | 11 | 45 | 1.000 | 1.250 | 0 | 8 | 3 | Roider |
| Mosquito | Corveta | Corveta, Caça | 33 | 25 | 35 | 7 | 3 | 11 | 40 | 1.250 | 1.000 | 0 | 8 | 3 | Inseto |
| Aranha | Fragata | Destroyer, Fragata | 51 | 25 | 30 | 12 | 4 | 35 | 65 | 2.000 | 4.000 | 0 | 12 | 4 | Inseto |
| Cupim | Destroyer | Nave-mãe, Cruzador | 65 | 20 | 17 | 8 | 18 | 32 | 34 | 3.000 | 2.500 | 0 | 16 | 4 | Inseto |
| Louva-a-Deus | Cruzador | Roider | 99 | 13 | 1 | 3 | 1 | 190 | 87 | 16.000 | 11.500 | 0 | 20 | 5 | Roider |
| Escorpião | Cruzador | Destroyer, Fragata | 71 | 13 | 15 | 13 | 20 | 95 | 72 | 5.000 | 8.000 | 0 | 20 | 5 | Inseto |
| Gafanhoto | Cruzador | Caça, Corveta | 47 | 20 | 35 | 77 | 5 | 100 | 72 | 6.000 | 7.000 | 0 | 20 | 5 | Inseto |
| Rainha | Nave-mãe | — | 91 | 7 | 0 | 0 | 0 | 300 | 90 | 20.000 | 35.000 | 0 | 24 | 5 | Inseto |
Roiders: Besouro (Corveta, Qarm 1); Louva-a-Deus (Cruzador, Qarm 3). A Insecta só tem a Rainha como Nave-mãe; o Cupim é o único Destroyer (stats canon 2010).
## Frotas
- As naves ficam no hangar (base). Pra enviar naves pra fora, crie uma frota em Frotas → "Criar frota" e use as setas « » pra transferir naves do hangar pra frota.
- Vagas de frota: compra permanente, custo ×5 a cada vaga (Metalium = Carbonum): 1ª 5.000, 2ª 25.000, 3ª 125.000, 4ª 625.000, 5ª 3.125.000. Máximo de 5 vagas.
- No mesmo sistema, a viagem leva o TEC da nave mais lenta e gasta 50% do combustível. Outro sistema do mesmo setor leva TEC + 2 e gasta 75%. Outro setor, mesmo no mesmo paralelo, leva TEC + 4 e gasta 100%.
- Some o consumo de todas as naves, aplique o percentual e arredonde o total para cima. O agendamento não aumenta o custo.
- As construções de Deslocamento reduzem o TEC: Viagem de alta velocidade, Propulsores de Anti-matéria (até −2 no total), Saltos espaciais (−3 no total), Travessia de buracos (−4 no total).
- Envio agendado: no máximo 6 ticks pra frente.
- Coordenadas têm o formato setor:paralelo:slot (exemplo: 4:2:3).
