import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { getPrisma } from './db.ts';
import { homeworkKinds } from './course-structure.ts';
import { homeworkStatusLabels } from './homework-shared.ts';
import { today } from './entities.ts';

export type TrackingQuery=Record<string,string|string[]|undefined>;
const date=z.iso.date();
const key=(value:unknown,limit=160)=>typeof value==='string'?value.trim().slice(0,limit):'';
export const trackingPageSize=20;
export function trackingFilters(query:TrackingQuery){
  const value=(name:string)=>key(query[name]);
  const status=value('status'),kind=value('kind');
  const from=date.safeParse(value('from')),to=date.safeParse(value('to'));
  const page=value('p');
  return {
    q:key(query.q,80),branch:value('branch'),group:value('group'),course:value('course'),teacher:value('teacher'),
    student:value('student'),task:value('task'),
    status:Object.hasOwn(homeworkStatusLabels,status)?status as keyof typeof homeworkStatusLabels:undefined,
    kind:homeworkKinds.find(entry=>entry===kind),
    from:from.success?from.data:undefined,to:to.success?to.data:undefined,
    page:/^\d{1,4}$/.test(page)?Math.max(1,Number(page)):1,
  };
}
type Filters=ReturnType<typeof trackingFilters>;
export const textMatch=(value:string)=>({contains:value,mode:Prisma.QueryMode.insensitive});

export const educationGroupSelect={
  id:true,name:true,branch:{select:{id:true,name:true}},course:{select:{id:true,name:true}},
  teacher:{select:{id:true,firstName:true,lastName:true}},
} satisfies Prisma.GroupSelect;

export function educationGroupWhere(filters:Filters):Prisma.GroupWhereInput{
  return {id:filters.group||undefined,branchId:filters.branch||undefined,courseId:filters.course||undefined,teacherId:filters.teacher||undefined};
}
function assignmentWhere(filters:Filters):Prisma.HomeworkWhereInput {
  return {id:filters.task||undefined,group:educationGroupWhere(filters),kind:filters.kind,
    dueDate:filters.from||filters.to?{gte:filters.from,lte:filters.to}:undefined};
}
function reviewStatus(status:Filters['status']){
  return status==='PENDING'||status==='ACCEPTED'||status==='RETURNED'?status:undefined;
}
export function trackingOptions(){
  const db=getPrisma();
  return Promise.all([
    db.branch.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.group.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.course.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.teacher.findMany({select:{id:true,firstName:true,lastName:true},orderBy:[{lastName:'asc'},{firstName:'asc'}]}),
  ]).then(([branches,groups,courses,teachers])=>({branches,groups,courses,teachers}));
}

export async function listAssignments(filters:Filters){
  const db=getPrisma(),day=today();
  const base=assignmentWhere(filters);
  const status=reviewStatus(filters.status);
  const where:Prisma.HomeworkWhereInput={
    ...base,title:filters.q?textMatch(filters.q):undefined,
    submissions:status?{some:{status,enrollment:{studentId:filters.student||undefined}}}:undefined,
  };
  if(filters.status==='MISSING'||filters.status==='OVERDUE'||(filters.student&&!status)){
    const missing=filters.status==='MISSING'||filters.status==='OVERDUE';
    const due=filters.status==='OVERDUE'?Prisma.sql`AND h."dueDate"<${day}`:
      filters.status==='MISSING'?Prisma.sql`AND (h."dueDate" IS NULL OR h."dueDate">=${day})`:Prisma.empty;
    const current=await db.$queryRaw<{id:string}[]>`
      SELECT DISTINCT h.id FROM "Homework" h JOIN "Enrollment" e ON h."groupId"=e."groupId"
      JOIN "Group" g ON g.id=h."groupId"
      LEFT JOIN "Lesson" l ON h."lessonId"=l.id
      WHERE e."joinedAt"<=${day} AND (e."leftAt" IS NULL OR e."leftAt">=${day})
        AND (h."lessonId" IS NULL OR l.date BETWEEN e."joinedAt" AND ${day}) ${due}
        ${filters.task?Prisma.sql`AND h.id=${filters.task}`:Prisma.empty}
        ${filters.group?Prisma.sql`AND g.id=${filters.group}`:Prisma.empty}
        ${filters.branch?Prisma.sql`AND g."branchId"=${filters.branch}`:Prisma.empty}
        ${filters.course?Prisma.sql`AND g."courseId"=${filters.course}`:Prisma.empty}
        ${filters.teacher?Prisma.sql`AND g."teacherId"=${filters.teacher}`:Prisma.empty}
        ${filters.student?Prisma.sql`AND e."studentId"=${filters.student}`:Prisma.empty}
        ${missing?Prisma.sql`AND NOT EXISTS(SELECT 1 FROM "HomeworkSubmission" s
          WHERE s."homeworkId"=h.id AND s."enrollmentId"=e.id)`:Prisma.empty}
    `;
    where.AND=[{OR:[{id:{in:current.map(row=>row.id)}},...(!missing&&filters.student?
      [{submissions:{some:{enrollment:{studentId:filters.student}}}}]:[])]}];
  }
  return db.homework.findMany({where,orderBy:[{createdAt:'desc'},{id:'asc'}],skip:(filters.page-1)*trackingPageSize,take:trackingPageSize+1,
    select:{id:true,title:true,kind:true,dueDate:true,maxCoins:true,group:{select:educationGroupSelect},
      _count:{select:{submissions:true}}}});
}
export function listSubmissions(filters:Filters){
  const tokens=filters.q.split(/\s+/).filter(Boolean);
  if(filters.status==='MISSING'||filters.status==='OVERDUE')return Promise.resolve([]);
  return getPrisma().homeworkSubmission.findMany({where:{homework:assignmentWhere(filters),status:reviewStatus(filters.status),
    enrollment:{studentId:filters.student||undefined},AND:tokens.map(token=>({OR:[
      {homework:{title:textMatch(token)}},{enrollment:{student:{firstName:textMatch(token)}}},
      {enrollment:{student:{lastName:textMatch(token)}}},
    ]}))},
    orderBy:[{submittedAt:'desc'},{homeworkId:'asc'},{enrollmentId:'asc'}],skip:(filters.page-1)*trackingPageSize,take:trackingPageSize+1,
    select:{enrollmentId:true,homeworkId:true,submittedAt:true,attemptNumber:true,status:true,grade:true,coins:true,
      homework:{select:{id:true,title:true,kind:true,group:{select:educationGroupSelect}}},
      enrollment:{select:{student:{select:{id:true,firstName:true,lastName:true}}}}},
  });
}
const taskSelect={
  id:true,title:true,kind:true,dueDate:true,instructions:true,example:true,criteria:true,maxCoins:true,checklist:true,
  group:{select:educationGroupSelect},lesson:{select:{id:true,date:true,title:true,notes:true}},
} satisfies Prisma.HomeworkSelect;

