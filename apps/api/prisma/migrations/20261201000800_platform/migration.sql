ALTER TABLE "Company" ADD COLUMN "licenseLimit" INTEGER;

CREATE TABLE "AiUsage" (
  "id" UUID PRIMARY KEY,
  "userId" UUID REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "operation" TEXT NOT NULL,
  "quantity" DOUBLE PRECISION NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AiUsage_occurredAt_operation_idx" ON "AiUsage"("occurredAt", "operation");
CREATE INDEX "AiUsage_userId_occurredAt_idx" ON "AiUsage"("userId", "occurredAt");

CREATE TABLE "NotificationPolicy" (
  "id" TEXT PRIMARY KEY,
  "dailyCap" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
