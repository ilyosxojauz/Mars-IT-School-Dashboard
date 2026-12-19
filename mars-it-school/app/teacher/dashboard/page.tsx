import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BookOpen, CalendarDays, ChevronRight, ClipboardList, Coins, GraduationCap,
  KeyRound, Save, UserCheck, UsersRound, UserX
} from 'lucide-react';
import { AuthForm, LogoutButton } from '@/components/auth-form';
import { NotificationBell,TeacherMailLink } from '@/components/notification-ui';
import { classroomDate, classroomRoster } from '@/lib/classroom';
import { getPrisma } from '@/lib/db';
import { today } from '@/lib/entities';
import { requireRole } from '@/lib/session';
import { getSchoolSettings } from '@/lib/settings';
import { HomeworkPanel } from './homework-panel';
import { TeacherQuizPanel } from './quiz-panel';
import { Person } from './person';
import { SaveForm } from './save-form';
import styles from './teacher.module.css';

const dashboard = '/teacher/dashboard';
const sections = [
  { value: 'students', label: 'O‘quvchilar', icon: UsersRound },
  { value: 'lessons', label: 'Darslar', icon: BookOpen },
  { value: 'homework', label: 'Uyga vazifalar', icon: ClipboardList },
  { value: 'quiz', label: 'Sinf viktorinasi', icon: GraduationCap }
] as const;
const displayDate = new Intl.DateTimeFormat('uz-Latn-UZ', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'
});
const number = new Intl.NumberFormat('uz-Latn-UZ');

type Roster = NonNullable<Awaited<ReturnType<typeof classroomRoster>>>;

function groupLink(group: string, section = 'students', date?: string) {
  return dashboard + '?' + new URLSearchParams({ group, section, ...(date ? { date } : {}) });
}

function DatePicker({ groupId, date, section, currentDate }: {
  groupId: string; date: string; section: string; currentDate: string;
}) {
  return (
    <form action={dashboard} className={styles.datePicker}>
      <input type="hidden" name="group" value={groupId} />
      <input type="hidden" name="section" value={section} />
      <label htmlFor="lesson-date"><CalendarDays size={16} aria-hidden="true" /> Dars sanasi</label>
      <div>
        <input id="lesson-date" name="date" type="date" defaultValue={date}
          max={section === 'students' ? currentDate : undefined} required />
        <button type="submit">Ko‘rish <ChevronRight size={15} aria-hidden="true" /></button>
      </div>
    </form>
  );
}

function GroupStats({ students }: { students: Roster['students'] }) {
  const totals = students.reduce((stats, student) => {
    if (student.attendance === 'PRESENT' || student.attendance === 'LATE') stats.present += 1;
    if (student.attendance === 'ABSENT') stats.absent += 1;
    stats.coins += student.total;
    return stats;
  }, { present: 0, absent: 0, coins: 0 });
  const stats = [
    { label: 'Jami o‘quvchilar', value: students.length, icon: UsersRound },
    { label: 'Kelganlar', value: totals.present, icon: UserCheck },
    { label: 'Kelmaganlar', value: totals.absent, icon: UserX },
    { label: 'Jami Coin', value: totals.coins, icon: Coins }
  ];
  return (
    <dl className={styles.stats} aria-label="Guruh ko‘rsatkichlari">
      {stats.map(({ label, value, icon: Icon }) => (
        <div key={label} className={styles.stat}>
          <span className={styles.tile}><Icon size={19} aria-hidden="true" /></span>
          <div><dt>{label}</dt><dd>{number.format(value)}</dd></div>
        </div>
      ))}
    </dl>
  );
}

