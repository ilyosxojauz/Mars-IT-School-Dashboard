import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { achievementTiers,getMonth } from './gamification-rules.ts';
import { coinEarnings,rewardDay,xpEntries } from './gamification.ts';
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
export type RankMode=keyof typeof rankModes;
export const rankPageSize=25;

export function rating(mode:RankMode,date:string,month:ReturnType<typeof getMonth>,monthly=false) {
  const during=(day:Prisma.Sql)=>monthly?Prisma.sql`AND ${day}>=${month.start} AND ${day}<${month.end}`:Prisma.empty;
  const quizEnd=Prisma.sql`coalesce(q."closedAt",q."startsAt" + jsonb_array_length(q.questions)*${quizRoundMs}*interval '1 millisecond')`;
  switch(mode){
    case 'coins':return Prisma.sql`
      SELECT c."studentId" AS id,sum(c.amount) AS score,0 AS tie
      FROM (${coinEarnings()}) c JOIN subjects p ON p.id=c."studentId"
      WHERE c.date>=${month.start} AND c.date<${month.end} GROUP BY c."studentId"`;
    case 'battle':return Prisma.sql`
      SELECT b."studentId" AS id,sum(b.xp) AS score,count(*) FILTER(WHERE b.outcome='win') AS tie
      FROM "BattlePlayer" b JOIN subjects p ON p.id=b."studentId" JOIN "BattleRoom" r ON r.id=b."roomId"
      WHERE r.status='FINISHED' AND r.kind <> 'bot'
        ${during(rewardDay(Prisma.sql`coalesce(r."finishedAt",b."joinedAt")`))} GROUP BY b."studentId"`;
    case 'typing':return Prisma.sql`
      SELECT DISTINCT ON(t."studentId") t."studentId" AS id,t.wpm AS score,COALESCE(t.accuracy,0) AS tie
      FROM "TypingRun" t JOIN subjects p ON p.id=t."studentId"
      WHERE t."finishedAt" IS NOT NULL AND t.wpm>0 ${during(rewardDay(Prisma.sql`t."finishedAt"`))}
      ORDER BY t."studentId",t.wpm DESC,t.accuracy DESC NULLS LAST,t.id`;
    case 'contests':return Prisma.sql`
      SELECT points.id,sum(points.score) AS score,0 AS tie FROM (
        SELECT s."studentId" AS id,(answer->>'score')::integer AS score
        FROM "PlayQuizSeat" s JOIN "PlayQuiz" q ON q.id=s."quizId"
        CROSS JOIN LATERAL jsonb_array_elements(s.answers) answer
        WHERE ${quizEnd} <= ${new Date()}::timestamp ${during(rewardDay(quizEnd))}
        UNION ALL
        SELECT c."studentId", e.score FROM "StudentCertificate" c
        JOIN "HackEntry" e ON e.id=c."hackEntryId" JOIN "HackContest" h ON h.id=e."contestId"
        WHERE h."resultsAt" IS NOT NULL ${during(rewardDay(Prisma.sql`h."resultsAt"`))}
      ) points JOIN subjects p ON p.id=points.id GROUP BY points.id`;
    case 'xp':return Prisma.sql`
      SELECT x."studentId" AS id,sum(x.amount) AS score,0 AS tie FROM (${xpEntries(date)}) x JOIN subjects p ON p.id=x."studentId"
      WHERE true ${during(Prisma.sql`x.date`)} GROUP BY x."studentId"`;
    case 'achievements': {
      const keys={attendance:Prisma.sql`attendance`,homework:Prisma.sql`homework`,exams:Prisma.sql`exams`,
        streak:Prisma.sql`streak`,xp:Prisma.sql`xp`,coins:Prisma.sql`coins`};
      const tiers=Object.entries(achievementTiers).flatMap(([key,limits])=>limits.map(limit=>
        Prisma.sql`(${keys[key as keyof typeof keys]} >= ${limit})::int`));
      return Prisma.sql`
        WITH totals AS (SELECT "studentId",sum(amount) AS coins FROM (${coinEarnings()}) c
          WHERE true ${during(Prisma.sql`c.date`)} GROUP BY "studentId"),
        stats AS (
          SELECT "studentId",sum(amount) AS xp,count(*) FILTER(WHERE source='attendance') AS attendance,
            count(*) FILTER(WHERE badge='homework') AS homework,count(*) FILTER(WHERE badge='exams') AS exams
          FROM (${xpEntries(date)}) e WHERE true ${during(Prisma.sql`e.date`)} GROUP BY "studentId"
        ), streaks AS (
          SELECT "studentId",max(streak) AS streak FROM "DailyPracticeDay" d WHERE d.date<=${date}
            ${during(Prisma.sql`d.date`)} GROUP BY "studentId"
        )
        SELECT id,${Prisma.join(tiers,' + ')} AS score,0 AS tie
        FROM (SELECT p.id,coalesce(stats.xp,0) AS xp,coalesce(stats.attendance,0) AS attendance,
          coalesce(stats.homework,0) AS homework,coalesce(stats.exams,0) AS exams,
          coalesce(totals.coins,0) AS coins,coalesce(streaks.streak,0) AS streak
          FROM subjects p LEFT JOIN stats ON stats."studentId"=p.id LEFT JOIN totals ON totals."studentId"=p.id
          LEFT JOIN streaks ON streaks."studentId"=p.id) metrics`;
    }
  }
}

