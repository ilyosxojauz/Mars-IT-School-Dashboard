import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { coinEarnings } from './gamification.ts';
import { shiftDay } from './gamification-rules.ts';


export const noticeLabels={
  lesson:'Yangi dars',homework:'Yangi uyga vazifa',grade:'Baho',coin:'Coin',feedback:'Ustoz izohi',
  event:'Tadbir',payment:'To‘lov eslatmasi',
} as const;
type NoticeKind=keyof typeof noticeLabels;
type NoticeRow={key:string;kind:NoticeKind;title:string;detail:string;href:string;at:Date;read:boolean;unread:number;total:number};

function sources(studentId:string) {
  const date=today(), reminderEnd=shiftDay(date,7);
  const utc=Prisma.sql`(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`;
  return Prisma.sql`
  WITH mine AS (SELECT id,"groupId","joinedAt","leftAt" FROM "Enrollment" WHERE "studentId"=${studentId}),
  active AS (SELECT * FROM mine WHERE "joinedAt"<=${date} AND ("leftAt" IS NULL OR "leftAt">=${date})),
  notices AS (
    SELECT 'lesson:'||l.id AS key,'lesson' AS kind,l.title AS title,g.name AS detail,
      '/student/courses/'||e.id AS href,coalesce(l."createdAt",l.date::date::timestamp) AS at
    FROM active e JOIN "Lesson" l ON l."groupId"=e."groupId" JOIN "Group" g ON g.id=e."groupId"
    WHERE l.date>=e."joinedAt" AND coalesce(l."createdAt",l.date::date::timestamp)<=${utc}
    UNION ALL
    SELECT 'homework:'||h.id,'homework',h.title,g.name,'/student/work#homework-'||h.id,h."createdAt"
    FROM active e JOIN "Homework" h ON h."groupId"=e."groupId" JOIN "Group" g ON g.id=e."groupId"
      LEFT JOIN "Lesson" l ON l.id=h."lessonId"
    WHERE (h."lessonId" IS NULL OR l.date BETWEEN e."joinedAt" AND ${date})
    UNION ALL
    SELECT 'grade:'||a.id||':'||a."reviewedAt"::text,'grade',h.title,
      coalesce(a.grade::text||' ball',CASE WHEN a.status='RETURNED' THEN 'Qayta ishlashga yuborildi' ELSE 'Qabul qilindi' END),
      '/student/work?view=history&attempt='||a.id||'#attempt-'||a.id,a."reviewedAt"
    FROM mine e JOIN "HomeworkAttempt" a ON a."enrollmentId"=e.id JOIN "Homework" h ON h.id=a."homeworkId"
    WHERE a."reviewedAt" IS NOT NULL
    UNION ALL
    SELECT 'feedback:'||a.id||':'||a."reviewedAt"::text,'feedback',h.title,a.feedback,
      '/student/work?view=history&attempt='||a.id||'#attempt-'||a.id,a."reviewedAt"
    FROM mine e JOIN "HomeworkAttempt" a ON a."enrollmentId"=e.id JOIN "Homework" h ON h.id=a."homeworkId"
    WHERE a."reviewedAt" IS NOT NULL AND a.feedback<>''
    UNION ALL
    SELECT 'coin:'||c.id||':'||c.amount::text,'coin',c.reason,'+'||c.amount::text||' Coin','/student/coins',
      CASE WHEN c.id LIKE 'homework:%' THEN coalesce(s."reviewedAt",c.date::date::timestamp)
        ELSE c.date::date::timestamp - interval '5 hour' END
    FROM (${coinEarnings(studentId)}) c LEFT JOIN "HomeworkSubmission" s
      ON c.id='homework:'||s."homeworkId"||':'||s."enrollmentId"
      AND s."enrollmentId" IN (SELECT id FROM mine)
    WHERE c.id NOT LIKE 'lesson:%'
    UNION ALL
    SELECT 'coin:lesson:'||lc."enrollmentId"||':'||lc.date||':'||lc.amount::text||':'||coalesce(lc."updatedAt"::text,''),
      'coin','Ustoz bergan Coin','+'||lc.amount::text||' Coin','/student/coins',
      coalesce(lc."updatedAt",lc.date::date::timestamp - interval '5 hour')
    FROM mine e JOIN "LessonCoin" lc ON lc."enrollmentId"=e.id
    WHERE lc.amount>0 AND lc.date<=${date}
    UNION ALL
    SELECT 'event:'||ev.id||':'||ev."startsAt"::text,'event',ev.title,ev.location,
      CASE WHEN ev.kind='CLUB' THEN '/student/events?view=clubs' ELSE '/student/events' END,ev."updatedAt"
    FROM "CommunityEvent" ev WHERE ev.status='PUBLISHED' AND ev."endsAt">${utc}
    UNION ALL
    SELECT 'payment:'||i.id||':'||i."dueDate",'payment',g.name,
      'To‘lov muddati · '||i."dueDate",'/student/payments#hisoblar',
      greatest(i."createdAt",i."dueDate"::date::timestamp - interval '7 days 5 hours')
    FROM mine e JOIN "Invoice" i ON i."enrollmentId"=e.id JOIN "Group" g ON g.id=e."groupId"
    WHERE i."dueDate"<=${reminderEnd} AND i."amountDue">coalesce((
      SELECT sum(p.amount) FROM "Payment" p WHERE p."invoiceId"=i.id AND p.status='CONFIRMED'
    ),0)
  )`;
}

export async function legacyStudentNotices(studentId:string,limit=30,skip=0){
  const db=getPrisma();
  const rows=await db.$queryRaw<NoticeRow[]>`
    ${sources(studentId)}
    SELECT n.*,(r.key IS NOT NULL) AS read,count(*) FILTER (WHERE r.key IS NULL) OVER()::int AS unread,
      count(*) OVER()::int AS total
    FROM notices n LEFT JOIN "StudentNoticeReceipt" r ON r."studentId"=${studentId} AND r.key=n.key
    ORDER BY n.at DESC,n.key DESC LIMIT ${limit} OFFSET ${skip}
  `;
  return {unread:rows[0]?.unread??0,total:rows[0]?.total??0,items:rows.map(({key,kind,title,detail,href,read,at})=>
    ({key,kind,title,detail,href,read,at:at.toISOString()}))};
}

