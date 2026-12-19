ALTER TABLE "User" ADD COLUMN "teacherId" TEXT;
CREATE UNIQUE INDEX "User_teacherId_key" ON "User" ("teacherId");
ALTER TABLE "User" ADD CONSTRAINT "User_teacherId_fkey"
  FOREIGN KEY ("teacherId") REFERENCES "Teacher" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "User" DROP CONSTRAINT "User_role_student_check";
ALTER TABLE "User" ADD CONSTRAINT "User_role_profile_check" CHECK (
  ("role" = 'ADMIN' AND "studentId" IS NULL AND "teacherId" IS NULL) OR
  ("role" = 'STUDENT' AND "studentId" IS NOT NULL AND "teacherId" IS NULL) OR
  ("role" = 'TEACHER' AND "teacherId" IS NOT NULL AND "studentId" IS NULL)
);

CREATE TABLE "SchoolSettings" (
  "id" INTEGER NOT NULL DEFAULT 1 PRIMARY KEY CHECK ("id" = 1),
  "schoolName" TEXT NOT NULL DEFAULT 'MARS IT School',
  "contactEmail" TEXT NOT NULL DEFAULT '',
  "contactPhone" TEXT NOT NULL DEFAULT ''
);
INSERT INTO "SchoolSettings" ("id") VALUES (1);
