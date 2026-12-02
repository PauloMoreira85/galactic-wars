// Read-only: mostra o CONTATO do dono de um planeta (nome, WhatsApp, e-mail, último
// login). Pra reativar jogador inativo. Dados privados — uso interno do admin.
//
//   docker compose exec app node server/dist/contato-planeta.js coord=4:1:3
import { prisma } from "./db.js";

function arg(name: string): string {
  const a = process.argv.slice(2).find((x) => x.startsWith(name + "="));
  return a ? a.split("=").slice(1).join("=") : "";
}

async function main() {
  const coord = arg("coord"); // "g:s:slot"
  if (!coord) { console.log("Uso: coord=4:1:3"); return; }
  const [g, s, slot] = coord.split(":").map(Number);
  const p = await prisma.planet.findFirst({
    where: { galaxy: g, system: s, slot },
    include: { user: { select: { username: true, email: true, fullName: true, whatsapp: true, lastSeen: true } } },
  });
  if (!p) { console.log(`Nenhum planeta em ${coord}.`); return; }
  const dias = Math.floor((Date.now() - new Date(p.user.lastSeen).getTime()) / (24 * 60 * 60 * 1000));
  console.log(`\n=== CONTATO ${coord} ===`);
  console.log(`  Planeta:    "${p.name}"`);
  console.log(`  Comandante: ${p.user.username}`);
  console.log(`  Nome real:  ${p.user.fullName ?? "— não informado —"}`);
  console.log(`  WhatsApp:   ${p.user.whatsapp ?? "— não informado —"}`);
  console.log(`  E-mail:     ${p.user.email ?? "— não informado —"}`);
  console.log(`  Último login: há ${dias} dia(s)`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
