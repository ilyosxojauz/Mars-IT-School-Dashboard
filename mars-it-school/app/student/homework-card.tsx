import { Download, ExternalLink, ListChecks } from 'lucide-react';
import { homeworkKindLabels } from '@/lib/course-structure';
import { homeworkDownload, homeworkStatus, homeworkStatusLabels } from '@/lib/homework-shared';
import type { getStudentHomework } from './learning';
import { HomeworkChecklist, HomeworkForm } from './learning-controls';
import styles from './learning.module.css';
import base from './student.module.css';

type Homework = Awaited<ReturnType<typeof getStudentHomework>>[number];
type Attempt = Homework['submissions'][number]['attempts'][number];
const time = new Intl.DateTimeFormat('uz-Latn-UZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tashkent' });

function AttemptResult({ attempt }: { attempt: Attempt }) {
  return <div className={styles.attemptResult}>
    <p><strong>{homeworkStatusLabels[attempt.status]}</strong> · {time.format(attempt.submittedAt)}</p>
    {attempt.reviewedAt && <p><strong>{attempt.grade ?? '—'}/100</strong> · {attempt.coins} Coin</p>}
    {attempt.feedback && <blockquote className={styles.prewrap}>{attempt.feedback}</blockquote>}
    {attempt.content && <p className={styles.prewrap}>{attempt.content}</p>}
    <div className={styles.attemptLinks}>
      {attempt.file && <a className={base.textLink} href={homeworkDownload(attempt.id)}><Download size={16} aria-hidden="true" />{attempt.file.name}</a>}
      {attempt.url && /^https?:\/\//i.test(attempt.url) && <a className={base.textLink} href={attempt.url} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={16} aria-hidden="true" /> Loyiha havolasi
      </a>}
    </div>
  </div>;
}

export function HomeworkCard({ item }: { item: Homework }) {
  const submission = item.submissions[0];
  const [latest, ...history] = submission?.attempts ?? [];
  const status = homeworkStatus(submission?.status, item.dueDate, item.date);
  return <section id={`homework-${item.id}`} className={`${base.card} ${styles.panel}`}>
    <div className={styles.assignmentHeading}>
      <h2 className={styles.panelTitle}><ListChecks size={19} aria-hidden="true" /> {item.title}</h2>
      <span className={styles.assignmentStatus} data-state={status}>{homeworkStatusLabels[status]}</span>
    </div>
    <p className={styles.muted}>{[homeworkKindLabels[item.kind], item.groupName, item.dueDate && `Muddat ${item.dueDate}`,
      `Maksimal Coin: ${item.maxCoins}`].filter(Boolean).join(' · ')}</p>
    <div className={styles.homeworkDetails}>
      <section><h3>Vazifa tavsifi</h3><p className={styles.prewrap}>{item.instructions}</p></section>
      <section><h3>Namuna</h3><p className={styles.prewrap}>{item.example || 'Namuna biriktirilmagan.'}</p></section>
      <section><h3>Bajarish mezonlari</h3><p className={styles.prewrap}>{item.criteria || 'Mezonlar alohida kiritilmagan.'}</p></section>
    </div>
    {item.checklist.length > 0 ? <HomeworkChecklist id={item.id} items={item.checklist}
      checked={item.checklists[0]?.checked ?? []} writable={item.writable} />
      : <p className={styles.muted}>Shaxsiy checklist uchun bandlar kiritilmagan.</p>}
    {latest && <div className={styles.latestAttempt}><h3>{latest.number}-urinish</h3><AttemptResult attempt={latest} /></div>}
    {history.length > 0 && <details className={styles.attemptHistory}>
      <summary>Oldingi urinishlar ({history.length})</summary>
      {history.map(attempt => <div key={attempt.id}><h3>{attempt.number}-urinish</h3><AttemptResult attempt={attempt} /></div>)}
    </details>}
    {item.writable && (status === 'MISSING' || status === 'RETURNED') && <HomeworkForm key={latest?.id ?? item.id} id={item.id} returned={status === 'RETURNED'} />}
  </section>;
}