function StudentRoster({ groupId, date, roster }: { groupId: string; date: string; roster: Roster }) {
  return (
    <section aria-labelledby="roster-title" className={styles.roster}>
      <div className={styles.sectionHeader}>
        <h2 id="roster-title">O‘quvchilar ro‘yxati</h2>
        {roster.students.length > 0 && <span className={styles.status}>{number.format(roster.students.length)} nafar</span>}
      </div>
      {roster.students.length ? (
        <>
          <div className={styles.tableWrap} role="region" aria-label="O‘quvchilar jadvali" tabIndex={0}>
            <table className={styles.table}>
              <thead><tr><th scope="col">№</th><th scope="col">Ism-familiya</th><th scope="col">Davomat</th><th scope="col">Coin</th></tr></thead>
              <tbody>
                {roster.students.map((student, index) => {
                  const context = { groupId, enrollmentId: student.id, date };
                  return (
                    <tr key={student.id} data-enrollment={student.id} data-attendance={student.attendance??'NONE'}>
                      <td>{index + 1}</td>
                      <th scope="row"><Person name={student.name} /></th>
                      <td>
                        <SaveForm action="attendance" context={context} className={styles.attendanceForm}>
                          <div className={styles.segmented}>
                            <button type="submit" name="status" value="PRESENT" aria-label={student.name + ' — Bor'}
                              aria-pressed={student.attendance === 'PRESENT'}>Bor</button>
                            <button type="submit" name="status" value="ABSENT" aria-label={student.name + ' — Yo‘q'}
                              aria-pressed={student.attendance === 'ABSENT'}>Yo‘q</button>
                          </div>
                          {student.attendance === 'LATE' && <small className={styles.status}>Kechikdi</small>}
                          {!student.attendance && <small className={styles.status}>Hali belgilanmagan</small>}
                        </SaveForm>
                      </td>
                      <td>
                        <SaveForm action="coins" context={context} className={styles.coinForm}>
                          <div className={styles.coinInput}>
                            <Coins size={15} aria-hidden="true" />
                            <input aria-label={student.name + ' — dars uchun Coin'} name="amount" type="number" min="0" max="10000"
                              defaultValue={student.coins} required />
                          </div>
                          <button type="submit" title="Coinni saqlash" aria-label={student.name + ' — Coinni saqlash'}>
                            <Save size={15} aria-hidden="true" /><span>Saqlash</span>
                          </button>
                          <small>Jami {number.format(student.total)}</small>
                        </SaveForm>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={styles.tableNote}><Coins size={15} aria-hidden="true" /> Kiritilgan Coin tanlangan dars sanasiga yoziladi. Jami dars va uyga vazifa Coinlarini qamrab oladi.</p>
        </>
      ) : <p className={styles.empty}><UsersRound size={21} aria-hidden="true" /> Bu sanada guruhga biriktirilgan o‘quvchi yo‘q.</p>}
    </section>
  );
}

async function Lessons({ groupId, teacherId, date }: { groupId: string; teacherId: string; date: string }) {
  const data = await getPrisma().group.findUnique({
    where: { id: groupId, teacherId },
    select: {
      lessons: { orderBy: { date: 'desc' }, select: { date: true, title: true, notes: true, moduleId: true, blockId: true } },
      modules: { orderBy: { position: 'asc' }, select: { id: true, title: true,
        blocks: { orderBy: { position: 'asc' }, select: { id: true, title: true } } } }
    }
  });
  if (!data) notFound();
  const lesson = data.lessons.find(record => record.date === date);
  return (
    <section aria-label="Darslar" className={styles.lessonGrid}>
      <div className={styles.surface}>
        <div className={styles.sectionHeader}><h2>{lesson ? 'Darsni tahrirlash' : 'Dars qo‘shish'}</h2></div>
        <SaveForm key={date} action="lesson" context={{ groupId, date }} className={styles.editor}>
          <label className={styles.fullField}>Mavzu<input name="title" defaultValue={lesson?.title} maxLength={160} required /></label>
          {data.modules.length > 0 && <label>Modul va blok
            <select name="placement" defaultValue={lesson?.blockId ? `block:${lesson.blockId}` : lesson?.moduleId ? `module:${lesson.moduleId}` : ''}>
              <option value="">Biriktirilmagan</option>
              {data.modules.map(module => <optgroup key={module.id} label={module.title}>
                <option value={`module:${module.id}`}>Bloksiz dars</option>
                {module.blocks.map(block => <option key={block.id} value={`block:${block.id}`}>{block.title}</option>)}
              </optgroup>)}
            </select>
          </label>}
          <label>Dars izohi<textarea name="notes" defaultValue={lesson?.notes} maxLength={4000} rows={4} /></label>
          <button type="submit" className={styles.primary}><Save size={16} aria-hidden="true" /> Darsni saqlash</button>
        </SaveForm>
      </div>
      <div className={styles.surface}>
        <div className={styles.sectionHeader}><h2>Darslar ro‘yxati</h2></div>
        {data.lessons.length ? <ul className={styles.recordList}>
          {data.lessons.map(record => <li key={record.date}>
            <Link aria-current={record.date === date ? 'date' : undefined} href={groupLink(groupId, 'lessons', record.date)}>
              <span className={styles.tile}><BookOpen size={17} aria-hidden="true" /></span>
              <span><strong>{record.title}</strong><time dateTime={record.date}>{record.date}</time></span>
              <ChevronRight size={17} aria-hidden="true" />
            </Link>
          </li>)}
        </ul> : <p className={styles.empty}><BookOpen size={21} aria-hidden="true" /> Hali dars qo‘shilmagan.</p>}
        <details className={styles.compose}>
          <summary>Kurs modullari va bloklari</summary>
          <SaveForm action="module" context={{ groupId }} className={styles.editor} resetOnSave>
            <label>Modul nomi<input name="title" maxLength={160} required /></label>
            <label>Modul tavsifi<textarea name="description" maxLength={4000} rows={2} /></label>
            <button type="submit" className={styles.primary}>Modul qo‘shish</button>
          </SaveForm>
          {data.modules.length > 0 && <SaveForm action="block" context={{ groupId }} className={styles.editor} resetOnSave>
            <label>Modul<select name="moduleId" required>
              {data.modules.map(module => <option key={module.id} value={module.id}>{module.title}</option>)}
            </select></label>
            <label>Blok nomi<input name="title" maxLength={160} required /></label>
            <button type="submit" className={styles.primary}>Blok qo‘shish</button>
          </SaveForm>}
        </details>
      </div>
    </section>
  );
}

export default async function TeacherDashboard({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireRole('TEACHER');
  const teacherId = user.teacherId;
  if (!teacherId) notFound();
  const db = getPrisma();
  const [query, teacher, settings] = await Promise.all([
    searchParams,
    db.teacher.findUnique({
      where: { id: teacherId },
      select: {
        firstName: true, lastName: true,
        groupRecords: {
          orderBy: { name: 'asc' },
          select: { id: true, name: true, schedule: true, course: { select: { name: true } } }
        }
      }
    }),
    getSchoolSettings()
  ]);
  if (!teacher) notFound();
  const groups = teacher.groupRecords;
  const group = query.group === undefined ? groups[0] : groups.find(item => item.id === query.group);
  if (query.group !== undefined && !group) notFound();
  const section = sections.find(item => item.value === query.section)?.value ?? 'students';
  const requestedDate = classroomDate.safeParse(query.date);
  const currentDate = today();
  const date = requestedDate.success && (section !== 'students' || requestedDate.data <= currentDate)
    ? requestedDate.data : currentDate;
  const roster = group ? await classroomRoster(teacherId, group.id, date) : null;
  if (group && !roster) notFound();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.school}>
          <span className={styles.brandMark}><GraduationCap size={23} aria-hidden="true" /></span>
          <strong>{settings.schoolName}</strong>
        </div>
        <div className={styles.headerActions}>
          <NotificationBell role="TEACHER"/>
          <TeacherMailLink/>
          <div className={styles.profile}><Person name={`${teacher.firstName} ${teacher.lastName}`} description="O‘qituvchi" /></div>
          <details className={styles.account}>
            <summary aria-label="Parolni o‘zgartirish" title="Parolni o‘zgartirish"><KeyRound size={17} aria-hidden="true" /></summary>
            <div className={styles.accountMenu}>
              <AuthForm mode="password" />
              <Link className="secondary-button" href="/teacher/notifications#preferences">Bildirishnoma sozlamalari</Link>
            </div>
          </details>
          <LogoutButton />
        </div>
      </header>
      <div className={styles.workspace}>
        <aside className={styles.sidebar}>
          <nav aria-label="Mening guruhlarim">
            <h2>Mening guruhlarim</h2>
            <ul>
              {groups.map(item => (
                <li key={item.id}>
                  <Link href={groupLink(item.id)} aria-current={item.id === group?.id ? 'page' : undefined}>
                    <span className={styles.tile}><UsersRound size={17} aria-hidden="true" /></span>
                    <span className={styles.groupLabel}><strong>{item.name}</strong><small>{item.course.name}</small></span>
                    <ChevronRight className={styles.groupArrow} size={16} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <main className={styles.main}>
          {group && roster ? (
            <>
              <div className={styles.groupHeader}>
                <div className={styles.groupHeading}>
                  <span className={styles.heroIcon}><UsersRound size={23} aria-hidden="true" /></span>
                  <div>
                    <h1>{group.name}</h1>
                    <div className={styles.groupMeta}><span>{group.course.name}</span><span>{group.schedule}</span></div>
                    <p className={styles.lessonDate}>
                      <CalendarDays size={15} aria-hidden="true" />
                      <time dateTime={date}>{displayDate.format(new Date(date + 'T00:00:00Z'))}</time>
                      {roster.lessonTitle && <span>{roster.lessonTitle}</span>}
                    </p>
                  </div>
                </div>
                <DatePicker key={group.id + date + section} groupId={group.id} date={date} section={section} currentDate={currentDate} />
              </div>
              <GroupStats students={roster.students} />
              <nav aria-label="Guruh bo‘limlari" className={styles.tabs}>
                {sections.map(({ value, label, icon: Icon }) => (
                  <Link key={value} href={groupLink(group.id, value, date)} aria-current={section === value ? 'page' : undefined}>
                    <Icon size={17} aria-hidden="true" /> {label}
                  </Link>
                ))}
              </nav>
              {section === 'students' && <StudentRoster key={group.id + date} groupId={group.id} date={date} roster={roster} />}
              {section === 'lessons' && <Lessons key={group.id} groupId={group.id} teacherId={teacherId} date={date} />}
              {section === 'homework' && <HomeworkPanel key={group.id} groupId={group.id} teacherId={teacherId} />}
              {section === 'quiz' && <TeacherQuizPanel key={group.id} groupId={group.id} />}
            </>
          ) : <section className={styles.surface}><div className={styles.sectionHeader}><h1>Guruhlar</h1></div>
            <p className={styles.empty}><UsersRound size={21} aria-hidden="true" /> Sizga hali guruh biriktirilmagan.</p>
          </section>}
        </main>
      </div>
    </div>
  );
}
