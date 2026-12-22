import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';
import { correctDailyAnswer, dailyQuestions } from './daily-practice.ts';
import { dailyRules, shiftDay, xpRules } from './gamification-rules.ts';

export async function lockWallet(db: Prisma.TransactionClient, studentId: string) {
  const [student] = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Student" WHERE "id" = ${studentId} FOR NO KEY UPDATE
  `;
  if (!student) throw new MutationError('O‘quvchi topilmadi.', 404);
}

export type RewardEntry = {
  id:string;date:string;reason:string;group:string|null;amount:number;
  source:string;sourceId:string;groupId:string|null;enrollmentId:string|null;slot:number|null;
};

export function rewardDay(timestamp:Prisma.Sql){
  return Prisma.sql`((${timestamp} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')::date::text`;
}

export function coinEarnings(studentId?: string) {
  const scope = (column: Prisma.Sql) => studentId ? Prisma.sql`AND ${column} = ${studentId}` : Prisma.empty;
  return Prisma.sql`
    SELECT e."studentId", 'lesson:' || c."enrollmentId" || ':' || c."date" AS id, c."date" AS date,
      'Ustoz bergan Coin' AS reason, g."name" AS "group", c."amount" AS amount,
      'teacher' AS source,e.id AS "sourceId",g.id AS "groupId",e.id AS "enrollmentId",NULL::int AS slot
    FROM "LessonCoin" c JOIN "Enrollment" e ON e."id" = c."enrollmentId"
      JOIN "Group" g ON g."id" = e."groupId"
    WHERE c."amount" > 0 ${scope(Prisma.sql`e."studentId"`)}
    UNION ALL
    SELECT e."studentId", 'homework:' || s."homeworkId" || ':' || s."enrollmentId",
      ${rewardDay(Prisma.sql`s."reviewedAt"`)}, 'Topshiriq: ' || h."title", g."name", s."coins",
      'homework',h.id,g.id,e.id,NULL::int
    FROM "HomeworkSubmission" s JOIN "Enrollment" e ON e."id" = s."enrollmentId"
      JOIN "Homework" h ON h."id" = s."homeworkId" JOIN "Group" g ON g."id" = s."groupId"
    WHERE s."status" = 'ACCEPTED' AND s."coins" > 0 AND s."reviewedAt" IS NOT NULL ${scope(Prisma.sql`e."studentId"`)}
    UNION ALL
    SELECT d."studentId", 'daily:' || d."date" || ':' || slot, d."date", 'Kunlik mashq #' || (slot + 1), NULL, ${dailyRules.taskCoin}::int,
      'daily',d.date,NULL,NULL,slot
    FROM "DailyPracticeDay" d CROSS JOIN LATERAL unnest(d."completed") AS slot WHERE true ${scope(Prisma.sql`d."studentId"`)}
    UNION ALL
    SELECT d."studentId", 'all:' || d."date", d."date", 'Uchta kunlik mashq bonusi', NULL, ${dailyRules.allBonus}::int,
      'daily',d.date,NULL,NULL,NULL::int
    FROM "DailyPracticeDay" d WHERE cardinality(d."completed") = ${dailyRules.taskCount} ${scope(Prisma.sql`d."studentId"`)}
    UNION ALL
    SELECT d."studentId", 'streak:' || d."date", d."date", 'Ketma-ket kunlar bonusi', NULL, d."streakBonus",
      'streak',d.date,NULL,NULL,NULL::int
    FROM "DailyPracticeDay" d WHERE d."streakBonus" > 0 ${scope(Prisma.sql`d."studentId"`)}
  `;
}

function walletEntries(studentId: string) {
  return Prisma.sql`
    SELECT id,date,reason,"group",amount,source,"sourceId","groupId","enrollmentId",slot,'earned' AS kind
      FROM (${coinEarnings(studentId)}) earned
    UNION ALL
    SELECT 'purchase:' || id,
      ${rewardDay(Prisma.sql`"purchasedAt"`)}, 'Xarid: ' || "productName", NULL, -amount,
      'purchase',id,NULL,NULL,NULL::int,'purchase'
    FROM "CoinPurchase" WHERE "studentId" = ${studentId}
    UNION ALL
    SELECT 'refund:' || id,
      ${rewardDay(Prisma.sql`"cancelledAt"`)}, 'Qaytarildi: ' || "productName", NULL, amount,
      'refund',id,NULL,NULL,NULL::int,'refund'
    FROM "CoinPurchase" WHERE "studentId" = ${studentId} AND "cancelledAt" IS NOT NULL
  `;
}

export async function walletTotals(db: Prisma.TransactionClient, studentId: string) {
  const [result] = await db.$queryRaw<{ balance: bigint; earned: bigint; spent: bigint }[]>`
    SELECT coalesce(sum(amount), 0) AS balance,
      coalesce(sum(amount) FILTER (WHERE kind = 'earned'), 0) AS earned,
      -coalesce(sum(amount) FILTER (WHERE kind <> 'earned'), 0) AS spent
    FROM (${walletEntries(studentId)}) entries
  `;
  return { balance: Number(result.balance), earned: Number(result.earned), spent: Number(result.spent) };
}

export function getCoinHistory(studentId: string, start: string, end: string) {
  return getPrisma().$queryRaw<RewardEntry[]>`
    SELECT id,date,reason,"group",amount,source,"sourceId","groupId","enrollmentId",slot FROM (${walletEntries(studentId)}) entries
    WHERE date >= ${start} AND date < ${end} ORDER BY date DESC, id ASC
  `;
}

export function xpEntries(date:string,studentId?:string) {
  const scope=(column:Prisma.Sql)=>studentId?Prisma.sql`AND ${column}=${studentId}`:Prisma.empty;
  return Prisma.sql`
    SELECT e."studentId",'attendance:'||a.id AS id,a.date,'Darsda qatnashdi' AS reason,g.name AS "group",
      ${xpRules.attendance}::int AS amount,'attendance' AS source,a.id AS "sourceId",g.id AS "groupId",
      e.id AS "enrollmentId",NULL::int AS slot,NULL::text AS badge
    FROM "Attendance" a JOIN "Enrollment" e ON e.id=a."enrollmentId" JOIN "Group" g ON g.id=e."groupId"
    WHERE a.date<=${date} AND a.status IN ('PRESENT','LATE') ${scope(Prisma.sql`e."studentId"`)}
    UNION ALL
    SELECT e."studentId",'lesson:'||l.id||':'||e.id,${rewardDay(Prisma.sql`p."completedAt"`)},
      'Dars yakunlandi: '||l.title,g.name,${xpRules.lesson}::int,'lesson',l.id,g.id,e.id,NULL::int,NULL::text
    FROM "StudentLessonProgress" p JOIN "Enrollment" e ON e.id=p."enrollmentId"
    JOIN "Lesson" l ON l.id=p."lessonId" JOIN "Group" g ON g.id=e."groupId"
    WHERE p."completedAt" IS NOT NULL ${scope(Prisma.sql`e."studentId"`)}
    UNION ALL
    SELECT e."studentId",'homework:'||h.id||':'||e.id,${rewardDay(Prisma.sql`coalesce(s."reviewedAt",s."submittedAt")`)},
      'Topshiriq qabul qilindi: '||h.title,g.name,${xpRules.homework}::int,'homework',h.id,g.id,e.id,NULL::int,
      CASE WHEN h.kind='HOMEWORK' THEN 'homework' WHEN h.kind='TEST' AND s.grade>=60 THEN 'exams' END
    FROM "HomeworkSubmission" s JOIN "Enrollment" e ON e.id=s."enrollmentId"
    JOIN "Homework" h ON h.id=s."homeworkId" JOIN "Group" g ON g.id=s."groupId"
    WHERE s.status='ACCEPTED' ${scope(Prisma.sql`e."studentId"`)}
    UNION ALL
    SELECT d."studentId",'daily:'||d.date||':'||slot,d.date,'Kunlik mashq #'||(slot+1),NULL,${xpRules.practice}::int,
      'daily',d.date,NULL,NULL,slot,NULL::text
    FROM "DailyPracticeDay" d CROSS JOIN LATERAL unnest(d.completed) AS slot
    WHERE d.date<=${date} ${scope(Prisma.sql`d."studentId"`)}
    UNION ALL
    SELECT p."studentId",'battle:'||p.id,${rewardDay(Prisma.sql`coalesce(r."finishedAt",p."joinedAt")`)},
      'Battle: '||r.category,NULL,p.xp,'battle',r.id,NULL,NULL,NULL::int,NULL::text
    FROM "BattlePlayer" p JOIN "BattleRoom" r ON r.id=p."roomId"
    WHERE r.status='FINISHED' AND p."studentId" IS NOT NULL AND p.xp<>0 ${scope(Prisma.sql`p."studentId"`)}
    UNION ALL
    SELECT a."studentId",'algo:'||a."problemId",${rewardDay(Prisma.sql`a."solvedAt"`)},'Algo masalasi: '||a."problemId",NULL,
      a.xp,'algo',a."problemId",NULL,NULL,NULL::int,NULL::text
    FROM "AlgoSolve" a WHERE a.xp<>0 ${scope(Prisma.sql`a."studentId"`)}
  `;
}
export function getXpHistory(studentId:string,start:string,end:string){
  return getPrisma().$queryRaw<RewardEntry[]>`
    SELECT id,date,reason,"group",amount,source,"sourceId","groupId","enrollmentId",slot
    FROM (${xpEntries(today(),studentId)}) xp
    WHERE date>=${start} AND date<${end} ORDER BY date DESC,id ASC
  `;
}

export async function getGamificationOverview(studentId: string) {
  const date = today();
  const yesterday = shiftDay(date, -1);
  return getPrisma().$transaction(async db => {
    const wallet = await walletTotals(db, studentId);
    const [earned]=await db.$queryRaw<{
      xp:number;lessons:number;homework:number;attendance:number;battle:number;algo:number;tasks:number;exams:number;
    }[]>`
      SELECT coalesce(sum(amount),0)::int AS xp,
        count(*) FILTER(WHERE source='lesson')::int AS lessons,count(*) FILTER(WHERE source='homework')::int AS homework,
        count(*) FILTER(WHERE source='attendance')::int AS attendance,
        coalesce(sum(amount) FILTER(WHERE source='battle'),0)::int AS battle,coalesce(sum(amount) FILTER(WHERE source='algo'),0)::int AS algo,
        count(*) FILTER(WHERE badge='homework')::int AS tasks,count(*) FILTER(WHERE badge='exams')::int AS exams
      FROM (${xpEntries(date,studentId)}) entries
    `;
    const days = await db.dailyPracticeDay.findMany({ where: { studentId, date: { lte: date } },
      select: { date: true, completed: true, streak: true, streakBonus: true } });
    const student = await db.student.findUniqueOrThrow({
      where: { id: studentId }, select: { avatarProduct: { select: { tone: true } } },
    });
    const daily = days.find(day => day.date === date);
    const practice = days.reduce((sum, day) => sum + day.completed.length, 0);
    const streak = daily?.streak || days.find(day => day.date === yesterday)?.streak || 0;
    const longest = days.reduce((max, day) => Math.max(max, day.streak), 0);
    const perfect = days.filter(day => day.completed.length === dailyRules.taskCount).length;
    const bestDay = days.reduce((max, day) => Math.max(max, day.completed.length), 0);
    const {xp,lessons,homework,attendance}=earned;
    const level = 1 + Math.floor(xp / xpRules.levelStep);
    return {
      wallet, xp, battleXp:earned.battle, algoXp:earned.algo, level, remainingXp: level * xpRules.levelStep - xp, levelXp: xp % xpRules.levelStep,
      lessons, homework, attendance, practice, longest, perfect, bestDay, streak,
      daily: { date, completed: daily?.completed ?? [], streakBonus: daily?.streakBonus ?? 0,
        questions: dailyQuestions(date), resetsAt: Date.parse(`${shiftDay(date, 1)}T00:00:00+05:00`) },
      avatarTone: student.avatarProduct?.tone,
      achievements:{attendance,homework:earned.tasks,exams:earned.exams,coins:wallet.earned,xp,streak:longest},
    };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function answerDailyPractice(studentId: string, date: string, slot: number, answer: number) {
  if (date !== today()) throw new MutationError('Kunlik mashqlar yangilandi. Sahifani yangilang.', 409);
  return getPrisma().$transaction(async db => {
    const earned = await awardDailySlot(db, studentId, date, slot, () => correctDailyAnswer(date, slot, answer));
    return { earned, message: earned ? `To‘g‘ri javob! +${earned} Coin.` : 'Bu mashq allaqachon bajarilgan.' };
  });
}

export async function awardDailySlot(db: Prisma.TransactionClient, studentId: string, date: string, slot: number, valid: () => boolean) {
  await lockWallet(db, studentId);
  const key = { studentId, date };
  const existing = await db.dailyPracticeDay.findUnique({ where: { studentId_date: key } });
  if (existing?.completed.includes(slot)) return 0;
  if (!valid()) throw new MutationError('Javob xato. Yana urinib ko‘ring.');
  const completed = [...(existing?.completed ?? []), slot].sort((a, b) => a - b);
  const all = completed.length === dailyRules.taskCount;
  const yesterday = all ? await db.dailyPracticeDay.findUnique({
    where: { studentId_date: { studentId, date: shiftDay(date, -1) } }, select: { streak: true },
  }) : null;
  let previous=yesterday?.streak??0;
  if(all&&!previous){
    const last=await db.dailyPracticeDay.findUnique({
      where:{studentId_date:{studentId,date:shiftDay(date,-2)}},select:{streak:true},
    });
    if(last?.streak){
      const shield=await db.coinPurchase.findFirst({where:{studentId,category:'STREAK',status:'FULFILLED',consumedAt:null,
        purchasedAt:{lt:new Date(date+'T00:00:00+05:00')}},orderBy:{purchasedAt:'asc'},select:{id:true}});
      if(shield){
        await db.coinPurchase.update({where:{id:shield.id},data:{consumedAt:new Date()}});
        previous=last.streak;
      }
    }
  }
  const streak = all ? previous + 1 : 0;
  const streakBonus = streak > 0 && streak % dailyRules.streakEvery === 0 ? dailyRules.streakBonus : 0;
  const state = { completed, streak, streakBonus };
  await db.dailyPracticeDay.upsert({ where: { studentId_date: key }, create: { ...key, ...state }, update: state });
  return dailyRules.taskCoin + (all ? dailyRules.allBonus : 0) + streakBonus;
}