type RankQuery={mode?:string;scope?:string;month?:string;page?:string;period?:string};
type RankRecord={id:string;firstName:string;lastName:string;score:number;tie:number;rank:number;
  position:number;total:number;avatar:Prisma.JsonValue|null;tone:string|null};
export async function leaderboard(studentId:string|null,query:RankQuery,highlightedId=studentId) {
  const db=getPrisma(), date=today(), month=getMonth(query.month,date);
  const mode=query.mode&&Object.hasOwn(rankModes,query.mode)?query.mode as RankMode:'xp';
  const monthly=mode==='coins'||query.period==='month';
  const page=query.page&&/^\d{1,4}$/.test(query.page)?Math.max(1,Number(query.page)):1;
  const [groups,branches]=await Promise.all([
    db.group.findMany({where:studentId?{enrollmentRecords:{some:{studentId,joinedAt:{lte:date},OR:[{leftAt:null},{leftAt:{gte:date}}]}}}:undefined,
      select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.branch.findMany({orderBy:{name:'asc'},select:{id:true,name:true}}),
  ]);
  const group=groups.find(row=>'group:'+row.id===query.scope);
  const branch=branches.find(row=>'branch:'+row.id===query.scope);
  const scope=group?'group:'+group.id:branch?'branch:'+branch.id:'center';
  const membership=group||branch?Prisma.sql`WHERE EXISTS (
    SELECT 1 FROM "Enrollment" e JOIN "Group" g ON g.id=e."groupId"
    WHERE e."studentId"=s.id AND ${!studentId&&monthly?
      Prisma.sql`e."joinedAt"<${month.end} AND (e."leftAt" IS NULL OR e."leftAt">=${month.start})`:
      Prisma.sql`e."joinedAt"<=${date} AND (e."leftAt" IS NULL OR e."leftAt">=${date})`}
    AND ${group?Prisma.sql`g.id=${group.id}`:Prisma.sql`g."branchId"=${branch!.id}`}
  )`:Prisma.empty;
  const rows=await db.$queryRaw<RankRecord[]>`
    WITH subjects AS (SELECT s.id FROM "Student" s ${membership}),
    scores AS (${rating(mode,date,month,monthly)}),
    ranked AS (SELECT id,score::int,tie::int,
      rank() OVER(ORDER BY score DESC,tie DESC)::int AS rank,
      row_number() OVER(ORDER BY score DESC,tie DESC,id)::int AS position,
      count(*) OVER()::int AS total
      FROM scores WHERE score>0)
    SELECT r.*, s."firstName",s."lastName",sp.avatar,p.tone
    FROM ranked r JOIN "Student" s ON s.id=r.id
    LEFT JOIN "StudentProfile" sp ON sp."studentId"=s.id
    LEFT JOIN "RewardProduct" p ON p.id=s."avatarProductId"
    WHERE r.position<=10 OR r.id=${highlightedId} OR r.position BETWEEN ${(page-1)*rankPageSize+1} AND ${page*rankPageSize}
    ORDER BY position
  `;
  const display=rows.map(row=>({...row,avatar:readAvatar(row.avatar,row.tone??undefined)}));
  return {mode,scope,groups,branches,month,monthly,page,total:rows[0]?.total??0,top:display.filter(row=>row.position<=10),
    table:display.filter(row=>row.position>(page-1)*rankPageSize&&row.position<=page*rankPageSize),
    mine:display.find(row=>row.id===highlightedId)??null};
}
