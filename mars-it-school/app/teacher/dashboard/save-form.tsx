'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import styles from './teacher.module.css';

export function SaveForm({ action, context, children, className, resetOnSave = false, endpoint='/api/teacher/classroom' }: {
  action: 'attendance' | 'coins' | 'lesson' | 'homework' | 'review' | 'module' | 'block';
  context: Record<string, string>;
  children: ReactNode;
  className?: string;
  resetOnSave?: boolean;
  endpoint?: '/api/teacher/classroom'|'/api/admin/classroom';
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean }>();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || refreshing) return;
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const fields = Object.fromEntries(new FormData(form, submitter));
    const numbers = Object.fromEntries(['amount', 'grade', 'coins', 'maxCoins', 'attemptNumber']
      .filter(name => name in fields)
      .map(name => [name, fields[name] === '' ? null : Number(fields[name])]));
    inFlight.current = true;
    setSaving(true);
    setMessage(undefined);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, ...numbers, ...context, action })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (resetOnSave) form.reset();
      setMessage({ text: 'Saqlandi.', error: false });
      startTransition(() => router.refresh());
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Saqlashda xato yuz berdi.', error: true });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} method="post" action={endpoint} className={className}>
      <fieldset disabled={saving || refreshing}>{children}</fieldset>
      {message && <p className={styles.feedback} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </form>
  );
}
