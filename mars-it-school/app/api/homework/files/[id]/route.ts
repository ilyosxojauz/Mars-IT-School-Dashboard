import { getPrisma } from '@/lib/db';
import { getSessionUser } from '@/lib/session';
import { attachmentResponse } from '@/lib/student-work';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401 });
  const studentId = user.role === 'STUDENT' ? user.studentId : null;
  const teacherId = user.role === 'TEACHER' ? user.teacherId : null;
  if (!studentId && !teacherId && user.role !== 'ADMIN') return new Response(null, { status: 403 });
  const file = await getPrisma().homeworkFile.findUnique({
    where: { attemptId: (await params).id, attempt: studentId ? { submission: { enrollment: { studentId } } } :
      teacherId ? { submission: { homework: { group: { teacherId } } } } : undefined },
    select: { data: true, name: true, size: true },
  });
  return file?attachmentResponse(file):new Response(null,{status:404});
}
