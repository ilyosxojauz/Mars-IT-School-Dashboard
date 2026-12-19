import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { achievementTiers, getMonth, xpRules } from './gamification-rules.ts';
import { coinEarnings } from './gamification.ts';
import { quizRoundMs } from './play-quiz.ts';
import { readAvatar } from './student-avatar.ts';

export const rankModes={
  xp:{label:'XP',unit:'XP',description:'Dars, davomat, uyga vazifa, kunlik mashqlar, Battle va Algo bo‘yicha jami XP.'},
  coins:{label:'Oylik Coin',unit:'Coin',description:'Tanlangan oyda yig‘ilgan Coin. Xaridlar va qaytarimlar reytingga ta’sir qilmaydi.'},
  battle:{label:'Battle',unit:'XP',description:'Yakunlangan o‘quvchilararo Battle janglaridagi XP. Tenglikda g‘alabalar soni hisobga olinadi.'},
  typing:{label:'Typing',unit:'WPM',description:'Yakunlangan Typing Arena natijalaridan shaxsiy rekord. Tenglikda aniqlik hisobga olinadi.'},
  contests:{label:'Musobaqalar',unit:'ball',description:'Yakunlangan jonli sinf viktorinalari va e’lon qilingan xakaton natijalaridagi jami ball.'},
  achievements:{label:'Yutuqlar',unit:'medal',description:'Profil bo‘limidagi ochilgan bronza, kumush va oltin pog‘onalari soni.'},
} as const;
type RankMode=keyof typeof rankModes;
export const rankPageSize=25;

function academicStats(date:string) {
  return Prisma.sql`
    SELECT p.id,
      (SELECT count(*) FROM "Attendance" a JOIN "Enrollment" e ON e.id=a."enrollmentId"
        WHERE e."studentId"=p.id AND a.date<=${date} AND a.status IN ('PRESENT','LATE')) AS attendance,
      (SELECT count(*) FROM "StudentLessonProgress" l JOIN "Enrollment" e ON e.id=l."enrollmentId"
        WHERE e."studentId"=p.id AND l."completedAt" IS NOT NULL) AS lessons,
      h.accepted, h.homework, h.exams, d.practice, d.streak,
      (SELECT COALESCE(sum(b.xp),0) FROM "BattlePlayer" b JOIN "BattleRoom" r ON r.id=b."roomId"
        WHERE b."studentId"=p.id AND r.status='FINISHED') AS battle,
      (SELECT COALESCE(sum(xp),0) FROM "AlgoSolve" WHERE "studentId"=p.id) AS algo
    FROM subjects p
    CROSS JOIN LATERAL (
      SELECT count(*) AS accepted,
        count(*) FILTER(WHERE w.kind='HOMEWORK') AS homework,
        count(*) FILTER(WHERE w.kind='TEST' AND s.grade>=60) AS exams
      FROM "HomeworkSubmission" s JOIN "Enrollment" e ON e.id=s."enrollmentId"
      JOIN "Homework" w ON w.id=s."homeworkId" WHERE e."studentId"=p.id AND s.status='ACCEPTED'
    ) h
    CROSS JOIN LATERAL (
      SELECT COALESCE(sum(cardinality(completed)),0) AS practice, COALESCE(max(streak),0) AS streak
      FROM "DailyPracticeDay" WHERE "studentId"=p.id AND date<=${date}
    ) d
  `;
}

const xpFormula=Prisma.sql`attendance*${xpRules.attendance} + lessons*${xpRules.lesson} +
  accepted*${xpRules.homework} + practice*${xpRules.practice} + battle + algo`;
