import { getPrisma } from './db.ts';
import { deliverPrivatePush,publicPushKey } from './notification-push.ts';
import { emitNotification } from './notifications.ts';
import { today } from './entities.ts';
import { shiftDay,getMonth } from './gamification-rules.ts';
import { coinEarnings } from './gamification.ts';
import { achievementTiers,xpRules } from './gamification-rules.ts';
import { rating,rankModes } from './leaderboard.ts';
import { Prisma } from '@prisma/client';

async function deliverOne(id:string){
  const db=getPrisma();
  return db.$transaction(async tx=>{
    const [lock]=await tx.$queryRaw<{eventId:string}[]>`
      SELECT "eventId" FROM "NotificationOutbox" WHERE "eventId"=${id} AND "processedAt" IS NULL
      AND "availableAt"<=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC') FOR UPDATE SKIP LOCKED`;
    if(!lock)return;
    const row=await tx.notificationOutbox.findUniqueOrThrow({where:{eventId:id},include:{event:true}});
    const event=row.event, guard=event.guard as Record<string,unknown>|null;
    const objects=typeof guard?.id==='string'?guard.id:'', scope=typeof guard?.scope==='string'?guard.scope:'';
    const [items]=await tx.$queryRaw<{count:number}[]>`
      WITH recipients AS MATERIALIZED (
        SELECT u.id FROM "User" u WHERE u.id=ANY(${row.recipients}::text[]) ORDER BY u.id FOR KEY SHARE
      ), sender AS MATERIALIZED (
        SELECT u.id FROM "User" u WHERE u.id=${event.senderId} FOR KEY SHARE
      ), candidates AS (
        SELECT u.id,
          count(n.id) FILTER(WHERE n."createdAt">=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-interval '1 minute') AS recent
        FROM recipients u LEFT JOIN "Notification" n ON n."recipientId"=u.id AND n.category=${event.category}
         AND n."createdAt">=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-interval '1 minute'
        GROUP BY u.id
      ), accepted AS (
       SELECT c.id FROM candidates c JOIN "User" u ON u.id=c.id LEFT JOIN "NotificationPreference" pref ON pref."userId"=c.id
       WHERE (
         ${event.priority} IN ('SECURITY','REQUIRED') OR
          (NOT (${event.category}=ANY(coalesce(pref."mutedCategories",'{}'))) AND
            (${event.kind} NOT IN ('like','mention','typing_record','battle_invite') OR c.recent<12))
       ) AND CASE ${scope}
         WHEN '' THEN true
         WHEN 'announcement' THEN CASE ${String(guard?.audience??'')}
           WHEN 'all' THEN true
           WHEN 'students' THEN u.role='STUDENT'
           WHEN 'teachers' THEN u.role='TEACHER'
           WHEN 'user' THEN u.id=${objects}
           ELSE EXISTS(SELECT 1 FROM "Group" g WHERE
             (CASE ${String(guard?.audience??'')} WHEN 'group' THEN g.id WHEN 'branch' THEN g."branchId"
              WHEN 'course' THEN g."courseId" END)=${objects}
             AND (g."teacherId"=u."teacherId" OR EXISTS(SELECT 1 FROM "Enrollment" e WHERE e."groupId"=g.id
               AND e."studentId"=u."studentId" AND e."joinedAt"<=mars_local_day()
               AND (e."leftAt" IS NULL OR e."leftAt">=mars_local_day()))))
           END
         WHEN 'event' THEN EXISTS(SELECT 1 FROM "CommunityEvent" ev JOIN "EventRegistration" er ON er."eventId"=ev.id
           WHERE ev.id=${objects} AND ev.status='PUBLISHED' AND ev."startsAt"::text=${String(guard?.starts??'')}
           AND er."studentId"=u."studentId" AND ev."startsAt">=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-interval '10 minutes')
         WHEN 'hack' THEN EXISTS(SELECT 1 FROM "HackContest" c2 WHERE c2.id=${objects} AND c2.status='PUBLISHED'
           AND c2."resultsAt" IS NULL AND c2."startsAt"::text=${String(guard?.starts??'')} AND c2."endsAt"::text=${String(guard?.ends??'')}
           AND c2."endsAt">CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
           AND (NOT ${guard?.registered===true} OR EXISTS(SELECT 1 FROM "HackParticipant" hp WHERE hp."contestId"=c2.id AND hp."studentId"=u."studentId")))
         WHEN 'battle' THEN EXISTS(SELECT 1 FROM "BattleRoom" b WHERE b.id=${objects} AND b.status='RUNNING')
         WHEN 'quiz' THEN EXISTS(SELECT 1 FROM "PlayQuiz" q WHERE q.id=${objects} AND q."closedAt" IS NULL)
         WHEN 'homework' THEN EXISTS(SELECT 1 FROM "Homework" h JOIN "Enrollment" e ON e."groupId"=h."groupId"
           WHERE h.id=${objects} AND e."studentId"=u."studentId" AND e."joinedAt"<=mars_local_day()
           AND (e."leftAt" IS NULL OR e."leftAt">=mars_local_day()))
         WHEN 'homework_due' THEN EXISTS(SELECT 1 FROM "Homework" h JOIN "Enrollment" e ON e."groupId"=h."groupId"
           WHERE h.id=${objects} AND h."dueDate"=${String(guard?.date??'')} AND e."studentId"=u."studentId"
           AND e."joinedAt"<=mars_local_day() AND (e."leftAt" IS NULL OR e."leftAt">=mars_local_day())
           AND NOT EXISTS(SELECT 1 FROM "HomeworkSubmission" s WHERE s."enrollmentId"=e.id AND s."homeworkId"=h.id AND s.status IN ('PENDING','ACCEPTED')))
         WHEN 'invoice_due' THEN EXISTS(SELECT 1 FROM "Invoice" i JOIN "Enrollment" e ON e.id=i."enrollmentId"
           WHERE i.id=${objects} AND i."dueDate"=${String(guard?.date??'')} AND e."studentId"=u."studentId"
           AND i."amountDue">coalesce((SELECT sum(p.amount) FROM "Payment" p WHERE p."invoiceId"=i.id AND p.status='CONFIRMED'),0))
         ELSE false END
      ), created AS (
        INSERT INTO "Notification"("recipientId","senderId","eventId",category,kind,title,body,"objectId",href,priority)
        SELECT a.id,(SELECT id FROM sender),${event.id},${event.category},${event.kind},
         ${event.title},${event.body},${event.objectId},${event.href},${event.priority} FROM accepted a
        ON CONFLICT("recipientId","eventId") DO NOTHING RETURNING id,"recipientId"
      ), push_queue AS (
        INSERT INTO "NotificationDelivery"("notificationId","subscriptionId")
        SELECT c.id,p.id FROM created c JOIN "NotificationPreference" f ON f."userId"=c."recipientId"
        JOIN "PushSubscription" p ON p."userId"=c."recipientId" WHERE f.push AND (NOT f.quiet OR ${event.priority} IN ('SECURITY','REQUIRED'))
        ON CONFLICT DO NOTHING RETURNING 1
      ) SELECT count(*)::int AS count FROM created
    `;
    await tx.notificationOutbox.update({where:{eventId:id},data:{processedAt:new Date(),
      lastError:items.count?'': 'No currently eligible recipients',attempts:{increment:1}}});
  },{timeout:15_000});
}

