-- Instalações que já usaram db push podem ter as tabelas e dados do Almirante.
CREATE TABLE IF NOT EXISTS "AlmirantePlayer" (
    "playerKey" TEXT NOT NULL PRIMARY KEY,
    "welcomed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "AlmiranteLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "AlmiranteLog_kind_createdAt_idx" ON "AlmiranteLog"("kind", "createdAt");
