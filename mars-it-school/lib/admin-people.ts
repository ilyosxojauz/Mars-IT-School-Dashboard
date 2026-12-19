import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { activeEnrollments,dashboardDay } from './admin-operations.ts';
import type { Dataset,Row } from './entities.ts';

export const peopleSections=['students','teachers','parents'] as const;
export type PeopleSection=typeof peopleSections[number];
export type PeopleQuery={q?:string;p?:string;status?:string;group?:string;branch?:string;course?:string;account?:string;
  profile?:string;view?:string;date?:string;tab?:string;item?:string;month?:string};
export function isPeople(section:string):section is PeopleSection {
  return peopleSections.some(role=>role===section);
}
export function personHref(section:PeopleSection|'groups'|'courses',id:string,query:Record<string,string>={}){
  return '/'+section+'?'+new URLSearchParams({profile:id,...query});
}
export const nameOf=(person:{firstName:string;lastName:string})=>person.firstName+' '+person.lastName;
export const currentlyEnrolled=(row:{joinedAt:string;leftAt:string|null},date:string)=>
  row.joinedAt<=date&&(!row.leftAt||row.leftAt>=date);

export function editorData(input:Partial<Dataset>={}):Dataset {
  return {teachers:[],students:[],parents:[],courses:[],groups:[],enrollments:[],invoices:[],payments:[],attendance:[],...input};
}
export async function parentOptions():Promise<Row[]>{
  return getPrisma().parent.findMany({select:{id:true,firstName:true,lastName:true},orderBy:[{lastName:'asc'},{firstName:'asc'},{id:'asc'}]});
}
const personSelect={id:true,firstName:true,lastName:true,phone:true} as const;
export const groupSelect={
  id:true,name:true,schedule:true,branch:{select:{id:true,name:true}},course:{select:{id:true,name:true}},
  teacher:{select:{id:true,firstName:true,lastName:true}},
} as const;
const activeRowSelect={id:true,joinedAt:true,leftAt:true,group:{select:groupSelect}} as const;
export const peoplePageSize=20;

