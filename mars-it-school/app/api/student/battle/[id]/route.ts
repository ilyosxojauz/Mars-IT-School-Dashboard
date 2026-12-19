import { getBattleState } from '@/lib/battle';
import { getSessionUser } from '@/lib/session';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId) return new Response(null, { status: 403 });
  const { id } = await params;
  const studentId = user.studentId;
  const initial = await getBattleState(studentId, id);
  if (!initial) return new Response(null, { status: 404 });
  if (!request.headers.get('accept')?.includes('text/event-stream')) {
    return Response.json(initial, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const encoder = new TextEncoder();
  let stop: (() => void) | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let timer: ReturnType<typeof setTimeout>;
      let closed = false;
      let previous = '';
      const deadline = Date.now() + 24_000;
      stop = () => {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        request.signal.removeEventListener('abort', stop!);
        try { controller.close(); } catch { /* Request is already cancelled. */ }
      };
      request.signal.addEventListener('abort', stop, { once: true });
      function publish(state: NonNullable<typeof initial>) {
        const { serverNow, ...version } = state;
        const key = JSON.stringify(version);
        if (key !== previous) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ ...version, serverNow })}\n\n`));
          previous = key;
        }
      }
      async function tick() {
        if (closed || request.signal.aborted || Date.now() > deadline) { stop?.(); return; }
        try {
          const snapshot = await getBattleState(studentId, id);
          if (closed) return;
          if (!snapshot) { controller.enqueue(encoder.encode('event: closed\ndata: {}\n\n')); stop?.(); return; }
          publish(snapshot);
          if (snapshot.phase === 'finished' || snapshot.phase === 'closed') { stop?.(); return; }
          timer = setTimeout(() => void tick(), 450);
        } catch { stop?.(); }
      }
      if (request.signal.aborted) { stop(); return; }
      controller.enqueue(encoder.encode('retry: 900\n\n'));
      publish(initial);
      if (initial.phase === 'finished' || initial.phase === 'closed') stop();
      else timer = setTimeout(() => void tick(), 450);
    },
    cancel() { stop?.(); },
  });
  return new Response(body, { headers: {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-store, no-transform', 'X-Accel-Buffering': 'no',
  } });
}
