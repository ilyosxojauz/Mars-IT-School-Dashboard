import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import { today } from '@/lib/entities';
import { saveHomeworkChecklist, submitHomework } from '@/lib/homework';
import { homeworkFileLimit } from '@/lib/homework-shared';
import { MutationError } from '@/lib/mutations';
import { getSessionUser, sameOrigin } from '@/lib/session';

const id = z.string().min(1).max(160);
const inputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('homework'), homeworkId: id, content: z.string(), url: z.string().optional() }),
  z.object({ action: z.literal('checklist'), homeworkId: id, checked: z.array(z.number().int().min(0)).max(20) }),
  z.object({ action: z.literal('complete'), lessonId: id }),
  z.object({ action: z.literal('rating'), lessonId: id, rating: z.number().int().min(1).max(5) }),
]);

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request)) {
    return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  }
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Kiritilgan ma’lumotlarni tekshiring.' }, { status: 400 });
  const { data } = parsed;
  const studentId = user.studentId;
  if (data.action === 'homework' || data.action === 'checklist') {
    try {
      if (data.action === 'checklist') {
        await saveHomeworkChecklist(studentId, data.homeworkId, data.checked);
        return Response.json({ message: 'Checklist saqlandi.' });
      }
      await submitHomework(studentId, data);
      return Response.json({ message: 'Javobingiz yuborildi.' });
    } catch (error) {
      if (!(error instanceof MutationError)) throw error;
      return Response.json({ error: error.message }, { status: error.status });
    }
  }

  const date = today();
  const complete = data.action === 'complete';
  const rating = data.action === 'rating' ? data.rating : null;
  const saved = await getPrisma().$transaction(async db => {
    const [item] = await db.$queryRaw<{ enrollmentId: string; groupId: string }[]>`
      SELECT e."id" AS "enrollmentId", e."groupId"
      FROM "Enrollment" e JOIN "Lesson" l ON l."groupId" = e."groupId"
      WHERE l."id" = ${data.lessonId} AND e."studentId" = ${studentId}
        AND l."date" BETWEEN e."joinedAt" AND ${date}
        AND (e."leftAt" IS NULL OR e."leftAt" >= ${date})
        AND (NOT ${complete} OR btrim(l."notes") <> '')
      FOR SHARE OF e, l
    `;
    if (!item) return false;
    await db.$executeRaw`
      INSERT INTO "StudentLessonProgress" ("lessonId", "enrollmentId", "groupId", "completedAt", "rating")
      VALUES (${data.lessonId}, ${item.enrollmentId}, ${item.groupId},
        CASE WHEN ${complete} THEN CURRENT_TIMESTAMP ELSE NULL END, ${rating})
      ON CONFLICT ("lessonId", "enrollmentId") DO UPDATE SET
        "completedAt" = COALESCE("StudentLessonProgress"."completedAt", EXCLUDED."completedAt"),
        "rating" = COALESCE(EXCLUDED."rating", "StudentLessonProgress"."rating")
    `;
    return true;
  });
  if (!saved) return Response.json({ error: 'Dars hozircha ochilmagan.' }, { status: 404 });
  return Response.json({ message: complete ? 'Dars bajarildi deb belgilandi.' : 'Bahoyingiz saqlandi.' });
}

const uploadFields = z.object({
  homeworkId: id, fileName: z.string().min(1).max(255), content: z.string().optional(), url: z.string().optional(),
});

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request, 'application/octet-stream')) {
    return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  }
  let metadata: unknown;
  try { metadata = JSON.parse(Buffer.from(request.headers.get('x-homework-upload') ?? '', 'base64').toString('utf8')); }
  catch { return Response.json({ error: 'Fayl ma’lumotlari yaroqsiz.' }, { status: 400 }); }
  const parsed = uploadFields.safeParse(metadata);
  if (!parsed.success || !request.body) return Response.json({ error: 'Fayl ma’lumotlari yaroqsiz.' }, { status: 400 });
  const tooLarge = () => Response.json({ error: 'Fayl hajmi 40 MB dan oshmasligi kerak.' }, { status: 413 });
  if (Number(request.headers.get('content-length')) > homeworkFileLimit) return tooLarge();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > homeworkFileLimit) {
        void reader.cancel().catch(() => undefined);
        return tooLarge();
      }
      chunks.push(value);
    }
  } catch {
    return Response.json({ error: 'Fayl to‘liq yuklanmadi.' }, { status: 400 });
  } finally {
    reader.releaseLock();
  }
  try {
    await submitHomework(user.studentId, parsed.data, { name: parsed.data.fileName, data: Buffer.concat(chunks, size) });
    return Response.json({ message: 'Javobingiz yuborildi.' });
  } catch (error) {
    if (!(error instanceof MutationError)) throw error;
    return Response.json({ error: error.message }, { status: error.status });
  }
}