export async function drainNotifications(){
  const db=getPrisma();
  const rows=await db.notificationOutbox.findMany({where:{processedAt:null,availableAt:{lte:new Date()},attempts:{lt:10}},
    orderBy:[{availableAt:'asc'},{eventId:'asc'}],take:60,select:{eventId:true,attempts:true}});
  for(const row of rows){
    try{await deliverOne(row.eventId);}
    catch(error){
      await db.notificationOutbox.updateMany({where:{eventId:row.eventId,processedAt:null,attempts:row.attempts},
        data:{attempts:{increment:1},availableAt:new Date(Date.now()+Math.min(300_000,1000*2**row.attempts)),
          lastError:error instanceof Error?error.name:'DispatchError'}});
      console.error('notification dispatch failed',row.eventId,error instanceof Error?error.message.slice(0,700):String(error));
    }
  }
}

export async function drainPush(){
  if(!publicPushKey())return;
  const db=getPrisma();
  const queued=await db.$queryRaw<{notificationId:string;subscriptionId:string;endpoint:string;attempts:number;eligible:boolean}[]>`
    WITH claimed AS (
      SELECT d."notificationId",d."subscriptionId" FROM "NotificationDelivery" d
      WHERE d.status='PENDING' AND d."availableAt"<=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AND d.attempts<7
      ORDER BY d."availableAt" LIMIT 12 FOR UPDATE SKIP LOCKED
    ), lease AS (
      UPDATE "NotificationDelivery" d SET "availableAt"=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')+interval '30 seconds',attempts=d.attempts+1
       FROM claimed c WHERE d."notificationId"=c."notificationId" AND d."subscriptionId"=c."subscriptionId" RETURNING d.*
    )
    SELECT l."notificationId",l."subscriptionId",l.attempts,p.endpoint,
     (COALESCE(f.push,false) AND n."readAt" IS NULL AND n."deletedAt" IS NULL AND
       (NOT COALESCE(f.quiet,false) OR n.priority IN ('SECURITY','REQUIRED'))) AS eligible
    FROM lease l JOIN "PushSubscription" p ON p.id=l."subscriptionId"
    JOIN "Notification" n ON n.id=l."notificationId" LEFT JOIN "NotificationPreference" f ON f."userId"=p."userId"
  `;
  await Promise.all(queued.map(async ({notificationId,subscriptionId,endpoint,attempts,eligible})=>{
    let status=0;
    try{if(eligible)status=await deliverPrivatePush(endpoint);}catch{/* retry network errors */}
    if(status===404||status===410){
      await db.pushSubscription.deleteMany({where:{id:subscriptionId}});return;
    }
    const next=!eligible?'SKIPPED':status>=200&&status<300?'SENT':attempts>=7?'FAILED':'PENDING';
    await db.notificationDelivery.updateMany({where:{notificationId,subscriptionId,attempts},
      data:{status:next,availableAt:new Date(Date.now()+Math.min(300_000,3000*2**attempts))}});
  }));
}

