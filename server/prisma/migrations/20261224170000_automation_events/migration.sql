CREATE TABLE "AutomationEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "planetId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tick" INTEGER NOT NULL,
    "at" DATETIME NOT NULL,
    "recent" BOOLEAN NOT NULL DEFAULT false,
    "push" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "AutomationEvent_planetId_fkey" FOREIGN KEY ("planetId") REFERENCES "Planet" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AutomationEvent_planetId_at_idx" ON "AutomationEvent"("planetId", "at");
CREATE INDEX "AutomationEvent_at_idx" ON "AutomationEvent"("at");
