CREATE TABLE "CampaignResult" (
    "week" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "achievedAt" DATETIME NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "snapshot" TEXT NOT NULL,
    PRIMARY KEY ("week", "userId"),
    CONSTRAINT "CampaignResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CampaignResult_week_score_achievedAt_idx" ON "CampaignResult" ("week", "score", "achievedAt");

CREATE TABLE "CampaignVisit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "started" DATETIME NOT NULL,
    "lastActive" DATETIME NOT NULL,
    "resumed" BOOLEAN NOT NULL,
    "peak" INTEGER NOT NULL,
    "returned" DATETIME,
    "rurClick" DATETIME,
    "mainClick" DATETIME,
    "rurEntered" DATETIME,
    "mainEntered" DATETIME
);
CREATE INDEX "CampaignVisit_started_idx" ON "CampaignVisit" ("started");
