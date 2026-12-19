import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';
import { homeworkKinds } from './course-structure.ts';
import { homeworkReview, reviewHomework } from './homework.ts';
import { lockWallet } from './gamification.ts';
export { homeworkUrl, submitHomework } from './homework.ts';

const id = z.string().min(1).max(160);
export const classroomDate = z.iso.date();
const title = z.string().trim().min(1).max(160);
const coins = z.number().int().min(0).max(10000);
const enrollment = { groupId: id, enrollmentId: id };
const classroomAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('module'), groupId: id, moduleId: id.optional(), title, description: z.string().trim().max(4000).default('') }),
  z.object({ action: z.literal('block'), groupId: id, moduleId: id, blockId: id.optional(), title }),
  z.object({ action: z.literal('attendance'), ...enrollment, date: classroomDate, status: z.enum(['PRESENT', 'ABSENT']) }),
  z.object({ action: z.literal('coins'), ...enrollment, date: classroomDate, amount: coins }),
  z.object({ action: z.literal('lesson'), groupId: id, lessonId: id.optional(), date: classroomDate, title, notes: z.string().trim().max(4000),
    placement: z.string().max(166).regex(/^(?:(?:module|block):.+)?$/).optional() }),
  z.object({ action: z.literal('homework'), groupId: id, title, instructions: z.string().trim().min(1).max(8000),
    dueDate: z.union([classroomDate, z.literal('')]), kind: z.enum(homeworkKinds).default('HOMEWORK'),
    lessonId: z.union([id, z.literal('')]).optional(), example: z.string().trim().max(4000).default(''),
    criteria: z.string().trim().max(4000).default(''), maxCoins: coins.default(10000),
    checklist: z.string().max(4000).default('').transform(value => value.split(/\r?\n/).map(line => line.trim()).filter(Boolean))
      .pipe(z.array(z.string().max(200)).max(20)) }),
  homeworkReview,
]);

type ClassroomActor={role:'ADMIN'}|{role:'TEACHER';teacherId:string};

