import { prisma, TX_OPTS } from "./db.js";
import { address, applyClassicDraw, previewClassicDraw } from "./game/classicDraw.js";
import { backupBeforeEnrollment, checkEnrollmentSchema } from "./game/enrollmentBackup.js";
import { HUMAN_SLOTS } from "./game/classicSystems.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length!==2 || !["--conferir","--aplicar"].includes(args[0]) ||
    !/^[a-f0-9]{16}$/.test(args[1]))) throw new Error("Opção inválida. Gere uma prévia sem argumentos.");
  if (process.env.DATABASE_URL!=="file:/data/prod.db") throw new Error("Use o serviço app do Clássico.");
  await checkEnrollmentSchema(prisma);
  const preview = await prisma.$transaction(previewClassicDraw,TX_OPTS);
  if (!args.length) {
    console.table(preview.groups.flatMap(g=>g.players.map(p=>({
      inscricao:p.order, planeta:p.name, de:address(p.from), para:address(p.to), privado:g.private?"sim":"não",
    }))));
    const free = preview.groups.reduce((n,g)=>n+(g.private?0:HUMAN_SLOTS-g.players.length),0);
    console.log({sistemas:preview.groups.length,jogadores:preview.humans,bots:preview.bots,
      vagasPublicasNestesSistemas:free,mudamDeSistema:preview.changed.length});
    console.log("Somente prévia. Quem mudar de sistema deixa os votos e cargos do sistema anterior.");
    console.log("Para aplicar este sorteio no tick 0, após conferir, use");
    console.log("bash scripts/distribuir-classico.sh --aplicar "+preview.token);
    return;
  }
  if (args[1]!==preview.token) throw new Error("Prévia desatualizada. Confira o sorteio novamente.");
  if (args[0]==="--conferir") return;
  console.log("Backup verificado em",await backupBeforeEnrollment(prisma,"/data"));
  const done = await prisma.$transaction(tx=>applyClassicDraw(tx,args[1]),TX_OPTS);
  console.log("Sorteio aplicado.",done.humans,"jogadores e",done.bots,"bots em",done.groups.length,"sistemas.");
}
main().catch(e=>{
  console.error(e.code ? "Erro de banco "+e.code : e.message);
  process.exitCode=1;
}).finally(()=>prisma.$disconnect());
