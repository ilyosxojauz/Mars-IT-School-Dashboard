import { getPrisma } from '@/lib/db';
import { availableHomework } from '@/lib/course-structure';
import { today } from '@/lib/entities';
import { groupRankings } from '@/lib/student-profile';
import { readAvatar } from '@/lib/student-avatar';
import { nextScheduledSlot } from '@/lib/play-schedule';
import { getStudentAccount } from './data';

export async function getLearningDashboard(groupId?: string) {
  const student = await getStudentAccount();
  const db = getPrisma();
  const date = today();
  const activeDates = { joinedAt: { lte: date }, OR: [{ leftAt: null }, { leftAt: { gte: date } }] };
  const enrollments = await db.enrollment.findMany({
    where: { studentId: student.id, ...activeDates },
    orderBy: [{ joinedAt: 'desc' }, { id: 'asc' }],
    select: { id: true, groupId: true, joinedAt: true, leftAt: true, learningLevel: true, group: { select: { name: true } } },
  });
  const enrollment = enrollments.find(item => item.groupId === groupId) ?? enrollments.at(0);
  if (!enrollment) return { student, enrollments, enrollment: undefined } as const;
  const [group, attendance, feedback, quickHomework] = await db.$transaction([
    db.group.findUniqueOrThrow({
      where: { id: enrollment.groupId },
      select: {
        name: true, schedule: true, lessonDurationMinutes: true, course: { select: { name: true, description: true } },
        modules: { orderBy: { position: 'asc' }, select: { id: true, title: true, description: true } },
        lessons: {
          where: { date: { gte: enrollment.joinedAt, lte: enrollment.leftAt ?? undefined } }, orderBy: { date: 'asc' },
          select: { id: true, date: true, title: true, moduleId: true,
            progress: { where: { enrollmentId: enrollment.id }, select: { completedAt: true, rating: true } } },
        },
        enrollmentRecords: {
          where: activeDates, orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }, { id: 'asc' }],
          select: { student: { select: { id: true, firstName: true, lastName: true, profile: { select: { avatar: true } },
            avatarProduct: { select: { tone: true } } } } },
        },
        supplementalLessons: {
          where: { startsAt: { gte: new Date() } }, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 3,
          select: { id: true, title: true, startsAt: true, location: true },
        },
      },
    }),
    db.attendance.findMany({
      where: { enrollmentId: enrollment.id, date: { lte: date }, status: { in: ['PRESENT', 'LATE'] } },
      select: { date: true },
    }),
    db.homeworkAttempt.findFirst({
      where: { enrollmentId: enrollment.id, reviewedAt: { not: null }, feedback: { not: '' } },
      orderBy: [{ reviewedAt: 'desc' }, { id: 'asc' }],
      select: { feedback: true, grade: true, reviewedAt: true, submission: { select: { homework: { select: { title: true } } } } },
    }),
    db.homework.findMany({
      where: { groupId: enrollment.groupId, OR: [{ dueDate: null }, { dueDate: { gte: date } }],
        AND: availableHomework(enrollment.joinedAt, date),
        submissions: { none: { enrollmentId: enrollment.id, status: { in: ['PENDING', 'ACCEPTED'] } } } },
      orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }], take: 3,
      select: { id: true, title: true },
    }),
  ], { isolationLevel: 'RepeatableRead' });

  const ranking = (await groupRankings([enrollment.groupId])).slice(0, 3);
  const members = group.enrollmentRecords.map(({ student: member }) => ({
    id: member.id, firstName: member.firstName, lastName: member.lastName,
    avatar: readAvatar(member.profile?.avatar, member.avatarProduct?.tone),
  }));

  const present = new Set(attendance.map(item => item.date));
  const lessons = group.lessons.map(lesson => ({
    ...lesson, locked: lesson.date > date,
    done: lesson.date <= date && (present.has(lesson.date) || Boolean(lesson.progress[0]?.completedAt)),
  }));
  const current = lessons.find(lesson => !lesson.done && !lesson.locked);
  const next = lessons.find(lesson => lesson.locked);
  const target = current ?? next ?? lessons.at(-1);
  const reviewLesson = target && !target.locked ? target : lessons.findLast(lesson => !lesson.locked);
  const completed = lessons.filter(lesson => lesson.done).length;
  const unassigned = lessons.filter(lesson => !lesson.moduleId);
  const modules = group.modules.map(module => ({ ...module, lessons: lessons.filter(lesson => lesson.moduleId === module.id) }));
  if (unassigned.length) modules.push({ id: 'unassigned', title: 'Modulga biriktirilmagan darslar', description: '', lessons: unassigned });

  return {
    student, enrollments, enrollment, group, ranking, members, lessons, current, target, reviewLesson,
    completed, modules, feedback, quickHomework,
    nextSchedule: nextScheduledSlot(group.schedule,group.lessonDurationMinutes,enrollment.leftAt),
  } as const;
}

export async function getStudentHomework(lessonId?: string) {
  const student = await getStudentAccount();
  const date = today();
  const enrollments = await getPrisma().enrollment.findMany({
    where: { studentId: student.id, joinedAt: { lte: date } },
    select: { id: true, groupId: true, joinedAt: true, leftAt: true, group: { select: { name: true } } },
  });
  const active = enrollments.filter(item => !item.leftAt || item.leftAt >= date);
  const ids = enrollments.map(item => item.id);
  const groups = new Map(enrollments.map(item => [item.groupId, item]));
  const homework = await getPrisma().homework.findMany({
    where: { lessonId, OR: [
      ...active.map(enrollment => ({ groupId: enrollment.groupId, ...availableHomework(enrollment.joinedAt, date) })),
      { submissions: { some: { enrollmentId: { in: ids } } } },
    ] },
    orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
    select: { id: true, groupId: true, title: true, instructions: true, dueDate: true, kind: true, example: true,
      criteria: true, maxCoins: true, checklist: true, lesson: { select: { date: true } },
      checklists: { where: { enrollmentId: { in: ids } }, select: { checked: true } },
      submissions: { where: { enrollmentId: { in: ids } },
        select: { status: true, attempts: { orderBy: { number: 'desc' }, select: {
          id: true, number: true, submittedAt: true, status: true, content: true, url: true,
          reviewedAt: true, grade: true, feedback: true, coins: true, file: { select: { name: true, size: true } },
        } } },
      },
    },
  });
  return homework.map(item => {
    const group = groups.get(item.groupId);
    const writable = Boolean(group && (!group.leftAt || group.leftAt >= date)
      && (!item.lesson || (item.lesson.date >= group.joinedAt && item.lesson.date <= date)));
    return { ...item, groupName: group?.group.name, writable, date };
  });
}
