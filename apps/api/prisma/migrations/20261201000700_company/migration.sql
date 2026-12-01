CREATE TABLE "CompanyActivity" (
  "eventId" UUID NOT NULL REFERENCES "ActivityEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "companyId" UUID NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("eventId", "companyId")
);
CREATE INDEX "CompanyActivity_companyId_occurredAt_idx" ON "CompanyActivity"("companyId", "occurredAt");
CREATE INDEX "CompanyActivity_companyId_userId_occurredAt_idx" ON "CompanyActivity"("companyId", "userId", "occurredAt");
