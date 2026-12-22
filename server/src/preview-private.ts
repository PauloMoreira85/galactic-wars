import { prisma, TX_OPTS } from "./db.js";
import { previewPrivateSlots } from "./game/classicSystems.js";

async function main() {
  if (process.argv.length !== 2) throw new Error("Somente consulta. Execute sem parâmetros.");
  const {tick,rows} = await prisma.$transaction(previewPrivateSlots,TX_OPTS);
  console.log("Sistemas privados do Clássico · tick",tick);
  if (rows.length) console.table(rows);
  else console.log("Nenhum sistema privado encontrado no mapa.");
  console.log("Vagas que poderiam ser liberadas após revisão dos bots do tick 0",
    rows.reduce((sum,s)=>sum+s.livresAposRevisao-s.livres,0));
  console.log("Somente prévia. Nenhum planeta, bot ou convite foi alterado.");
}
main().catch(e=>{
  console.error(e.code ? "Erro de banco "+e.code : e.message);
  process.exitCode=1;
}).finally(()=>prisma.$disconnect());
