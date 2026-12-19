'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CircleCheck, Coins } from 'lucide-react';
import styles from './gamification.module.css';

type Action = { action: 'practice'; date: string; slot: number; answer: number };

function useGameAction() {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  async function send(action: Action) {
    if (busy.current) return;
    busy.current = true;
    setMessage(undefined);
    setPending(true);
    try {
      const res = await fetch('/api/student/gamification', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
      const result = await res.json();
      if (!res.ok) {
        setMessage({ text: result.error ?? 'So‘rov bajarilmadi.', error: true });
        if (res.status === 409 && action.action === 'practice') router.refresh();
        return;
      }
      setMessage({ text: result.message, error: false });
      router.refresh();
    } catch {
      setMessage({ text: 'So‘rov bajarilmadi. Qayta urinib ko‘ring.', error: true });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return { pending, send, message };
}

function Feedback({ message }: { message?: { text: string; error: boolean } }) {
  return message ? <p className={styles.feedback} data-error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p> : null;
}

export function DailyQuestion({ date, slot, prompt, options, complete }: {
  date: string; slot: number; prompt: string; options: readonly string[]; complete: boolean;
}) {
  const { send, pending, message } = useGameAction();
  return <li className={styles.question} data-complete={complete}>
    <div className={styles.questionHead}>
      <span className={styles.slot}>{complete ? <CircleCheck size={17} aria-label="Bajarildi" /> : slot + 1}</span>
      <strong>{prompt}</strong><span className={styles.reward}><Coins size={14} aria-hidden="true" /> +1 Coin</span>
    </div>
    {complete ? <p className={styles.solved}>Bajarildi</p> : <form method="post" onSubmit={event => {
      event.preventDefault();
      const answer = new FormData(event.currentTarget).get('answer');
      if (typeof answer === 'string') void send({ action: 'practice', date, slot, answer: Number(answer) });
    }}>
      <fieldset disabled={pending} className={styles.choices} aria-label={prompt}>
        {options.map((text, index) => <label key={text}><input type="radio" name="answer" value={index} required /> {text}</label>)}
        <button className={styles.answerButton} type="submit">{pending ? 'Tekshirilmoqda…' : 'Javobni tekshirish'}</button>
      </fieldset>
    </form>}
    <Feedback message={message} />
  </li>;
}

