import { z } from 'zod';
import { actOnBattle, battleLobby } from '@/lib/battle';
import { battleCategories, battleDifficulties, battleSizes, battleTiming } from '@/lib/battle-rules';
import { MutationError } from '@/lib/mutations';
import { getSessionUser, sameOrigin } from '@/lib/session';

const id = z.string().min(1).max(100);
const settings = { category: z.enum(battleCategories), difficulty: z.enum(battleDifficulties) };
const body = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['search', 'bot']), ...settings }).strict(),
  z.object({ action: z.literal('create'), capacity: z.literal(battleSizes), ...settings }).strict(),
  z.object({ action: z.literal('join'), code: z.string().trim().toUpperCase().regex(/^[A-F0-9]{10}$/) }).strict(),
  z.object({ action: z.literal('answer'), roomId: id, round: z.number().int().min(0).max(battleTiming.rounds - 1),
    choice: z.number().int().min(0).max(3) }).strict(),
  z.object({ action: z.literal('invite'), roomId: id, targetId: id }).strict(),
  z.object({ action: z.literal('react'), roomId: id, reaction: z.enum(['rocket', 'spark', 'clap', 'gg']) }).strict(),
  z.object({ action: z.enum(['leave', 'dismiss']), roomId: id }).strict(),
]);

export async function GET() {
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId) return new Response(null, { status: 403 });
  return Response.json(await battleLobby(user.studentId), { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request)) return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Musobaqa ma’lumotlari yaroqsiz.' }, { status: 400 });
  try {
    return Response.json(await actOnBattle(user.studentId, parsed.data));
  } catch (error) {
    if (!(error instanceof MutationError)) throw error;
    return Response.json({ error: error.message }, { status: error.status });
  }
}
