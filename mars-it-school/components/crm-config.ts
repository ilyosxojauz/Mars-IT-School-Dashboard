import { fullName, statuses, uzMoney, type Dataset, type Entity, type Row } from '@/lib/entities';
export type Field = { key:string; label:string; type?:string; source?:Entity; options?:string[]; optional?:boolean };
const field = (key:string,label:string,type?:string):Field=>({key,label,type});
const ref = (key:string,label:string,source:Entity):Field=>({key,label,source});
const optional = (key:string,label:string,type?:string):Field=>({key,label,type,optional:true});
const choice = (key:string,label:string,options:string[]):Field=>({key,label,options});
const names=[field('firstName','Ism'),field('lastName','Familiya')];
const contacts=[field('phone','Telefon','tel'),optional('email','Email','email')];
export const config:Record<Entity,{title:string;subtitle:string;fields:Field[]}> = {
  teachers:{title:'Ustozlar',subtitle:'Ustozlar va ularga biriktirilgan guruhlar.',fields:[...names,...contacts,field('specialty','Mutaxassislik')]},
  courses:{title:'Kurslar',subtitle:'Kurslar, narxlar va ta’lim davomiyligi.',fields:[field('name','Kurs nomi'),field('monthlyPrice','Oylik narx (so‘m)','money'),field('duration','Davomiyligi (oy)','number'),field('description','Tavsif','textarea')]},
  parents:{title:'Ota-onalar',subtitle:'Ota-onalar, aloqa ma’lumotlari va farzandlar.',fields:[...names,...contacts]},
  students:{title:'O‘quvchilar',subtitle:'O‘quvchilar, guruhlar, to‘lovlar va davomat.',fields:[...names,optional('phone','Telefon','tel'),ref('parentId','Ota-ona','parents')]},
  groups:{title:'Guruhlar',subtitle:'Dars jadvali, ustozlar va guruh tarkibi.',fields:[field('name','Guruh nomi'),ref('courseId','Kurs','courses'),ref('teacherId','Ustoz','teachers'),field('schedule','Jadval'),optional('lessonDurationMinutes','Dars davomiyligi (daqiqa)','number'),field('capacity','Sig‘im','number')]},
  enrollments:{title:'Guruh tarkibi',subtitle:'O‘quvchilarni guruhlarga biriktiring yoki tarkibdan chiqaring.',fields:[ref('studentId','O‘quvchi','students'),ref('groupId','Guruh','groups'),field('joinedAt','Biriktirilgan sana','date')]},
  invoices:{title:'Hisob-fakturalar',subtitle:'Oylik hisoblar va qoldiq qarzdorlik.',fields:[ref('enrollmentId','O‘quvchi va guruh','enrollments'),field('period','Hisob oyi','month'),field('amountDue','Hisob summasi (so‘m)','money'),field('dueDate','To‘lov muddati','date')]},
  payments:{title:'To‘lovlar',subtitle:'Hisob-fakturalar, qisman to‘lovlar va to‘lov tarixi.',fields:[ref('invoiceId','Hisob-faktura','invoices'),field('amount','Summa (so‘m)','money'),field('paidAt','To‘lov sanasi','date'),choice('method','Usul',['CARD','CASH','TRANSFER']),choice('status','Holat',['CONFIRMED','PENDING'])]},
  attendance:{title:'Davomat',subtitle:'Guruh bo‘yicha kundalik qatnashuvni boshqaring.',fields:[ref('enrollmentId','O‘quvchi va guruh','enrollments'),field('date','Dars sanasi','date'),choice('status','Holat',['PRESENT','ABSENT','LATE'])]}
};
export function rowLabel(entity:Entity,row:Row|undefined,data:Dataset):string {
  if (!row) return '—';
  if (row.firstName) return fullName(row);
  if (row.name) return String(row.name);
  if (entity==='enrollments') return fullName(data.students.find(item=>item.id===row.studentId))+' / '+rowLabel('groups',data.groups.find(item=>item.id===row.groupId),data);
  if (entity==='invoices') return rowLabel('enrollments',data.enrollments.find(item=>item.id===row.enrollmentId),data)+' · '+row.period;
  return String(row.date || row.paidAt || row.id);
}
export function fieldText(field:Field,row:Row,data:Dataset) {
  const value=row[field.key];
  if (field.source) return rowLabel(field.source,data[field.source].find(record=>record.id===value),data);
  if (field.type==='money') return uzMoney(BigInt(value??0));
  if (field.options) return statuses[String(value)] || '—';
  return String(value??'—');
}
export function invoiceBalance(row:Row,data:Dataset) {
  return data.payments.filter(payment=>payment.invoiceId===row.id&&payment.status==='CONFIRMED').reduce((balance,payment)=>balance-BigInt(payment.amount??0),BigInt(row.amountDue??0));
}
