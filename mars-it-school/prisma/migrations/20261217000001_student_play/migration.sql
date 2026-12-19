BEGIN;
ALTER TABLE "Group" ADD COLUMN "lessonDurationMinutes" INTEGER NOT NULL DEFAULT 90
  CHECK ("lessonDurationMinutes" BETWEEN 1 AND 720);
CREATE TABLE "PlayRun" (
  "id" TEXT PRIMARY KEY, "ownerId" TEXT NOT NULL REFERENCES "Student"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "peerId" TEXT REFERENCES "Student"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "game" TEXT NOT NULL, "mode" TEXT NOT NULL, "code" TEXT UNIQUE, "state" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
  "pausedAt" TIMESTAMP(3), "finishedAt" TIMESTAMP(3), "result" TEXT, "score" INTEGER
);
CREATE INDEX "PlayRun_ownerId_game_finishedAt_idx" ON "PlayRun"("ownerId","game","finishedAt");
CREATE INDEX "PlayRun_peerId_game_finishedAt_idx" ON "PlayRun"("peerId","game","finishedAt");
CREATE TABLE "PlayQuiz" (
  "id" TEXT PRIMARY KEY, "groupId" TEXT NOT NULL REFERENCES "Group"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "code" TEXT NOT NULL UNIQUE, "title" TEXT NOT NULL, "questions" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "startsAt" TIMESTAMP(3), "closedAt" TIMESTAMP(3)
);
CREATE INDEX "PlayQuiz_groupId_createdAt_idx" ON "PlayQuiz"("groupId","createdAt");
CREATE TABLE "PlayQuizSeat" (
  "quizId" TEXT NOT NULL REFERENCES "PlayQuiz"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "answers" JSONB NOT NULL DEFAULT '[]', PRIMARY KEY ("quizId","studentId")
);
CREATE INDEX "PlayQuizSeat_studentId_idx" ON "PlayQuizSeat"("studentId");
COMMIT;
