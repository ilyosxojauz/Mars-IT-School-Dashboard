import { z } from 'zod';
import { answerDailyPractice } from '@/lib/gamification';
import { buyShopItem, equipShopItem } from '@/lib/shop';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('practice'), date: z.iso.date(), slot: z.number().int().min(0).max(2), answer: z.number().int().min(0).max(2) }).strict(),
  z.object({ action: z.enum(['purchase', 'equip']), productId: z.string().min(1).max(80) }).strict(),
]);

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request)) return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  const result = input.safeParse(await request.json().catch(() => null));
  if (!result.success) return Response.json({ error: 'So‘rov ma’lumotlarini tekshiring.' }, { status: 400 });
  const { data } = result;
  try {
    const response = data.action === 'practice'
      ? await answerDailyPractice(user.studentId, data.date, data.slot, data.answer)
      : data.action === 'purchase' ? await buyShopItem(user.studentId,{productId:data.productId},true)
        : await equipShopItem(user.studentId,data.productId);
    return Response.json(response);
  } catch (error) {
    if (!(error instanceof MutationError)) throw error;
    return Response.json({ error: error.message }, { status: error.status });
  }
}
