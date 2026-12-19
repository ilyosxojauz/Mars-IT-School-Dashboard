BEGIN;
CREATE FUNCTION mars_play_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE recipients text[]; label text; at_time timestamp; route text;
BEGIN
 IF TG_TABLE_NAME='PlayRun' THEN
  IF NEW."finishedAt" IS NOT NULL AND OLD."finishedAt" IS NULL AND coalesce(NEW.result,'')<>'abandoned' THEN
   recipients:=ARRAY[mars_student_user(NEW."ownerId"),mars_student_user(NEW."peerId")];
   PERFORM mars_notice('play:finish:'||NEW.id,recipients,NULL,'games','play_result','Play o‘yini yakunlandi',
    CASE NEW.game WHEN 'chess' THEN 'Shaxmat' WHEN 'checkers' THEN 'Shashka' WHEN 'numbers' THEN 'Raqamlar'
     WHEN 'cards' THEN 'Kartalar' WHEN 'logic' THEN 'Mantiq' WHEN 'memory' THEN 'Memory' ELSE 'Sudoku' END,
    NEW.id,'/student/games/play/'||NEW.game);
  END IF;
 ELSIF NEW."startsAt" IS NOT NULL AND OLD."startsAt" IS NULL THEN
  SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "PlayQuizSeat" WHERE "quizId"=NEW.id;
  route:='/student/games/play/quiz?room='||NEW.id;
  PERFORM mars_notice('quiz:start:'||NEW.id,recipients,NULL,'games','quiz_start','Sinf viktorinasi boshlandi',NEW.title,NEW.id,route,
    NEW."startsAt",jsonb_build_object('scope','quiz','id',NEW.id));
  at_time:=NEW."startsAt"+jsonb_array_length(NEW.questions)*interval '14 seconds';
  PERFORM mars_notice('quiz:result:'||NEW.id,recipients,NULL,'games','quiz_result','Viktorina natijalari tayyor',NEW.title,NEW.id,route,
    at_time,jsonb_build_object('scope','quiz','id',NEW.id));
 ELSIF NEW."closedAt" IS NOT NULL AND OLD."closedAt" IS NULL THEN
  SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "PlayQuizSeat" WHERE "quizId"=NEW.id;
  PERFORM mars_notice('quiz:closed:'||NEW.id,recipients,NULL,'games','quiz_closed','Sinf viktorinasi yopildi',NEW.title,NEW.id,'/student/games/play/quiz?room='||NEW.id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mars_n_play AFTER UPDATE OF "finishedAt" ON "PlayRun" FOR EACH ROW EXECUTE FUNCTION mars_play_notice();
CREATE TRIGGER mars_n_quiz AFTER UPDATE OF "startsAt","closedAt" ON "PlayQuiz" FOR EACH ROW EXECUTE FUNCTION mars_play_notice();

UPDATE "HackContest" SET status=status WHERE status='PUBLISHED' AND "resultsAt" IS NULL AND "endsAt">CURRENT_TIMESTAMP AT TIME ZONE 'UTC';

SELECT mars_notice('event:reminder:'||ev.id||':'||er."studentId"||':'||ev."startsAt"::text||':'||o.idx,
 ARRAY[mars_student_user(er."studentId")],NULL,'events','event_reminder','Tadbir eslatmasi',
 ev.title||CASE o.idx WHEN 1 THEN ' · 24 soat qoldi' ELSE ' · 1 soat qoldi' END,ev.id,'/student/events?event='||ev.id||'#event-'||ev.id,
 ev."startsAt"-o.diff,jsonb_build_object('scope','event','id',ev.id,'starts',ev."startsAt"::text))
 FROM "CommunityEvent" ev JOIN "EventRegistration" er ON er."eventId"=ev.id
 CROSS JOIN (VALUES(1,interval '24 hours'),(2,interval '1 hour')) o(idx,diff)
 WHERE ev.status='PUBLISHED' AND ev."startsAt"-o.diff>CURRENT_TIMESTAMP AT TIME ZONE 'UTC';

SELECT mars_notice('invoice:reminder:'||i.id||':'||i."dueDate"||':'||o.idx,ARRAY[mars_student_user(e."studentId")],
 NULL,'payments','payment',CASE WHEN o.idx=-1 THEN 'Qarzdorlik · to‘lov muddati o‘tdi' ELSE 'To‘lov eslatmasi · '||o.idx||' kun qoldi' END,
 g.name||' · '||i."dueDate",i.id,'/student/payments#invoice-'||i.id,
 i."dueDate"::date::timestamp-interval '5 hours'-o.idx*interval '1 day',
 jsonb_build_object('scope','invoice_due','id',i.id,'date',i."dueDate"))
 FROM "Invoice" i JOIN "Enrollment" e ON e.id=i."enrollmentId" JOIN "Group" g ON g.id=e."groupId"
 CROSS JOIN (VALUES(7),(3),(1),(-1)) o(idx)
 WHERE i."dueDate"::date::timestamp-interval '5 hours'-o.idx*interval '1 day'>CURRENT_TIMESTAMP AT TIME ZONE 'UTC';

SELECT mars_notice('homework:deadline:'||h.id||':'||h."dueDate"||':'||o.idx,mars_group_students(h."groupId"),NULL,'homework',
 CASE WHEN o.idx=1 THEN 'homework_due' ELSE 'homework_expired' END,CASE WHEN o.idx=1 THEN 'Topshirish muddati yaqin' ELSE 'Topshirish muddati tugadi' END,
 h.title,h.id,'/student/work#homework-'||h.id,h."dueDate"::date::timestamp+interval '19 hours'-o.idx*interval '1 day',
 jsonb_build_object('scope','homework_due','id',h.id,'date',h."dueDate"))
 FROM "Homework" h CROSS JOIN (VALUES(0),(1)) o(idx)
 WHERE h."dueDate" IS NOT NULL AND h."dueDate"::date::timestamp+interval '19 hours'-o.idx*interval '1 day'>CURRENT_TIMESTAMP AT TIME ZONE 'UTC';
COMMIT;
