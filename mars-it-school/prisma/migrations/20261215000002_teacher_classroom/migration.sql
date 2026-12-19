BEGIN;

CREATE UNIQUE INDEX "Enrollment_id_groupId_key" ON "Enrollment"("id", "groupId");

CREATE TABLE "Lesson" (
    "id" TEXT PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "Lesson_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Lesson_groupId_date_key" ON "Lesson"("groupId", "date");

CREATE TABLE "LessonCoin" (
    "enrollmentId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "amount" INTEGER NOT NULL CHECK ("amount" BETWEEN 0 AND 10000),
    CONSTRAINT "LessonCoin_pkey" PRIMARY KEY ("enrollmentId", "date"),
    CONSTRAINT "LessonCoin_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Homework" (
    "id" TEXT PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "dueDate" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Homework_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Homework_id_groupId_key" ON "Homework"("id", "groupId");
CREATE INDEX "Homework_groupId_createdAt_idx" ON "Homework"("groupId", "createdAt");

CREATE TABLE "HomeworkSubmission" (
    "homeworkId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "url" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "grade" INTEGER CHECK ("grade" BETWEEN 0 AND 100),
    "feedback" TEXT NOT NULL DEFAULT '',
    "coins" INTEGER NOT NULL DEFAULT 0 CHECK ("coins" BETWEEN 0 AND 10000),
    "reviewedAt" TIMESTAMP(3),
    CONSTRAINT "HomeworkSubmission_pkey" PRIMARY KEY ("homeworkId", "enrollmentId"),
    CONSTRAINT "HomeworkSubmission_homeworkId_groupId_fkey" FOREIGN KEY ("homeworkId", "groupId") REFERENCES "Homework"("id", "groupId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "HomeworkSubmission_enrollmentId_groupId_fkey" FOREIGN KEY ("enrollmentId", "groupId") REFERENCES "Enrollment"("id", "groupId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "HomeworkSubmission_review_check" CHECK (
        ("reviewedAt" IS NULL AND "grade" IS NULL AND "coins" = 0 AND "feedback" = '')
        OR ("reviewedAt" IS NOT NULL AND "grade" IS NOT NULL)
    )
);
CREATE INDEX "HomeworkSubmission_enrollmentId_groupId_idx" ON "HomeworkSubmission"("enrollmentId", "groupId");

COMMIT;