export async function writeClassroom(actor: ClassroomActor, input: unknown) {
  const parsed = classroomAction.safeParse(input);
  if (!parsed.success) throw new MutationError('Kiritilgan ma’lumotlarni tekshiring.');
  const data = parsed.data;
  if(actor.role==='ADMIN'&&!['module','block','lesson','attendance'].includes(data.action)){
    throw new MutationError('Bu amal Ta’lim bo‘limida mavjud emas.',403);
  }
  return getPrisma().$transaction(async db => {
    const lock = ['module','block','lesson'].includes(data.action) ? Prisma.sql`FOR NO KEY UPDATE` : Prisma.sql`FOR SHARE`;
    const owner=actor.role==='TEACHER'?Prisma.sql`AND "teacherId" = ${actor.teacherId}`:Prisma.empty;
    const [group] = await db.$queryRaw<{id: string}[]>`
      SELECT "id" FROM "Group" WHERE "id" = ${data.groupId} ${owner} ${lock}
    `;
    if (!group) throw new MutationError('Guruh topilmadi.', 404);

    switch (data.action) {
      case 'module': {
        const groupId = group.id;
        if(data.moduleId){
          const updated=await db.courseModule.updateMany({where:{id:data.moduleId,groupId},data:{title:data.title,description:data.description}});
          if(!updated.count)throw new MutationError('Modul bu guruhda topilmadi.',404);
          break;
        }
        const { _max } = await db.courseModule.aggregate({ where: { groupId }, _max: { position: true } });
        await db.courseModule.create({
          data: { groupId, title: data.title, description: data.description, position: (_max.position ?? 0) + 1 },
        });
        break;
      }
      case 'block': {
        const { moduleId } = data;
        const groupId = group.id;
        if (!await db.courseModule.findUnique({ where: { id: moduleId, groupId }, select: { id: true } })) {
          throw new MutationError('Modul bu guruhda topilmadi.', 404);
        }
        if(data.blockId){
          const updated=await db.courseBlock.updateMany({where:{id:data.blockId,moduleId,groupId},data:{title:data.title}});
          if(!updated.count)throw new MutationError('Blok bu modulda topilmadi.',404);
          break;
        }
        const { _max } = await db.courseBlock.aggregate({ where: { moduleId, groupId }, _max: { position: true } });
        await db.courseBlock.create({ data: { moduleId, groupId, title: data.title, position: (_max.position ?? 0) + 1 } });
        break;
      }
      case 'attendance':
      case 'coins': {
        const { enrollmentId, date } = data;
        const [record] = await db.$queryRaw<{studentId: string; joinedAt: string; leftAt: string | null}[]>`
          SELECT "studentId", "joinedAt", "leftAt" FROM "Enrollment"
          WHERE "id" = ${enrollmentId} AND "groupId" = ${group.id} FOR SHARE
        `;
        if (!record) throw new MutationError('O‘quvchi bu guruhda topilmadi.', 404);
        if (date > today() || date < record.joinedAt || (record.leftAt && date > record.leftAt)) {
          throw new MutationError('O‘quvchining guruhga biriktirilgan davridagi o‘tgan yoki bugungi sanani tanlang.', 409);
        }
        if (data.action === 'attendance') {
          await db.attendance.upsert({
            where: { enrollmentId_date: { enrollmentId, date } },
            create: { enrollmentId, date, status: data.status },
            update: { status: data.status }
          });
        } else {
          await lockWallet(db, record.studentId);
          await db.lessonCoin.upsert({
            where: { enrollmentId_date: { enrollmentId, date } },
            create: { enrollmentId, date, amount: data.amount },
            update: { amount: data.amount }
          });
        }
        break;
      }
      case 'lesson': {
        const { date, title, notes, placement,lessonId } = data;
        let location: { moduleId: string | null; blockId: string | null } | undefined;
        if (placement === '') location = { moduleId: null, blockId: null };
        else if (placement?.startsWith('module:')) {
          const moduleId = placement.slice(7);
          const module = await db.courseModule.findUnique({ where: { id: moduleId, groupId: group.id }, select: { id: true } });
          if (!module) throw new MutationError('Modul bu guruhda topilmadi.', 404);
          location = { moduleId, blockId: null };
        } else if (placement?.startsWith('block:')) {
          const blockId = placement.slice(6);
          const block = await db.courseBlock.findUnique({ where: { id: blockId, groupId: group.id }, select: { moduleId: true } });
          if (!block) throw new MutationError('Blok bu guruhda topilmadi.', 404);
          location = { moduleId: block.moduleId, blockId };
        }
        const key={groupId:group.id,date};
        if(lessonId){
          const previous=await db.lesson.findUnique({where:{id:lessonId,groupId:group.id},select:{date:true}});
          if(!previous)throw new MutationError('Dars bu guruhda topilmadi.',404);
          if(previous.date!==date){
            if(previous.date<=today()||date<=today())throw new MutationError('Boshlangan yoki o‘tgan dars sanasini ko‘chirib bo‘lmaydi.',409);
            if(await db.lesson.findUnique({where:{groupId_date:key},select:{id:true}}))throw new MutationError('Bu sanada dars mavjud.',409);
          }
          await db.lesson.update({where:{id:lessonId,groupId:group.id},data:{date,title,notes,...location}});
          break;
        }
        if(actor.role==='ADMIN'){
          if(await db.lesson.findUnique({where:{groupId_date:key},select:{id:true}}))throw new MutationError('Bu sanada dars mavjud. Mavjud darsni tahrirlang.',409);
          await db.lesson.create({data:{...key,title,notes,...location}});
          break;
        }
        await db.lesson.upsert({
          where: { groupId_date: key },
          create: { ...key,title,notes,...location },
          update: { title, notes, ...location }
        });
        break;
      }
      case 'homework': {
        const lessonId = data.lessonId || null;
        if (lessonId && !await db.lesson.findUnique({ where: { id: lessonId, groupId: group.id }, select: { id: true } })) {
          throw new MutationError('Dars bu guruhda topilmadi.', 404);
        }
        await db.homework.create({
          data: { groupId: group.id, title: data.title, instructions: data.instructions, dueDate: data.dueDate || null,
            kind: data.kind, lessonId, example: data.example, criteria: data.criteria, maxCoins: data.maxCoins, checklist: data.checklist }
        });
        break;
      }
      case 'review':
        await reviewHomework(db, data);
        break;
    }
  });
}

export function classroomRoster(teacherId: string, groupId: string, date: string) {
  return getPrisma().$transaction(async db => {
    const group = await db.group.findUnique({
      where: { id: groupId, teacherId },
      select: {
        lessons: { where: { date }, select: { title: true } },
        enrollmentRecords: {
          where: { joinedAt: { lte: date }, OR: [{ leftAt: null }, { leftAt: { gte: date } }] },
          orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }, { id: 'asc' }],
          select: {
            id: true,
            student: { select: { firstName: true, lastName: true } },
            attendanceRecords: { where: { date }, select: { status: true } },
            lessonCoins: { where: { date }, select: { amount: true } }
          }
        }
      }
    });
    if (!group) return null;
    const ids = group.enrollmentRecords.map(record => record.id);
    const lessonTotals = await db.lessonCoin.groupBy({
      by: ['enrollmentId'], where: { enrollmentId: { in: ids } }, _sum: { amount: true }
    });
    const homeworkTotals = await db.homeworkSubmission.groupBy({
      by: ['enrollmentId'], where: { enrollmentId: { in: ids } }, _sum: { coins: true }
    });
    const fromLessons = new Map(lessonTotals.map(row => [row.enrollmentId, row._sum.amount ?? 0]));
    const fromHomework = new Map(homeworkTotals.map(row => [row.enrollmentId, row._sum.coins ?? 0]));
    return {
      lessonTitle: group.lessons[0]?.title,
      students: group.enrollmentRecords.map(record => ({
        id: record.id,
        name: `${record.student.firstName} ${record.student.lastName}`,
        attendance: record.attendanceRecords[0]?.status,
        coins: record.lessonCoins[0]?.amount ?? 0,
        total: (fromLessons.get(record.id) ?? 0) + (fromHomework.get(record.id) ?? 0)
      }))
    };
  }, { isolationLevel: 'RepeatableRead' });
}
