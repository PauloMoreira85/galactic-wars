CREATE TABLE "HallPodium" (
    "round" INTEGER NOT NULL PRIMARY KEY,
    "snapshotKey" TEXT NOT NULL,
    "alliances" JSONB NOT NULL,
    "galaxies" JSONB NOT NULL
);
CREATE UNIQUE INDEX "HallPodium_snapshotKey_key" ON "HallPodium"("snapshotKey");
