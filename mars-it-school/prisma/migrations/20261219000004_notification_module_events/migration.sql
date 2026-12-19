BEGIN;
CREATE FUNCTION mars_module_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n jsonb:=to_jsonb(NEW); o jsonb:=to_jsonb(OLD); ref text; sid text; actor text; route text; topic text; detail text; cat text;
  rid text; recipients text[]; admins text[]; revision text:=txid_current()::text; moment timestamp;
  current_utc timestamp:=CURRENT_TIMESTAMP AT TIME ZONE 'UTC'; r "BattleRoom"%ROWTYPE; team "HackTeam"%ROWTYPE;
  contest "HackContest"%ROWTYPE; events "CommunityEvent"%ROWTYPE; idx int; prior int;
BEGIN
 ref:=n->>'id'; sid:=mars_student_user(n->>'studentId'); admins:=mars_role_users('ADMIN');
 CASE TG_TABLE_NAME
 WHEN 'DirectMessage' THEN
  route:=coalesce((SELECT CASE WHEN role='TEACHER' THEN '/teacher/mail' ELSE '/student/mail' END FROM "User" WHERE id=NEW."recipientId"),'/student/mail');
  PERFORM mars_notice('mail:'||ref,ARRAY[NEW."recipientId"],NEW."senderId",'mail','message',
   CASE WHEN EXISTS(SELECT 1 FROM "DirectMessage" WHERE "senderId"=NEW."recipientId" AND "recipientId"=NEW."senderId") THEN 'Xabaringizga javob keldi' ELSE 'Yangi xabar' END,
   'Pochta orqali xabar yuborildi.',ref,route||'?peer='||NEW."senderId"||'&message='||ref||'#message-'||ref);
 WHEN 'AnnouncementReceipt' THEN
  SELECT title,body INTO topic,detail FROM "SchoolAnnouncement" WHERE id=NEW."announcementId";
  PERFORM mars_notice('announce:'||NEW."announcementId"||':'||NEW."userId",ARRAY[NEW."userId"],NULL,'system','announcement',
      topic,detail,NEW."announcementId",'/student/mail?view=announcements&announcement='||NEW."announcementId"||'#announcement-'||NEW."announcementId");
 WHEN 'CoinPurchase' THEN
  route:='/student/shop?order='||ref||'#order-'||ref;
  IF TG_OP='INSERT' THEN
   PERFORM mars_notice('shop:purchase:'||ref,ARRAY[sid],NULL,'shop','purchase','Xarid amalga oshirildi',
      NEW."productName"||' · −'||NEW.amount||' Coin',ref,route);
   PERFORM mars_notice('shop:admin-order:'||ref,admins,NULL,'shop','new_order','Yangi buyurtma',
      NEW."productName"||' · '||NEW.amount||' Coin',ref,'/mars-shop?order='||ref||'#order-'||ref);
   IF NEW.category='DIGITAL' THEN
    PERFORM mars_notice('shop:digital:'||ref,ARRAY[sid],NULL,'shop','digital','Raqamli mahsulot inventarda',NEW."productName",ref,route);
   END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
   topic:=CASE NEW.status WHEN 'READY' THEN 'Buyurtma olib ketishga tayyor' WHEN 'FULFILLED' THEN 'Mahsulot topshirildi'
    WHEN 'CANCELLED' THEN 'Buyurtma bekor qilindi' WHEN 'PREPARING' THEN 'Buyurtma tayyorlanmoqda' ELSE 'Buyurtma tasdiqlandi' END;
   PERFORM mars_notice('shop:status:'||ref||':'||NEW.status,ARRAY[sid],NULL,'shop','order_status',topic,NEW."productName",ref,route);
   IF NEW.status='CANCELLED' THEN
    PERFORM mars_notice('shop:refund:'||ref,ARRAY[sid],NULL,'rewards','coin','Coin qaytarildi','+'||NEW.amount||' Coin · '||NEW."productName",ref,route);
   END IF;
  ELSIF NEW."consumedAt" IS NOT NULL AND OLD."consumedAt" IS NULL THEN
   PERFORM mars_notice('shop:streak:'||ref,ARRAY[sid],NULL,'rewards','streak_shield',
      'Streak himoyasi ishlatildi','Bir kunlik uzilishdan keyin ketma-ketlik saqlandi.',ref,route);
  END IF;
 WHEN 'RewardProduct' THEN
  IF NEW.active AND (TG_OP='INSERT' OR NOT OLD.active) THEN
   SELECT array_agg("userId") INTO recipients FROM "NotificationPreference" WHERE NEW.category=ANY("shopCategories");
   PERFORM mars_notice('shop:listing:'||ref||':'||revision,recipients,NULL,'shop','listing','Yangi mahsulot',NEW.name,ref,
     '/student/shop?category='||NEW.category||'#product-'||ref);
  END IF;
  IF TG_OP='UPDATE' AND NEW.stock<OLD.stock AND (NEW.stock=0 OR NEW.stock<=5 AND OLD.stock>5) THEN
   PERFORM mars_notice('shop:stock:'||ref||':'||revision,admins,NULL,'shop','low_stock','Mahsulot qoldig‘i kamaydi',
      NEW.name||' · '||NEW.stock||' ta qoldi',ref,'/mars-shop#product-'||ref);
  END IF;
 WHEN 'StudentDiskFile' THEN
  SELECT coalesce(sum(size),0) INTO prior FROM "StudentDiskFile" WHERE "studentId"=NEW."studentId";
  IF prior>=209715200 OR prior>=188743680 AND prior-NEW.size<188743680 THEN
   PERFORM mars_notice('disk:'||ref,ARRAY[sid],NULL,'work','disk',
    CASE WHEN prior>=209715200 THEN 'Shaxsiy disk to‘ldi' ELSE 'Shaxsiy disk 90% band' END,
    round(prior/1048576.0,1)||' / 200 MB',ref,'/student/work?view=disk');
  END IF;
 WHEN 'DailyPracticeDay' THEN
  IF cardinality(NEW.completed)>coalesce(cardinality(OLD.completed),0) THEN
   PERFORM mars_notice('daily:'||NEW."studentId"||':'||NEW.date||':'||cardinality(NEW.completed),ARRAY[sid],NULL,'rewards','daily',
    CASE WHEN cardinality(NEW.completed)=3 THEN 'Kunlik topshiriqlar yakunlandi' ELSE 'Kunlik topshiriq bajarildi' END,
    CASE WHEN cardinality(NEW.completed)=3 THEN '+'||(3+NEW."streakBonus")||' Coin · Streak '||NEW.streak ELSE '+1 Coin va +5 XP' END,
    NEW.date,'/student/dashboard');
  END IF;
 WHEN 'AlgoSolve' THEN
  PERFORM mars_notice('algo:'||NEW."studentId"||':'||NEW."problemId",ARRAY[sid],NULL,'algo','algo_solved',
   'Masala birinchi marta yechildi','+'||NEW.xp||' XP · '||NEW."problemId",NEW."problemId",'/student/algo/'||NEW."problemId");
 WHEN 'TypingRun' THEN
  IF NEW."finishedAt" IS NULL OR OLD."finishedAt" IS NOT NULL THEN RETURN NEW; END IF;
  SELECT coalesce(max(wpm),0) INTO prior FROM "TypingRun" WHERE "studentId"=NEW."studentId" AND scope=NEW.scope AND id<>ref AND "finishedAt" IS NOT NULL;
  IF NEW.wpm>prior THEN
   PERFORM mars_notice('typing:record:'||ref,ARRAY[sid],NULL,'games','typing_record','Typing rekordi yangilandi',
    NEW.wpm||' WPM · '||NEW.accuracy||'% aniqlik',ref,'/student/games/typing-arena');
  END IF;
  IF NEW.stage<8 AND NEW.passed AND NOT EXISTS(SELECT 1 FROM "TypingRun" WHERE "studentId"=NEW."studentId" AND stage=NEW.stage AND passed AND id<>ref) THEN
   PERFORM mars_notice('typing:stage:'||NEW."studentId"||':'||NEW.stage,ARRAY[sid],NULL,'games','typing_stage','Typing bosqichi ochildi',
    (NEW.stage+1)||'-bosqich tayyor.',ref,'/student/games/typing-arena');
  END IF;
  IF NEW."dailyCoins">0 THEN
   PERFORM mars_notice('typing:reward:'||ref,ARRAY[sid],NULL,'games','typing_reward','Typing mukofoti','+'||NEW."dailyCoins"||' Coin',ref,'/student/games/typing-arena');
  END IF;
 WHEN 'BattleInvite' THEN
  rid:=coalesce(n->>'roomId',o->>'roomId');
  SELECT mars_student_user(p."studentId") INTO actor FROM "BattlePlayer" p WHERE p."roomId"=rid AND p."studentId" IS NOT NULL ORDER BY p."joinedAt" LIMIT 1;
  IF TG_OP='INSERT' THEN
   PERFORM mars_notice('battle:invite:'||rid||':'||NEW."studentId",ARRAY[sid],coalesce(nullif(current_setting('mars.notification_actor',true),''),actor),
    'games','battle_invite','Battle taklifi','Guruhdoshingiz jangga taklif qildi.',rid,'/student/games/battle#invite-'||rid);
  ELSIF current_setting('mars.battle_dismiss',true)='yes' THEN
   PERFORM mars_notice('battle:dismiss:'||rid||':'||OLD."studentId",ARRAY[actor],mars_student_user(OLD."studentId"),
    'games','battle_declined','Battle taklifi rad etildi','Taklif yopildi.',rid,'/student/games/battle?room='||rid);
  END IF;
 WHEN 'BattlePlayer' THEN
  rid:=n->>'roomId'; route:='/student/games/battle?room='||rid;
  IF TG_OP='INSERT' AND EXISTS(SELECT 1 FROM "BattleInvite" WHERE "roomId"=rid AND "studentId"=NEW."studentId") THEN
   SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "BattlePlayer" WHERE "roomId"=rid;
   PERFORM mars_notice('battle:accepted:'||ref,recipients,sid,'games','battle_accepted','Battle taklifi qabul qilindi','O‘quvchi xonaga qo‘shildi.',rid,route);
  ELSIF TG_OP='UPDATE' AND NEW.outcome IS NOT NULL AND OLD.outcome IS NULL AND NEW."studentId" IS NOT NULL THEN
   PERFORM mars_notice('battle:finish:'||ref,ARRAY[sid],NULL,'games','battle_result',
    CASE NEW.outcome WHEN 'win' THEN 'Battle g‘alabasi' WHEN 'draw' THEN 'Battle durang' ELSE 'Battle yakunlandi' END,
    NEW.score||' ball · +'||NEW.xp||' XP',rid,route);
  END IF;
 WHEN 'BattleRoom' THEN
  IF NEW.status='RUNNING' AND OLD.status IS DISTINCT FROM 'RUNNING' AND NEW.kind<>'bot' THEN
   SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "BattlePlayer" WHERE "roomId"=ref;
   PERFORM mars_notice('battle:start:'||ref,recipients,NULL,'games','battle_start','Battle boshlandi',NEW.category,ref,
    '/student/games/battle?room='||ref,coalesce(NEW."startsAt",current_utc),jsonb_build_object('scope','battle','id',ref));
  END IF;
 WHEN 'CommunityEvent' THEN
  route:='/student/events?event='||ref||'#event-'||ref;
  IF NEW.status='PUBLISHED' AND (TG_OP='INSERT' OR OLD.status<>'PUBLISHED') THEN
   PERFORM mars_notice('event:'||ref||':'||revision,mars_role_users('STUDENT'),NULL,'events','event','Yangi tadbir',NEW.title,ref,route);
  END IF;
  SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "EventRegistration" WHERE "eventId"=ref;
  IF TG_OP='UPDATE' AND OLD.status='PUBLISHED' AND NEW.status<>'PUBLISHED' THEN
   PERFORM mars_notice('event:cancel:'||ref||':'||revision,recipients,NULL,'events','event_cancelled','Tadbir bekor qilindi',NEW.title,ref,'/student/events');
  ELSIF TG_OP='UPDATE' AND NEW.status='PUBLISHED' AND (NEW."startsAt",NEW.location) IS DISTINCT FROM (OLD."startsAt",OLD.location) THEN
   PERFORM mars_notice('event:changed:'||ref||':'||revision,recipients,NULL,'events','event_changed','Tadbir jadvali yoki manzili o‘zgardi',
    NEW.title||' · '||NEW.location,ref,route);
   FOR idx IN 1..2 LOOP
    moment:=NEW."startsAt"-CASE idx WHEN 1 THEN interval '24 hours' ELSE interval '1 hour' END;
    IF moment>current_utc THEN
     PERFORM mars_notice('event:rescheduled:'||ref||':'||revision||':'||idx,recipients,NULL,'events','event_reminder','Tadbir eslatmasi',
      NEW.title||CASE idx WHEN 1 THEN ' · 24 soat qoldi' ELSE ' · 1 soat qoldi' END,ref,route,moment,
      jsonb_build_object('scope','event','id',ref,'starts',NEW."startsAt"::text));
    END IF;
   END LOOP;
  END IF;
 WHEN 'EventRegistration' THEN
  SELECT * INTO events FROM "CommunityEvent" WHERE id=NEW."eventId";
  ref:=events.id; route:='/student/events?event='||ref||'#event-'||ref;
  PERFORM mars_notice('event:registered:'||ref||':'||NEW."studentId"||':'||revision,ARRAY[sid],NULL,'events','event_registration',
    'Tadbirga ro‘yxatdan o‘tdingiz',events.title,ref,route);
  FOR idx IN 1..2 LOOP
   moment:=events."startsAt"-CASE idx WHEN 1 THEN interval '24 hours' ELSE interval '1 hour' END;
   IF moment>current_utc THEN
    PERFORM mars_notice('event:reminder:'||ref||':'||NEW."studentId"||':'||events."startsAt"::text||':'||idx,ARRAY[sid],NULL,
     'events','event_reminder','Tadbir eslatmasi',events.title||CASE idx WHEN 1 THEN ' · 24 soat qoldi' ELSE ' · 1 soat qoldi' END,
     ref,route,moment,jsonb_build_object('scope','event','id',ref,'starts',events."startsAt"::text));
   END IF;
  END LOOP;
 WHEN 'HackContest' THEN
  route:='/student/hackathon/'||ref;
  IF NEW.status='PUBLISHED' AND (TG_OP='INSERT' OR OLD.status<>'PUBLISHED') AND NEW."resultsAt" IS NULL THEN
   PERFORM mars_notice('hack:published:'||ref,mars_role_users('STUDENT'),NULL,'hackathon','hack_published','Yangi xakaton',NEW.title,ref,route);
  END IF;
  IF TG_OP='UPDATE' AND NEW."resultsAt" IS NOT NULL AND OLD."resultsAt" IS NULL THEN
   SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "HackParticipant" WHERE "contestId"=ref;
   PERFORM mars_notice('hack:results:'||ref,recipients,NULL,'hackathon','hack_results','Xakaton natijalari e’lon qilindi',NEW.title,ref,route);
   FOR rid,idx IN SELECT id,rankno FROM
     (SELECT id,rank() OVER(ORDER BY score DESC)::int AS rankno FROM "HackEntry" WHERE "contestId"=ref AND score IS NOT NULL) ranked WHERE rankno<=3
   LOOP
    SELECT array_agg(mars_student_user(c."studentId")) INTO recipients FROM "StudentCertificate" c WHERE c."hackEntryId"=rid;
    PERFORM mars_notice('hack:prize:'||rid,recipients,NULL,'hackathon','hack_prize','Xakatonda sovrinli o‘rin',idx||'-o‘rin · '||NEW.title,rid,route||'#entry-'||rid);
   END LOOP;
  END IF;
  IF NEW.status='PUBLISHED' AND NEW."resultsAt" IS NULL THEN
   FOR idx IN 0..3 LOOP
    moment:=CASE idx WHEN 0 THEN NEW."startsAt"-interval '1 day' WHEN 1 THEN NEW."startsAt"-interval '1 hour'
     WHEN 2 THEN NEW."startsAt" ELSE NEW."endsAt"-interval '1 hour' END;
    IF moment>current_utc THEN
     topic:=CASE idx WHEN 0 THEN 'Xakaton ro‘yxati yopilishiga 24 soat' WHEN 1 THEN 'Xakaton boshlanishiga 1 soat'
      WHEN 2 THEN 'Xakaton boshlandi' ELSE 'Loyiha topshirishga 1 soat' END;
     PERFORM mars_notice('hack:time:'||ref||':'||idx||':'||NEW."startsAt"::text||':'||NEW."endsAt"::text,
      mars_role_users('STUDENT'),NULL,'hackathon','hack_reminder',topic,NEW.title,ref,route,moment,
      jsonb_build_object('scope','hack','id',ref,'starts',NEW."startsAt"::text,'ends',NEW."endsAt"::text,'registered',idx>0));
    END IF;
   END LOOP;
  END IF;
 WHEN 'HackParticipant' THEN
  IF NEW."teamId" IS NOT NULL AND (TG_OP='INSERT' OR NEW."teamId" IS DISTINCT FROM OLD."teamId") THEN
   SELECT * INTO team FROM "HackTeam" WHERE id=NEW."teamId";
   SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "HackParticipant" WHERE "teamId"=team.id;
   PERFORM mars_notice('hack:member:'||team.id||':'||NEW."studentId",recipients,sid,'hackathon','hack_team','Jamoaga yangi a’zo qo‘shildi',
    team.name,team.id,'/student/hackathon/'||team."contestId");
  END IF;
 WHEN 'HackEntry' THEN
  route:='/student/hackathon/'||NEW."contestId"||'#entry-'||ref;
  IF NEW."teamId" IS NULL THEN recipients:=ARRAY[sid];
  ELSE SELECT array_agg(mars_student_user("studentId")) INTO recipients FROM "HackParticipant" WHERE "teamId"=NEW."teamId"; END IF;
  IF TG_OP='INSERT' OR NEW."submittedAt" IS DISTINCT FROM OLD."submittedAt" THEN
   PERFORM mars_notice('hack:submission:'||ref||':'||revision,recipients,NULL,'hackathon','hack_submission','Loyiha topshirildi',NEW.title,ref,route);
  ELSIF NEW.score IS DISTINCT FROM OLD.score THEN
   PERFORM mars_notice('hack:grade:'||ref||':'||revision,recipients,NULL,'hackathon','hack_grade','Loyiha baholandi',
    'Ball natijalar e’lon qilingach ko‘rinadi.',ref,'/student/hackathon/'||NEW."contestId");
  END IF;
 WHEN 'StudentCertificate' THEN
  SELECT h.* INTO contest FROM "HackEntry" en JOIN "HackContest" h ON h.id=en."contestId" WHERE en.id=NEW."hackEntryId";
  PERFORM mars_notice('cert:new:'||ref,ARRAY[sid],NULL,'work','certificate','Sertifikat berildi',NEW.title,ref,
    CASE WHEN contest.id IS NOT NULL THEN '/student/hackathon/certificate/'||ref ELSE '/student/profile#certificates' END);
 ELSE NULL;
 END CASE;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mars_n_mail AFTER INSERT ON "DirectMessage" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_announce AFTER INSERT ON "AnnouncementReceipt" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_purchase AFTER INSERT OR UPDATE ON "CoinPurchase" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_product AFTER INSERT OR UPDATE ON "RewardProduct" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_disk AFTER INSERT ON "StudentDiskFile" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_daily AFTER INSERT OR UPDATE ON "DailyPracticeDay" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_algo AFTER INSERT ON "AlgoSolve" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_typing AFTER UPDATE OF "finishedAt" ON "TypingRun" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_battle_invite AFTER INSERT OR DELETE ON "BattleInvite" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_battle_player AFTER INSERT OR UPDATE OF outcome ON "BattlePlayer" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_battle_room AFTER UPDATE OF status ON "BattleRoom" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_event AFTER INSERT OR UPDATE ON "CommunityEvent" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_event_reg AFTER INSERT ON "EventRegistration" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_hack AFTER INSERT OR UPDATE ON "HackContest" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_hack_part AFTER INSERT OR UPDATE OF "teamId" ON "HackParticipant" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_hack_entry AFTER INSERT OR UPDATE ON "HackEntry" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
CREATE TRIGGER mars_n_cert AFTER INSERT ON "StudentCertificate" FOR EACH ROW EXECUTE FUNCTION mars_module_notice();
COMMIT;
