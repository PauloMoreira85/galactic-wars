ALTER TABLE "Alliance" ADD COLUMN "recruitment" TEXT;

CREATE TABLE "MentorOffer" (
    "planetId" TEXT NOT NULL PRIMARY KEY,
    "focus" TEXT NOT NULL,
    "open" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "MentorOffer_planetId_fkey" FOREIGN KEY ("planetId") REFERENCES "Planet" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Apprenticeship" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "accepted" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Apprenticeship_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Planet" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Apprenticeship_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorOffer" ("planetId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Apprenticeship_studentId_key" ON "Apprenticeship"("studentId");
CREATE INDEX "Apprenticeship_mentorId_accepted_idx" ON "Apprenticeship"("mentorId", "accepted");

CREATE TABLE "RoundVisit" (
    "planetId" TEXT NOT NULL PRIMARY KEY,
    "firstAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "day1" BOOLEAN NOT NULL DEFAULT false,
    "day3" BOOLEAN NOT NULL DEFAULT false,
    "day7" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "RoundVisit_planetId_fkey" FOREIGN KEY ("planetId") REFERENCES "Planet" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
