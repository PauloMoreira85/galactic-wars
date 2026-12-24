# Naves: tabela de unidades oficial

O universo principal e o RUR usam a tabela de 18/03/2010. Acesse Ferramentas → Consulta → Tabela de unidades para filtrar as naves e abrir a imagem original. Os valores vêm de `server/src/game/unitTable2010.ts`.

- Alvos: classes que a nave consegue atingir (Ca Caça, Co Corveta, Fr Fragata, De Destroyer, Cr Cruzador, Na Nave-mãe, Ro Roider).
- Ini = iniciativa (menor atira primeiro). Agi = agilidade (maior = mais difícil de ser atingida). Varm = velocidade das armas (maior = acerta mais fácil).
- Qarm = quantidade de armas (tiros por tick). Nas roiders, Qarm = roids roubados por tick de ataque.
- Pfog = poder de fogo (dano por tiro). As naves PEM (Daharan) têm pfog 0: paralisam em vez de destruir.
- Fusel = fuselagem (quanto dano aguenta por tick). RP = resistência ao PEM (% de chance de um tiro PEM falhar).
- M/C/P = custo em Metalium/Carbonum/Plutonium. Ticks = tempo de construção. Comb = combustível integral por nave. TEC mín. = tempo no mesmo sistema com propulsão máxima. Sem propulsão, some 4 ticks ao mínimo.

Regras de desbloqueio (catalog.ts):
- O roider de classe mais baixa de cada raça é NATIVO: já vem liberado desde o início.
- Todas as outras naves (inclusive o roider avançado) exigem a FÁBRICA da própria classe na árvore de Naves.

## Naves da raça Humana (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | Comb | TEC mín. | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Artemis | Caça | Caça, Corveta | 15 | 34 | 30 | 6 | 2 | 6 | 66 | 1.300 | 0 | 0 | 4 | 16 | 2 | Normal |
| Hercules | Caça | Nave-mãe | 29 | 30 | 28 | 2 | 7 | 7 | 69 | 1.000 | 400 | 0 | 4 | 17 | 2 | Normal |
| Perseu | Corveta | Fragata | 37 | 13 | 33 | 7 | 3 | 13 | 82 | 1.200 | 1.240 | 0 | 8 | 29 | 3 | Normal |
| Ares | Corveta | Destroyer | 41 | 18 | 22 | 6 | 7 | 15 | 85 | 2.000 | 840 | 0 | 8 | 28 | 3 | Normal |
| Deméter | Fragata | Corveta, Caça | 53 | 31 | 38 | 18 | 2 | 32 | 92 | 3.000 | 2.500 | 0 | 12 | 50 | 4 | Normal |
| Hera | Fragata | Roider | 99 | 29 | 1 | 1 | 1 | 28 | 90 | 2.700 | 1.700 | 0 | 12 | 40 | 4 | Roider |
| Tanatos | Destroyer | Caça, Corveta | 50 | 32 | 33 | 50 | 2 | 70 | 67 | 4.000 | 8.000 | 0 | 16 | 72 | 4 | Normal |
| Vulcano | Destroyer | Cruzador | 57 | 18 | 31 | 6 | 7 | 27 | 90 | 3.200 | 1.300 | 0 | 16 | 41 | 4 | Normal |
| Netuno | Destroyer | Roider | 99 | 30 | 1 | 2 | 1 | 60 | 60 | 8.000 | 2.000 | 0 | 16 | 60 | 4 | Roider |
| Hermes | Cruzador | Cruzador, Nave-mãe | 75 | 24 | 21 | 19 | 18 | 180 | 83 | 10.000 | 14.000 | 0 | 20 | 120 | 5 | Normal |
| Apolo | Cruzador | Fragata | 73 | 25 | 25 | 21 | 17 | 190 | 85 | 19.000 | 8.000 | 0 | 20 | 135 | 5 | Normal |
| Zeus | Nave-mãe | Destroyer | 83 | 16 | 25 | 30 | 27 | 500 | 92 | 27.000 | 25.000 | 0 | 24 | 208 | 5 | Normal |

