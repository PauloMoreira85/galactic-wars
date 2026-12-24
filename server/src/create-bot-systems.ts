import { prisma, TX_OPTS } from "./db.js";
import { applyAutonomousSystems, existingAutonomousSystems, previewAutonomousSystems } from "./game/autonomousSystems.js";
import { NEWBIE_PROTECTION_TICKS } from "./game/constants.js";
import { backupBeforeEnrollment, checkEnrollmentSchema } from "./game/enrollmentBackup.js";
import { galaxyDecompose } from "./game/geo.js";

async function main() {
  const args=process.argv.slice(2);
  if (args.length && (args.length!==2 || !["--conferir","--aplicar"].includes(args[0]) ||
    !/^[a-f0-9]{16}$/.test(args[1]))) throw new Error("Opção inválida. Gere a prévia sem argumentos.");
  if (process.env.DATABASE_URL!=="file:/data/prod.db") throw new Error("Use o serviço app do Clássico.");
  await checkEnrollmentSchema(prisma);
  if (!args.length) {
    const existing=await prisma.$transaction(existingAutonomousSystems,TX_OPTS);
    if (existing.length) {
      console.table(existing.map(({id,...details})=>({...galaxyDecompose(id),...details})));
      console.log("Já há bots em vagas de jogadores. Nenhum sistema será criado ou alterado.");
      return;
    }
  }
  const preview=await prisma.$transaction(previewAutonomousSystems,TX_OPTS);
  if (!args.length) {
    console.table(preview.groups.map(g=>({...galaxyDecompose(g.id),sistema:g.system,estrategista:g.name,
      vórtices:2,bastiões:2})));
    console.log("Somente prévia.",preview.bots,"novos bots. Capacidade de até",preview.capacity,
      "jogadores, incluindo as reservas privadas. Nenhum planeta será movido.");
    console.log("Os paralelos 3 a 6 dos setores 6 e 7 ficam para sistemas privados.");
    if (preview.tick>0) {
      console.log("Somente os novos bots terão a evolução dos ticks 1 a",preview.tick,
        "com as filas em andamento. A proteção termina no tick",NEWBIE_PROTECTION_TICKS+".");
      console.log("Sem combates retroativos. Se o tick virar, gere outra prévia.");
    }
    console.log("Após conferir, use o comando abaixo. Ele reinicia apenas o serviço do Clássico.");
    console.log("bash scripts/sistemas-ia.sh --aplicar "+preview.token);
    return;
  }
  if (args[1]!==preview.token) throw new Error("Prévia desatualizada. Confira o mapa novamente.");
  if (args[0]==="--conferir") return;
  console.log("Backup verificado em",await backupBeforeEnrollment(prisma,"/data"));
  const plan=await prisma.$transaction(tx=>applyAutonomousSystems(tx,args[1]),TX_OPTS);
  console.log("Sistemas criados.",plan.groups.length,"sistemas e",plan.bots,"novos bots no tick",plan.tick);
}
main().catch(e=>{
  console.error(e.code ? "Erro de banco "+e.code : e.message);
  process.exitCode=1;
}).finally(()=>prisma.$disconnect());
