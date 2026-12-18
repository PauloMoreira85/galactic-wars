// Operação manual, exclusiva do encerramento do Beta 1 no universo principal.
// Sem argumentos, só confere a preparação. Nunca chamada pelo boot do serviço.
import { prisma, TX_OPTS } from "./db.js";
import { config } from "./config.js";
import { accountLogin, isAdminAccount } from "./identity.js";
import { RUR_BOTS_PER_GALAXY, RUR_PREFILL } from "./game/constants.js";
import { BETA1_FINAL_TICK, BETA2_OPEN, BETA2_START } from "./game/beta2.js";
import { clearForRegistration } from "./game/round.js";
import { backupBeforeEnrollment, checkEnrollmentSchema } from "./game/enrollmentBackup.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length!==1 || args[0]!=="--abrir-beta2")) throw new Error("Opção inválida.");
  if (process.env.DATABASE_URL!=="file:/data/prod.db" || config.dailySchedule || RUR_PREFILL ||
      RUR_BOTS_PER_GALAXY || config.tickIntervalSeconds!==3600 || config.roundTicks!==BETA1_FINAL_TICK) {
    throw new Error("Esperado o universo principal encerrado no tick 1525.");
  }
  await checkEnrollmentSchema(prisma);
  const state = await prisma.gameState.findUniqueOrThrow({where:{id:1}});
  if (state.tickNumber!==BETA1_FINAL_TICK || state.roundStartAt?.getTime()===BETA2_START) {
    throw new Error("O Beta 1 não está no estado esperado.");
  }
  const users = await prisma.user.findMany({select:{username:true,loginName:true}});
  const admins = users.filter(isAdminAccount);
  if (!admins.length || new Set(admins.map(u=>accountLogin(u).toLowerCase())).size!==admins.length) {
    throw new Error("Confira os administradores cadastrados antes de abrir as inscrições.");
  }
  const start = new Date(BETA2_START);
  console.log("Prévia", {contas:users.length,administradores:admins.length,
    campanhas:await prisma.campaignSave.count(),planetas:await prisma.planet.count()});
  if (!args.length) {
    console.log("Prévia concluída. Nenhum cadastro alterado.");
    return;
  }
  // A janela da migração destrutiva do Beta 1 é independente das inscrições de jogadores.
  const now = Date.now();
  if (now < BETA2_OPEN || now >= Date.parse("2026-12-22T14:00:00-03:00")) {
    throw new Error("Fora do período da migração manual do Beta 1.");
  }
  const backup = await backupBeforeEnrollment(prisma,"/data");
  console.log("Backup verificado em",backup);
  const result = await prisma.$transaction(async tx=>{
    const report=await clearForRegistration(tx,BETA1_FINAL_TICK,start);
    if (await tx.planet.count() || report.retained<admins.length) throw new Error("Falha ao validar o recadastro.");
    return report;
  },{...TX_OPTS,timeout:90000});
  console.log("Beta 2 aberto para cadastro. Início em 22/12/2026 às 22h de Brasília.",result);
}

main().catch((error)=>{
  console.error(error?.code ? "Falha no banco " + error.code : error.message);
  process.exitCode=1;
}).finally(()=>prisma.$disconnect());
