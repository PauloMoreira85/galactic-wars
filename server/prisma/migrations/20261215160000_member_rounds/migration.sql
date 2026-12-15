CREATE TABLE "MemberRound" (
    "userId" TEXT NOT NULL,
    "roundStartAt" DATETIME NOT NULL,
    PRIMARY KEY ("userId", "roundStartAt"),
    CONSTRAINT "MemberRound_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
