BEGIN;
CREATE TABLE "BattleRoom" (
  "id" TEXT PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "category" TEXT NOT NULL,
  "difficulty" TEXT NOT NULL,
  "capacity" INTEGER NOT NULL CHECK ("capacity" IN (2,3,4,6,8)),
  "kind" TEXT NOT NULL CHECK ("kind" IN ('queue','private','bot')),
  "status" TEXT NOT NULL DEFAULT 'WAITING' CHECK ("status" IN ('WAITING','RUNNING','FINISHED','CANCELLED')),
  "questions" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startsAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3)
);
CREATE INDEX "BattleRoom_kind_status_category_difficulty_createdAt_idx" ON "BattleRoom"("kind","status","category","difficulty","createdAt");
CREATE TABLE "BattlePlayer" (
  "id" TEXT PRIMARY KEY,
  "roomId" TEXT NOT NULL REFERENCES "BattleRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "studentId" TEXT REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "score" INTEGER NOT NULL DEFAULT 0,
  "outcome" TEXT,
  "xp" INTEGER NOT NULL DEFAULT 0,
  "reaction" TEXT,
  "reactionAt" TIMESTAMP(3),
  UNIQUE ("roomId","studentId")
);
CREATE INDEX "BattlePlayer_studentId_joinedAt_idx" ON "BattlePlayer"("studentId","joinedAt");
CREATE TABLE "BattleAnswer" (
  "playerId" TEXT NOT NULL REFERENCES "BattlePlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "round" INTEGER NOT NULL CHECK ("round" BETWEEN 0 AND 3),
  "choice" INTEGER NOT NULL CHECK ("choice" BETWEEN 0 AND 3),
  "points" INTEGER NOT NULL CHECK ("points" BETWEEN 0 AND 150),
  PRIMARY KEY ("playerId","round")
);
CREATE TABLE "BattleInvite" (
  "roomId" TEXT NOT NULL REFERENCES "BattleRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("roomId","studentId")
);
CREATE INDEX "BattleInvite_studentId_idx" ON "BattleInvite"("studentId");
COMMIT;