As roiders são Hera (Fragata, Qarm 1) e Netuno (Destroyer, Qarm 2).

## Naves da raça Daharan (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | Comb | TEC mín. | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Osíris | Caça | Corveta, Caça | 1 | 31 | 0 | 3 | 0 | 6 | 69 | 400 | 1.000 | 0 | 4 | 16 | 2 | PEM |
| Isis | Caça | Fragata | 2 | 32 | 0 | 3 | 0 | 8 | 71 | 1.100 | 400 | 0 | 4 | 17 | 2 | PEM |
| Hórus | Corveta | Destroyer | 3 | 28 | 0 | 1 | 0 | 20 | 90 | 2.600 | 1.600 | 0 | 8 | 40 | 3 | PEM |
| Geb | Corveta | Cruzador, Nave-mãe | 4 | 28 | 0 | 1 | 0 | 20 | 90 | 2.240 | 2.200 | 0 | 8 | 40 | 3 | PEM |
| Seth | Fragata | Roider | 99 | 31 | 1 | 1 | 1 | 23 | 89 | 2.000 | 2.000 | 0 | 12 | 36 | 4 | Roider |
| Bastet | Fragata | Caça, Corveta | 5 | 31 | 0 | 12 | 0 | 31 | 92 | 3.000 | 2.500 | 0 | 12 | 50 | 4 | PEM |
| Nut | Destroyer | Fragata | 6 | 29 | 0 | 24 | 0 | 60 | 57 | 6.000 | 3.200 | 0 | 16 | 57 | 4 | PEM |
| Néftis | Destroyer | Nave-mãe | 7 | 31 | 0 | 2 | 0 | 48 | 50 | 5.000 | 3.000 | 0 | 16 | 48 | 4 | PEM |
| Sekmet | Cruzador | Cruzador, Destroyer | 9 | 26 | 0 | 7 | 0 | 190 | 86 | 16.000 | 12.000 | 0 | 20 | 140 | 5 | PEM |
| Anúbis | Cruzador | Corveta | 8 | 26 | 0 | 62 | 0 | 190 | 85 | 7.200 | 20.000 | 0 | 20 | 136 | 5 | PEM |
| Thoth | Cruzador | Roider | 99 | 26 | 1 | 3 | 1 | 190 | 86 | 16.000 | 12.000 | 0 | 20 | 140 | 5 | Roider |
| Amon-Rá | Nave-mãe | Caça | 10 | 14 | 0 | 190 | 0 | 750 | 94 | 34.000 | 36.000 | 0 | 24 | 280 | 5 | PEM |

As roiders são Seth (Fragata, Qarm 1) e Thoth (Cruzador, Qarm 3).

## Naves da raça Rakshasa (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | Comb | TEC mín. | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Thor | Caça | Caça, Corveta | 11 | 19 | 30 | 5 | 2 | 6 | 57 | 800 | 400 | 0 | 4 | 14 | 2 | Invisível |
| Njord | Caça | Fragata | 17 | 19 | 32 | 3 | 4 | 7 | 64 | 1.200 | 240 | 0 | 4 | 17 | 2 | Invisível |
| Heimdall | Caça | Destroyer | 19 | 24 | 29 | 6 | 3 | 8 | 71 | 750 | 1.050 | 0 | 4 | 22 | 2 | Invisível |
| Attila | Corveta | Corveta | 31 | 27 | 32 | 5 | 4 | 13 | 79 | 1.300 | 1.200 | 0 | 8 | 25 | 3 | Invisível |
| Hela | Corveta | Roider | 99 | 29 | 1 | 1 | 1 | 12 | 82 | 1.100 | 1.400 | 0 | 8 | 25 | 3 | Roider |
| Fenrir | Fragata | Nave-mãe, Cruzador | 39 | 25 | 26 | 8 | 6 | 27 | 89 | 2.100 | 2.500 | 0 | 12 | 41 | 4 | Invisível |
| Loki | Destroyer | Corveta, Fragata | 56 | 28 | 31 | 22 | 4 | 75 | 57 | 5.000 | 6.000 | 0 | 16 | 66 | 4 | Invisível |
| Baldur | Destroyer | Destroyer | 63 | 30 | 31 | 10 | 10 | 60 | 55 | 4.400 | 6.100 | 0 | 16 | 63 | 4 | Invisível |
| Vidar | Destroyer | Roider | 99 | 30 | 1 | 2 | 1 | 70 | 67 | 10.000 | 2.000 | 0 | 16 | 72 | 4 | Roider |
| Freya | Cruzador | Caça | 70 | 22 | 33 | 146 | 2 | 210 | 83 | 15.500 | 13.000 | 0 | 20 | 143 | 5 | Invisível |
| Tyr | Cruzador | Cruzador, Nave-mãe | 69 | 20 | 27 | 18 | 17 | 210 | 84 | 17.000 | 12.500 | 0 | 20 | 148 | 5 | Invisível |
| Odin | Nave-mãe | Fragata | 79 | 14 | 32 | 176 | 4 | 680 | 93 | 32.500 | 35.000 | 0 | 24 | 270 | 5 | Invisível |

