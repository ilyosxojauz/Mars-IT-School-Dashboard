import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { credentials } from './account-input.ts';
import { createAccount } from './accounts.ts';
import { insert, remove, transaction, update, type Connection, type Value } from './db.ts';
import { today, type Entity } from './entities.ts';
import { schemas } from './validation.ts';

export class MutationError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
const envelope = z.object({ id:z.string().min(1).max(160).optional(), data:z.unknown().optional(), requestId:z.uuid().optional() });

async function checkCapacity(db:Connection, groupId:string, newCapacity?:number) {
  const [group] = await db.query('SELECT * FROM "Group" WHERE "id" = ?',groupId);
  if (!group) throw new MutationError('Tanlangan guruh topilmadi.',404);
  const [active] = await db.query('SELECT COUNT(*) AS count FROM "Enrollment" WHERE "groupId" = ? AND "leftAt" IS NULL',groupId);
  const count = Number(active.count);
  if (newCapacity === undefined && count >= Number(group.capacity)) throw new MutationError('Guruhda bo‘sh joy qolmagan.',409);
  if (newCapacity !== undefined && count > newCapacity) throw new MutationError('Sig‘im faol o‘quvchilar sonidan kichik bo‘lishi mumkin emas.',409);
}

async function confirmedTotal(db:Connection, invoiceId:string, excludedId = '') {
  const rows = await db.query('SELECT "amount" FROM "Payment" WHERE "invoiceId" = ? AND "status" = ? AND "id" <> ?',invoiceId,'CONFIRMED',excludedId);
  return rows.reduce((sum,row) => sum + BigInt(row.amount ?? 0),0n);
}

async function reservePayment(db:Connection, requestId:string, values:Record<string,Value>){
  const paymentId=randomUUID();
  const payload=JSON.stringify([values.invoiceId,values.amount,values.paidAt,values.method,values.status]);
  const inserted=await db.run(
    'INSERT INTO "PaymentRequest" ("id","paymentId","payload") VALUES (CAST(? AS UUID),?,?) ON CONFLICT ("id") DO NOTHING',
    requestId,paymentId,payload,
  );
  if(inserted)return {paymentId,replay:false};
  const [request]=await db.query('SELECT "paymentId","payload" FROM "PaymentRequest" WHERE "id"=CAST(? AS UUID)',requestId);
  if(!request)throw Error('Payment request serialization conflict');
  if(request.payload!==payload)throw new MutationError('Bu so‘rov raqami boshqa to‘lov ma’lumotlari bilan ishlatilgan.',409);
  return {paymentId:String(request.paymentId),replay:true};
}

