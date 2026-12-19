import Link from 'next/link';
import { ArrowRight, BookOpen, CalendarDays, ChevronDown, CircleCheck, ClipboardList, GraduationCap, Layers3,
  LockKeyhole, Play, UserRound } from 'lucide-react';
import { homeworkKindLabels } from '@/lib/course-structure';
import { homeworkStatusLabels } from '@/lib/homework-shared';
import { courseHref, lessonHref, workHref, type StudentCourse } from './course-data';
import styles from './courses.module.css';
import base from '../student.module.css';

type Assignment = StudentCourse['pending'][number];
type Lesson = StudentCourse['lessons'][number];

const dateLabel = new Intl.DateTimeFormat('uz-Latn-UZ', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const formatDate = (date: string) => dateLabel.format(new Date(`${date}T00:00:00Z`));

export function CourseMeta({ course }: { course: StudentCourse }) {
  const { group } = course;
  return <dl className={styles.meta}>
    <div><dt><GraduationCap size={16} aria-hidden="true" /> Guruh</dt><dd>{group.name}</dd></div>
    <div><dt><UserRound size={16} aria-hidden="true" /> Ustoz</dt><dd>{group.teacher.firstName} {group.teacher.lastName}</dd></div>
    <div><dt><CalendarDays size={16} aria-hidden="true" /> Dars jadvali</dt><dd>{group.schedule || 'Jadval kiritilmagan'}</dd></div>
  </dl>;
}

export function CourseProgress({ done, total }: { done: number; total: number }) {
  if (!total) return <p className={styles.muted}>Progress uchun hali darslar kiritilmagan.</p>;
  const label = `${done} / ${total} dars bajarilgan`;
  return <div className={styles.progress}>
    <div><span>{label}</span><strong>{`${Math.round(done / total * 100)}%`}</strong></div>
    <progress max={total} value={done} aria-label={label} />
  </div>;
}

export function WeeklyResults({ course }: { course: StudentCourse }) {
  const { weekly } = course;
  return <dl className={styles.weekly}>
    <div><dt>Bajarilgan dars</dt><dd>{weekly.lessons}</dd></div>
    <div><dt>Yuborilgan ish</dt><dd>{weekly.assignments}</dd></div>
    <div><dt>Davomat</dt><dd>{weekly.attendance ? `${weekly.present} / ${weekly.attendance}` : '—'}</dd></div>
    <div><dt>Coin</dt><dd>{weekly.coins.toLocaleString('uz-Latn-UZ')}</dd></div>
  </dl>;
}

export function CourseCard({ course }: { course: StudentCourse }) {
  return <article className={`${base.card} ${styles.courseCard}`}>
    <div className={styles.cardHeader}>
      <span className={styles.tile}><BookOpen size={22} aria-hidden="true" /></span>
      <div><h3><Link href={courseHref(course.id)}>{course.group.course.name}</Link></h3>
        <p className={styles.muted}>{course.archived && course.leftAt ? `Guruh yakunlangan · ${formatDate(course.leftAt)}` : 'Faol kurs'}</p>
      </div>
    </div>
    <CourseMeta course={course} />
    <CourseProgress done={course.completed} total={course.lessons.length} />
    {!course.archived && <div className={styles.cardActivity}>
      <div><strong>Topshirilmagan</strong><span>{course.pending.length ? `${course.pending.length} ta topshiriq` : 'Topshiriq yo‘q'}</span></div>
      <div><strong>Yaqin dars</strong><span>{course.upcoming[0] ? [formatDate(course.upcoming[0].date),course.upcoming[0].time,course.upcoming[0].title].filter(Boolean).join(' · ') : 'Dars belgilanmagan'}</span></div>
    </div>}
    <div className={styles.cardWeek}><h4>Haftalik natijalar</h4><WeeklyResults course={course} /></div>
    <Link className={base.textLink} href={courseHref(course.id)} aria-label={`${course.group.course.name} · ${course.group.name} kursini ochish`}>
      Kursni ochish <ArrowRight size={16} aria-hidden="true" />
    </Link>
  </article>;
}

export function AssignmentList({ assignments }: { assignments: Assignment[] }) {
  return <ul className={styles.assignments}>
    {assignments.map(task => <li key={task.id} className={styles.assignment}>
      <ClipboardList size={16} aria-hidden="true" />
      <div><Link href={workHref(task.id)}>{task.title}</Link>
        <p>{homeworkKindLabels[task.kind]}{task.dueDate ? ` · Muddat ${formatDate(task.dueDate)}` : ''}</p>
      </div>
      <span className={styles.badge} data-state={task.status === 'ACCEPTED' ? 'done' : task.status === 'PENDING' ? 'current' : 'missing'}>{homeworkStatusLabels[task.status]}</span>
    </li>)}
  </ul>;
}

function LessonList({ course, lessons }: { course: StudentCourse; lessons: Lesson[] }) {
  return <ul className={styles.lessons}>{lessons.map(lesson => {
    const locked = lesson.locked || course.archived;
    const missing = lesson.assignments.some(task => !task.submitted);
    const state = lesson.locked ? 'locked' : missing ? 'missing' : lesson.done ? 'done' : lesson.id === course.current ? 'current' : 'missing';
    const Icon = state === 'done' ? CircleCheck : locked ? LockKeyhole : state === 'current' ? Play : BookOpen;
    const label = { locked: 'Qulflangan', done: 'Bajarilgan', current: 'Joriy', missing: 'Topshirilmagan' }[state];
    return <li key={lesson.id}>
      <div className={styles.lessonRow}>
        <Icon size={17} aria-hidden="true" />
        <div>{locked ? <strong>{lesson.title}</strong> : <Link href={lessonHref(lesson.id)}>{lesson.title}</Link>}
          <p>{formatDate(lesson.date)}</p>
        </div>
        <span className={styles.badge} data-state={state}>{course.archived && !lesson.done ? 'Arxiv' : label}</span>
      </div>
      {lesson.assignments.length > 0 && <div className={styles.lessonAssignments}><AssignmentList assignments={lesson.assignments} /></div>}
    </li>;
  })}</ul>;
}

export function Curriculum({ course }: { course: StudentCourse }) {
  const unassigned = course.lessons.filter(lesson => !lesson.moduleId);
  const modules = course.group.modules.map(module => ({
    ...module, lessons: course.lessons.filter(lesson => lesson.moduleId === module.id),
  })).filter(module => !course.archived || module.lessons.length);
  if (unassigned.length) modules.push({ id: 'unassigned', title: 'Modulga biriktirilmagan darslar', description: '', blocks: [], lessons: unassigned });
  return modules.length ? <div className={styles.modules}>{modules.map((module, index) => {
    const looseLessons = module.lessons.filter(lesson => !lesson.blockId);
    const blocks = module.blocks.map(block => ({
      ...block, lessons: module.lessons.filter(lesson => lesson.blockId === block.id),
    })).filter(block => !course.archived || block.lessons.length);
    return <details key={module.id} id={'module-'+module.id} open={index === 0 || module.lessons.some(lesson => lesson.id === course.current)}>
      <summary><Layers3 size={19} aria-hidden="true" /><span>{module.title}</span>
        <small>{module.lessons.filter(lesson => lesson.done).length}/{module.lessons.length} dars</small><ChevronDown size={17} aria-hidden="true" />
      </summary>
      <div className={styles.moduleBody}>
        {module.description && !course.archived && <p className={styles.description}>{module.description}</p>}
        {blocks.map(block => <section key={block.id} className={styles.block}>
          <h3>{block.title}</h3>
          {block.lessons.length ? <LessonList lessons={block.lessons} course={course} /> : <p className={styles.muted}>Blokka hali dars qo‘shilmagan.</p>}
        </section>)}
        {looseLessons.length > 0 && <section className={styles.block}>
          {blocks.length > 0 && <h3>Blokka biriktirilmagan darslar</h3>}
          <LessonList lessons={looseLessons} course={course} />
        </section>}
        {!blocks.length && !looseLessons.length && <p className={styles.muted}>Modulga hali dars qo‘shilmagan.</p>}
      </div>
    </details>;
  })}</div> : <p className={styles.empty}>Hozircha kurs xaritasida darslar yo‘q.</p>;
}