As roiders são Hela (Corveta, Qarm 1) e Vidar (Destroyer, Qarm 2).

## Naves da raça c-Mech (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | Comb | TEC mín. | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Caillech | Caça | Caça | 25 | 40 | 27 | 9 | 2 | 6 | 73 | 800 | 800 | 0 | 4 | 19 | 2 | Assimiladora |
| Cerridwen | Caça | Destroyer, Fragata | 27 | 20 | 33 | 6 | 3 | 9 | 78 | 800 | 1.200 | 0 | 4 | 24 | 2 | Assimiladora |
| Gwynn | Corveta | Corveta, Caça | 43 | 38 | 30 | 13 | 2 | 10 | 82 | 1.500 | 1.000 | 0 | 8 | 25 | 3 | Assimiladora |
| Badb | Corveta | Cruzador | 45 | 27 | 31 | 6 | 6 | 22 | 89 | 2.000 | 2.000 | 0 | 8 | 40 | 3 | Assimiladora |
| Smertrios | Corveta | Roider | 99 | 26 | 1 | 1 | 1 | 17 | 85 | 1.800 | 1.100 | 0 | 8 | 29 | 3 | Roider |
| Lugh | Fragata | Caça, Corveta | 59 | 40 | 30 | 27 | 2 | 21 | 92 | 2.500 | 3.000 | 0 | 12 | 50 | 4 | Assimiladora |
| Morrigan | Fragata | Fragata | 61 | 38 | 38 | 6 | 6 | 21 | 91 | 2.000 | 2.700 | 0 | 12 | 42 | 4 | Assimiladora |
| Fea | Destroyer | Cruzador | 67 | 24 | 29 | 11 | 13 | 85 | 73 | 8.000 | 7.000 | 0 | 16 | 90 | 4 | Assimiladora |
| Danu | Destroyer | Nave-mãe | 68 | 18 | 18 | 11 | 22 | 130 | 75 | 7.600 | 8.400 | 0 | 16 | 96 | 4 | Assimiladora |
| Macha | Cruzador | Roider | 99 | 28 | 1 | 3 | 1 | 180 | 85 | 12.500 | 14.000 | 0 | 20 | 133 | 5 | Roider |
| Scathach | Cruzador | Destroyer | 77 | 31 | 26 | 14 | 24 | 120 | 83 | 11.000 | 13.000 | 0 | 20 | 120 | 5 | Assimiladora |
| Cernunnos | Nave-mãe | Fragata, Destroyer | 87 | 32 | 37 | 45 | 12 | 300 | 93 | 30.000 | 30.000 | 0 | 24 | 240 | 5 | Assimiladora |

As roiders são Smertrios (Corveta, Qarm 1) e Macha (Cruzador, Qarm 3).

