import { statuses } from '@/lib/entities';
import { redirect } from 'next/navigation';
import { PageHeading, RecordTable } from '../ui';
import base from '../student.module.css';
import { CourseCard } from './course-components';
import { getStudentCourses,courseHref } from './course-data';
import styles from './courses.module.css';

export default async function CoursesPage({searchParams}:{searchParams:Promise<{group?:string}>}) {
  const [courses,query]=await Promise.all([getStudentCourses(),searchParams]);
  const selected=courses.find(item=>item.groupId===query.group);
  if(selected)redirect(courseHref(selected.id));
  const active = courses.filter(course => !course.archived);
  const archived = courses.filter(course => course.archived);
  const attendance = courses.flatMap(course => course.attendance.map(record => ({ ...record, group: course.group.name })))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return <div className={base.pageStack}>
    <PageHeading title="Kurslarim" />
    <section className={styles.section} aria-labelledby="active-courses">
      <h2 id="active-courses">Faol kurslar</h2>
      {active.length ? <div className={styles.grid}>{active.map(course => <CourseCard key={course.id} course={course} />)}</div>
        : <p className={`${base.card} ${styles.empty}`}>Hozircha faol kursga biriktirilmagansiz.</p>}
    </section>
    <section className={styles.section} aria-labelledby="archived-courses">
      <h2 id="archived-courses">Tugatilgan kurslar</h2>
      {archived.length ? <div className={styles.grid}>{archived.map(course => <CourseCard key={course.id} course={course} />)}</div>
        : <p className={`${base.card} ${styles.empty}`}>Hozircha yakunlangan guruhlar yo‘q.</p>}
    </section>
    <RecordTable id="davomat" title="Davomat" columns={['Sana', 'Guruh', 'Holat']} empty="Hozircha davomat yozuvlari yo‘q."
      rows={attendance.map(record => ({ id: record.id, cells: [
        record.date, record.group, <span className={base.status} data-status={record.status}>{statuses[record.status] ?? record.status}</span>,
      ] }))} />
  </div>;
}