export function normalizePeopleQuery(query:PeopleQuery){
  const value=(item:unknown)=>typeof item==='string'?item.trim().slice(0,160):'';
  return {
    q:value(query.q).slice(0,80),group:value(query.group),branch:value(query.branch),course:value(query.course),
    status:query.view==='active'||query.status==='active'?'active':query.status==='inactive'?'inactive':'',
    account:query.account==='has'||query.account==='none'?query.account:'',
    withChildren:query.status==='with-children'?'with-children':query.status==='without-children'?'without-children':'',
    date:dashboardDay(query.date),rawDate:value(query.date),
    page:typeof query.p==='string'&&/^\d{1,6}$/.test(query.p)?Math.max(1,Number(query.p)):1,
  };
}
const orderBy=[{lastName:'asc'},{firstName:'asc'},{id:'asc'}] as const;
const match=(token:string)=>({contains:token,mode:Prisma.QueryMode.insensitive});
function personTerms(token:string){
  const text=match(token);
  return [{firstName:text},{lastName:text},{phone:text}];
}
export async function listPeople(section:PeopleSection,query:ReturnType<typeof normalizePeopleQuery>){
  const db=getPrisma();
  const terms=query.q.split(/\s+/).filter(Boolean);
  const group={id:query.group||undefined,branchId:query.branch||undefined,courseId:query.course||undefined};
  const groupFilter=Boolean(query.group||query.branch||query.course);
  const account=query.account==='has'?{isNot:null}:query.account==='none'?{is:null}:undefined;
  const active=activeEnrollments(query.date);
  const groupOptions=db.group.findMany({select:{id:true,name:true},orderBy:{name:'asc'}});
  const branchOptions=db.branch.findMany({select:{id:true,name:true},orderBy:{name:'asc'}});
  const courseOptions=db.course.findMany({select:{id:true,name:true},orderBy:{name:'asc'}});
  return db.$transaction(async tx=>{
    if(section==='students'){
      const where:Prisma.StudentWhereInput={
        user:account,
        enrollmentRecords:query.status==='active'?{some:{...active,group}}:query.status==='inactive'?
          {none:active,...(groupFilter?{some:{group}}:{})}:groupFilter?{some:{...active,group}}:undefined,
        AND:terms.map(token=>({OR:[...personTerms(token),{user:{username:match(token)}},
          {parent:{OR:personTerms(token)}}]})),
      };
      const total=await tx.student.count({where});
      const page=Math.min(query.page,Math.max(1,Math.ceil(total/peoplePageSize)));
      const rows=await tx.student.findMany({where,orderBy:[...orderBy],skip:(page-1)*peoplePageSize,take:peoplePageSize,
        select:{...personSelect,parent:{select:personSelect},user:{select:{username:true}},
          profile:{select:{avatar:true}},avatarProduct:{select:{tone:true}},
          enrollmentRecords:{where:active,select:activeRowSelect,orderBy:{group:{name:'asc'}}}}});
      const [groups,branches,courses]=await Promise.all([groupOptions,branchOptions,courseOptions]);
      return {section,rows,total,page,groups,branches,courses};
    }
    if(section==='teachers'){
      const where:Prisma.TeacherWhereInput={
        user:account,groupRecords:groupFilter?{some:group}:undefined,
        AND:terms.map(token=>({OR:[...personTerms(token),{email:match(token)},{specialty:match(token)},{user:{username:match(token)}}]})),
      };
      const total=await tx.teacher.count({where});
      const page=Math.min(query.page,Math.max(1,Math.ceil(total/peoplePageSize)));
      const rows=await tx.teacher.findMany({where,orderBy:[...orderBy],skip:(page-1)*peoplePageSize,take:peoplePageSize,
        select:{...personSelect,email:true,specialty:true,user:{select:{username:true}},
          groupRecords:{select:groupSelect,orderBy:{name:'asc'}}}});
      const [groups,branches,courses]=await Promise.all([groupOptions,branchOptions,courseOptions]);
      return {section,rows,total,page,groups,branches,courses};
    }
    const where:Prisma.ParentWhereInput={
      studentRecords:query.withChildren==='with-children'?{some:{}}:query.withChildren==='without-children'?{none:{}}:undefined,
      AND:terms.map(token=>({OR:[...personTerms(token),{email:match(token)},
        {studentRecords:{some:{OR:personTerms(token)}}}]})),
    };
    const total=await tx.parent.count({where});
    const page=Math.min(query.page,Math.max(1,Math.ceil(total/peoplePageSize)));
    const rows=await tx.parent.findMany({where,orderBy:[...orderBy],skip:(page-1)*peoplePageSize,take:peoplePageSize,
      select:{...personSelect,email:true,studentRecords:{select:personSelect,orderBy:[...orderBy]}}});
    return {section,rows,total,page,groups:[],branches:[],courses:[]};
  },{isolationLevel:'RepeatableRead'});
}

export async function studentPerson(id:string){
  return getPrisma().student.findUnique({where:{id},select:{
    ...personSelect,parentId:true,createdAt:true,parent:{select:{...personSelect,email:true}},user:{select:{username:true}},
    profile:{select:{avatar:true,bio:true,photo:{select:{updatedAt:true}}}},avatarProduct:{select:{tone:true}},
    enrollmentRecords:{select:activeRowSelect,orderBy:[{joinedAt:'desc'},{group:{name:'asc'}}]},
  }});
}
export async function teacherPerson(id:string){
  return getPrisma().teacher.findUnique({where:{id},select:{
    ...personSelect,email:true,specialty:true,createdAt:true,user:{select:{username:true}},
    groupRecords:{select:groupSelect,orderBy:{name:'asc'}},
  }});
}
export async function parentPerson(id:string){
  return getPrisma().parent.findUnique({where:{id},select:{
    ...personSelect,email:true,createdAt:true,studentRecords:{select:{...personSelect,
      enrollmentRecords:{where:activeEnrollments(dashboardDay(undefined)),select:activeRowSelect}},orderBy:[...orderBy]},
  }});
}