export async function assignmentDetail(id:string){
  const db=getPrisma(),day=today();
  const task=await db.homework.findUnique({where:{id},select:{...taskSelect,group:{
    select:{...educationGroupSelect,enrollmentRecords:{where:{OR:[
      {joinedAt:{lte:day},OR:[{leftAt:null},{leftAt:{gte:day}}]},{homeworkSubmissions:{some:{homeworkId:id}}},
    ]},orderBy:[{student:{lastName:'asc'}},{student:{firstName:'asc'}},{id:'asc'}],select:{
      id:true,joinedAt:true,student:{select:{id:true,firstName:true,lastName:true}},
      homeworkSubmissions:{where:{homeworkId:id},select:{status:true,grade:true,coins:true}},
    }}},
  }}});
  if(!task)return null;
  const lessonDate=task.lesson?.date;
  const roster=task.group.enrollmentRecords.filter(row=>row.homeworkSubmissions.length||
    !lessonDate||(lessonDate>=row.joinedAt&&lessonDate<=day));
  return {...task,roster};
}
export function submissionDetail(task:string,enrollment:string){
  return getPrisma().homeworkSubmission.findUnique({
    where:{homeworkId_enrollmentId:{homeworkId:task,enrollmentId:enrollment}},
    select:{status:true,grade:true,coins:true,feedback:true,attemptNumber:true,
      homework:{select:taskSelect},enrollment:{select:{id:true,student:{select:{id:true,firstName:true,lastName:true}}}},
      attempts:{orderBy:{number:'desc'},select:{id:true,number:true,content:true,url:true,status:true,grade:true,feedback:true,
        coins:true,submittedAt:true,reviewedAt:true,file:{select:{name:true,size:true}}}}},
  });
}
export function listMaterials(filters:Filters){
  return getPrisma().lesson.findMany({where:{notes:{not:''},group:educationGroupWhere(filters),
    date:filters.from||filters.to?{gte:filters.from,lte:filters.to}:undefined,
    OR:filters.q?[{title:textMatch(filters.q)},{notes:textMatch(filters.q)},{module:{title:textMatch(filters.q)}}]:undefined},
    orderBy:[{date:'desc'},{id:'asc'}],skip:(filters.page-1)*trackingPageSize,take:trackingPageSize+1,
    select:{id:true,title:true,date:true,group:{select:educationGroupSelect},module:{select:{id:true,title:true}},block:{select:{title:true}}},
  });
}
export function materialDetail(id:string){
  return getPrisma().lesson.findFirst({where:{id,notes:{not:''}},select:{id:true,title:true,date:true,notes:true,
    group:{select:educationGroupSelect},module:{select:{id:true,title:true}},block:{select:{title:true}}}});
}