export function rating(mode:RankMode,date:string,month:ReturnType<typeof getMonth>) {
  switch(mode){
    case 'coins':return Prisma.sql`
      SELECT c."studentId" AS id,sum(c.amount) AS score,0 AS tie
      FROM (${coinEarnings()}) c JOIN subjects p ON p.id=c."studentId"
      WHERE c.date>=${month.start} AND c.date<${month.end} GROUP BY c."studentId"`;
    case 'battle':return Prisma.sql`
      SELECT b."studentId" AS id,sum(b.xp) AS score,count(*) FILTER(WHERE b.outcome='win') AS tie
      FROM "BattlePlayer" b JOIN subjects p ON p.id=b."studentId" JOIN "BattleRoom" r ON r.id=b."roomId"
      WHERE r.status='FINISHED' AND r.kind <> 'bot' GROUP BY b."studentId"`;
    case 'typing':return Prisma.sql`
      SELECT DISTINCT ON(t."studentId") t."studentId" AS id,t.wpm AS score,COALESCE(t.accuracy,0) AS tie
      FROM "TypingRun" t JOIN subjects p ON p.id=t."studentId"
      WHERE t."finishedAt" IS NOT NULL AND t.wpm>0
      ORDER BY t."studentId",t.wpm DESC,t.accuracy DESC NULLS LAST,t.id`;
    case 'contests':return Prisma.sql`
      SELECT points.id,sum(points.score) AS score,0 AS tie FROM (
        SELECT s."studentId" AS id,(answer->>'score')::integer AS score
        FROM "PlayQuizSeat" s JOIN "PlayQuiz" q ON q.id=s."quizId"
        CROSS JOIN LATERAL jsonb_array_elements(s.answers) answer
        WHERE q."closedAt" IS NOT NULL OR q."startsAt" + jsonb_array_length(q.questions)*${quizRoundMs}*interval '1 millisecond' <= ${new Date()}::timestamp
        UNION ALL
        SELECT c."studentId", e.score FROM "StudentCertificate" c
        JOIN "HackEntry" e ON e.id=c."hackEntryId" JOIN "HackContest" h ON h.id=e."contestId"
        WHERE h."resultsAt" IS NOT NULL
      ) points JOIN subjects p ON p.id=points.id GROUP BY points.id`;
    case 'xp':return Prisma.sql`
      SELECT id,${xpFormula} AS score,0 AS tie FROM (${academicStats(date)}) stats`;
    case 'achievements': {
      const keys={attendance:Prisma.sql`attendance`,homework:Prisma.sql`homework`,exams:Prisma.sql`exams`,
        streak:Prisma.sql`streak`,xp:Prisma.sql`xp`,coins:Prisma.sql`coins`};
      const tiers=Object.entries(achievementTiers).flatMap(([key,limits])=>limits.map(limit=>
        Prisma.sql`(${keys[key as keyof typeof keys]} >= ${limit})::int`));
      return Prisma.sql`
        WITH totals AS (SELECT "studentId",sum(amount) AS coins FROM (${coinEarnings()}) c GROUP BY "studentId")
        SELECT id,${Prisma.join(tiers,' + ')} AS score,0 AS tie
        FROM (SELECT stats.*, ${xpFormula} AS xp,COALESCE(totals.coins,0) AS coins
          FROM (${academicStats(date)}) stats LEFT JOIN totals ON totals."studentId"=stats.id) metrics`;
    }
  }
}

type RankQuery={mode?:string;scope?:string;month?:string;page?:string};
type RankRecord={id:string;firstName:string;lastName:string;score:number;tie:number;rank:number;
  position:number;total:number;avatar:Prisma.JsonValue|null;tone:string|null};
export async function leaderboard(studentId:string,query:RankQuery) {
  const db=getPrisma(), date=today(), month=getMonth(query.month,date);
  const mode=query.mode&&Object.hasOwn(rankModes,query.mode)?query.mode as RankMode:'xp';
  const page=query.page&&/^\d{1,4}$/.test(query.page)?Math.max(1,Number(query.page)):1;
  const [enrollments,branches]=await Promise.all([
    db.enrollment.findMany({where:{studentId,joinedAt:{lte:date},OR:[{leftAt:null},{leftAt:{gte:date}}]},
      select:{group:{select:{id:true,name:true}}},orderBy:{group:{name:'asc'}}}),
    db.branch.findMany({orderBy:{name:'asc'},select:{id:true,name:true}}),
  ]);
  const groups=enrollments.map(item=>item.group);
  const group=groups.find(row=>'group:'+row.id===query.scope);
  const branch=branches.find(row=>'branch:'+row.id===query.scope);
  const scope=group?'group:'+group.id:branch?'branch:'+branch.id:'center';
  const membership=group||branch?Prisma.sql`WHERE EXISTS (
    SELECT 1 FROM "Enrollment" e JOIN "Group" g ON g.id=e."groupId"
    WHERE e."studentId"=s.id AND e."joinedAt"<=${date} AND (e."leftAt" IS NULL OR e."leftAt">=${date})
    AND ${group?Prisma.sql`g.id=${group.id}`:Prisma.sql`g."branchId"=${branch!.id}`}
  )`:Prisma.empty;
  const rows=await db.$queryRaw<RankRecord[]>`
    WITH subjects AS (SELECT s.id FROM "Student" s ${membership}),
    scores AS (${rating(mode,date,month)}),
    ranked AS (SELECT id,score::int,tie::int,
      rank() OVER(ORDER BY score DESC,tie DESC)::int AS rank,
      row_number() OVER(ORDER BY score DESC,tie DESC,id)::int AS position,
      count(*) OVER()::int AS total
      FROM scores WHERE score>0)
    SELECT r.*, s."firstName",s."lastName",sp.avatar,p.tone
    FROM ranked r JOIN "Student" s ON s.id=r.id
    LEFT JOIN "StudentProfile" sp ON sp."studentId"=s.id
    LEFT JOIN "RewardProduct" p ON p.id=s."avatarProductId"
    WHERE r.position<=10 OR r.id=${studentId} OR r.position BETWEEN ${(page-1)*rankPageSize+1} AND ${page*rankPageSize}
    ORDER BY position
  `;
  const display=rows.map(row=>({...row,avatar:readAvatar(row.avatar,row.tone??undefined)}));
  return {mode,scope,groups,branches,month,page,total:rows[0]?.total??0,top:display.filter(row=>row.position<=10),
    table:display.filter(row=>row.position>(page-1)*rankPageSize&&row.position<=page*rankPageSize),
    mine:display.find(row=>row.id===studentId)??null};
}
