-- CreateTable
CREATE TABLE "JourneyDeliverable" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "journeyId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "dataEnc" TEXT NOT NULL,
    "dataIv" TEXT NOT NULL,
    "dataTag" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "source" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" DATETIME,
    "approvedById" TEXT,
    "clientDownloadedAt" DATETIME,
    CONSTRAINT "JourneyDeliverable_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "ClientJourney" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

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
INSERT INTO "new_ClientJourney" ("actionsDone", "answersEnc", "answersIv", "answersTag", "approvedAt", "approvedById", "clientId", "createdAt", "createdById", "expiresAt", "freezeStepAt", "freezesDone", "goal", "id", "idClubAt", "planError", "planId", "planStatus", "questionnaireAt", "resourcesEnc", "resourcesIv", "resourcesTag", "revokedAt", "statementsAt", "statementsEnc", "statementsIv", "statementsTag", "tokenHash", "updatedAt") SELECT "actionsDone", "answersEnc", "answersIv", "answersTag", "approvedAt", "approvedById", "clientId", "createdAt", "createdById", "expiresAt", "freezeStepAt", "freezesDone", "goal", "id", "idClubAt", "planError", "planId", "planStatus", "questionnaireAt", "resourcesEnc", "resourcesIv", "resourcesTag", "revokedAt", "statementsAt", "statementsEnc", "statementsIv", "statementsTag", "tokenHash", "updatedAt" FROM "ClientJourney";
DROP TABLE "ClientJourney";
ALTER TABLE "new_ClientJourney" RENAME TO "ClientJourney";
CREATE UNIQUE INDEX "ClientJourney_tokenHash_key" ON "ClientJourney"("tokenHash");
CREATE INDEX "ClientJourney_clientId_idx" ON "ClientJourney"("clientId");
CREATE TABLE "new_CreditReportSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "journeyId" TEXT NOT NULL,
    "encryptedHtml" TEXT,
    "iv" TEXT,
    "authTag" TEXT,
    "source" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 1,
    "summary" TEXT,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "downloadedAt" DATETIME,
    "purgedAt" DATETIME,
    CONSTRAINT "CreditReportSubmission_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CreditReportSubmission_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "ClientJourney" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CreditReportSubmission" ("authTag", "byteSize", "clientId", "downloadedAt", "encryptedHtml", "id", "iv", "journeyId", "purgedAt", "source", "submittedAt", "summary") SELECT "authTag", "byteSize", "clientId", "downloadedAt", "encryptedHtml", "id", "iv", "journeyId", "purgedAt", "source", "submittedAt", "summary" FROM "CreditReportSubmission";
DROP TABLE "CreditReportSubmission";
ALTER TABLE "new_CreditReportSubmission" RENAME TO "CreditReportSubmission";
CREATE INDEX "CreditReportSubmission_clientId_idx" ON "CreditReportSubmission"("clientId");
CREATE INDEX "CreditReportSubmission_journeyId_idx" ON "CreditReportSubmission"("journeyId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "JourneyDeliverable_journeyId_idx" ON "JourneyDeliverable"("journeyId");
