import { PrismaClient } from "@prisma/client";
import { chmodSync, mkdtempSync } from "node:fs";
import { join } from "node:path";

// Uma cópia SQLite consistente inclui as escritas que ainda estão no WAL.
// Cada tentativa usa uma pasta privada e inédita no mesmo volume do banco.
export async function backupBeforeEnrollment(db: PrismaClient, directory: string) {
  const folder = mkdtempSync(join(directory,"antes-beta2-"));
  const file = join(folder,"universo.db");
  await db.$executeRaw`VACUUM INTO ${file}`;
  chmodSync(file,0o600);
  const copy = new PrismaClient({datasourceUrl:"file:"+file.replaceAll("\\","/")});
  try {
    const integrity = await copy.$queryRaw<{integrity_check:string}[]>`PRAGMA integrity_check`;
    if (integrity.length!==1 || integrity[0].integrity_check!=="ok") {
      throw new Error("A cópia de segurança falhou na verificação de integridade.");
    }
    const counts = async (client: PrismaClient)=>[
      (await client.gameState.findUniqueOrThrow({where:{id:1}})).tickNumber,
      await client.user.count(),await client.campaignSave.count(),await client.planet.count(),
      await client.hallOfFame.count(),await client.forumTopic.count(),await client.forumPost.count(),
    ];
    const source = await counts(db), saved = await counts(copy);
    if (source.some((n,i)=>n!==saved[i])) throw new Error("Os totais do backup não conferem.");
    return file;
  } finally {
    await copy.$disconnect();
  }
}
