import { prisma, TX_OPTS } from "./db.js";
import { applyAutonomousSystems, previewAutonomousSystems } from "./game/autonomousSystems.js";
import { backupBeforeEnrollment, checkEnrollmentSchema } from "./game/enrollmentBackup.js";
import { galaxyDecompose } from "./game/geo.js";

async function main() {
  const args=process.argv.slice(2);
  if (args.length && (args.length!==2 || !["--conferir","--aplicar"].includes(args[0]) ||
    !/^[a-f0-9]{16}$/.test(args[1]))) throw new Error("Opção inválida. Gere a prévia sem argumentos.");
  if (process.env.DATABASE_URL!=="file:/data/prod.db") throw new Error("Use o serviço app do Clássico.");
  await checkEnrollmentSchema(prisma);
  const preview=await prisma.$transaction(previewAutonomousSystems,TX_OPTS);
  if (!args.length) {
    console.table(preview.groups.map(g=>({...galaxyDecompose(g.id),sistema:g.system,estrategista:g.name,
      vórtices:2,bastiões:2})));
    console.log("Somente prévia.",preview.bots,"novos bots. Capacidade total após ativação de",
      preview.capacity,"jogadores, incluindo sistemas privados. Nenhum planeta será movido.");
    console.log("Para criar os sistemas no tick 0, após conferir, use");
    console.log("bash scripts/sistemas-ia.sh --aplicar "+preview.token);
    return;
  }
  if (args[1]!==preview.token) throw new Error("Prévia desatualizada. Confira o mapa novamente.");
  if (args[0]==="--conferir") return;
  console.log("Backup verificado em",await backupBeforeEnrollment(prisma,"/data"));
  const plan=await prisma.$transaction(tx=>applyAutonomousSystems(tx,args[1]),TX_OPTS);
  console.log("Sistemas criados.",plan.groups.length,"sistemas e",plan.bots,"novos bots.");
}
main().catch(e=>{
  console.error(e.code ? "Erro de banco "+e.code : e.message);
  process.exitCode=1;
}).finally(()=>prisma.$disconnect());
