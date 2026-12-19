BEGIN;
CREATE TABLE "NotificationEvent" (
 id text PRIMARY KEY,"senderId" text,category text NOT NULL,kind text NOT NULL,title text NOT NULL,body text NOT NULL,
 "objectId" text,href text,priority text NOT NULL DEFAULT 'NORMAL',guard jsonb,"imageUrl" text,
 "createdAt" timestamp(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
CREATE TABLE "NotificationOutbox" (
 "eventId" text PRIMARY KEY REFERENCES "NotificationEvent"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 recipients text[] NOT NULL,"availableAt" timestamp(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 "processedAt" timestamp(3),attempts integer NOT NULL DEFAULT 0,"lastError" text
);
CREATE INDEX "NotificationOutbox_processedAt_availableAt_idx" ON "NotificationOutbox"("processedAt","availableAt");
CREATE TABLE "Notification" (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text,sequence bigserial NOT NULL UNIQUE,
 "recipientId" text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "senderId" text REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE,
 "eventId" text NOT NULL REFERENCES "NotificationEvent"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 category text NOT NULL,kind text NOT NULL,title text NOT NULL,body text NOT NULL,
 "objectId" text,href text,priority text NOT NULL DEFAULT 'NORMAL',"readAt" timestamp(3),"deletedAt" timestamp(3),
 "createdAt" timestamp(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 UNIQUE("recipientId","eventId")
);
CREATE INDEX "Notification_recipientId_deletedAt_sequence_idx" ON "Notification"("recipientId","deletedAt",sequence);
CREATE INDEX "Notification_recipientId_deletedAt_readAt_idx" ON "Notification"("recipientId","deletedAt","readAt");
CREATE TABLE "NotificationPreference" (
 "userId" text PRIMARY KEY REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "mutedCategories" text[] NOT NULL DEFAULT '{}',"shopCategories" text[] NOT NULL DEFAULT '{}',
 sound boolean NOT NULL DEFAULT false,push boolean NOT NULL DEFAULT false,quiet boolean NOT NULL DEFAULT false,"updatedAt" timestamp(3) NOT NULL
);
CREATE TABLE "PushSubscription" (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text,"userId" text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 endpoint text NOT NULL UNIQUE,"createdAt" timestamp(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");
CREATE TABLE "NotificationDelivery" (
 "notificationId" text NOT NULL REFERENCES "Notification"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "subscriptionId" text NOT NULL REFERENCES "PushSubscription"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 status text NOT NULL DEFAULT 'PENDING',attempts integer NOT NULL DEFAULT 0,
 "availableAt" timestamp(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
 PRIMARY KEY("notificationId","subscriptionId")
);
CREATE INDEX "NotificationDelivery_status_availableAt_idx" ON "NotificationDelivery"(status,"availableAt");

CREATE FUNCTION mars_local_day() RETURNS text LANGUAGE sql STABLE AS $$
 SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tashkent','YYYY-MM-DD')
$$;
CREATE FUNCTION mars_student_user(sid text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT id FROM "User" WHERE "studentId"=sid AND role='STUDENT'
$$;
CREATE FUNCTION mars_teacher_user(tid text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT id FROM "User" WHERE "teacherId"=tid AND role='TEACHER'
$$;
CREATE FUNCTION mars_role_users(r text) RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT array_agg(id) FROM "User" WHERE role::text=r
$$;
CREATE FUNCTION mars_group_students(gid text) RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT array_agg(u.id) FROM "Enrollment" e JOIN "User" u ON u."studentId"=e."studentId" AND u.role='STUDENT'
 WHERE e."groupId"=gid AND e."joinedAt"<=mars_local_day() AND (e."leftAt" IS NULL OR e."leftAt">=mars_local_day())
$$;
CREATE FUNCTION mars_notice(k text, targets text[], actor text, cat text, typ text, heading text, message text,
  object_ref text, route text, due timestamp DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
  condition jsonb DEFAULT NULL, weight text DEFAULT 'NORMAL', picture text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE persons text[];
BEGIN
 SELECT array_agg(DISTINCT x) INTO persons FROM unnest(targets) x WHERE x IS NOT NULL AND x IS DISTINCT FROM actor;
 IF coalesce(cardinality(persons),0)=0 THEN RETURN; END IF;
 INSERT INTO "NotificationEvent"(id,"senderId",category,kind,title,body,"objectId",href,priority,guard,"imageUrl")
 VALUES(k,actor,cat,typ,heading,message,object_ref,route,weight,condition,picture) ON CONFLICT(id) DO NOTHING;
 IF FOUND THEN
  INSERT INTO "NotificationOutbox"("eventId",recipients,"availableAt") VALUES(k,persons,due);
 END IF;
END $$;

CREATE FUNCTION mars_notification_signal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('mars_notifications',NEW."recipientId");
 RETURN NEW;
END $$;
CREATE TRIGGER mars_notification_signal AFTER INSERT OR UPDATE ON "Notification" FOR EACH ROW EXECUTE FUNCTION mars_notification_signal();

CREATE FUNCTION mars_blog_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE post "CommunityPost"%ROWTYPE; parent "CommunityComment"%ROWTYPE; n jsonb:=to_jsonb(NEW);
 actor text; target text; ref text; content text; route text; who text; p text[];
 version text:=txid_current()::text;
BEGIN
 IF TG_TABLE_NAME='CommunityPost' THEN post:=NEW; ELSE SELECT * INTO post FROM "CommunityPost" WHERE id=n->>'postId'; END IF;
 IF post.id IS NULL THEN RETURN NEW; END IF;
 route:='/student/blog?post='||post.id;
 IF TG_OP='UPDATE' THEN
  IF NEW.hidden IS NOT DISTINCT FROM OLD.hidden THEN RETURN NEW; END IF;
  actor:=current_setting('mars.notification_actor',true); IF actor='' THEN actor:=NULL; END IF;
  IF TG_TABLE_NAME='CommunityPost' THEN target:=mars_student_user(post."authorId"); ref:=post.id;
   content:=CASE WHEN NEW.hidden THEN 'Postingiz moderatsiyada yashirildi.' ELSE 'Postingiz qayta tiklandi.' END;
  ELSE target:=mars_student_user(n->>'authorId'); ref:=n->>'id'; route:=route||'#comment-'||ref;
   content:=CASE WHEN NEW.hidden THEN 'Izohingiz moderatsiyada yashirildi.' ELSE 'Izohingiz qayta tiklandi.' END;
  END IF;
  PERFORM mars_notice('blog:moderation:'||ref||':'||version,ARRAY[target],actor,'blog','moderation',
    'Blog moderatsiyasi',content,ref,route);
  RETURN NEW;
 END IF;
 IF post.hidden THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='CommunityLike' THEN
  actor:=mars_student_user(n->>'studentId');
  SELECT concat_ws(' ',s."firstName",s."lastName") INTO who FROM "Student" s WHERE s.id=n->>'studentId';
  PERFORM mars_notice('blog:like:'||post.id||':'||(n->>'studentId'),ARRAY[mars_student_user(post."authorId")],actor,'blog','like',
    'Postingizga Like',who||' postingizga Like bosdi.',post.id,route);
  IF (SELECT count(*) FROM "CommunityLike" WHERE "postId"=post.id)>=3 AND post.id IN (
    SELECT p2.id FROM "CommunityPost" p2 JOIN "CommunityLike" l ON l."postId"=p2.id
    WHERE NOT p2.hidden GROUP BY p2.id ORDER BY count(*) DESC,p2."createdAt" DESC,p2.id DESC LIMIT 10
  ) THEN
   PERFORM mars_notice('blog:top:'||post.id,ARRAY[mars_student_user(post."authorId")],NULL,'blog','top',
     'Eng yaxshi postlar','Postingiz eng yaxshi postlar qatoriga kirdi.',post.id,route);
  END IF;
  RETURN NEW;
 END IF;
 actor:=mars_student_user(n->>'authorId');
 SELECT concat_ws(' ',s."firstName",s."lastName") INTO who FROM "Student" s WHERE s.id=n->>'authorId';
 ref:=n->>'id';
 IF TG_TABLE_NAME='CommunityComment' THEN
  route:=route||'#comment-'||ref;
  IF n->>'parentId' IS NOT NULL THEN SELECT * INTO parent FROM "CommunityComment" WHERE id=n->>'parentId'; END IF;
  target:=mars_student_user(post."authorId");
  IF parent.id IS NOT NULL THEN
   PERFORM mars_notice('blog:reply:'||ref,ARRAY[mars_student_user(parent."authorId")],actor,'comments','reply',
     'Izohingizga javob',who||' izohingizga javob berdi.',ref,route);
  END IF;
  IF parent.id IS NULL OR parent."authorId" IS DISTINCT FROM post."authorId" THEN
   PERFORM mars_notice('blog:comment:'||ref,ARRAY[target],actor,'comments','comment',
     'Postingizga yangi izoh',who||' postingizga izoh yozdi.',ref,route);
  END IF;
 END IF;
 SELECT array_agg(DISTINCT u.id) INTO p FROM regexp_matches(coalesce(n->>'body','')||' '||coalesce(n->>'title',''),'(?:^|[^a-zA-Z0-9_.@-])@([a-zA-Z0-9_.-]{2,80})','g') m
 JOIN "User" u ON lower(u.username)=lower(rtrim(m[1],'.')) AND u.role='STUDENT'
 WHERE u.id IS DISTINCT FROM target AND (parent.id IS NULL OR u."studentId" IS DISTINCT FROM parent."authorId");
 PERFORM mars_notice('blog:mention:'||ref,p,actor,'comments','mention','Sizni belgilashdi',
   who||' sizni @username orqali belgiladi.',ref,route);
 RETURN NEW;
END $$;
CREATE TRIGGER mars_blog_post AFTER INSERT OR UPDATE OF hidden ON "CommunityPost" FOR EACH ROW EXECUTE FUNCTION mars_blog_notice();
CREATE TRIGGER mars_blog_comment AFTER INSERT OR UPDATE OF hidden ON "CommunityComment" FOR EACH ROW EXECUTE FUNCTION mars_blog_notice();
CREATE TRIGGER mars_blog_like AFTER INSERT ON "CommunityLike" FOR EACH ROW EXECUTE FUNCTION mars_blog_notice();

COMMIT;
