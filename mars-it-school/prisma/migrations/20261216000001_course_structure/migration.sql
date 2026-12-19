BEGIN;

CREATE TABLE "CourseBlock" (
  "id" TEXT NOT NULL,
  "moduleId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  CONSTRAINT "CourseBlock_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseBlock_moduleId_groupId_fkey"
    FOREIGN KEY ("moduleId", "groupId") REFERENCES "CourseModule"("id", "groupId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CourseBlock_id_moduleId_groupId_key" ON "CourseBlock"("id", "moduleId", "groupId");
CREATE UNIQUE INDEX "CourseBlock_moduleId_position_key" ON "CourseBlock"("moduleId", "position");

ALTER TABLE "Lesson" ADD COLUMN "blockId" TEXT;
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_block_requires_module" CHECK ("blockId" IS NULL OR "moduleId" IS NOT NULL);
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_blockId_moduleId_groupId_fkey"
  FOREIGN KEY ("blockId", "moduleId", "groupId") REFERENCES "CourseBlock"("id", "moduleId", "groupId") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Lesson_blockId_moduleId_groupId_idx" ON "Lesson"("blockId", "moduleId", "groupId");

CREATE TYPE "HomeworkKind" AS ENUM ('HOMEWORK', 'TEST', 'PROJECT');
ALTER TABLE "Homework" ADD COLUMN "kind" "HomeworkKind" NOT NULL DEFAULT 'HOMEWORK';
ALTER TABLE "Homework" ADD COLUMN "lessonId" TEXT;
ALTER TABLE "Homework" ADD CONSTRAINT "Homework_lessonId_groupId_fkey"
  FOREIGN KEY ("lessonId", "groupId") REFERENCES "Lesson"("id", "groupId") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Homework_lessonId_groupId_idx" ON "Homework"("lessonId", "groupId");

COMMIT;