export async function mutate(entity:Entity, method:string, input:unknown, teacherId?:string) {
  const request = envelope.safeParse(input);
  if (!request.success) throw new MutationError('So‘rov ma’lumotlari yaroqsiz.');
  const { data } = request.data;
  const id = method === 'POST' ? undefined : request.data.id;
  if (method !== 'POST' && !id) throw new MutationError('Yozuv ID raqami kerak.');
  const parsed = method === 'DELETE' ? undefined : schemas[entity].safeParse(data);
  if (parsed && !parsed.success) {
    const issue = parsed.error.issues[0];
    throw new MutationError(issue.message);
  }
  const values:Record<string,Value> = parsed?.data ?? {};
  if(entity==='groups'&&values.lessonDurationMinutes===undefined)delete values.lessonDurationMinutes;
  const profile=method==='POST'&&(entity==='students'||entity==='teachers')
    ? z.object({username:z.string().optional(),password:z.string().optional()}).safeParse(data)
    : undefined;
  if (profile&&!profile.success) throw new MutationError(profile.error.issues[0].message);
  const account=profile?.success&&(profile.data.username||profile.data.password)?credentials.safeParse(profile.data):null;
  if (account&&!account.success) throw new MutationError(account.error.issues[0].message);
  try {
    return await transaction(async db => {
      const reservation=entity==='payments'&&method==='POST'&&request.data.requestId?
        await reservePayment(db,request.data.requestId,values):null;
      if(reservation?.replay)return reservation.paymentId;
      if (teacherId) {
        if (entity!=='attendance') throw new MutationError('Ruxsat yo‘q.',403);
        if (id) {
          const [existing]=await db.query(
            'SELECT a."id" FROM "Attendance" a JOIN "Enrollment" e ON e."id"=a."enrollmentId" JOIN "Group" g ON g."id"=e."groupId" WHERE a."id"=? AND g."teacherId"=? FOR SHARE OF g',
            id,teacherId);
          if (!existing) throw new MutationError('Davomat yozuvi topilmadi.',404);
        }
        if (method!=='DELETE') {
          const [allowed]=await db.query(
            'SELECT e."id" FROM "Enrollment" e JOIN "Group" g ON g."id"=e."groupId" WHERE e."id"=? AND g."teacherId"=? FOR SHARE OF g',
            values.enrollmentId,teacherId);
          if (!allowed) throw new MutationError('Guruh tarkibida yozuv topilmadi.',404);
        }
      }
      if (method === 'DELETE' && id) {
        const count = entity === 'enrollments'
          ? await db.run('UPDATE "Enrollment" SET "leftAt" = ?, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ? AND "leftAt" IS NULL',today(),id)
          : await remove(db,entity,id);
        if (!count) throw new MutationError('Yozuv topilmadi.',404);
        return id;
      }
      if (entity === 'groups' && method === 'PATCH' && id) await checkCapacity(db,id,Number(values.capacity));
      if (entity === 'enrollments') {
        if (String(values.joinedAt) > today()) throw new MutationError('Biriktirish sanasi kelajakda bo‘lishi mumkin emas.');
        if (id) {
          const [existing]=await db.query('SELECT * FROM "Enrollment" WHERE "id"=?',id);
          if (!existing) throw new MutationError('Yozuv topilmadi.',404);
          if (values.groupId!==existing.groupId || values.studentId!==existing.studentId) {
            throw new MutationError('O‘quvchi yoki guruhni o‘zgartirish uchun yangi biriktirish yarating.',409);
          }
          const [earlier]=await db.query('SELECT "id" FROM "Attendance" WHERE "enrollmentId"=? AND "date"<? LIMIT 1',id,values.joinedAt);
          if (earlier || (existing.leftAt && String(values.joinedAt)>String(existing.leftAt))) {
            throw new MutationError('Biriktirish sanasi avvalgi davomat yoki chiqish sanasidan keyin bo‘lishi mumkin emas.',409);
          }
          await update(db,entity,id,{joinedAt:values.joinedAt});
          return id;
        }
        await checkCapacity(db,String(values.groupId));
        const [existing] = await db.query('SELECT * FROM "Enrollment" WHERE "studentId" = ? AND "groupId" = ?',values.studentId,values.groupId);
        if (existing?.leftAt) {
          await update(db,entity,existing.id,{leftAt:null});
          return existing.id;
        }
      }
      if (entity === 'attendance') {
        const [enrollment] = await db.query('SELECT * FROM "Enrollment" WHERE "id" = ?',values.enrollmentId);
        const date = String(values.date);
        if (!enrollment || date < String(enrollment.joinedAt) || (enrollment.leftAt && date > String(enrollment.leftAt))) {
          throw new MutationError('O‘quvchi tanlangan sanada shu guruhga biriktirilgan bo‘lishi kerak.',409);
        }
        if (date > today()) throw new MutationError('Kelajakdagi sana uchun davomat qo‘yib bo‘lmaydi.');
      }
      if (entity === 'payments' && values.status === 'CONFIRMED') {
        const invoiceId = String(values.invoiceId);
        const [invoice] = await db.query('SELECT * FROM "Invoice" WHERE "id" = ?',invoiceId);
        if (!invoice) throw new MutationError('Hisob-faktura topilmadi.',404);
        if (await confirmedTotal(db,invoiceId,id) + BigInt(values.amount ?? 0) > BigInt(invoice.amountDue ?? 0)) {
          throw new MutationError('Tasdiqlangan to‘lovlar hisob summasidan oshib ketadi.',409);
        }
      }
      if (entity === 'invoices' && id && await confirmedTotal(db,id) > BigInt(values.amountDue ?? 0)) {
        throw new MutationError('Hisob summasi tasdiqlangan to‘lovlardan kichik bo‘lishi mumkin emas.',409);
      }
      if (method === 'POST') {
        const created=await insert(db,entity,values,reservation?.paymentId);
        if (account&&account.success) await createAccount(db,account.data.username,account.data.password,entity==='teachers'?'TEACHER':'STUDENT',created);
        return created;
      }
      if (!id || !await update(db,entity,id,values)) throw new MutationError('Yozuv topilmadi.',404);
      return id;
    });
  } catch (error) {
    const detail = String(error) + JSON.stringify(error);
    if (/foreign key|P2003|23503|787/i.test(detail)) throw new MutationError(method === 'DELETE' ? 'Bu yozuv boshqa ma’lumotlarga bog‘langan. Avval bog‘langan yozuvlarni tahrirlang yoki o‘chiring.' : 'Tanlangan bog‘liq yozuv topilmadi. Ro‘yxatni yangilang.',409);
    if (/unique constraint|P2002|23505|2067/i.test(detail)) throw new MutationError('Bu ma’lumot bazada allaqachon mavjud.',409);
    throw error;
  }
}


