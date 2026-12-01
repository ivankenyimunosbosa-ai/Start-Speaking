CREATE TYPE "VoiceMode" AS ENUM ('ENGINEER', 'EVERYDAY');
CREATE TYPE "ConversationStatus" AS ENUM ('ACTIVE', 'FINISHING', 'COMPLETED');

CREATE TABLE "Scenario" (
  "id" UUID PRIMARY KEY,
  "specialty" TEXT,
  "title" TEXT NOT NULL,
  "context" TEXT NOT NULL,
  "assistantRole" TEXT NOT NULL,
  "objectives" TEXT[],
  "terms" TEXT[],
  "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "ConversationSession" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "scenarioId" UUID REFERENCES "Scenario"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "mode" "VoiceMode" NOT NULL,
  "status" "ConversationStatus" NOT NULL DEFAULT 'ACTIVE',
  "topic" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "minutes" INTEGER NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "consentedAt" TIMESTAMP(3) NOT NULL,
  "endedAt" TIMESTAMP(3),
  "effectiveSeconds" INTEGER NOT NULL DEFAULT 0,
  "spanishSwitches" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "ConversationSession_userId_startedAt_idx" ON "ConversationSession"("userId", "startedAt");

CREATE TABLE "ConversationTurn" (
  "id" UUID PRIMARY KEY,
  "sessionId" UUID NOT NULL REFERENCES "ConversationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "role" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "language" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ConversationTurn_sessionId_createdAt_idx" ON "ConversationTurn"("sessionId", "createdAt");

CREATE TABLE "SessionFeedback" (
  "sessionId" UUID PRIMARY KEY REFERENCES "ConversationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "details" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Term" (
  "id" UUID PRIMARY KEY,
  "ownerId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "word" TEXT NOT NULL,
  "translation" TEXT NOT NULL,
  CONSTRAINT "Term_ownerId_word_key" UNIQUE ("ownerId", "word")
);

CREATE TABLE "UserTerm" (
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "termId" UUID NOT NULL REFERENCES "Term"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'NEW',
  "nextReview" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("userId", "termId")
);
CREATE INDEX "UserTerm_userId_nextReview_idx" ON "UserTerm"("userId", "nextReview");
