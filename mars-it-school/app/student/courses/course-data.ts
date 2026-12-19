import { getPrisma } from '@/lib/db';
import { availableHomework } from '@/lib/course-structure';
import { homeworkStatus } from '@/lib/homework-shared';
import { today } from '@/lib/entities';
import { nextScheduledSlot,scheduledStartsForDay,slotTime } from '@/lib/play-schedule';
import { getStudentAccount } from '../data';

export const courseHref = (enrollmentId: string) => `/student/courses/${encodeURIComponent(enrollmentId)}`;
export const lessonHref = (lessonId: string) => `/student/lesson/${encodeURIComponent(lessonId)}`;
export const workHref = (homeworkId: string) => `/student/work#homework-${encodeURIComponent(homeworkId)}`;

const dayMs = 86_400_000;
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tashkent', dateStyle: 'short' });

function currentWeek(date: string) {
  const midnight = Date.parse(`${date}T00:00:00+05:00`);
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const start = midnight - ((weekday + 6) % 7) * dayMs;
  return { start: new Date(start), startDate: localDate.format(start), end: new Date(midnight + dayMs) };
}

export async function getStudentCourses(enrollmentId?: string) {
  const { id: studentId } = await getStudentAccount();
  const date = today();
  const now=Date.now();
  const week = currentWeek(date);
  return getPrisma().$transaction(async db => {
    const enrollments = await db.enrollment.findMany({
      where: { id: enrollmentId, studentId, joinedAt: { lte: date } },
      orderBy: [{ joinedAt: 'desc' }, { id: 'asc' }],
      select: {
        id: true, groupId: true, joinedAt: true, leftAt: true,
        group: { select: {
          name: true, schedule: true, lessonDurationMinutes: true, course: { select: { name: true, description: true } },
          teacher: { select: { firstName: true, lastName: true } },
          modules: { orderBy: { position: 'asc' }, select: {
            id: true, title: true, description: true,
            blocks: { orderBy: { position: 'asc' }, select: { id: true, title: true } },
          } },
        } },
        attendanceRecords: { where: { date: { lte: date } }, select: { id: true, date: true, status: true } },
        lessonCoins: { where: { date: { gte: week.startDate, lte: date } }, select: { amount: true, date: true } },
      },
    });
    if (!enrollments.length) return [];
    const lessons = await db.lesson.findMany({
      where: { OR: enrollments.map(item => ({
        groupId: item.groupId, date: { gte: item.joinedAt, lte: item.leftAt ?? undefined },
      })) },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      select: { id: true, groupId: true, date: true, title: true, moduleId: true, blockId: true,
        progress: { where: { enrollmentId: { in: enrollments.map(item => item.id) } }, select: { completedAt: true } },
      },
    });
    const active = enrollments.filter(item => !item.leftAt || item.leftAt >= date);
    const homework = await db.homework.findMany({
      where: { OR: active.map(item => ({ groupId: item.groupId, ...availableHomework(item.joinedAt, date) })) },
      orderBy: [{ kind: 'asc' }, { dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, groupId: true, lessonId: true, title: true, kind: true, dueDate: true,
        submissions: { where: { enrollmentId: { in: active.map(item => item.id) } }, select: { enrollmentId: true, status: true } },
      },
    });
    const weeklySubmissions = await db.homeworkSubmission.findMany({
      where: { enrollmentId: { in: enrollments.map(item => item.id) }, OR: [
        { submittedAt: { gte: week.start, lt: week.end } },
        { reviewedAt: { gte: week.start, lt: week.end } },
      ] },
      select: { enrollmentId: true, submittedAt: true, reviewedAt: true, coins: true },
    });

    return enrollments.map(item => {
      const archived = Boolean(item.leftAt && item.leftAt < date);
      const withinEnrollment = (value: string) => value >= item.joinedAt && (!item.leftAt || value <= item.leftAt);
      const attendance = item.attendanceRecords.filter(record => withinEnrollment(record.date));
      const present = new Set(attendance.filter(record => ['PRESENT', 'LATE'].includes(record.status)).map(record => record.date));
      const assignments = homework.filter(task => task.groupId === item.groupId).map(task => {
        const status = homeworkStatus(task.submissions.find(record => record.enrollmentId === item.id)?.status, task.dueDate, date);
        return { ...task, status, submitted: status === 'PENDING' || status === 'ACCEPTED' };
      });
      const courseLessons = lessons.filter(lesson => lesson.groupId === item.groupId).map(lesson => ({
        ...lesson, locked: lesson.date > date, done: lesson.date <= date && (present.has(lesson.date) || Boolean(lesson.progress[0]?.completedAt)),
        assignments: assignments.filter(task => task.lessonId === lesson.id),
      }));
      const submissions = weeklySubmissions.filter(record => record.enrollmentId === item.id);
      const duringWeek = (timestamp: Date) => timestamp >= week.start && timestamp < week.end && withinEnrollment(localDate.format(timestamp));
      const weekAttendance = attendance.filter(record => record.date >= week.startDate);
      const upcoming=courseLessons.filter(lesson=>lesson.date>=date&&!lesson.done).flatMap(lesson=>{
        const starts=scheduledStartsForDay(item.group.schedule,item.group.lessonDurationMinutes,lesson.date);
        const start=starts.find(slot=>Date.parse(lesson.date+'T'+slotTime(slot)+':00+05:00')>=now);
        return starts.length&&start===undefined?[]:[{...lesson,time:start===undefined?null:slotTime(start)}];
      });
      const next=archived?null:nextScheduledSlot(item.group.schedule,item.group.lessonDurationMinutes,item.leftAt,now);
      const planned=next&&!upcoming.some(lesson=>lesson.date===next.date&&lesson.time===next.time)?next:null;
      const agenda=[
        ...upcoming.map(lesson=>({key:lesson.id,id:lesson.id,title:lesson.title,date:lesson.date,time:lesson.time,locked:lesson.locked})),
        ...(planned?[{key:'schedule:'+planned.date,id:null,title:'Jadvaldagi dars',date:planned.date,time:planned.time,locked:false}]:[]),
      ].sort((a,b)=>a.date.localeCompare(b.date)||(a.time??'99:99').localeCompare(b.time??'99:99')).slice(0,3);
      return {
        ...item, archived, attendance, date, weekStart: week.startDate, lessons: courseLessons,
        current: courseLessons.find(lesson => !lesson.locked && !lesson.done)?.id,
        completed: courseLessons.filter(lesson => lesson.done).length,
        pending: assignments.filter(task => !task.submitted),
        general: assignments.filter(task => !task.lessonId),
        upcoming: agenda,
        weekly: {
          lessons: courseLessons.filter(lesson => lesson.done &&
            (lesson.date >= week.startDate || (lesson.progress[0]?.completedAt && duringWeek(lesson.progress[0].completedAt)))).length,
          assignments: submissions.filter(record => duringWeek(record.submittedAt)).length,
          present: weekAttendance.filter(record => present.has(record.date)).length,
          attendance: weekAttendance.length,
          coins: item.lessonCoins.filter(record => withinEnrollment(record.date)).reduce((total, record) => total + record.amount, 0)
            + submissions.reduce((total, record) => total + (record.reviewedAt && duringWeek(record.reviewedAt) ? record.coins : 0), 0),
        },
      };
    });
  }, { isolationLevel: 'RepeatableRead' });
}

export type StudentCourse = Awaited<ReturnType<typeof getStudentCourses>>[number];
