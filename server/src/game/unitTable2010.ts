import type { UnitRow, RaceTable, ClasseCode, UnitTipo } from "./unitTable.js";

// Arquivo de 18/03/2010 em docs/tabelas-archive/img/tabela-2010.jpg.
// Mantém as chaves dos inventários existentes (Isis, Hercules etc.).
type Entry = [nome:string, race:RaceTable, classe:ClasseCode, alvos:ClasseCode[],
  ini:number, agi:number, varm:number, qarm:number, pfog:number, fusel:number, rp:number,
  m:number, c:number, p:number, ticks:number, comb:number, tec:number, tipo:UnitTipo];
const entries: Entry[] = [
  // Humana
  ["Artemis", "Humana", "Ca", ["Ca", "Co"], 15, 34, 30, 6, 2, 6, 66, 1300, 0, 0, 4, 16, 2, "Normal"],
  ["Hercules", "Humana", "Ca", ["Na"], 29, 30, 28, 2, 7, 7, 69, 1000, 400, 0, 4, 17, 2, "Normal"],
  ["Perseu", "Humana", "Co", ["Fr"], 37, 13, 33, 7, 3, 13, 82, 1200, 1240, 0, 8, 29, 3, "Normal"],
  ["Ares", "Humana", "Co", ["De"], 41, 18, 22, 6, 7, 15, 85, 2000, 840, 0, 8, 28, 3, "Normal"],
  ["Deméter", "Humana", "Fr", ["Co", "Ca"], 53, 31, 38, 18, 2, 32, 92, 3000, 2500, 0, 12, 50, 4, "Normal"],
  ["Hera", "Humana", "Fr", ["Ro"], 99, 29, 1, 1, 1, 28, 90, 2700, 1700, 0, 12, 40, 4, "Roider"],
  ["Tanatos", "Humana", "De", ["Ca", "Co"], 50, 32, 33, 50, 2, 70, 67, 4000, 8000, 0, 16, 72, 4, "Normal"],
  ["Vulcano", "Humana", "De", ["Cr"], 57, 18, 31, 6, 7, 27, 90, 3200, 1300, 0, 12, 41, 4, "Normal"],
  ["Netuno", "Humana", "De", ["Ro"], 99, 30, 1, 2, 1, 60, 60, 8000, 2000, 0, 16, 60, 4, "Roider"],
  ["Hermes", "Humana", "Cr", ["Cr", "Na"], 75, 24, 21, 19, 18, 180, 83, 10000, 14000, 0, 20, 120, 5, "Normal"],
  ["Apolo", "Humana", "Cr", ["Fr"], 73, 25, 25, 21, 17, 190, 85, 19000, 8000, 0, 20, 135, 5, "Normal"],
  ["Zeus", "Humana", "Na", ["De"], 83, 16, 25, 30, 27, 500, 92, 27000, 25000, 0, 24, 208, 5, "Normal"],
  // Daharan
  ["Osíris", "Daharan", "Ca", ["Co", "Ca"], 1, 31, 0, 3, 0, 6, 69, 400, 1000, 0, 4, 16, 2, "PEM"],
  ["Isis", "Daharan", "Ca", ["Fr"], 2, 32, 0, 3, 0, 8, 71, 1100, 400, 0, 4, 17, 2, "PEM"],
  ["Hórus", "Daharan", "Co", ["De"], 3, 28, 0, 1, 0, 20, 90, 2600, 1600, 0, 8, 40, 3, "PEM"],
  ["Geb", "Daharan", "Co", ["Cr", "Na"], 4, 28, 0, 1, 0, 20, 90, 2240, 2200, 0, 8, 40, 3, "PEM"],
  ["Seth", "Daharan", "Fr", ["Ro"], 99, 31, 1, 1, 1, 23, 89, 2000, 2000, 0, 12, 36, 4, "Roider"],
  ["Bastet", "Daharan", "Fr", ["Ca", "Co"], 5, 31, 0, 12, 0, 31, 92, 3000, 2500, 0, 12, 50, 4, "PEM"],
  ["Nut", "Daharan", "De", ["Fr"], 6, 29, 0, 24, 0, 60, 57, 6000, 3200, 0, 16, 57, 4, "PEM"],
  ["Néftis", "Daharan", "De", ["Na"], 7, 31, 0, 2, 0, 48, 50, 5000, 3000, 0, 16, 48, 4, "PEM"],
  ["Sekmet", "Daharan", "Cr", ["Cr", "De"], 9, 26, 0, 7, 0, 190, 86, 16000, 12000, 0, 20, 140, 5, "PEM"],
  ["Anúbis", "Daharan", "Cr", ["Co"], 8, 26, 0, 62, 0, 190, 85, 7200, 20000, 0, 20, 136, 5, "PEM"],
  ["Thoth", "Daharan", "Cr", ["Ro"], 99, 26, 1, 3, 1, 190, 86, 16000, 12000, 0, 20, 140, 5, "Roider"],
  ["Amon-Rá", "Daharan", "Na", ["Ca"], 10, 14, 0, 190, 0, 750, 94, 34000, 36000, 0, 24, 280, 5, "PEM"],
  // Rakshasa
  ["Thor", "Rakshasa", "Ca", ["Ca", "Co"], 11, 19, 30, 5, 2, 6, 57, 800, 400, 0, 4, 14, 2, "Invisivel"],
  ["Njord", "Rakshasa", "Ca", ["Fr"], 17, 19, 32, 3, 4, 7, 64, 1200, 240, 0, 4, 17, 2, "Invisivel"],
  ["Heimdall", "Rakshasa", "Ca", ["De"], 19, 24, 29, 6, 3, 8, 71, 750, 1050, 0, 4, 22, 2, "Invisivel"],
  ["Attila", "Rakshasa", "Co", ["Co"], 31, 27, 32, 5, 4, 13, 79, 1300, 1200, 0, 8, 25, 3, "Invisivel"],
  ["Hela", "Rakshasa", "Co", ["Ro"], 99, 29, 1, 1, 1, 12, 82, 1100, 1400, 0, 8, 25, 3, "Roider"],
  ["Fenrir", "Rakshasa", "Fr", ["Na", "Cr"], 39, 25, 26, 8, 6, 27, 89, 2100, 2500, 0, 12, 41, 4, "Invisivel"],
  ["Loki", "Rakshasa", "De", ["Co", "Fr"], 56, 28, 31, 22, 4, 75, 57, 5000, 6000, 0, 16, 66, 4, "Invisivel"],
  ["Baldur", "Rakshasa", "De", ["De"], 63, 30, 31, 10, 10, 60, 55, 4400, 6100, 0, 16, 63, 4, "Invisivel"],
  ["Vidar", "Rakshasa", "De", ["Ro"], 99, 30, 1, 2, 1, 70, 67, 10000, 2000, 0, 16, 72, 4, "Roider"],
  ["Freya", "Rakshasa", "Cr", ["Ca"], 70, 22, 33, 146, 2, 210, 83, 15500, 13000, 0, 20, 143, 5, "Invisivel"],
  ["Tyr", "Rakshasa", "Cr", ["Cr", "Na"], 69, 20, 27, 18, 17, 210, 84, 17000, 12500, 0, 20, 148, 5, "Invisivel"],
  ["Odin", "Rakshasa", "Na", ["Fr"], 79, 14, 32, 176, 4, 680, 93, 32500, 35000, 0, 24, 270, 5, "Invisivel"],
  // c-Mech
  ["Caillech", "c-Mech", "Ca", ["Ca"], 25, 40, 27, 9, 2, 6, 73, 800, 800, 0, 4, 19, 2, "Assimiladora"],
  ["Cerridwen", "c-Mech", "Ca", ["De", "Fr"], 27, 20, 33, 6, 3, 9, 78, 800, 1200, 0, 4, 24, 2, "Assimiladora"],
  ["Gwynn", "c-Mech", "Co", ["Co", "Ca"], 43, 38, 30, 13, 2, 10, 82, 1500, 1000, 0, 8, 25, 3, "Assimiladora"],
  ["Badb", "c-Mech", "Co", ["Cr"], 45, 27, 31, 6, 6, 22, 89, 2000, 2000, 0, 8, 40, 3, "Assimiladora"],
  ["Smertrios", "c-Mech", "Co", ["Ro"], 99, 26, 1, 1, 1, 17, 85, 1800, 1100, 0, 8, 29, 3, "Roider"],
  ["Lugh", "c-Mech", "Fr", ["Ca", "Co"], 59, 40, 30, 27, 2, 21, 92, 2500, 3000, 0, 12, 50, 4, "Assimiladora"],
  ["Morrigan", "c-Mech", "Fr", ["Fr"], 61, 38, 38, 6, 6, 21, 91, 2000, 2700, 0, 12, 42, 4, "Assimiladora"],
  ["Fea", "c-Mech", "De", ["Cr"], 67, 24, 29, 11, 13, 85, 73, 8000, 7000, 0, 16, 90, 4, "Assimiladora"],
  ["Danu", "c-Mech", "De", ["Na"], 68, 18, 18, 11, 22, 130, 75, 7600, 8400, 0, 16, 96, 4, "Assimiladora"],
  ["Macha", "c-Mech", "Cr", ["Ro"], 99, 28, 1, 3, 1, 180, 85, 12500, 14000, 0, 20, 133, 5, "Roider"],
  ["Scathach", "c-Mech", "Cr", ["De"], 77, 31, 26, 14, 24, 120, 83, 11000, 13000, 0, 20, 120, 5, "Assimiladora"],
  ["Cernunnos", "c-Mech", "Na", ["Fr", "De"], 87, 32, 37, 45, 12, 300, 93, 30000, 30000, 0, 24, 240, 5, "Assimiladora"],
  // Insecta
  ["Formiga", "Insecta", "Ca", ["Co", "Ca"], 13, 34, 30, 4, 1, 2, 9, 220, 220, 0, 4, 5, 2, "Inseto"],
  ["Abelha", "Insecta", "Ca", ["Fr"], 23, 19, 31, 2, 2, 2, 9, 220, 220, 0, 4, 5, 2, "Inseto"],
  ["Vespa", "Insecta", "Ca", ["Cr"], 21, 28, 29, 3, 2, 3, 38, 240, 400, 0, 4, 8, 2, "Inseto"],
  ["Mosca", "Insecta", "Co", ["De"], 35, 18, 25, 4, 4, 7, 69, 600, 700, 0, 8, 13, 3, "Inseto"],
  ["Besouro", "Insecta", "Fr", ["Ro"], 99, 30, 1, 1, 1, 18, 86, 1500, 1400, 0, 12, 26, 4, "Roider"],
  ["Mosquito", "Insecta", "Fr", ["Fr"], 55, 28, 34, 4, 4, 12, 80, 1000, 1000, 0, 12, 18, 4, "Inseto"],
  ["Aranha", "Insecta", "Fr", ["Ca", "Co"], 51, 29, 37, 9, 2, 16, 85, 1500, 1200, 0, 12, 24, 4, "Inseto"],
  ["Cupim", "Insecta", "De", ["Na", "Cr"], 66, 24, 20, 8, 9, 32, 34, 3000, 2500, 0, 16, 33, 4, "Inseto"],
  ["Escorpião", "Insecta", "Cr", ["De", "Fr"], 71, 24, 23, 13, 14, 95, 72, 5000, 8000, 0, 20, 65, 5, "Inseto"],
  ["Louva-a-Deus", "Insecta", "Cr", ["Ro"], 99, 25, 1, 3, 1, 190, 87, 16000, 11500, 0, 20, 138, 5, "Roider"],
  ["Gafanhoto", "Insecta", "Cr", ["Ca", "Co"], 70, 24, 28, 77, 2, 100, 72, 6000, 7000, 0, 20, 65, 5, "Inseto"],
  ["Rainha", "Insecta", "Na", [], 91, 15, 0, 0, 0, 900, 96, 33000, 34000, 0, 24, 280, 2, "Inseto"],
];

export const table2010: UnitRow[] = entries.map(
  ([nome,race,classe,alvos,ini,agi,varm,qarm,pfog,fusel,rp,m,c,p,ticks,comb,tec,tipo]) =>
    ({nome,race,classe,alvos,ini,agi,varm,qarm,pfog,fusel,rp,m,c,p,ticks,comb,tec,tipo,roider:tipo==="Roider"})
);
