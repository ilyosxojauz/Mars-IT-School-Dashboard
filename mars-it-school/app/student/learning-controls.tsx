'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Clock3, Star } from 'lucide-react';
import { homeworkCommentLimit, homeworkFileLimit } from '@/lib/homework-shared';
import styles from './learning.module.css';
import base from './student.module.css';

export function DailyTimer({ resetsAt }: { resetsAt: number }) {
  const router = useRouter();
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    let refreshed = false;
    function update() {
      const remaining = Math.max(0, Math.ceil((resetsAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0 && !refreshed) { refreshed = true; router.refresh(); }
    }
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [resetsAt, router]);
  const clock = seconds === null ? '––:––:––' : [
    Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60,
  ].map(value => String(value).padStart(2, '0')).join(':');
  return <span className={styles.timer} role="timer" aria-label="Kun tugashiga qolgan vaqt"><Clock3 size={15} aria-hidden="true" />{clock}</span>;
}

function FormMessage({ state }: { state: { message: string; error?: boolean } }) {
  if (!state.message) return null;
  return <p className={styles.formMessage} data-error={Boolean(state.error)} role={state.error ? 'alert' : 'status'}>{state.message}</p>;
}

function useLearningForm() {
  const router = useRouter();
  const [state, setState] = useState<{ message: string; error?: boolean }>({ message: '' });
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>, buildRequest: (fields: FormData) => RequestInit) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter ?? undefined);
    setPending(true);
    setState({ message: '' });
    try {
      const response = await fetch('/api/student/learning', buildRequest(fields));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'So‘rov bajarilmadi.');
      setState({ message: result.message });
      router.refresh();
    } catch (error) {
      setState({ message: error instanceof Error && error.name === 'Error' ? error.message : 'So‘rov bajarilmadi.', error: true });
    } finally {
      setPending(false);
    }
  }
  return { state, pending, submit };
}

function jsonRequest(payload: object): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
}

export function RatingForm({ lessonId, rating }: { lessonId: string; rating: number | null }) {
  const { state, pending, submit } = useLearningForm();
  return <form method="post" onSubmit={event => submit(event, fields => jsonRequest({
    action: 'rating', lessonId, rating: Number(fields.get('rating')),
  }))} className={styles.ratingForm}>
    <div className={styles.stars} role="group" aria-label="Darsga baho">
      {[1, 2, 3, 4, 5].map(value => <button key={value} type="submit" name="rating" value={value}
        title={`${value} yulduz`} aria-label={`${value} yulduz`} aria-pressed={rating === value}
        data-filled={rating !== null && value <= rating} disabled={pending}><Star size={21} aria-hidden="true" /></button>)}
    </div>
    <FormMessage state={state} />
  </form>;
}

export function CompletionForm({ lessonId }: { lessonId: string }) {
  const { state, pending, submit } = useLearningForm();
  return <form method="post" onSubmit={event => submit(event, () => jsonRequest({ action: 'complete', lessonId }))}>
    <button className={base.primary} type="submit" disabled={pending}>
      {pending ? 'Saqlanmoqda…' : 'Darsni yakunlash'}
    </button>
    <FormMessage state={state} />
  </form>;
}

export function HomeworkForm({ id, returned }: { id: string; returned: boolean }) {
  const { state, pending, submit } = useLearningForm();
  return <form method="post" onSubmit={event => submit(event, fields => {
    const content = String(fields.get('content') ?? '');
    const url = String(fields.get('url') ?? '').trim() || undefined;
    const file = fields.get('file');
    if (!(file instanceof File) || !file.name) return jsonRequest({ action: 'homework', homeworkId: id, content, url });
    if (file.size === 0 || file.size > homeworkFileLimit) throw new Error('Fayl hajmi 1 baytdan 40 MB gacha bo‘lishi kerak.');
    const metadata = new TextEncoder().encode(JSON.stringify({ homeworkId: id, content, url, fileName: file.name }));
    const header = btoa(Array.from(metadata, value => String.fromCharCode(value)).join(''));
    return { method: 'PUT', body: file, headers: {
      'Content-Type': 'application/octet-stream',
      'X-Homework-Upload': header,
    } };
  })} className={styles.homeworkForm}>
    <p className={styles.muted}>Fayl yoki havoladan bittasi yetarli.</p>
    <label>Fayl (40 MB gacha)<input name="file" type="file" disabled={pending} /></label>
    <label>GitHub, Vercel yoki loyiha havolasi<input name="url" type="url" maxLength={2000} placeholder="https://" disabled={pending} /></label>
    <label>Izoh (ixtiyoriy, 256 belgigacha)<textarea name="content" rows={3} maxLength={homeworkCommentLimit} disabled={pending} /></label>
    <button className={base.primary} type="submit" disabled={pending}>{pending ? 'Yuborilmoqda…' : returned ? 'Qayta topshirish' : 'Javobni yuborish'}</button>
    <FormMessage state={state} />
  </form>;
}

export function HomeworkChecklist({ id, items, checked, writable }: { id: string; items: string[]; checked: number[]; writable: boolean }) {
  const { state, pending, submit } = useLearningForm();
  return <form method="post" onSubmit={event => submit(event, fields => jsonRequest({
    action: 'checklist', homeworkId: id, checked: fields.getAll('item').map(Number),
  }))}>
    <fieldset className={styles.checklist} disabled={!writable || pending}>
      <legend>Shaxsiy checklist</legend>
      {items.map((item, index) => <label key={index}>
        <input type="checkbox" name="item" value={index} defaultChecked={checked.includes(index)} />{item}
      </label>)}
      {writable && <button className={base.primary} type="submit">{pending ? 'Saqlanmoqda…' : 'Checklistni saqlash'}</button>}
    </fieldset>
    <FormMessage state={state} />
  </form>;
}
