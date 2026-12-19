CREATE TABLE "MarketingVisit" (
    "round" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "firstAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clicked" BOOLEAN NOT NULL DEFAULT false,
    "started" BOOLEAN NOT NULL DEFAULT false,
    "profile" BOOLEAN NOT NULL DEFAULT false,
    "convertedAt" DATETIME,
    "planetId" TEXT,
    PRIMARY KEY ("round", "id"),
    CONSTRAINT "MarketingVisit_planetId_fkey" FOREIGN KEY ("planetId") REFERENCES "Planet" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MarketingVisit_round_planetId_key" ON "MarketingVisit"("round", "planetId");
CREATE INDEX "MarketingVisit_planetId_idx" ON "MarketingVisit"("planetId");
CREATE TABLE "MarketingSpend" (
    "round" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "cents" INTEGER NOT NULL,
    PRIMARY KEY ("round", "channel")
);
