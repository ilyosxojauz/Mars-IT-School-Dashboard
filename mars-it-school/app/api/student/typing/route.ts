import { z } from 'zod';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';
import { finishTypingRun, startTypingRun, typingOverview } from '@/lib/typing-arena';
import { codeLanguages, difficulties, durations, erase, languages, modes } from '@/lib/typing-rules';

const config = z.object({
  mode: z.enum(modes), language: z.enum(languages), difficulty: z.enum(difficulties),
  duration: z.literal(durations), code: z.enum(codeLanguages),
  stage: z.number().int().min(1).max(8), drill: z.number().int().min(1).max(4),
}).strict();
const key = z.string().refine(value => value === erase || (value.length === 1 && (value >= ' ' || value === '\n')));
const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), config }).strict(),
  z.object({ action: z.literal('overview'), config }).strict(),
  z.object({
    action: z.literal('finish'), id: z.string().max(80), events: z.array(z.tuple([z.number().int().min(0).max(120_000), key])).max(4_000),
  }).strict(),
]);

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request)) return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'O‘yin ma’lumotlari yaroqsiz.' }, { status: 400 });
  const { data } = parsed;
  try {
    if (data.action === 'start') return Response.json(await startTypingRun(user.studentId, data.config));
    if (data.action === 'overview') return Response.json(await typingOverview(user.studentId, data.config));
    return Response.json(await finishTypingRun(user.studentId, data.id, data.events));
  } catch (error) {
    if (!(error instanceof MutationError)) throw error;
    return Response.json({ error: error.message }, { status: error.status });
  }
}
