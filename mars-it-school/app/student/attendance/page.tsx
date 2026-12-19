import Link from 'next/link';
import { getPrisma } from '@/lib/db';
import { today } from '@/lib/entities';
import { getMonth } from '@/lib/gamification-rules';
import { getStudentAccount } from '../data';
import { PeriodPicker, ProfileBack } from '../gamification-ui';
import { PageHeading, RecordTable } from '../ui';
import base from '../student.module.css';
import styles from '../gamification.module.css';

const labels: Record<string, string> = { PRESENT: 'Bor', LATE: 'Kechikkan', ABSENT: 'Yo‘q' };
const weekdays = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

export default async function StudentAttendance({ searchParams }: { searchParams: Promise<{ month?: string; group?: string }> }) {
  const [student, query] = await Promise.all([getStudentAccount(), searchParams]);
  const month = getMonth(query.month, today());
  const groups = await getPrisma().enrollment.findMany({
    where: { studentId: student.id }, orderBy: { joinedAt: 'desc' },
    select: { groupId: true, group: { select: { name: true } } },
  });
  const selected = groups.find(item => item.groupId === query.group);
  const raw = await getPrisma().attendance.findMany({
    where: { enrollment: { studentId: student.id, groupId: selected?.groupId },
      date: { gte: month.start, lt: month.end, lte: today() }, status: { in: Object.keys(labels) } },
    orderBy: [{ date: 'desc' }, { id: 'asc' }],
    select: { id: true, date: true, status: true, enrollment: { select: { group: { select: { name: true } } } } },
  });
  const byDate = new Map<string, typeof raw>();
  for (const record of raw) {
    const records = byDate.get(record.date);
    if (records) records.push(record);
    else byDate.set(record.date, [record]);
  }
  const present = raw.filter(record => record.status === 'PRESENT' || record.status === 'LATE').length;
  const rate = raw.length ? Math.round(present * 100 / raw.length) : null;
  const start = new Date(`${month.start}T00:00:00Z`);
  const days = new Date(Date.parse(`${month.end}T00:00:00Z`) - 86_400_000).getUTCDate();
  const blank = (start.getUTCDay() + 6) % 7;
  const href = selected ? `/student/attendance?group=${encodeURIComponent(selected.groupId)}` : '/student/attendance';
  return <div className={base.pageStack}>
    <ProfileBack />
    <PageHeading title="Davomat" description="Ustoz belgilagan davomat asosida oylik kalendar." />
    {groups.length > 1 && <nav className={styles.groupFilters} aria-label="Davomat guruhlari">
      <Link href={`/student/attendance?month=${month.month}`} aria-current={!selected ? 'page' : undefined}>Barcha guruhlar</Link>
      {groups.map(item => <Link key={item.groupId}
        href={`/student/attendance?month=${month.month}&group=${encodeURIComponent(item.groupId)}`}
        aria-current={item.groupId === selected?.groupId ? 'page' : undefined}>{item.group.name}</Link>)}
    </nav>}
    <section className={`${base.card} ${styles.gameCard}`} aria-label="Davomat kalendari">
      <div className={styles.calendarHeading}>
        <PeriodPicker href={href} {...month} />
        <p><strong>{rate === null ? '—' : `${rate}%`}</strong> · {present}/{raw.length} belgilangan darsda qatnashgan</p>
      </div>
      <div className={styles.calendar}>
        {weekdays.map(day => <span key={day} className={styles.weekday}>{day}</span>)}
        {Array.from({ length: blank }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
        {Array.from({ length: days }, (_, index) => {
          const date = `${month.month}-${String(index + 1).padStart(2, '0')}`;
          const records = byDate.get(date) ?? [];
          const marks = [...new Set(records.map(record => record.status))];
          const state = marks.length > 1 ? 'MIXED' : marks[0] ?? 'NONE';
          const detail = records.map(record => `${record.enrollment.group.name}: ${labels[record.status]}`).join(', ');
          return <div key={date} className={styles.calendarDay} data-state={state}
            title={detail || 'Hali belgilanmagan'} aria-label={`${date}: ${detail || 'Hali belgilanmagan'}`}>
            <time dateTime={date}>{index + 1}</time>
            {state !== 'NONE' && <span>{state === 'MIXED' ? 'Aralash' : labels[state]}</span>}
          </div>;
        })}
      </div>
      <ul className={styles.legend}>{Object.entries({ ...labels, MIXED: 'Aralash', NONE: 'Hali belgilanmagan' }).map(([key, label]) =>
        <li key={key}><span data-state={key} aria-hidden="true" />{label}</li>)}</ul>
    </section>
    <RecordTable id="attendance-history" title="Oylik davomat yozuvlari" columns={['Sana', 'Guruh', 'Holat']}
      empty="Bu oyda davomat belgilanmagan." rows={raw.map(record => ({ id: record.id,
        cells: [<time dateTime={record.date}>{record.date}</time>, record.enrollment.group.name, labels[record.status]],
      }))} />
  </div>;
}
