import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BookOpen, CalendarDays, ClipboardList, Layers3, TrendingUp } from 'lucide-react';
import { studentHref } from '../../navigation';
import { PageHeading } from '../../ui';
import base from '../../student.module.css';
import { AssignmentList, CourseMeta, CourseProgress, Curriculum, formatDate, WeeklyResults } from '../course-components';
import { getStudentCourses, lessonHref } from '../course-data';
import styles from '../courses.module.css';

export default async function CourseDetail({ params }: { params: Promise<{ id: string }> }) {
  const [course] = await getStudentCourses((await params).id);
  if (!course) notFound();
  return <div className={base.pageStack}>
    <Link className={base.textLink} href={studentHref('courses')}><ArrowLeft size={16} aria-hidden="true" /> Kurslarimga qaytish</Link>
    <PageHeading title={course.group.course.name} description={course.group.name} />
    <section className={`${base.card} ${styles.panel}`}>
      <h2><BookOpen size={20} aria-hidden="true" /> Kurs haqida</h2>
      {course.archived && course.leftAt && <p className={styles.muted}>Guruhdagi o‘qish {formatDate(course.leftAt)} kuni yakunlangan. Bu yerda darslar tarixi ko‘rinadi.</p>}
      <CourseMeta course={course} />
      {course.group.course.description && <p className={styles.description}>{course.group.course.description}</p>}
      <CourseProgress done={course.completed} total={course.lessons.length} />
    </section>
    <div className={styles.columns}>
      <div className={styles.section}>
        <section className={`${base.card} ${styles.panel}`} id="kurs-xaritasi">
          <h2><Layers3 size={20} aria-hidden="true" /> Kurs xaritasi</h2>
          <Curriculum course={course} />
        </section>
        {!course.archived && course.general.length > 0 && <section className={`${base.card} ${styles.panel}`}>
          <h2><ClipboardList size={20} aria-hidden="true" /> Guruh uchun umumiy topshiriqlar</h2>
          <AssignmentList assignments={course.general} />
        </section>}
      </div>
      <aside className={styles.section} aria-label="Dars jadvali va natijalar">
        <section className={`${base.card} ${styles.panel}`}>
          <h2><TrendingUp size={20} aria-hidden="true" /> Haftalik natijalar</h2>
          <p className={styles.muted}>{formatDate(course.weekStart)} – {formatDate(course.date)}</p>
          <WeeklyResults course={course} />
        </section>
        {!course.archived && <>
          <section className={`${base.card} ${styles.panel}`}>
            <h2><CalendarDays size={20} aria-hidden="true" /> Yaqin darslar</h2>
            {course.upcoming.length ? <ul className={styles.upcoming}>{course.upcoming.map(lesson => <li key={lesson.key}>
              {lesson.locked||!lesson.id ? <strong>{lesson.title}</strong> : <Link href={lessonHref(lesson.id)}>{lesson.title}</Link>}
              <p>{formatDate(lesson.date)}{lesson.time&&' · '+lesson.time}{lesson.locked && ' · Qulflangan'}</p>
            </li>)}</ul> : <p className={styles.muted}>Yaqin darslar hali belgilanmagan.</p>}
          </section>
          <section className={`${base.card} ${styles.panel}`}>
            <h2><ClipboardList size={20} aria-hidden="true" /> Topshirilmagan vazifalar</h2>
            {course.pending.length ? <AssignmentList assignments={course.pending} />
              : <p className={styles.muted}>Topshirilmagan vazifalar yo‘q.</p>}
          </section>
        </>}
      </aside>
    </div>
  </div>;
}
