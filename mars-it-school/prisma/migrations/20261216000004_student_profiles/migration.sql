BEGIN;

CREATE TABLE "StudentProfile" (
  "studentId" TEXT PRIMARY KEY REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "bio" TEXT NOT NULL DEFAULT '',
  "avatar" JSONB NOT NULL DEFAULT '{}'
);
CREATE TABLE "StudentProfilePhoto" (
  "studentId" TEXT PRIMARY KEY REFERENCES "StudentProfile"("studentId") ON DELETE CASCADE ON UPDATE CASCADE,
  "data" BYTEA NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "StudentCertificate" (
  "id" TEXT PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL,
  "verificationUrl" TEXT
);
CREATE INDEX "StudentCertificate_studentId_issuedAt_idx" ON "StudentCertificate"("studentId", "issuedAt");

COMMIT;
