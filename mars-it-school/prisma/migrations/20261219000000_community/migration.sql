BEGIN;
CREATE TABLE "CommunityPost" (
 "id" TEXT PRIMARY KEY, "authorId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "groupId" TEXT REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "title" TEXT NOT NULL, "body" TEXT NOT NULL, "projectUrl" TEXT, "hidden" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CommunityPost_hidden_createdAt_idx" ON "CommunityPost"("hidden","createdAt");
CREATE INDEX "CommunityPost_groupId_idx" ON "CommunityPost"("groupId");
CREATE TABLE "CommunityImage" (
 "postId" TEXT PRIMARY KEY REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE, "data" BYTEA NOT NULL
);
CREATE TABLE "CommunityComment" (
 "id" TEXT PRIMARY KEY, "postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "authorId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "parentId" TEXT REFERENCES "CommunityComment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "body" TEXT NOT NULL, "hidden" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CommunityComment_postId_parentId_createdAt_idx" ON "CommunityComment"("postId","parentId","createdAt");
CREATE TABLE "CommunityLike" (
 "postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE, PRIMARY KEY ("postId","studentId")
);
CREATE TABLE "CommunityReport" (
 "id" TEXT PRIMARY KEY, "postId" TEXT NOT NULL REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "commentId" TEXT REFERENCES "CommunityComment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "reporterId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "target" TEXT NOT NULL, "reason" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN','DISMISSED','HIDDEN')),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "resolvedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "CommunityReport_reporterId_target_key" ON "CommunityReport"("reporterId","target");
CREATE INDEX "CommunityReport_status_createdAt_idx" ON "CommunityReport"("status","createdAt");
CREATE TABLE "CommunityEvent" (
 "id" TEXT PRIMARY KEY, "teacherId" TEXT REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "title" TEXT NOT NULL, "description" TEXT NOT NULL, "kind" TEXT NOT NULL CHECK ("kind" IN ('EVENT','CLUB')),
 "location" TEXT NOT NULL, "capacity" INTEGER NOT NULL CHECK ("capacity">0), "startsAt" TIMESTAMP(3) NOT NULL,
 "endsAt" TIMESTAMP(3) NOT NULL CHECK ("endsAt">"startsAt"),
 "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT','PUBLISHED','ARCHIVED'))
);
CREATE INDEX "CommunityEvent_status_startsAt_idx" ON "CommunityEvent"("status","startsAt");
CREATE TABLE "EventRegistration" (
 "eventId" TEXT NOT NULL REFERENCES "CommunityEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("eventId","studentId")
);
CREATE INDEX "EventRegistration_studentId_idx" ON "EventRegistration"("studentId");
CREATE TABLE "HackContest" (
 "id" TEXT PRIMARY KEY, "title" TEXT NOT NULL, "description" TEXT NOT NULL, "preparation" TEXT NOT NULL, "topics" TEXT[] NOT NULL,
 "teamLimit" INTEGER NOT NULL CHECK ("teamLimit">=2), "opensAt" TIMESTAMP(3) NOT NULL,
 "startsAt" TIMESTAMP(3) NOT NULL CHECK ("startsAt">"opensAt"), "endsAt" TIMESTAMP(3) NOT NULL CHECK ("endsAt">"startsAt"),
 "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT','PUBLISHED','ARCHIVED')), "resultsAt" TIMESTAMP(3)
);
CREATE INDEX "HackContest_status_startsAt_idx" ON "HackContest"("status","startsAt");
CREATE TABLE "HackTeam" (
 "id" TEXT PRIMARY KEY, "contestId" TEXT NOT NULL REFERENCES "HackContest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "captainId" TEXT REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE, "name" TEXT NOT NULL, "code" TEXT NOT NULL
);
CREATE UNIQUE INDEX "HackTeam_code_key" ON "HackTeam"("code");
CREATE UNIQUE INDEX "HackTeam_id_contestId_key" ON "HackTeam"("id","contestId");
CREATE UNIQUE INDEX "HackTeam_contestId_name_key" ON "HackTeam"("contestId","name");
CREATE TABLE "HackParticipant" (
 "contestId" TEXT NOT NULL REFERENCES "HackContest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "teamId" TEXT REFERENCES "HackTeam"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("contestId","studentId")
);
CREATE INDEX "HackParticipant_teamId_idx" ON "HackParticipant"("teamId");
CREATE INDEX "HackParticipant_studentId_idx" ON "HackParticipant"("studentId");
CREATE TABLE "HackEntry" (
 "id" TEXT PRIMARY KEY, "contestId" TEXT NOT NULL REFERENCES "HackContest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "teamId" TEXT REFERENCES "HackTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "title" TEXT NOT NULL, "summary" TEXT NOT NULL, "topic" TEXT NOT NULL, "github" TEXT NOT NULL, "demo" TEXT, "video" TEXT,
 "score" INTEGER CHECK ("score" BETWEEN 0 AND 100), "feedback" TEXT, "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "HackEntry_teamId_key" ON "HackEntry"("teamId");
CREATE UNIQUE INDEX "HackEntry_contestId_studentId_key" ON "HackEntry"("contestId","studentId");
ALTER TABLE "StudentCertificate" ADD COLUMN "hackEntryId" TEXT REFERENCES "HackEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "StudentCertificate_studentId_hackEntryId_key" ON "StudentCertificate"("studentId","hackEntryId");
COMMIT;
