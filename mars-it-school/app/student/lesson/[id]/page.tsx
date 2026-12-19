import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BookOpen, CircleCheck } from 'lucide-react';
import { getPrisma } from '@/lib/db';
import { today } from '@/lib/entities';
import { getStudentAccount } from '../../data';
import { CompletionForm, RatingForm } from '../../learning-controls';
import { courseHref } from '../../courses/course-data';
import { getStudentHomework } from '../../learning';
import { HomeworkCard } from '../../homework-card';
import { PageHeading } from '../../ui';
import styles from '../../learning.module.css';
import base from '../../student.module.css';

export default async function StudentLesson({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, student] = await Promise.all([params, getStudentAccount()]);
  const date = today();
  const db = getPrisma();
  const lesson = await db.lesson.findUnique({
    where: { id, date: { lte: date } },
    select: { id: true, groupId: true, title: true, notes: true, date: true,
      group: { select: { course: { select: { name: true } } } }, module: { select: { title: true } },
    },
  });
  if (!lesson) notFound();
  const enrollment = await db.enrollment.findUnique({
    where: { studentId_groupId: { studentId: student.id, groupId: lesson.groupId },
      joinedAt: { lte: lesson.date }, OR: [{ leftAt: null }, { leftAt: { gte: date } }] },
    select: { id: true, lessonProgress: { where: { lessonId: id }, select: { completedAt: true, rating: true } },
      attendanceRecords: { where: { date: lesson.date, status: { in: ['PRESENT', 'LATE'] } }, select: { id: true } },
    },
  });
  if (!enrollment) notFound();
  const homework = await getStudentHomework(id);
  const progress = enrollment.lessonProgress[0];
  const completed = Boolean(progress?.completedAt || enrollment.attendanceRecords.length);

  return <div className={base.pageStack}>
    <Link className={base.textLink} href={`${courseHref(enrollment.id)}#kurs-xaritasi`}>
      <ArrowLeft size={16} aria-hidden="true" /> Kurs xaritasiga qaytish
    </Link>
    <PageHeading title={lesson.title} description={[lesson.group.course.name, lesson.module?.title, lesson.date].filter(Boolean).join(' · ')} />
    <section className={`${base.card} ${styles.panel}`}>
      <h2 className={styles.panelTitle}><BookOpen size={19} aria-hidden="true" /> Dars materiali</h2>
      <p className={styles.prewrap}>{lesson.notes.trim() || 'Ustoz bu dars uchun hali material qo‘shmagan.'}</p>
      {completed ? <p className={styles.complete}><CircleCheck size={17} aria-hidden="true" /> Bajarilgan</p>
        : lesson.notes.trim() ? <CompletionForm lessonId={lesson.id} /> : null}
    </section>
    {homework.map(item => <HomeworkCard key={item.id} item={item} />)}
    <section className={`${base.card} ${styles.panel}`}>
      <h2 className={styles.panelTitle}>Darsni baholash</h2>
      <RatingForm lessonId={lesson.id} rating={progress?.rating ?? null} />
    </section>
  </div>;
}
