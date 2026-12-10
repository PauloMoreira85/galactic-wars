// Mostra a última vez que o dono de UM planeta (por coord) logou/esteve ativo
// (User.lastSeen), em horário de Brasília. Só leitura.
//
//   docker compose exec app node server/dist/ultimo-login.js coord=2:5:2
import { prisma } from "./db.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

async function main() {
  const coord = arg("coord");
  if (!coord) { console.log("Uso: coord=2:5:2"); return; }
  const [g, s, slot] = coord.split(":").map(Number);

  const p = await prisma.planet.findFirst({
    where: { galaxy: g, system: s, slot },
    include: { user: { select: { username: true, lastSeen: true, onlineMs: true } } },
  });
  if (!p) { console.log(`Nenhum planeta em ${coord}.`); return; }

  const last = new Date(p.user.lastSeen);
  const agoraMs = Date.now() - last.getTime();
  const h = Math.floor(agoraMs / 3600000);
  const dias = Math.floor(h / 24);
  const faz = dias >= 1 ? `${dias}d ${h % 24}h atrás` : `${h}h ${Math.floor((agoraMs % 3600000) / 60000)}min atrás`;

  console.log(`\n${coord} — "${p.name}" (${p.user.username})`);
  console.log(`  Último login: ${last.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} (${faz})`);
  console.log(`  Tempo total online: ${Math.round(Number(p.user.onlineMs) / 60000)} min`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
