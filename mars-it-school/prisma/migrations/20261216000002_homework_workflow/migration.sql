BEGIN;

CREATE TYPE "HomeworkReviewStatus" AS ENUM ('PENDING', 'ACCEPTED', 'RETURNED');
ALTER TABLE "Homework"
  ADD COLUMN "example" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "criteria" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "maxCoins" INTEGER NOT NULL DEFAULT 10000 CHECK ("maxCoins" BETWEEN 0 AND 10000),
  ADD COLUMN "checklist" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "HomeworkSubmission"
  ADD COLUMN "status" "HomeworkReviewStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "attemptNumber" INTEGER NOT NULL DEFAULT 1;
UPDATE "HomeworkSubmission" SET "status" = 'ACCEPTED' WHERE "reviewedAt" IS NOT NULL;

CREATE TABLE "HomeworkAttempt" (
  "id" TEXT PRIMARY KEY,
  "homeworkId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "url" TEXT,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" "HomeworkReviewStatus" NOT NULL DEFAULT 'PENDING',
  "grade" INTEGER,
  "feedback" TEXT NOT NULL DEFAULT '',
  "coins" INTEGER NOT NULL DEFAULT 0,
  "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "HomeworkAttempt_homeworkId_enrollmentId_fkey"
    FOREIGN KEY ("homeworkId", "enrollmentId") REFERENCES "HomeworkSubmission"("homeworkId", "enrollmentId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "HomeworkAttempt_homeworkId_enrollmentId_number_key" ON "HomeworkAttempt"("homeworkId", "enrollmentId", "number");
INSERT INTO "HomeworkAttempt" (
  "id", "homeworkId", "enrollmentId", "number", "content", "url", "submittedAt", "status", "grade", "feedback", "coins", "reviewedAt"
)
SELECT gen_random_uuid()::text, "homeworkId", "enrollmentId", 1, "content", "url", "submittedAt", "status", "grade", "feedback", "coins", "reviewedAt"
FROM "HomeworkSubmission";

CREATE TABLE "HomeworkFile" (
  "attemptId" TEXT PRIMARY KEY REFERENCES "HomeworkAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "size" INTEGER NOT NULL CHECK ("size" BETWEEN 1 AND 41943040),
  "data" BYTEA NOT NULL
);
CREATE TABLE "HomeworkChecklist" (
  "homeworkId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "checked" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
  CONSTRAINT "HomeworkChecklist_pkey" PRIMARY KEY ("homeworkId", "enrollmentId"),
  CONSTRAINT "HomeworkChecklist_homeworkId_groupId_fkey"
    FOREIGN KEY ("homeworkId", "groupId") REFERENCES "Homework"("id", "groupId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "HomeworkChecklist_enrollmentId_groupId_fkey"
    FOREIGN KEY ("enrollmentId", "groupId") REFERENCES "Enrollment"("id", "groupId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "HomeworkChecklist_enrollmentId_groupId_idx" ON "HomeworkChecklist"("enrollmentId", "groupId");

COMMIT;
