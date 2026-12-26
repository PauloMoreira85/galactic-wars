CREATE TABLE "ForumLink" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "forumId" INTEGER NOT NULL,
    "registeredAt" INTEGER NOT NULL,
    "readThrough" INTEGER NOT NULL,
    "linkedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ForumLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ForumLink_forumId_key" ON "ForumLink"("forumId");
