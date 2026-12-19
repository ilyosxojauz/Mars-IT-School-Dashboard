BEGIN;
ALTER TABLE "CoinPurchase" DROP CONSTRAINT IF EXISTS "CoinPurchase_status_check";
ALTER TABLE "CoinPurchase" ADD CONSTRAINT "CoinPurchase_status_check"
 CHECK(status IN ('PENDING','CONFIRMED','PREPARING','READY','FULFILLED','CANCELLED'));
ALTER TABLE "StudentCertificate" ADD COLUMN "revokedAt" timestamp(3);

CREATE FUNCTION mars_notification_security() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM mars_notice('security:password:'||NEW.id||':'||txid_current(),ARRAY[NEW.id],NULL,'system','security_password',
    'Akkaunt paroli yangilandi','Parol o‘zgarishi qayd etildi. Agar bu amalni siz bajarmagan bo‘lsangiz, administratorga murojaat qiling.',
    NEW.id,NULL,CURRENT_TIMESTAMP AT TIME ZONE 'UTC',NULL,'SECURITY');
  RETURN NEW;
END $$;
CREATE TRIGGER mars_n_password AFTER UPDATE OF "passwordHash" ON "User" FOR EACH ROW
 WHEN (OLD."passwordHash" IS DISTINCT FROM NEW."passwordHash") EXECUTE FUNCTION mars_notification_security();

CREATE FUNCTION mars_certificate_revoke_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM mars_notice('cert:revoked:'||NEW.id,ARRAY[mars_student_user(NEW."studentId")],NULL,'work','certificate_revoked',
  'Sertifikat bekor qilindi',NEW.title,NEW.id,'/student/profile#certificates');
 RETURN NEW;
END $$;
CREATE TRIGGER mars_n_cert_revoke AFTER UPDATE OF "revokedAt" ON "StudentCertificate" FOR EACH ROW
 WHEN (NEW."revokedAt" IS NOT NULL AND OLD."revokedAt" IS NULL) EXECUTE FUNCTION mars_certificate_revoke_notice();

CREATE FUNCTION mars_mail_counter_signal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='DirectMessage' THEN PERFORM pg_notify('mars_notifications',NEW."recipientId");
 ELSE PERFORM pg_notify('mars_notifications',NEW."userId"); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mars_n_direct_read AFTER UPDATE OF "readAt" ON "DirectMessage" FOR EACH ROW EXECUTE FUNCTION mars_mail_counter_signal();
CREATE TRIGGER mars_n_announce_read AFTER UPDATE OF "readAt" ON "AnnouncementReceipt" FOR EACH ROW EXECUTE FUNCTION mars_mail_counter_signal();

CREATE FUNCTION mars_course_progress_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e "Enrollment"%ROWTYPE; modid text; unit text; uid text; remaining int; total int; version text;
BEGIN
 SELECT * INTO e FROM "Enrollment" WHERE id=NEW."enrollmentId";
 IF e.id IS NULL THEN RETURN NEW; END IF;
 uid:=mars_student_user(e."studentId"); version:='/student/courses/'||e.id;
 IF TG_TABLE_NAME='Attendance' THEN
  SELECT "moduleId" INTO modid FROM "Lesson" WHERE "groupId"=e."groupId" AND date=NEW.date;
 ELSE
  SELECT "moduleId" INTO modid FROM "Lesson" WHERE id=NEW."lessonId";
 END IF;
 FOR unit IN SELECT unnest(ARRAY[modid,NULL::text]) LOOP
  SELECT count(*),count(*) FILTER(WHERE l.date>mars_local_day() OR (COALESCE(p."completedAt" IS NOT NULL,false)=false AND coalesce(a.status,'') NOT IN ('PRESENT','LATE')))
  INTO total,remaining FROM "Lesson" l LEFT JOIN "StudentLessonProgress" p ON p."lessonId"=l.id AND p."enrollmentId"=e.id
   LEFT JOIN "Attendance" a ON a."enrollmentId"=e.id AND a.date=l.date
  WHERE l."groupId"=e."groupId" AND (unit IS NULL OR l."moduleId"=unit) AND l.date>=e."joinedAt" AND (e."leftAt" IS NULL OR l.date<=e."leftAt");
  IF total>0 AND remaining=0 THEN
   PERFORM mars_notice('curriculum:done:'||e.id||':'||coalesce(unit,'course'),ARRAY[uid],NULL,'lessons',
    CASE WHEN unit IS NULL THEN 'course_completed' ELSE 'module_completed' END,
    CASE WHEN unit IS NULL THEN 'Kurs darslari yakunlandi' ELSE 'Modul yakunlandi' END,
    total||' ta dars bajarildi.',coalesce(unit,e.id),version||CASE WHEN unit IS NULL THEN '' ELSE '#module-'||unit END);
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER mars_n_progress AFTER INSERT OR UPDATE OF "completedAt" ON "StudentLessonProgress" FOR EACH ROW
 WHEN (NEW."completedAt" IS NOT NULL) EXECUTE FUNCTION mars_course_progress_notice();
CREATE TRIGGER mars_n_progress_attend AFTER INSERT OR UPDATE OF status ON "Attendance" FOR EACH ROW
 WHEN (NEW.status IN ('PRESENT','LATE')) EXECUTE FUNCTION mars_course_progress_notice();
COMMIT;
