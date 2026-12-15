-- CreateTable
CREATE TABLE "IntakeLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntakeLink_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IntakeLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CreditReportSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "intakeLinkId" TEXT NOT NULL,
    "encryptedHtml" TEXT,
    "iv" TEXT,
    "authTag" TEXT,
    "source" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "summary" TEXT,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "downloadedAt" DATETIME,
    "purgedAt" DATETIME,
    CONSTRAINT "CreditReportSubmission_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CreditReportSubmission_intakeLinkId_fkey" FOREIGN KEY ("intakeLinkId") REFERENCES "IntakeLink" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "IntakeLink_tokenHash_key" ON "IntakeLink"("tokenHash");

-- CreateIndex
CREATE INDEX "IntakeLink_clientId_idx" ON "IntakeLink"("clientId");

-- CreateIndex
CREATE INDEX "CreditReportSubmission_clientId_idx" ON "CreditReportSubmission"("clientId");
