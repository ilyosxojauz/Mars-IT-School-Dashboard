import { z } from 'zod';
const text = z.string().trim().min(1, 'Majburiy maydon.').max(160);
const optional = z.string().trim().max(160).transform(s => s || null);
const email = z.union([z.literal(''), z.email('Email manzilini tekshiring.')]).transform(s => s || null);
const number = z.union([z.number(),z.string().regex(/^\d+$/, 'Butun son kiriting.')]).transform(Number).pipe(z.number().int().min(1).max(10000));
const money = z.string().trim().regex(/^\d{1,10}([.,]\d{1,2})?$/, 'Musbat summa va ko‘pi bilan ikki kasr xonasi kiriting.').transform(value => {
  const [whole, fraction = ''] = value.replace(',','.').split('.');
  return Number(BigInt(whole) * 100n + BigInt(fraction.padEnd(2,'0')));
}).refine(value => value > 0, 'Summa noldan katta bo‘lsin.');
const person = { firstName: text, lastName: text, phone:text, email };
const date = z.iso.date('Sanani tekshiring.');
export const schemas = {
  teachers:z.object({...person,specialty:text}),
  parents:z.object(person),
  students:z.object({firstName:text,lastName:text,phone:optional,parentId:text}),
  courses:z.object({name:text,description:z.string().trim().max(1000),monthlyPrice:money,duration:number}),
  groups:z.object({name:text,courseId:text,teacherId:text,schedule:text,capacity:number,
    lessonDurationMinutes:z.preprocess(value=>value===''?undefined:value,number.refine(value=>value<=1440,'Davomiylik 1440 daqiqadan oshmasin.').optional())}),
  enrollments:z.object({studentId:text,groupId:text,joinedAt:date}),
  invoices:z.object({enrollmentId:text,period:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Hisob davrini tanlang.'),amountDue:money,dueDate:date}),
  payments:z.object({invoiceId:text,amount:money,paidAt:date,method:z.enum(['CASH','CARD','TRANSFER']),status:z.enum(['CONFIRMED','PENDING'])}),
  attendance:z.object({enrollmentId:text,date,status:z.enum(['PRESENT','ABSENT','LATE'])})
};
