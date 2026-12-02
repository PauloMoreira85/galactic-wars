-- CreateTable
CREATE TABLE "GalaxyBanVote" (
    "voterPlanetId" TEXT NOT NULL PRIMARY KEY,
    "galaxy" INTEGER NOT NULL,
    "targetPlanetId" TEXT NOT NULL
);

-- CreateIndex
CREATE INDEX "GalaxyBanVote_galaxy_idx" ON "GalaxyBanVote"("galaxy");
