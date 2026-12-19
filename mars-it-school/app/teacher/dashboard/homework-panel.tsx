import { ArrowUpRight, CalendarDays, ChevronDown, ClipboardList, Download, FileText, Plus, RotateCcw, Save } from 'lucide-react';
import { notFound } from 'next/navigation';
import { homeworkUrl } from '@/lib/homework';
import { homeworkKindLabels, homeworkKinds } from '@/lib/course-structure';
import { homeworkDownload, homeworkStatus, homeworkStatusLabels } from '@/lib/homework-shared';
import { getPrisma } from '@/lib/db';
import { today } from '@/lib/entities';
import { Person } from './person';
import { SaveForm } from './save-form';
import styles from './teacher.module.css';

const submittedDate = new Intl.DateTimeFormat('uz-Latn-UZ', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tashkent',
});

function AttemptDetails({ attempt }: { attempt: {
  id: string; content: string; url: string | null; file: { name: string } | null;
  reviewedAt: Date | null; grade: number | null; coins: number; feedback: string;
} }) {
  const url = homeworkUrl.safeParse(attempt.url);
  return <div className={styles.reviewPanel}>
    {attempt.content && <p className={styles.preWrap}>{attempt.content}</p>}
    {url.success && <a href={url.data} target="_blank" rel="noopener noreferrer">
      Yuborilgan havolani ochish <ArrowUpRight size={15} aria-hidden="true" />
    </a>}
    {attempt.file && <a href={homeworkDownload(attempt.id)}>
      <Download size={15} aria-hidden="true" /> {attempt.file.name} faylini yuklab olish
    </a>}
    {attempt.reviewedAt && <p><strong>{attempt.grade ?? '—'}/100 · {attempt.coins} Coin</strong></p>}
    {attempt.feedback && <p className={styles.preWrap}>{attempt.feedback}</p>}
  </div>;
}

