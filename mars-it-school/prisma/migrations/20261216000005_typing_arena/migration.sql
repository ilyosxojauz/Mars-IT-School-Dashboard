BEGIN;

CREATE TABLE "TypingRun" (
  "id" TEXT PRIMARY KEY,
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "mode" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "duration" INTEGER NOT NULL CHECK ("duration" IN (15, 30, 60, 120)),
  "stage" INTEGER CHECK ("stage" BETWEEN 1 AND 8),
  "drill" INTEGER CHECK ("drill" BETWEEN 1 AND 4),
  "dailyDate" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "finishedAt" TIMESTAMP(3),
  "elapsedMs" INTEGER,
  "wpm" INTEGER,
  "accuracy" INTEGER CHECK ("accuracy" BETWEEN 0 AND 100),
  "errors" INTEGER,
  "correct" INTEGER,
  "passed" BOOLEAN NOT NULL DEFAULT false,
  "raceResult" TEXT,
  "dailyCoins" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "TypingRun_scope_wpm_accuracy_idx" ON "TypingRun"("scope", "wpm", "accuracy");
CREATE INDEX "TypingRun_studentId_finishedAt_idx" ON "TypingRun"("studentId", "finishedAt");
CREATE INDEX "TypingRun_studentId_mode_stage_passed_idx" ON "TypingRun"("studentId", "mode", "stage", "passed");

COMMIT;
