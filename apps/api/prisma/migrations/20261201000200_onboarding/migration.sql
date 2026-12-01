CREATE TYPE "RequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "User"
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "onboardingStep" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "CompanyRequest" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3)
);
CREATE INDEX "CompanyRequest_status_createdAt_idx" ON "CompanyRequest"("status", "createdAt");
CREATE INDEX "CompanyRequest_userId_idx" ON "CompanyRequest"("userId");
CREATE UNIQUE INDEX "CompanyRequest_pending_user_key" ON "CompanyRequest"("userId") WHERE "status" = 'PENDING';
