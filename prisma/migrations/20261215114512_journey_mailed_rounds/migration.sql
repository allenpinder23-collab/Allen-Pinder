-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ClientJourney" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "revokedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "idClubAt" DATETIME,
    "freezesDone" TEXT NOT NULL DEFAULT '[]',
    "freezeStepAt" DATETIME,
    "round" INTEGER NOT NULL DEFAULT 1,
    "mailedRounds" TEXT NOT NULL DEFAULT '{}',
    "goal" TEXT,
    "answersEnc" TEXT,
    "answersIv" TEXT,
    "answersTag" TEXT,
    "questionnaireAt" DATETIME,
    "statementsEnc" TEXT,
    "statementsIv" TEXT,
    "statementsTag" TEXT,
    "statementsAt" DATETIME,
    "planStatus" TEXT NOT NULL DEFAULT 'none',
    "planError" TEXT,
    "planId" TEXT,
    "resourcesEnc" TEXT,
    "resourcesIv" TEXT,
    "resourcesTag" TEXT,
    "approvedAt" DATETIME,
    "approvedById" TEXT,
    "actionsDone" TEXT NOT NULL DEFAULT '[]',
    CONSTRAINT "ClientJourney_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClientJourney_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ClientJourney" ("actionsDone", "answersEnc", "answersIv", "answersTag", "approvedAt", "approvedById", "clientId", "createdAt", "createdById", "expiresAt", "freezeStepAt", "freezesDone", "goal", "id", "idClubAt", "planError", "planId", "planStatus", "questionnaireAt", "resourcesEnc", "resourcesIv", "resourcesTag", "revokedAt", "round", "statementsAt", "statementsEnc", "statementsIv", "statementsTag", "tokenHash", "updatedAt") SELECT "actionsDone", "answersEnc", "answersIv", "answersTag", "approvedAt", "approvedById", "clientId", "createdAt", "createdById", "expiresAt", "freezeStepAt", "freezesDone", "goal", "id", "idClubAt", "planError", "planId", "planStatus", "questionnaireAt", "resourcesEnc", "resourcesIv", "resourcesTag", "revokedAt", "round", "statementsAt", "statementsEnc", "statementsIv", "statementsTag", "tokenHash", "updatedAt" FROM "ClientJourney";
DROP TABLE "ClientJourney";
ALTER TABLE "new_ClientJourney" RENAME TO "ClientJourney";
CREATE UNIQUE INDEX "ClientJourney_tokenHash_key" ON "ClientJourney"("tokenHash");
CREATE INDEX "ClientJourney_clientId_idx" ON "ClientJourney"("clientId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
