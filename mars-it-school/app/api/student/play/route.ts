import { z } from 'zod';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';
import { playGames } from '@/lib/play-catalog';
import { mutatePlay, playSnapshot } from '@/lib/play';

const id = z.string().min(1).max(80);
const game = z.enum(playGames);
const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), game: game.exclude(['quiz']), mode: z.enum(['bot','online']).optional() }).strict(),
  z.object({ action: z.literal('join'), game: z.enum(['chess','checkers']), code: z.string().regex(/^[A-F0-9]{8}$/) }).strict(),
  z.object({ action: z.literal('resume'), id }).strict(),
  z.object({ action: z.literal('flip'), id, index: z.number().int().min(0).max(15) }).strict(),
  z.object({ action: z.literal('puzzle'), id, index: z.number().int().min(-1).max(80), value:z.number().int().min(0).max(9).optional() }).strict(),
  z.object({ action: z.literal('board'), id, from: z.number().int().min(0).max(63), to: z.number().int().min(0).max(63), promotion:z.enum(['Q','R','B','N']).optional() }).strict(),
]);

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId) return new Response(null, { status: 403 });
  const query = new URL(request.url).searchParams;
  const parsed = game.safeParse(query.get('game') ?? 'memory');
  if (!parsed.success) return new Response(null, { status: 400 });
  return Response.json(await playSnapshot(user.studentId, parsed.data, query.get('id') ?? undefined), { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request)) return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'O‘yin amali yaroqsiz.' }, { status: 400 });
  try {
    const value = await mutatePlay(user.studentId, parsed.data);
    return Response.json('blocked' in value ? { error: 'Dars boshlandi. O‘yin saqlandi.' } : value, { status: 'blocked' in value ? 409 : 200 });
  } catch (error) {
    if (!(error instanceof MutationError)) throw error;
    return Response.json({ error: error.message }, { status: error.status });
  }
}
