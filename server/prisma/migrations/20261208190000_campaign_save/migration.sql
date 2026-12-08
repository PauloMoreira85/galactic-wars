-- Save da Campanha (single-player) na nuvem, por conta. Conta única: o jogador
-- continua a campanha em qualquer aparelho logando com a conta do Galactic War.
CREATE TABLE "CampaignSave" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "data" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CampaignSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
