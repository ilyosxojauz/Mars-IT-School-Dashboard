import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';
import { homeworkCommentLimit, homeworkFileLimit } from './homework-shared.ts';
import { lockWallet } from './gamification.ts';

const id = z.string().min(1).max(160);
export const homeworkUrl = z.url({ protocol: /^https?$/i }).max(2000);
const submissionInput = z.object({
  homeworkId: id, content: z.string().trim().max(homeworkCommentLimit).default(''),
  url: homeworkUrl.optional(),
});

export const homeworkReview = z.object({
  action: z.literal('review'), groupId: id, enrollmentId: id, homeworkId: id,
  attemptNumber: z.number().int().min(1).default(1),
  decision: z.enum(['ACCEPTED', 'RETURNED']).default('ACCEPTED'),
  grade: z.number().int().min(0).max(100),
  feedback: z.string().trim().max(4000),
  coins: z.number().int().min(0).max(10000),
});

export async function reviewHomework(db: Prisma.TransactionClient, input: z.infer<typeof homeworkReview>) {
  const enrollment = await db.enrollment.findUnique({
    where: { id: input.enrollmentId, groupId: input.groupId }, select: { studentId: true },
  });
  if (!enrollment) throw new MutationError('Yuborilgan ish topilmadi.', 404);
  await lockWallet(db, enrollment.studentId);
  const [submission] = await db.$queryRaw<{
    attemptNumber: number; maxCoins: number; status: string; grade: number | null; feedback: string; coins: number;
  }[]>`
    SELECT s."attemptNumber", h."maxCoins", s."status", s."grade", s."feedback", s."coins"
    FROM "HomeworkSubmission" s
    JOIN "Homework" h ON h."id" = s."homeworkId" AND h."groupId" = s."groupId"
    WHERE s."homeworkId" = ${input.homeworkId} AND s."enrollmentId" = ${input.enrollmentId} AND s."groupId" = ${input.groupId}
    FOR UPDATE OF s
  `;
  if (!submission) throw new MutationError('Yuborilgan ish topilmadi.', 404);
  if (submission.attemptNumber !== input.attemptNumber) {
    throw new MutationError('Yangi urinish yuborilgan. Sahifani yangilang.', 409);
  }
  if (input.decision === 'RETURNED' && !input.feedback) throw new MutationError('Qaytarish sababini yozing.');
  if (input.decision === 'ACCEPTED' && input.coins > submission.maxCoins) {
    throw new MutationError(`Bu topshiriq uchun maksimal Coin ${submission.maxCoins}.`);
  }
  const key = { homeworkId: input.homeworkId, enrollmentId: input.enrollmentId };
  const result = {
    grade: input.grade, feedback: input.feedback, status: input.decision,
    coins: input.decision === 'ACCEPTED' ? input.coins : 0, reviewedAt: new Date(),
  };
  if (submission.status === result.status && submission.grade === result.grade
    && submission.feedback === result.feedback && submission.coins === result.coins) return;
  await db.homeworkAttempt.update({ where: { homeworkId_enrollmentId_number: { ...key, number: input.attemptNumber } }, data: result });
  await db.homeworkSubmission.update({ where: { homeworkId_enrollmentId: key }, data: result });
}

async function lockEligibleHomework(db: Prisma.TransactionClient, studentId: string, homeworkId: string, date: string) {
  const [record] = await db.$queryRaw<{ id: string; groupId: string; dueDate: string | null; checklist: string[] }[]>`
    SELECT e."id", e."groupId", h."dueDate", h."checklist"
    FROM "Enrollment" e JOIN "Homework" h ON h."groupId" = e."groupId"
    WHERE h."id" = ${homeworkId} AND e."studentId" = ${studentId} AND e."joinedAt" <= ${date}
      AND (e."leftAt" IS NULL OR e."leftAt" >= ${date})
      AND (h."lessonId" IS NULL OR EXISTS (
        SELECT 1 FROM "Lesson" l WHERE l."id" = h."lessonId" AND l."groupId" = e."groupId"
          AND l."date" BETWEEN e."joinedAt" AND ${date} FOR SHARE OF l
      ))
    FOR NO KEY UPDATE OF e FOR SHARE OF h
  `;
  if (!record) throw new MutationError('Topshiriq topilmadi yoki hali ochilmagan.', 404);
  return record;
}

export async function submitHomework(studentId: string, input: unknown, file?: { name: string; data: Uint8Array<ArrayBuffer> }) {
  const parsed = submissionInput.safeParse(input);
  if (!parsed.success) throw new MutationError('Havola va 256 belgigacha izohni tekshiring.');
  if (file && (file.data.byteLength === 0 || file.data.byteLength > homeworkFileLimit)) {
    throw new MutationError('Fayl hajmi 1 baytdan 40 MB gacha bo‘lishi kerak.', 413);
  }
  const { homeworkId, content, url } = parsed.data;
  if (!file && !url) throw new MutationError('Fayl yoki loyiha havolasini kiriting.');
  const date = today();
  await getPrisma().$transaction(async db => {
    const record = await lockEligibleHomework(db, studentId, homeworkId, date);
    const [previous] = await db.$queryRaw<{ status: 'PENDING' | 'ACCEPTED' | 'RETURNED'; attemptNumber: number }[]>`
      SELECT "status", "attemptNumber" FROM "HomeworkSubmission"
      WHERE "homeworkId" = ${homeworkId} AND "enrollmentId" = ${record.id} FOR UPDATE
    `;
    if (previous && previous.status !== 'RETURNED') {
      throw new MutationError(previous.status === 'ACCEPTED' ? 'Qabul qilingan ishni qayta yuborib bo‘lmaydi.' : 'Ish hozir ustoz tekshiruvida.', 409);
    }
    if (!previous && record.dueDate && record.dueDate < date) throw new MutationError('Topshirish muddati o‘tgan.', 409);
    const key = { homeworkId, enrollmentId: record.id };
    const attemptNumber = (previous?.attemptNumber ?? 0) + 1;
    const submittedAt = new Date();
    const snapshot = { content, url: url ?? null, submittedAt };
    const projection = { ...snapshot, attemptNumber, status: 'PENDING' as const, grade: null, feedback: '', coins: 0, reviewedAt: null };
    if (previous) await db.homeworkSubmission.update({ where: { homeworkId_enrollmentId: key }, data: projection });
    else await db.homeworkSubmission.create({ data: { ...key, ...projection, groupId: record.groupId } });
    await db.homeworkAttempt.create({ data: {
      ...key, ...snapshot, number: attemptNumber,
      file: file ? { create: {
        name: (file.name.replace(/[\u0000-\u001f\u007f/\\]/g, '_').trim() || 'topshiriq').slice(0, 180),
        size: file.data.byteLength, data: file.data,
      } } : undefined,
    } });
  }, { timeout: 30_000 });
}

export async function saveHomeworkChecklist(studentId: string, homeworkId: string, checked: number[]) {
  await getPrisma().$transaction(async db => {
    const record = await lockEligibleHomework(db, studentId, homeworkId, today());
    if (checked.some(index => index < 0 || index >= record.checklist.length)) throw new MutationError('Checklist bandi topilmadi.');
    const key = { homeworkId, enrollmentId: record.id };
    const items = [...new Set(checked)].sort((a, b) => a - b);
    await db.homeworkChecklist.upsert({
      where: { homeworkId_enrollmentId: key }, create: { ...key, groupId: record.groupId, checked: items },
      update: { checked: items },
    });
  });
}