export async function prepareMilestones(){
  const db=getPrisma(), date=today(), prior=shiftDay(date,-1);
  const month=getMonth(undefined,date);
  const previousMonth=getMonth(shiftDay(date.slice(0,7)+'-01',-1).slice(0,7),date);
  const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Tashkent'}).format(new Date()));
  await db.$transaction(async tx=>{
    const [gate]=await tx.$queryRaw<{ok:boolean}[]>`SELECT pg_try_advisory_xact_lock(941822) AS ok`;
    if(!gate.ok)return;
    const rows=await tx.$queryRaw<{uid:string;xp:number;medals:number;yesterday:number;done:number;recentTyping:boolean}[]>`
      WITH person AS (
       SELECT u.id AS uid,s.id,coalesce((SELECT max(streak) FROM "DailyPracticeDay" dp WHERE dp."studentId"=s.id),0) AS streak,
         coalesce((SELECT streak FROM "DailyPracticeDay" WHERE "studentId"=s.id AND date=${prior}),0) AS yesterday,
         coalesce((SELECT cardinality(completed) FROM "DailyPracticeDay" WHERE "studentId"=s.id AND date=${date}),0) AS done,
         EXISTS(SELECT 1 FROM "TypingRun" WHERE "studentId"=s.id AND "startedAt" >= CURRENT_TIMESTAMP - interval '30 days') AS typing,
         (SELECT count(*) FROM "Attendance" a JOIN "Enrollment" e ON e.id=a."enrollmentId" WHERE e."studentId"=s.id AND a.date<=${date} AND a.status IN ('PRESENT','LATE')) AS attendance,
         (SELECT count(*) FROM "StudentLessonProgress" l JOIN "Enrollment" e ON e.id=l."enrollmentId" WHERE e."studentId"=s.id AND l."completedAt" IS NOT NULL) AS lessons,
         (SELECT count(*) FROM "HomeworkSubmission" h JOIN "Enrollment" e ON e.id=h."enrollmentId" WHERE e."studentId"=s.id AND h.status='ACCEPTED') AS accepted,
         (SELECT count(*) FROM "HomeworkSubmission" h JOIN "Enrollment" e ON e.id=h."enrollmentId" JOIN "Homework" w ON w.id=h."homeworkId"
          WHERE e."studentId"=s.id AND h.status='ACCEPTED' AND w.kind='HOMEWORK') AS homework,
         (SELECT count(*) FROM "HomeworkSubmission" h JOIN "Enrollment" e ON e.id=h."enrollmentId" JOIN "Homework" w ON w.id=h."homeworkId"
          WHERE e."studentId"=s.id AND h.status='ACCEPTED' AND w.kind='TEST' AND h.grade>=60) AS exams,
         coalesce((SELECT sum(cardinality(completed)) FROM "DailyPracticeDay" WHERE "studentId"=s.id AND date<=${date}),0) AS practice,
         coalesce((SELECT sum(b.xp) FROM "BattlePlayer" b JOIN "BattleRoom" r ON r.id=b."roomId" WHERE b."studentId"=s.id AND r.status='FINISHED'),0) AS battle,
         coalesce((SELECT sum(xp) FROM "AlgoSolve" a WHERE a."studentId"=s.id),0) AS algo
       FROM "Student" s JOIN "User" u ON u."studentId"=s.id
      ), coins AS (SELECT "studentId",sum(amount) AS coins FROM (${coinEarnings()}) c GROUP BY "studentId"),
      scores AS (SELECT p.*,coalesce(c.coins,0) AS coins,
       p.attendance*${xpRules.attendance}+p.lessons*${xpRules.lesson}+p.accepted*${xpRules.homework}+p.practice*${xpRules.practice}+p.battle+p.algo AS xp
       FROM person p LEFT JOIN coins c ON c."studentId"=p.id)
      SELECT uid,xp::int,yesterday,done,typing AS "recentTyping",
       (${PrismaTier()})::int AS medals FROM scores
    `;
    for(const row of rows){
      const send=(event:Parameters<typeof emitNotification>[1])=>emitNotification(tx,event);
      const level=1+Math.floor(row.xp/xpRules.levelStep);
      if(level>1)await send({id:'level:'+row.uid+':'+level,recipients:[row.uid],category:'rewards',kind:'level',
        title:'Darajangiz oshdi',body:level+'-daraja · '+row.xp+' XP',href:'/student/level'});
      if(row.medals>0)await send({id:'achievement:'+row.uid+':'+row.medals,recipients:[row.uid],category:'rewards',
        kind:'achievement',title:'Yutuq pog‘onasi ochildi',body:row.medals+' ta ochilgan pog‘ona',href:'/student/profile#achievements'});
      if(hour>=20&&row.yesterday>0&&row.done<3)await send({id:'streak:risk:'+row.uid+':'+date,recipients:[row.uid],
        category:'rewards',kind:'streak_risk',title:'Streak uzilish xavfi',body:'Kunlik topshiriqlarni yakunlash uchun '+(24-hour)+' soatdan kam vaqt qoldi.',href:'/student/dashboard'});
      if(row.recentTyping)await send({id:'typing:day:'+row.uid+':'+date,recipients:[row.uid],category:'games',kind:'typing_daily',
        title:'Typing kunlik musobaqasi boshlandi',body:date+' kungi musobaqa ochiq.',href:'/student/games/typing-arena?mode=daily'});
    }
    for(const mode of Object.keys(rankModes) as (keyof typeof rankModes)[]){
      const ranking=await tx.$queryRaw<{uid:string;score:number;place:number}[]>`
        WITH subjects AS (SELECT id FROM "Student"), scores AS (${rating(mode,date,month)}),
        ranked AS (SELECT id,score::int,rank() OVER(ORDER BY score DESC,tie DESC)::int AS place
          FROM scores WHERE score>0)
        SELECT u.id AS uid,r.score,r.place FROM ranked r JOIN "User" u ON u."studentId"=r.id
        WHERE r.place<=10
      `;
      for(const row of ranking){
        const band=row.place===1?1:row.place<=3?3:10;
        const key='leader:'+mode+':'+month.month+':'+row.uid+':';
        const [previous]=await tx.$queryRaw<{exists:boolean}[]>`SELECT EXISTS(
          SELECT 1 FROM "NotificationEvent" WHERE id IN (${key+'1'},${key+(band===10?'3':band)},${key+band})
        )`;
        if(previous.exists)continue;
        await emitNotification(tx,{id:key+band,recipients:[row.uid],category:'leaderboard',kind:'leaderboard',
          title:rankModes[mode].label+' · '+(band===1?'birinchi o‘rin':band===3?'podiumga chiqdingiz':'Top 10 reytingiga kirdingiz'),
          body:'Joriy o‘rin #'+row.place+' · '+row.score+' '+rankModes[mode].unit,href:'/student/ranking?mode='+mode});
      }
    }
    const typingResults=await tx.$queryRaw<{uid:string;wpm:number;accuracy:number;place:number}[]>`
      WITH scores AS (
        SELECT DISTINCT ON ("studentId") "studentId",wpm,accuracy,errors,"finishedAt"
        FROM "TypingRun" WHERE "dailyDate"=${prior} AND mode='daily' AND "finishedAt" IS NOT NULL AND wpm>0
        ORDER BY "studentId",wpm DESC,accuracy DESC,errors,"finishedAt"
      )
      SELECT u.id AS uid,s.wpm,s.accuracy,
        row_number() OVER(ORDER BY s.wpm DESC,s.accuracy DESC,s.errors,s."finishedAt",s."studentId")::int AS place
      FROM scores s JOIN "User" u ON u."studentId"=s."studentId"
    `;
    for(const row of typingResults)await emitNotification(tx,{id:'typing:results:'+row.uid+':'+prior,recipients:[row.uid],
      category:'games',kind:'typing_daily_result',title:'Typing kunlik musobaqasi yakunlandi',
      body:prior+' · #'+row.place+' · '+row.wpm+' WPM · '+row.accuracy+'%',href:'/student/ranking?mode=typing'});
    const monthly=await tx.$queryRaw<{uid:string;score:number;place:number}[]>`
      WITH totals AS (SELECT c."studentId",sum(c.amount)::int AS score FROM (${coinEarnings()}) c
       WHERE c.date>=${previousMonth.start} AND c.date<${previousMonth.end} GROUP BY c."studentId")
      SELECT u.id AS uid,t.score,rank() OVER(ORDER BY t.score DESC)::int AS place FROM totals t JOIN "User" u ON u."studentId"=t."studentId"
      ORDER BY t.score DESC,u.id LIMIT 10
    `;
    for(const row of monthly)await emitNotification(tx,{id:'ranking:monthly:'+previousMonth.month+':'+row.uid,recipients:[row.uid],
      category:'leaderboard',kind:'monthly_ranking',title:'Oylik Coin reytingi natijalari',body:previousMonth.month+' · #'+row.place+' · '+row.score+' Coin',
      href:'/student/ranking?mode=coins&month='+previousMonth.month});
  },{timeout:30_000});
}
function PrismaTier(){
  const columns={attendance:'attendance',homework:'homework',exams:'exams',coins:'coins',xp:'xp',streak:'streak'};
  return Prisma.join(Object.entries(achievementTiers).flatMap(([key,values])=>
    values.map(value=>Prisma.sql`(${Prisma.raw(columns[key as keyof typeof columns])}>=${value})::int`)),' + ');
}
