ALTER TABLE "Company" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Europe/Madrid';
ALTER TABLE "ConversationSession" ADD COLUMN "verifiedSpeechSeconds" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ActivityEvent" ADD COLUMN "sourceKey" TEXT;
CREATE UNIQUE INDEX "ActivityEvent_userId_sourceKey_key" ON "ActivityEvent"("userId", "sourceKey");

CREATE TABLE "ScoringConfig" (
  "id" TEXT PRIMARY KEY,
  "rules" JSONB NOT NULL,
  "example" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "PointsLedger" (
  "eventId" UUID NOT NULL REFERENCES "ActivityEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "teamId" UUID REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "points" INTEGER NOT NULL,
  "dayKey" TEXT NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("eventId", "companyId")
);
CREATE INDEX "PointsLedger_companyId_occurredAt_idx" ON "PointsLedger"("companyId", "occurredAt");
CREATE INDEX "PointsLedger_userId_companyId_dayKey_kind_idx" ON "PointsLedger"("userId", "companyId", "dayKey", "kind");

CREATE TABLE "LeaderboardSnapshot" (
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "scope" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "placements" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("companyId", "scope", "period", "startsAt")
);

CREATE TABLE "NotificationTemplate" (
  "kind" TEXT PRIMARY KEY,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "example" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "ScheduledNotification" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "dayKey" TEXT NOT NULL,
  "slot" TEXT NOT NULL,
  "link" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'QUEUED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentAt" TIMESTAMP(3),
  "openedAt" TIMESTAMP(3),
  "convertedAt" TIMESTAMP(3),
  UNIQUE ("userId", "dayKey", "slot")
);
CREATE INDEX "ScheduledNotification_userId_dayKey_state_idx" ON "ScheduledNotification"("userId", "dayKey", "state");

CREATE TABLE "DeviceToken" (
  "endpoint" TEXT PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "provider" TEXT NOT NULL,
  "keys" JSONB,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "DeviceToken_userId_idx" ON "DeviceToken"("userId");
