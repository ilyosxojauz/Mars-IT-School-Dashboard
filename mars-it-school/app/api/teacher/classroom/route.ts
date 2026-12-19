import { writeClassroom } from '@/lib/classroom';
import { MutationError } from '@/lib/mutations';
import { getSessionUser, sameOrigin } from '@/lib/session';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'TEACHER' || !user.teacherId || !sameOrigin(request)) {
    return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  }
  try {
    await writeClassroom({role:'TEACHER',teacherId:user.teacherId}, await request.json().catch(() => null));
    return Response.json({ saved: true });
  } catch (error) {
    if (error instanceof MutationError) return Response.json({ error: error.message }, { status: error.status });
    console.error(error);
    return Response.json({ error: 'Bazaga yozishda xato yuz berdi.' }, { status: 500 });
  }
}
