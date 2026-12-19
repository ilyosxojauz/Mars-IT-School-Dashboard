BEGIN;
ALTER TABLE "Lesson" ADD COLUMN "createdAt" TIMESTAMP(3);
ALTER TABLE "Lesson" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "LessonCoin" ADD COLUMN "updatedAt" TIMESTAMP(3);
ALTER TABLE "CommunityEvent" ADD COLUMN "updatedAt" TIMESTAMP(3);
UPDATE "CommunityEvent" SET "updatedAt"=LEAST("startsAt",CURRENT_TIMESTAMP AT TIME ZONE 'UTC');
ALTER TABLE "CommunityEvent" ALTER COLUMN "updatedAt" SET NOT NULL, ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "StudentDiskFile" (
 "id" TEXT PRIMARY KEY, "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "name" TEXT NOT NULL, "size" INTEGER NOT NULL CHECK ("size">0 AND "size"<=41943040),
 "data" BYTEA NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("size"=octet_length("data"))
);
CREATE INDEX "StudentDiskFile_studentId_createdAt_idx" ON "StudentDiskFile"("studentId","createdAt");
CREATE TABLE "StudentPortfolio" (
 "id" TEXT PRIMARY KEY, "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "title" TEXT NOT NULL, "description" TEXT NOT NULL, "url" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "StudentPortfolio_studentId_createdAt_idx" ON "StudentPortfolio"("studentId","createdAt");
CREATE TABLE "DirectMessage" (
 "id" TEXT PRIMARY KEY, "senderId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "recipientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "body" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "readAt" TIMESTAMP(3),
 CHECK ("senderId"<>"recipientId")
);
CREATE INDEX "DirectMessage_senderId_createdAt_idx" ON "DirectMessage"("senderId","createdAt");
CREATE INDEX "DirectMessage_recipientId_readAt_createdAt_idx" ON "DirectMessage"("recipientId","readAt","createdAt");
CREATE TABLE "SchoolAnnouncement" (
 "id" TEXT PRIMARY KEY, "authorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "title" TEXT NOT NULL, "body" TEXT NOT NULL, "audience" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "archivedAt" TIMESTAMP(3)
);
CREATE INDEX "SchoolAnnouncement_createdAt_idx" ON "SchoolAnnouncement"("createdAt");
CREATE TABLE "AnnouncementReceipt" (
 "announcementId" TEXT NOT NULL REFERENCES "SchoolAnnouncement"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "readAt" TIMESTAMP(3), PRIMARY KEY ("announcementId","userId")
);
CREATE INDEX "AnnouncementReceipt_userId_readAt_idx" ON "AnnouncementReceipt"("userId","readAt");
CREATE TABLE "StudentNoticeReceipt" (
 "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "key" TEXT NOT NULL, "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("studentId","key")
);
COMMIT;
