// Estatísticas de contas: cadastros da campanha, quem está online e quantos
// migraram da campanha para o round (deste banco). Só leitura.
//
//   docker compose exec app     node server/dist/stats-campanha.js
//   docker compose exec app-rur node server/dist/stats-campanha.js   (números do RUR)
//
// "Veio da campanha" = a conta tem um CampaignSave (salvou progresso na nuvem).
// "Migrou pro round deste banco" = essa conta também tem planeta aqui.
// Online = lastSeen nos últimos N minutos (default 5; mude com min=10).
import { prisma } from "./db.js";

function arg(name: string, def: number): number {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  const n = a ? Number(a.split("=")[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : def;
}

async function main() {
  const onlineMin = arg("min", 5);
  const desde = new Date(Date.now() - onlineMin * 60 * 1000);

  const totalContas = await prisma.user.count();
  const comPlaneta = await prisma.user.count({ where: { planet: { isNot: null } } });
  const semPlaneta = totalContas - comPlaneta;

  // Cadastros da campanha (têm save na nuvem).
  const campanhaTotal = await prisma.campaignSave.count();
  // Desses, quantos também têm planeta neste banco (migraram pro round daqui).
  const campanhaComPlaneta = await prisma.user.count({
    where: { campaignSave: { isNot: null }, planet: { isNot: null } },
  });
  const campanhaSoCampanha = campanhaTotal - campanhaComPlaneta;

  // Online agora (lastSeen recente).
  const online = await prisma.user.count({ where: { lastSeen: { gte: desde } } });
  const onlineComPlaneta = await prisma.user.count({
    where: { lastSeen: { gte: desde }, planet: { isNot: null } },
  });

  // Cadastros das últimas 24h / 7 dias (ritmo de entrada).
  const h24 = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const d7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const novos24h = await prisma.user.count({ where: { createdAt: { gte: h24 } } });
  const novos7d = await prisma.user.count({ where: { createdAt: { gte: d7 } } });

  const f = (n: number) => n.toLocaleString("pt-BR");
  console.log(`\n===== ESTATÍSTICAS (este banco) =====`);
  console.log(`Contas no total:            ${f(totalContas)}`);
  console.log(`  com planeta (no round):   ${f(comPlaneta)}`);
  console.log(`  só conta (sem planeta):   ${f(semPlaneta)}`);
  console.log(`\n--- Campanha ---`);
  console.log(`Cadastros da campanha:      ${f(campanhaTotal)}   (contas com save na nuvem)`);
  console.log(`  migraram pro round daqui: ${f(campanhaComPlaneta)}   (têm planeta neste banco)`);
  console.log(`  só campanha (sem planeta):${f(campanhaSoCampanha)}`);
  console.log(`\n--- Online (últimos ${onlineMin} min) ---`);
  console.log(`Online agora:               ${f(online)}`);
  console.log(`  jogando o round:          ${f(onlineComPlaneta)}`);
  console.log(`\n--- Entradas recentes ---`);
  console.log(`Contas novas (24h):         ${f(novos24h)}`);
  console.log(`Contas novas (7 dias):      ${f(novos7d)}`);
  console.log(`\nDica: rode o MESMO comando no 'app-rur' pra ver os números do RUR.`);
  console.log(`      (A conta única campanha↔RUR é a Fase 2, ainda não implantada: o`);
  console.log(`       RUR tem banco próprio, então lá o cruzamento com a campanha ainda`);
  console.log(`       não é possível — só a contagem geral de contas/online do RUR.)`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
