CREATE TYPE "NewsSourceKind" AS ENUM ('RSS', 'JSON');

CREATE TABLE "NewsSource" (
  "id" UUID PRIMARY KEY,
  "name" TEXT NOT NULL,
  "url" TEXT NOT NULL UNIQUE,
  "kind" "NewsSourceKind" NOT NULL,
  "example" BOOLEAN NOT NULL DEFAULT false,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "lastChecked" TIMESTAMP(3),
  "lastError" TEXT
);

CREATE TABLE "NewsArticle" (
  "id" UUID PRIMARY KEY,
  "sourceId" UUID NOT NULL REFERENCES "NewsSource"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "url" TEXT NOT NULL UNIQUE,
  "publishedAt" TIMESTAMP(3) NOT NULL,
  "adaptation" JSONB NOT NULL
);
CREATE INDEX "NewsArticle_publishedAt_idx" ON "NewsArticle"("publishedAt");

CREATE TABLE "NewsInteraction" (
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "articleId" UUID NOT NULL REFERENCES "NewsArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("userId", "articleId", "kind")
);

CREATE TABLE "NewsShare" (
  "articleId" UUID NOT NULL REFERENCES "NewsArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "teamId" UUID NOT NULL REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sharedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("articleId", "teamId")
);

CREATE TABLE "NewsAudio" (
  "articleId" UUID NOT NULL REFERENCES "NewsArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "level" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL,
  PRIMARY KEY ("articleId", "level")
);
