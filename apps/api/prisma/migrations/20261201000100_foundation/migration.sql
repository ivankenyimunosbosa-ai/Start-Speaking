CREATE TYPE "CompanyRole" AS ENUM ('COMPANY_ADMIN', 'EMPLOYEE');

CREATE TABLE "Company" (
  "id" UUID PRIMARY KEY,
  "name" TEXT NOT NULL,
  "domains" TEXT[],
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Team" (
  "id" UUID PRIMARY KEY,
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  UNIQUE ("id", "companyId"),
  UNIQUE ("companyId", "name")
);

CREATE TABLE "User" (
  "id" UUID PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "passwordHash" TEXT,
  "locale" TEXT NOT NULL DEFAULT 'es-ES',
  "timezone" TEXT NOT NULL DEFAULT 'Europe/Madrid',
  "superAdmin" BOOLEAN NOT NULL DEFAULT false,
  "totpSecret" TEXT,
  "lastTotpStep" BIGINT,
  "disabled" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Membership" (
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "teamId" UUID,
  "roles" "CompanyRole"[],
  "alias" TEXT,
  "rankingOptIn" BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY ("userId", "companyId"),
  CONSTRAINT "Membership_teamId_companyId_fkey" FOREIGN KEY ("teamId", "companyId") REFERENCES "Team"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "Membership_companyId_teamId_idx" ON "Membership"("companyId", "teamId");

CREATE TABLE "Invite" (
  "id" UUID PRIMARY KEY,
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "teamId" UUID,
  "email" TEXT,
  "tokenHash" TEXT NOT NULL UNIQUE,
  "roles" "CompanyRole"[],
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  CONSTRAINT "Invite_teamId_companyId_fkey" FOREIGN KEY ("teamId", "companyId") REFERENCES "Team"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "AuthSession" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "refreshHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3)
);
CREATE INDEX "AuthSession_userId_idx" ON "AuthSession"("userId");

CREATE TABLE "MagicLink" (
  "tokenHash" TEXT PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3)
);
CREATE INDEX "MagicLink_userId_idx" ON "MagicLink"("userId");

CREATE TABLE "EmployeeProfile" (
  "userId" UUID PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "jobTitle" TEXT,
  "specialty" TEXT,
  "sector" TEXT,
  "selfLevel" TEXT,
  "estimatedLevel" TEXT,
  "technicalInterests" TEXT[],
  "everydayInterests" TEXT[],
  "goals" TEXT[]
);

CREATE TABLE "Schedule" (
  "userId" UUID PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "timezone" TEXT NOT NULL,
  "days" INTEGER[],
  "slots" TEXT[],
  "minutes" INTEGER NOT NULL DEFAULT 10,
  "pushConsent" BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE "ActivityEvent" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "companyId" UUID,
  "kind" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ActivityEvent_companyId_occurredAt_idx" ON "ActivityEvent"("companyId", "occurredAt");

CREATE TABLE "AuditLog" (
  "id" UUID PRIMARY KEY,
  "actorId" UUID NOT NULL,
  "companyId" UUID,
  "action" TEXT NOT NULL,
  "targetId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AuditLog_companyId_createdAt_idx" ON "AuditLog"("companyId", "createdAt");
