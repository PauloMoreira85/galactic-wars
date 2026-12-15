import { Prisma, PrismaClient } from "@prisma/client";
import { chmodSync, mkdtempSync } from "node:fs";
import { join } from "node:path";

// A prévia roda com o app ainda no ar. Confira a estrutura do SQLite usado pelo
// processo, inclusive se o histórico de migrações não refletir o banco real.
export async function checkEnrollmentSchema(db: PrismaClient) {
  const columns = await db.$queryRaw<{tableName:string; columnName:string}[]>`
    SELECT m.name AS tableName, c.name AS columnName
    FROM sqlite_master AS m JOIN pragma_table_info(m.name) AS c
    WHERE m.type = 'table'`;
  const tables = new Set(columns.map(c => c.tableName));
  const fields = new Set(columns.map(c => c.tableName + "." + c.columnName));
  const missing: string[] = [];
  for (const model of Prisma.dmmf.datamodel.models) {
    const name = model.dbName ?? model.name;
    if (!tables.has(name)) {
      missing.push(name);
      continue;
    }
    for (const field of model.fields) {
      if (field.kind === "object") continue;
      const column = name + "." + (field.dbName ?? field.name);
      if (!fields.has(column)) missing.push(column);
    }
  }
  if (missing.length) {
    throw new Error("Faltam tabelas ou colunas no banco (" + missing.join(", ") +
      "). Confira as migrações do app antes de abrir o Beta 2.");
  }
}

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
