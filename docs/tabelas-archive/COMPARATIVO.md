# Tabelas de unidades do Galactic Wars original (archive.org) — evolução por era

Fonte: Wayback Machine de `galacticwars.com.br/toolkit/tabela_unidades.php` (e `testes.`).
Existem ~18 capturas únicas entre 2004 e 2010. Puxamos as eras-chave; arquivos neste diretório.

## Snapshots salvos aqui
| Arquivo | Data | Era |
|---|---|---|
| 2004-05-21.txt, 2004-06-24.txt | mai–jun/2004 | **Com CANHÕES** (defesas de planeta). c-Mech nomes celtas. |
| 2004-10-27.txt | out/2004 | Nasce a estrutura de 1 roider por raça. Ainda com canhões. |
| 2007-05-31.txt | mai/2007 | Sem canhões. Quase = base atual. |
| 2008-10-19.txt | out/2008 | **Base do `unitTable.ts` atual.** |
| 2009-06-24.txt | jun/2009 | Round 17. Ini até 99 (como no código). |
| 2010-03-18.txt | mar/2010 | **Última arquivada.** Fuselagens infladas, várias naves mudam de classe. |

> O número do round NÃO aparece na tabela — só a data. A home de out/2009 mostrava "Round 17".
> Havia vários formatos ao mesmo tempo: Round Rápido, Alta Voltagem, Round de Testes.
> O fórum (opinião dos jogadores sobre "qual tabela era melhor") NÃO foi arquivado (exigia login).

## Constante do jogo: TEMPO DE CONSTRUÇÃO por CLASSE (nunca mudou)
Caça **4** · Corveta **8** · Fragata **12** · Destroyer **16** · Cruzador **20** · Nave-mãe **24**
(Canhões, só na era 2004: 4/8/10/12/16.) → o `unitTable.ts` atual já está correto nisso.

## O roider Insecta (Besouro): Fragata vs Corveta por era
| Era | Besouro | ticks |
|---|---|---|
| 2004 (mai/jun/out) | **Fragata** | 12 |
| 2007 | **Fragata** | 12 |
| **2008** | **Corveta** | 8 |
| 2009 | **Fragata** | 12 |
| 2010 | **Fragata** | 12 |

→ Besouro foi **Fragata na maioria das eras**; só a base de **2008** (que o código herdou) o pôs como **Corveta**.
Se quiser fidelidade ao "clássico" predominante, Besouro deveria ser **Fragata**.

## Roiders por raça, variação de classe entre eras
| Raça | Roider | 2007 | 2008 | 2009 | 2010 |
|---|---|---|---|---|---|
| Humana | Netuno (De) + Hera (Fr) | De+Fr | De+Fr | De+Fr | De+Fr |
| Daharan | Seth / Thoth | **Co**+Cr | **Fr**+Cr | **Fr**+Cr | **Fr**+Cr |
| Rakshasa | Hela (Co) + Vidar (De) | Co+De | Co+De | Co+De | Co+De |
| c-Mech | Smertrios / Macha | **Fr** | **Co** | **Cr(Macha)** | Co+Cr |
| Insecta | Besouro / Louva-a-Deus | **Fr**+Cr | **Co**+Cr | **Fr**+Cr | **Fr**+Cr |

## Mudanças GRANDES entre 2008 (base do código) e 2010 (última)
- Fuselagens muito maiores em 2010 (naves mais "tanque"): ex. Rainha 300→**900**, Odin 325→**680**.
- Naves trocam de classe em 2010:
  - **Hercules** (Hum): Nave-mãe → **Caça**
  - **Zeus** (Hum): Nave-mãe → ainda Na, mas alvo De
  - **Néftis** (Dah): Nave-mãe → **Destroyer**
  - **Danu** (cMech): Nave-mãe → **Destroyer**
  - **Cupim** (Ins): Nave-mãe → **Destroyer**
  - **Gafanhoto** (Ins): Nave-mãe → **Cruzador**
  - **Fenrir** (Rak): Corveta → **Fragata**
  - cada raça ficou com só 1 Nave-mãe de verdade em 2010.
- 2010 introduz **RP (resist. ao PEM) alto** em quase tudo (contra Daharan).
- Tanatos (Hum) vira "glass cannon": ini50 q50.

## Recomendação pro balanceamento do round
- Manter ticks por classe (4/8/12/16/20/24) — correto em todas as eras.
- Decidir a "sensação" do round: **base 2008** (atual, mais naves-mãe, combate mais mortal) vs
  **2010** (naves tanque, RP alto, menos naves-mãe por raça — jogo mais longo/estratégico).
- Besouro: considerar voltar pra **Fragata** (clássico predominante).
