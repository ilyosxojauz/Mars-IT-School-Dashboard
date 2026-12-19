BEGIN;
CREATE TABLE "AlgoAttempt" (
  "id" TEXT PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "problemId" TEXT NOT NULL, "language" TEXT NOT NULL, "source" TEXT NOT NULL, "status" TEXT NOT NULL,
  "passed" INTEGER NOT NULL, "total" INTEGER NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AlgoAttempt_studentId_problemId_createdAt_idx" ON "AlgoAttempt"("studentId", "problemId", "createdAt");
CREATE TABLE "AlgoSolve" (
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "problemId" TEXT NOT NULL, "xp" INTEGER NOT NULL, "solvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("studentId", "problemId")
);
COMMIT;
