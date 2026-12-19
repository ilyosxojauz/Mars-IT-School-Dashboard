import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { readAvatar } from './student-avatar.ts';

export function studentGroups(studentId: string) {
  const date = today();
  return getPrisma().enrollment.findMany({
    where: { studentId, joinedAt: { lte: date } },
    orderBy: [{ leftAt: 'desc' }, { joinedAt: 'desc' }, { id: 'asc' }],
    select: { id: true, groupId: true, leftAt: true,
      group: { select: { name: true, course: { select: { name: true } } } },
    },
  });
}

export async function groupRankings(groupIds: string[]) {
  if (!groupIds.length) return [];
  const date = today();
  const rows = await getPrisma().$queryRaw<{
    groupId: string; id: string; firstName: string; lastName: string; coins: bigint;
    position: bigint; configuration: unknown; tone: string | null;
  }[]>`
    WITH roster AS (
      SELECT id, "groupId", "studentId" FROM "Enrollment"
      WHERE "groupId" IN (${Prisma.join(groupIds)}) AND "joinedAt" <= ${date}
        AND ("leftAt" IS NULL OR "leftAt" >= ${date})
    ), earned AS (
      SELECT r."groupId", r."studentId", sum(rewards.amount) AS coins
      FROM roster r JOIN LATERAL (
        SELECT amount FROM "LessonCoin" WHERE "enrollmentId" = r.id
        UNION ALL
        SELECT coins FROM "HomeworkSubmission" WHERE "enrollmentId" = r.id AND status = 'ACCEPTED'
      ) rewards ON true
      GROUP BY r."groupId", r."studentId" HAVING sum(rewards.amount) > 0
    )
    SELECT e."groupId", s.id, s."firstName", s."lastName", e.coins, p.avatar AS configuration, rp.tone,
      rank() OVER (PARTITION BY e."groupId" ORDER BY e.coins DESC) AS position
    FROM earned e JOIN "Student" s ON s.id = e."studentId"
      LEFT JOIN "StudentProfile" p ON p."studentId" = s.id
      LEFT JOIN "RewardProduct" rp ON rp.id = s."avatarProductId"
    ORDER BY e."groupId", position, s."lastName", s."firstName", s.id
  `;
  return rows.map(({ configuration, tone, ...row }) => ({
    ...row, coins: Number(row.coins), position: Number(row.position), avatar: readAvatar(configuration, tone ?? undefined),
  }));
}

export function profileActivity(studentId: string) {
  const date = today();
  return getPrisma().$queryRaw<{ id: string; kind: string; date: string; title: string; detail: string | null }[]>`
    SELECT id, kind, date, title, detail FROM (
      SELECT 'attendance:' || a.id AS id, 'attendance' AS kind, a.date, 'Davomat belgilandi' AS title,
        g.name || ' · ' || CASE a.status WHEN 'PRESENT' THEN 'Bor' WHEN 'LATE' THEN 'Kechikkan' ELSE 'Yo‘q' END AS detail
      FROM "Attendance" a JOIN "Enrollment" e ON e.id = a."enrollmentId" JOIN "Group" g ON g.id = e."groupId"
      WHERE e."studentId" = ${studentId} AND a.status IN ('PRESENT', 'LATE', 'ABSENT') AND a.date <= ${date}
      UNION ALL
      SELECT 'lesson:' || p."lessonId" || ':' || p."enrollmentId", 'lesson',
        ((p."completedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')::date::text, 'Dars yakunlandi', l.title
      FROM "StudentLessonProgress" p JOIN "Enrollment" e ON e.id = p."enrollmentId" JOIN "Lesson" l ON l.id = p."lessonId"
      WHERE e."studentId" = ${studentId} AND p."completedAt" IS NOT NULL
      UNION ALL
      SELECT 'homework:' || a.id, 'homework',
        ((a."reviewedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent')::date::text, 'Topshiriq qabul qilindi', h.title
      FROM "HomeworkAttempt" a JOIN "Enrollment" e ON e.id = a."enrollmentId" JOIN "Homework" h ON h.id = a."homeworkId"
      WHERE e."studentId" = ${studentId} AND a.status = 'ACCEPTED' AND a."reviewedAt" IS NOT NULL
      UNION ALL
      SELECT 'practice:' || d.date, 'practice', d.date, 'Kunlik mashqlar', cardinality(d.completed) || ' ta to‘g‘ri javob'
      FROM "DailyPracticeDay" d WHERE d."studentId" = ${studentId} AND cardinality(d.completed) > 0 AND d.date <= ${date}
    ) activity ORDER BY date DESC, id ASC LIMIT 12
  `;
}
