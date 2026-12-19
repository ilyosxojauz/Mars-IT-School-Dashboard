BEGIN;

ALTER TABLE "Enrollment" ADD COLUMN "learningLevel" TEXT;
ALTER TABLE "Lesson" ADD COLUMN "moduleId" TEXT;
CREATE UNIQUE INDEX "Lesson_id_groupId_key" ON "Lesson"("id", "groupId");
CREATE INDEX "Lesson_moduleId_groupId_idx" ON "Lesson"("moduleId", "groupId");

CREATE TABLE "CourseModule" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "position" INTEGER NOT NULL,
  CONSTRAINT "CourseModule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CourseModule_id_groupId_key" ON "CourseModule"("id", "groupId");
CREATE UNIQUE INDEX "CourseModule_groupId_position_key" ON "CourseModule"("groupId", "position");
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_moduleId_groupId_fkey"
  FOREIGN KEY ("moduleId", "groupId") REFERENCES "CourseModule"("id", "groupId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "StudentLessonProgress" (
  "lessonId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3),
  "rating" INTEGER CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "StudentLessonProgress_pkey" PRIMARY KEY ("lessonId", "enrollmentId"),
  CONSTRAINT "StudentLessonProgress_lessonId_groupId_fkey"
    FOREIGN KEY ("lessonId", "groupId") REFERENCES "Lesson"("id", "groupId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StudentLessonProgress_enrollmentId_groupId_fkey"
    FOREIGN KEY ("enrollmentId", "groupId") REFERENCES "Enrollment"("id", "groupId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "StudentLessonProgress_enrollmentId_groupId_idx" ON "StudentLessonProgress"("enrollmentId", "groupId");

CREATE TABLE "SupplementalLesson" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "location" TEXT,
  CONSTRAINT "SupplementalLesson_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SupplementalLesson_groupId_startsAt_idx" ON "SupplementalLesson"("groupId", "startsAt");

COMMIT;
