ALTER TABLE "ConversationSession" ADD COLUMN "rtGrantHash" TEXT;
ALTER TABLE "ConversationSession" ADD COLUMN "rtGrantUntil" TIMESTAMP(3);

CREATE TABLE "ConversationSpeechEvidence" (
  "sessionId" UUID NOT NULL REFERENCES "ConversationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "providerItemId" TEXT NOT NULL,
  "seconds" INTEGER NOT NULL,
  PRIMARY KEY ("sessionId", "providerItemId")
);

CREATE TABLE "RankMovement" (
  "userId" UUID PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "places" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
