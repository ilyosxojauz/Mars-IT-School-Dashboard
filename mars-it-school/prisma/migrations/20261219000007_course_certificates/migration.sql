BEGIN;
ALTER TABLE "StudentCertificate" ADD COLUMN "courseId" TEXT;
ALTER TABLE "StudentCertificate" ADD CONSTRAINT "StudentCertificate_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "StudentCertificate_courseId_issuedAt_idx" ON "StudentCertificate"("courseId", "issuedAt");
CREATE UNIQUE INDEX "StudentCertificate_active_course_key" ON "StudentCertificate"("studentId", "courseId")
  WHERE "courseId" IS NOT NULL AND "revokedAt" IS NULL;
COMMIT;
