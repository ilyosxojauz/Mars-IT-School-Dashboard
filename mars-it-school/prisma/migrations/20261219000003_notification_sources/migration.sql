BEGIN;
CREATE FUNCTION mars_academic_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n jsonb:=to_jsonb(NEW); o jsonb:=to_jsonb(OLD); rowdata jsonb; gid text; eid text; sid text; ref text;
 actor text; recipient text; route text; topic text; mode text; amount int; previous int; targets text[];
 revision text:=txid_current()::text; d text; due timestamp; idx int; h "Homework"%ROWTYPE; e "Enrollment"%ROWTYPE;
BEGIN
 rowdata:=coalesce(n,o); gid:=rowdata->>'groupId'; ref:=rowdata->>'id'; eid:=rowdata->>'enrollmentId';
 IF TG_TABLE_NAME='Enrollment' THEN eid:=ref; END IF;
 IF eid IS NOT NULL THEN SELECT * INTO e FROM "Enrollment" WHERE id=eid; gid:=e."groupId"; sid:=e."studentId"; END IF;
 recipient:=mars_student_user(sid);
 SELECT mars_teacher_user("teacherId"),name INTO actor,topic FROM "Group" WHERE id=gid;
 targets:=mars_group_students(gid);
 route:='/student/courses'||CASE WHEN eid IS NOT NULL THEN '/'||eid ELSE '' END;
 CASE TG_TABLE_NAME
 WHEN 'Enrollment' THEN
  IF TG_OP='INSERT' OR o->>'leftAt' IS NOT NULL AND n->>'leftAt' IS NULL THEN
   PERFORM mars_notice('course:join:'||ref||':'||revision,ARRAY[recipient],NULL,'lessons','course_joined','Kursga biriktirildingiz',topic,ref,route);
  ELSIF n->>'leftAt' IS NOT NULL AND n->>'leftAt' IS DISTINCT FROM o->>'leftAt' THEN
   PERFORM mars_notice('course:end:'||ref||':'||revision,ARRAY[recipient],NULL,'lessons','course_ended',
    'Kurs holati yangilandi',topic||' guruhidagi o‘qish yozuvi yakunlandi.',ref,route);
  END IF;
 WHEN 'Group' THEN
  IF NEW.schedule IS DISTINCT FROM OLD.schedule OR NEW."lessonDurationMinutes" IS DISTINCT FROM OLD."lessonDurationMinutes" THEN
   PERFORM mars_notice('group:schedule:'||ref||':'||revision,mars_group_students(ref),NULL,'lessons','schedule',
     'Dars jadvali o‘zgardi',NEW.name||' · '||NEW.schedule,ref,'/student/courses');
  END IF;
 WHEN 'CourseModule' THEN
  PERFORM mars_notice('module:new:'||ref,targets,actor,'lessons','module','Yangi modul ochildi',NEW.title,ref,'/student/courses?group='||gid||'#module-'||ref);
 WHEN 'Lesson' THEN
  IF TG_OP='INSERT' THEN mode:='lesson'; topic:='Yangi dars'; 
  ELSIF TG_OP='DELETE' THEN mode:='lesson_cancelled'; topic:='Dars bekor qilindi';
  ELSIF n->>'date' IS DISTINCT FROM o->>'date' THEN mode:='lesson_rescheduled'; topic:='Dars sanasi o‘zgardi';
  ELSE RETURN NEW; END IF;
  SELECT array_agg(u.id) INTO targets FROM "Enrollment" r JOIN "User" u ON u."studentId"=r."studentId"
  WHERE r."groupId"=gid AND r."joinedAt"<=least(mars_local_day(),rowdata->>'date') AND (r."leftAt" IS NULL OR r."leftAt">=mars_local_day());
  PERFORM mars_notice(mode||':'||ref||':'||revision,targets,actor,'lessons',mode,topic,(rowdata->>'title')||' · '||(rowdata->>'date'),
    ref,CASE WHEN TG_OP='DELETE' THEN '/student/courses' ELSE '/student/lesson/'||ref END);
 WHEN 'SupplementalLesson' THEN
  PERFORM mars_notice('lesson:extra:'||ref||':'||revision,targets,actor,'lessons','extra_lesson','Qo‘shimcha dars tayinlandi',
    (n->>'title')||' · '||to_char((n->>'startsAt')::timestamp+interval '5 hours','YYYY-MM-DD HH24:MI'),ref,'/student/dashboard?group='||gid||'#supplemental');
 WHEN 'Attendance' THEN
  IF TG_OP='INSERT' OR n->>'status' IS DISTINCT FROM o->>'status' THEN
   d:=n->>'date';
   PERFORM mars_notice('attendance:'||ref||':'||revision,ARRAY[recipient],actor,'lessons','attendance','Davomat yangilandi',
     d||' · '||CASE n->>'status' WHEN 'PRESENT' THEN 'Keldi' WHEN 'ABSENT' THEN 'Kelmadi' ELSE 'Kechikdi' END,
     ref,'/student/attendance?group='||gid||'&month='||left(d,7));
  END IF;
 WHEN 'Homework' THEN
  route:='/student/work#homework-'||ref; d:=n->>'dueDate';
  IF TG_OP='INSERT' THEN
   PERFORM mars_notice('homework:'||ref,targets,actor,'homework','homework',
     CASE WHEN NEW.kind='TEST' THEN 'Yangi imtihon' WHEN NEW.kind='PROJECT' THEN 'Yangi loyiha vazifasi' ELSE 'Yangi uyga vazifa' END,
     NEW.title,ref,route,coalesce((SELECT l.date::timestamp - interval '5 hours' FROM "Lesson" l WHERE l.id=NEW."lessonId"),CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
     jsonb_build_object('scope','homework','id',ref));
  END IF;
  IF d IS NOT NULL AND (TG_OP='INSERT' OR d IS DISTINCT FROM o->>'dueDate') THEN
   due:=d::date::timestamp+interval '19 hours';
   FOR idx IN 0..1 LOOP
    IF due-idx*interval '1 day'> (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') THEN
     PERFORM mars_notice('homework:deadline:'||ref||':'||d||':'||idx,targets,actor,'homework',
      CASE WHEN idx=1 THEN 'homework_due' ELSE 'homework_expired' END,
      CASE WHEN idx=1 THEN 'Topshirish muddati yaqin' ELSE 'Topshirish muddati tugadi' END,
      NEW.title,ref,route,due-idx*interval '1 day',jsonb_build_object('scope','homework_due','id',ref,'date',d));
    END IF;
   END LOOP;
  END IF;
 WHEN 'HomeworkAttempt' THEN
  SELECT * INTO h FROM "Homework" WHERE id=n->>'homeworkId';
  route:='/student/work?view=history&attempt='||ref||'#attempt-'||ref;
  IF TG_OP='INSERT' THEN
   PERFORM mars_notice('homework:submission:'||ref,ARRAY[actor],recipient,'homework','homework_submission',
     CASE WHEN NEW.number>1 THEN 'Vazifa qayta topshirildi' ELSE 'Yangi topshirilgan vazifa' END,
     h.title,ref,'/teacher/dashboard?section=homework&group='||gid||'#homework-'||h.id);
  ELSIF NEW."reviewedAt" IS NOT NULL AND
    (n->>'grade',n->>'feedback',n->>'coins',n->>'status',o->>'reviewedAt' IS NULL)
      IS DISTINCT FROM (o->>'grade',o->>'feedback',o->>'coins',o->>'status',false) THEN
   topic:=CASE WHEN NEW.status='RETURNED' THEN 'Vazifa qayta ishlashga qaytarildi'
    WHEN h.kind='TEST' THEN 'Imtihon natijasi' WHEN h.kind='PROJECT' THEN 'Loyiha natijasi' ELSE 'Vazifa qabul qilindi' END;
   PERFORM mars_notice('homework:review:'||ref||':'||revision,ARRAY[recipient],actor,'homework','grade',topic,
    h.title||coalesce(' · '||NEW.grade||' ball','')||CASE WHEN NEW.feedback<>'' THEN ' · '||NEW.feedback ELSE '' END||
     CASE WHEN NEW.coins>0 THEN ' · +'||NEW.coins||' Coin' ELSE '' END,ref,route);
   IF NEW.feedback<>'' AND NEW.feedback IS DISTINCT FROM OLD.feedback THEN
    PERFORM mars_notice('homework:feedback:'||ref||':'||revision,ARRAY[recipient],actor,'comments','feedback','Ustoz izohi',
      NEW.feedback,ref,route);
   END IF;
   amount:=NEW.coins-coalesce(OLD.coins,0);
   IF amount<>0 THEN PERFORM mars_notice('homework:coins:'||ref||':'||revision,ARRAY[recipient],actor,'rewards','coin','Vazifa uchun Coin',
     CASE WHEN amount>0 THEN '+' ELSE '' END||amount||' Coin · '||h.title,ref,'/student/coins'); END IF;
  END IF;
 WHEN 'LessonCoin' THEN
  amount:=coalesce((n->>'amount')::int,0)-coalesce((o->>'amount')::int,0);
  IF amount<>0 THEN
   ref:=eid||':'||(rowdata->>'date');
   PERFORM mars_notice('coin:teacher:'||ref||':'||revision,ARRAY[recipient],actor,'rewards','coin',
     CASE WHEN TG_OP='INSERT' THEN 'Ustoz bergan Coin' ELSE 'Coin miqdori o‘zgardi' END,
     CASE WHEN amount>0 THEN '+' ELSE '' END||amount||' Coin · '||coalesce(topic,''),ref,'/student/coins');
  END IF;
 WHEN 'Invoice' THEN
  d:=n->>'dueDate'; due:=d::date::timestamp-interval '5 hours';
  route:='/student/payments#invoice-'||ref;
  IF TG_OP='INSERT' THEN
   PERFORM mars_notice('invoice:new:'||ref,ARRAY[recipient],NULL,'payments','invoice','Yangi to‘lov hisobi',coalesce(topic,'')||' · '||d,ref,route);
  END IF;
  IF TG_OP='INSERT' OR d IS DISTINCT FROM o->>'dueDate' THEN
   FOREACH idx IN ARRAY ARRAY[7,3,1,-1] LOOP
    IF due-idx*interval '1 day'>(CURRENT_TIMESTAMP AT TIME ZONE 'UTC') THEN
     PERFORM mars_notice('invoice:reminder:'||ref||':'||d||':'||idx,ARRAY[recipient],NULL,'payments','payment',
      CASE WHEN idx=-1 THEN 'Qarzdorlik · to‘lov muddati o‘tdi' ELSE 'To‘lov eslatmasi · '||idx||' kun qoldi' END,
      coalesce(topic,'')||' · '||d,ref,route,due-idx*interval '1 day',jsonb_build_object('scope','invoice_due','id',ref,'date',d));
    END IF;
   END LOOP;
  END IF;
 WHEN 'Payment' THEN
  SELECT i."enrollmentId" INTO eid FROM "Invoice" i WHERE i.id=n->>'invoiceId';
  SELECT mars_student_user("studentId") INTO recipient FROM "Enrollment" WHERE id=eid;
  IF TG_OP='INSERT' OR (n->>'amount',n->>'status',n->>'paidAt',n->>'method',n->>'invoiceId')
     IS DISTINCT FROM (o->>'amount',o->>'status',o->>'paidAt',o->>'method',o->>'invoiceId') THEN
   PERFORM mars_notice('payment:'||ref||':'||revision,ARRAY[recipient],NULL,'payments','payment_update',
    CASE WHEN n->>'status'='CONFIRMED' AND (TG_OP='INSERT' OR o->>'status' IS DISTINCT FROM 'CONFIRMED') THEN 'To‘lov tasdiqlandi'
     WHEN TG_OP='INSERT' THEN 'To‘lov yozuvi kiritildi' ELSE 'To‘lov ma’lumoti yangilandi' END,
    CASE WHEN NEW.status='CONFIRMED' THEN 'Tasdiqlangan' ELSE 'Tasdiqlash kutilmoqda' END||' · '||NEW."paidAt",ref,'/student/payments#payment-'||ref);
  END IF;
 ELSE NULL;
 END CASE;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mars_notify_enrollment AFTER INSERT OR UPDATE OF "leftAt" ON "Enrollment" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_group AFTER UPDATE OF schedule,"lessonDurationMinutes" ON "Group" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_module AFTER INSERT ON "CourseModule" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_lesson AFTER INSERT OR UPDATE OF date OR DELETE ON "Lesson" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_extra AFTER INSERT OR UPDATE OF "startsAt" ON "SupplementalLesson" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_attendance AFTER INSERT OR UPDATE OF status ON "Attendance" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_homework AFTER INSERT OR UPDATE OF "dueDate" ON "Homework" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_attempt AFTER INSERT OR UPDATE OF "reviewedAt" ON "HomeworkAttempt" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_lessonc AFTER INSERT OR UPDATE OR DELETE ON "LessonCoin" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_invoice AFTER INSERT OR UPDATE OF "dueDate" ON "Invoice" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
CREATE TRIGGER mars_notify_payment AFTER INSERT OR UPDATE ON "Payment" FOR EACH ROW EXECUTE FUNCTION mars_academic_notice();
COMMIT;
