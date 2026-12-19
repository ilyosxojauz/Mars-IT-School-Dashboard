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

type CoinEntry = { id: string; date: string; reason: string; group: string | null; amount: number };

export function coinEarnings(studentId?: string) {
  const scope = (column: Prisma.Sql) => studentId ? Prisma.sql`AND ${column} = ${studentId}` : Prisma.empty;
  return Prisma.sql`
    SELECT e."studentId", 'lesson:' || c."enrollmentId" || ':' || c."date" AS id, c."date" AS date,
      'Ustoz bergan Coin' AS reason, g."name" AS "group", c."amount" AS amount
    FROM "LessonCoin" c JOIN "Enrollment" e ON e."id" = c."enrollmentId"
      JOIN "Group" g ON g."id" = e."groupId"
    WHERE c."amount" > 0 ${scope(Prisma.sql`e."studentId"`)}
    UNION ALL
    SELECT e."studentId", 'homework:' || s."homeworkId" || ':' || s."enrollmentId",
      ((s."reviewedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')::date::text,
      'Topshiriq: ' || h."title", g."name", s."coins"
    FROM "HomeworkSubmission" s JOIN "Enrollment" e ON e."id" = s."enrollmentId"
      JOIN "Homework" h ON h."id" = s."homeworkId" JOIN "Group" g ON g."id" = s."groupId"
    WHERE s."status" = 'ACCEPTED' AND s."coins" > 0 AND s."reviewedAt" IS NOT NULL ${scope(Prisma.sql`e."studentId"`)}
    UNION ALL
    SELECT d."studentId", 'daily:' || d."date" || ':' || slot, d."date", 'Kunlik mashq #' || (slot + 1), NULL, ${dailyRules.taskCoin}::int
    FROM "DailyPracticeDay" d CROSS JOIN LATERAL unnest(d."completed") AS slot WHERE true ${scope(Prisma.sql`d."studentId"`)}
    UNION ALL
    SELECT d."studentId", 'all:' || d."date", d."date", 'Uchta kunlik mashq bonusi', NULL, ${dailyRules.allBonus}::int
    FROM "DailyPracticeDay" d WHERE cardinality(d."completed") = ${dailyRules.taskCount} ${scope(Prisma.sql`d."studentId"`)}
    UNION ALL
    SELECT d."studentId", 'streak:' || d."date", d."date", 'Ketma-ket kunlar bonusi', NULL, d."streakBonus"
    FROM "DailyPracticeDay" d WHERE d."streakBonus" > 0 ${scope(Prisma.sql`d."studentId"`)}
  `;
}

function walletEntries(studentId: string) {
  return Prisma.sql`
    SELECT id,date,reason,"group",amount,'earned' AS kind FROM (${coinEarnings(studentId)}) earned
    UNION ALL
    SELECT 'purchase:' || id,
      (("purchasedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')::date::text,
      'Xarid: ' || "productName", NULL, -amount, 'purchase'
    FROM "CoinPurchase" WHERE "studentId" = ${studentId}
    UNION ALL
    SELECT 'refund:' || id,
      (("cancelledAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')::date::text,
      'Qaytarildi: ' || "productName", NULL, amount, 'refund'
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
  return getPrisma().$queryRaw<CoinEntry[]>`
    SELECT id, date, reason, "group", amount FROM (${walletEntries(studentId)}) entries
    WHERE date >= ${start} AND date < ${end} ORDER BY date DESC, id ASC
  `;
}

export async function getGamificationOverview(studentId: string) {
  const date = today();
  const yesterday = shiftDay(date, -1);
  const enrollment = { studentId };
  return getPrisma().$transaction(async db => {
    const wallet = await walletTotals(db, studentId);
    const lessons = await db.studentLessonProgress.count({ where: { enrollment, completedAt: { not: null } } });
    const homework = await db.homeworkSubmission.count({ where: { enrollment, status: 'ACCEPTED' } });
    const attendance = await db.attendance.count({ where: { enrollment, date: { lte: date }, status: { in: ['PRESENT', 'LATE'] } } });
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
    const battle = await db.battlePlayer.aggregate({ where: { studentId, room: { status: 'FINISHED' } }, _sum: { xp: true } });
    const battleXp = battle._sum.xp ?? 0;
    const algo = await db.algoSolve.aggregate({ where: { studentId }, _sum: { xp:true } });
    const algoXp = algo._sum.xp ?? 0;
    const xp = lessons * xpRules.lesson + homework * xpRules.homework + attendance * xpRules.attendance + practice * xpRules.practice + battleXp + algoXp;
    const level = 1 + Math.floor(xp / xpRules.levelStep);
    return {
      wallet, xp, battleXp, algoXp, level, remainingXp: level * xpRules.levelStep - xp, levelXp: xp % xpRules.levelStep,
      lessons, homework, attendance, practice, longest, perfect, bestDay, streak,
      daily: { date, completed: daily?.completed ?? [], streakBonus: daily?.streakBonus ?? 0,
        questions: dailyQuestions(date), resetsAt: Date.parse(`${shiftDay(date, 1)}T00:00:00+05:00`) },
      avatarTone: student.avatarProduct?.tone,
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