## Naves da raça Insecta (12 naves)
| Nave | Classe | Alvos | Ini | Agi | Varm | Qarm | Pfog | Fusel | RP | M | C | P | Ticks | Comb | TEC mín. | Tipo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Formiga | Caça | Corveta, Caça | 13 | 34 | 30 | 4 | 1 | 2 | 9 | 220 | 220 | 0 | 4 | 5 | 2 | Inseto |
| Abelha | Caça | Fragata | 23 | 19 | 31 | 2 | 2 | 2 | 9 | 220 | 220 | 0 | 4 | 5 | 2 | Inseto |
| Vespa | Caça | Cruzador | 21 | 28 | 29 | 3 | 2 | 3 | 38 | 240 | 400 | 0 | 4 | 8 | 2 | Inseto |
| Mosca | Corveta | Destroyer | 35 | 18 | 25 | 4 | 4 | 7 | 69 | 600 | 700 | 0 | 8 | 13 | 3 | Inseto |
| Besouro | Fragata | Roider | 99 | 30 | 1 | 1 | 1 | 18 | 86 | 1.500 | 1.400 | 0 | 12 | 26 | 4 | Roider |
| Mosquito | Fragata | Fragata | 55 | 28 | 34 | 4 | 4 | 12 | 80 | 1.000 | 1.000 | 0 | 12 | 18 | 4 | Inseto |
| Aranha | Fragata | Caça, Corveta | 51 | 29 | 37 | 9 | 2 | 16 | 85 | 1.500 | 1.200 | 0 | 12 | 24 | 4 | Inseto |
| Cupim | Destroyer | Nave-mãe, Cruzador | 66 | 24 | 20 | 8 | 9 | 32 | 34 | 3.000 | 2.500 | 0 | 16 | 33 | 4 | Inseto |
| Escorpião | Cruzador | Destroyer, Fragata | 71 | 24 | 23 | 13 | 14 | 95 | 72 | 5.000 | 8.000 | 0 | 20 | 65 | 5 | Inseto |
| Louva-a-Deus | Cruzador | Roider | 99 | 25 | 1 | 3 | 1 | 190 | 87 | 16.000 | 11.500 | 0 | 20 | 138 | 5 | Roider |
| Gafanhoto | Cruzador | Caça, Corveta | 70 | 24 | 28 | 77 | 2 | 100 | 72 | 6.000 | 7.000 | 0 | 20 | 65 | 5 | Inseto |
| Rainha | Nave-mãe | — | 91 | 15 | 0 | 0 | 0 | 900 | 96 | 33.000 | 34.000 | 0 | 24 | 280 | 2 | Inseto |

As roiders são Besouro (Fragata, Qarm 1) e Louva-a-Deus (Cruzador, Qarm 3).

## Frotas
- As naves ficam no hangar (base). Pra enviar naves pra fora, crie uma frota em Frotas → "Criar frota" e use as setas « » pra transferir naves do hangar pra frota.
- Vagas de frota: compra permanente, custo ×5 a cada vaga (Metalium = Carbonum): 1ª 5.000, 2ª 25.000, 3ª 125.000, 4ª 625.000, 5ª 3.125.000. Máximo de 5 vagas.
- No mesmo sistema, a viagem leva o TEC da nave mais lenta e gasta 50% do combustível. Outro sistema do mesmo setor ou do mesmo paralelo leva TEC + 2 e gasta 75%. Mudar de setor e de paralelo leva TEC + 4 e gasta 100%.
- Some o consumo de todas as naves, aplique o percentual e arredonde o total para cima. O agendamento não aumenta o custo.
- As construções de Deslocamento reduzem o TEC: Viagem de alta velocidade, Propulsores de Anti-matéria (até −2 no total), Saltos espaciais (−3 no total), Travessia de buracos (−4 no total).
- Você pode agendar a partida com até 6 ticks de antecedência. O jogo verifica o alcance e a proteção de novo na partida. Se o ataque estiver bloqueado, a frota fica na base e todo o combustível é devolvido. O motivo aparece nas Notícias de quem agendou o ataque.
- Coordenadas têm o formato setor:paralelo:slot (exemplo: 4:2:3).
