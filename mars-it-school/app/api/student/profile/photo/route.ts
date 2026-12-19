import { getPrisma } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId) return new Response(null, { status: 403 });
  const photo = await getPrisma().studentProfilePhoto.findUnique({ where: { studentId: user.studentId }, select: { data: true } });
  return photo ? new Response(photo.data, { headers: {
    'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } }) : new Response(null, { status: 404 });
}
