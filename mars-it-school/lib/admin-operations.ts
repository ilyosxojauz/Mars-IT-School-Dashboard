import type { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { scheduledStartsForDay,slotTime } from './play-schedule.ts';

export function dashboardDay(input:unknown) {
  if(typeof input!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input))return today();
  const date=new Date(input+'T00:00:00Z');
  return Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==input?today():input;
}
export function activeEnrollments(date:string):Prisma.EnrollmentWhereInput {
  return {joinedAt:{lte:date},OR:[{leftAt:null},{leftAt:{gte:date}}]};
}

const teacher={select:{firstName:true,lastName:true}} as const;
const localTime=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

export async function dailyOperations(date:string,groupId?:string){
  const db=getPrisma();
  const start=new Date(date+'T00:00:00+05:00');
  const end=new Date(start.getTime()+86_400_000);
  const historic=date<today();
  const [groups,extra]=await Promise.all([
    db.group.findMany({where:{id:groupId,OR:[
      {lessons:{some:{date}}},
      {enrollmentRecords:{some:historic?{attendanceRecords:{some:{date}}}:activeEnrollments(date)}},
      {supplementalLessons:{some:{startsAt:{gte:start,lt:end}}}},
    ]},
      select:{id:true,name:true,schedule:true,lessonDurationMinutes:true,teacher,
        lessons:{where:{date},select:{id:true,title:true}},
        enrollmentRecords:{where:activeEnrollments(date),select:{id:true,attendanceRecords:{where:{date},select:{id:true}}}}},
      orderBy:{name:'asc'}}),
    db.supplementalLesson.findMany({where:{groupId,startsAt:{gte:start,lt:end}},
      select:{id:true,title:true,startsAt:true,group:{select:{id:true,name:true,teacher}}},orderBy:{startsAt:'asc'}}),
  ]);
  const lessons=groups.flatMap(group=>{
    const lesson=group.lessons[0];
    const starts=historic?[]:scheduledStartsForDay(group.schedule,group.lessonDurationMinutes,date);
    if(!starts.length&&!lesson)return [];
    return (starts.length?starts:[null]).map((time,index)=>({
      id:index===0&&lesson?lesson.id:group.id+':'+time,
      recordId:index===0&&lesson?lesson.id:null,
      groupId:group.id,groupName:group.name,teacher:group.teacher,time:time===null?null:slotTime(time),
      title:index===0&&lesson?lesson.title:'Jadvaldagi dars',type:'Oddiy dars',
    }));
  });
  for(const lesson of extra)lessons.push({
    id:lesson.id,recordId:null,groupId:lesson.group.id,groupName:lesson.group.name,teacher:lesson.group.teacher,
    time:localTime.format(lesson.startsAt),title:lesson.title,type:'Qo‘shimcha dars',
  });
  lessons.sort((a,b)=>(a.time??'99:99').localeCompare(b.time??'99:99')||a.groupName.localeCompare(b.groupName));
  const scheduledGroups=new Set(lessons.map(lesson=>lesson.groupId));
  const pending=groups.filter(group=>scheduledGroups.has(group.id)).map(group=>{
    const total=group.enrollmentRecords.length;
    const missing=group.enrollmentRecords.filter(row=>row.attendanceRecords.length===0).length;
    return {id:group.id,name:group.name,teacher:group.teacher,total,missing};
  }).filter(group=>group.missing>0);
  return {lessons,pending};
}

export async function adminOverview(date:string){
  const db=getPrisma();
  const [daily,active,orders,[finance]]=await Promise.all([
    dailyOperations(date),
    db.student.count({where:{enrollmentRecords:{some:activeEnrollments(date)}}}),
    db.coinPurchase.count({where:{status:'PENDING'}}),
    db.$queryRaw<{debt:string;count:number}[]>`
      WITH balances AS (
        SELECT i."amountDue"-coalesce(sum(p.amount),0) AS balance
        FROM "Invoice" i LEFT JOIN "Payment" p ON p."invoiceId"=i.id AND p.status='CONFIRMED'
        GROUP BY i.id
      )
      SELECT coalesce(sum(balance),0)::text AS debt,count(*)::int AS count FROM balances WHERE balance>0
    `,
  ]);
  return {...daily,active,orders,debt:BigInt(finance.debt),debtCount:finance.count};
}