export async function HomeworkPanel({ groupId, teacherId }: { groupId: string; teacherId: string }) {
  const currentDate = today();
  const data = await getPrisma().group.findUnique({
    where: { id: groupId, teacherId },
    select: {
      lessons: { orderBy: { date: 'desc' }, select: { id: true, date: true, title: true } },
      enrollmentRecords: {
        where: { joinedAt: { lte: currentDate }, OR: [{ leftAt: null }, { leftAt: { gte: currentDate } }] },
        orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }, { id: 'asc' }],
        select: { id: true, joinedAt: true, student: { select: { firstName: true, lastName: true } } }
      },
      homework: {
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: {
          lesson: { select: { date: true } },
          submissions: {
            orderBy: [{ submittedAt: 'desc' }, { enrollmentId: 'asc' }],
            include: { enrollment: { select: { student: { select: { firstName: true, lastName: true } } } },
              attempts: { orderBy: { number: 'desc' }, include: { file: { select: { name: true } } } },
            }
          }
        }
      }
    }
  });
  if (!data) notFound();

  return <section aria-labelledby="homework-title" className={styles.section}>
    <div className={styles.sectionHeader}><h2 id="homework-title">Uyga vazifalar</h2></div>
    <details className={styles.compose}>
      <summary><Plus size={17} aria-hidden="true" /> Yangi vazifa <ChevronDown size={16} aria-hidden="true" /></summary>
      <SaveForm action="homework" context={{ groupId }} className={styles.editor} resetOnSave>
        <label>Nomi<input name="title" maxLength={160} required /></label>
        <label>Topshirish muddati<input name="dueDate" type="date" /></label>
        <label>Topshiriq turi<select name="kind" defaultValue="HOMEWORK">
          {homeworkKinds.map(kind => <option key={kind} value={kind}>{homeworkKindLabels[kind]}</option>)}
        </select></label>
        {data.lessons.length > 0 && <label>Dars<select name="lessonId">
          <option value="">Guruh uchun umumiy</option>
          {data.lessons.map(lesson => <option key={lesson.id} value={lesson.id}>{lesson.date} · {lesson.title}</option>)}
        </select></label>}
        <label>Topshiriq matni<textarea name="instructions" rows={3} maxLength={8000} required /></label>
        <label>Namuna<textarea name="example" rows={2} maxLength={4000} /></label>
        <label>Bajarish mezonlari<textarea name="criteria" rows={2} maxLength={4000} /></label>
        <label>Maksimal Coin<input name="maxCoins" type="number" min="0" max="10000" defaultValue="100" required /></label>
        <label>Checklist bandlari (har biri yangi qatorda)<textarea name="checklist" rows={3} maxLength={4000} /></label>
        <button type="submit" className={styles.primary}><Plus size={16} aria-hidden="true" /> Vazifa qo‘shish</button>
      </SaveForm>
    </details>
    {data.homework.length ? <ul className={styles.homeworkList}>
      {data.homework.map(homework => {
        const sent = new Set(homework.submissions.map(submission => submission.enrollmentId));
        const missing = data.enrollmentRecords.filter(record => !sent.has(record.id)
          && (!homework.lesson || (homework.lesson.date >= record.joinedAt && homework.lesson.date <= currentDate)));
        return <li key={homework.id}>
          <details className={styles.assignment} id={'homework-'+homework.id}>
            <summary>
              <span className={styles.tile}><FileText size={19} aria-hidden="true" /></span>
              <span className={styles.assignmentTitle}>
                <strong>{homework.title}</strong>
                {homework.kind !== 'HOMEWORK' && <small>{homeworkKindLabels[homework.kind]}</small>}
                {homework.dueDate && <small><CalendarDays size={14} aria-hidden="true" /> Muddat <time dateTime={homework.dueDate}>{homework.dueDate}</time></small>}
              </span>
              <span className={styles.statusGroup}>
                <span className={styles.status} data-tone="blue">{sent.size} topshirgan</span>
                <span className={styles.status}>{missing.length} topshirmagan</span>
              </span>
              <ChevronDown className={styles.disclosure} size={18} aria-hidden="true" />
            </summary>
            <div className={styles.assignmentBody}>
              <p className={styles.preWrap}>{homework.instructions}</p>
              {homework.example && <p className={styles.preWrap}><strong>Namuna</strong>{'\n'}{homework.example}</p>}
              {homework.criteria && <p className={styles.preWrap}><strong>Bajarish mezonlari</strong>{'\n'}{homework.criteria}</p>}
              <p className={styles.note}>Maksimal Coin {homework.maxCoins}</p>
              <section className={styles.submissionList}>
                <h3>Topshirganlar <span>({sent.size})</span></h3>
                {homework.submissions.length ? homework.submissions.map(submission => {
                  const { firstName, lastName } = submission.enrollment.student;
                  const [current, ...history] = submission.attempts;
                  return <details key={submission.enrollmentId} className={styles.submission}>
                    <summary>
                      <Person name={`${firstName} ${lastName}`} description={submittedDate.format(submission.submittedAt)} compact />
                      <span className={styles.status} data-tone={submission.reviewedAt ? 'blue' : undefined}>
                        {homeworkStatusLabels[submission.status]} · {submission.attemptNumber}-urinish
                      </span>
                      <ChevronDown className={styles.disclosure} size={16} aria-hidden="true" />
                    </summary>
                    <div className={styles.reviewPanel}>
                      {current && <AttemptDetails attempt={current} />}
                      <SaveForm action="review" context={{ groupId, homeworkId: homework.id, enrollmentId: submission.enrollmentId }}
                        key={`${submission.enrollmentId}-${submission.attemptNumber}`} className={styles.editor}>
                        <input type="hidden" name="attemptNumber" value={submission.attemptNumber} />
                        <label>Baho (0–100)<input name="grade" type="number" min="0" max="100" defaultValue={submission.grade ?? undefined} required /></label>
                        <label>Coin<input name="coins" type="number" min="0" max={homework.maxCoins} defaultValue={submission.coins} required /></label>
                        <label>Izoh<textarea name="feedback" rows={3} maxLength={4000} defaultValue={submission.feedback} /></label>
                        <button type="submit" name="decision" value="ACCEPTED" className={styles.primary}><Save size={16} aria-hidden="true" /> Qabul qilish</button>
                        <button type="submit" name="decision" value="RETURNED"><RotateCcw size={16} aria-hidden="true" /> Qayta ishlashga yuborish</button>
                      </SaveForm>
                      {history.length > 0 && <details>
                        <summary>Oldingi urinishlar ({history.length})</summary>
                        {history.map(attempt => <section key={attempt.id}>
                          <strong>{attempt.number}-urinish · {homeworkStatusLabels[attempt.status]} · {submittedDate.format(attempt.submittedAt)}</strong>
                          <AttemptDetails attempt={attempt} />
                        </section>)}
                      </details>}
                    </div>
                  </details>;
                }) : <p className={styles.note}>Hali ish yuborilmagan.</p>}
              </section>
              {missing.length > 0 && <section className={styles.submissionList}>
                <h3>Topshirmaganlar <span>({missing.length})</span></h3>
                <ul className={styles.missingList}>{missing.map(({ id, student }) => <li key={id}>
                  <Person name={`${student.firstName} ${student.lastName}`}
                    description={homeworkStatusLabels[homeworkStatus(undefined, homework.dueDate, currentDate)]} compact />
                </li>)}</ul>
              </section>}
            </div>
          </details>
        </li>;
      })}
    </ul> : <p className={styles.empty}><ClipboardList size={21} aria-hidden="true" /> Hali uyga vazifa berilmagan.</p>}
  </section>;
}
