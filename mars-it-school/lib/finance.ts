import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';

export type FinanceQuery=Record<string,string|string[]|undefined>;
export const financePageSize=20;
const key=(value:unknown,max=160)=>typeof value==='string'?value.trim().slice(0,max):'';
const date=z.iso.date();
export function financeFilters(query:FinanceQuery){
  const from=date.safeParse(key(query.from)||key(query.date)),to=date.safeParse(key(query.to)||key(query.date));
  const page=key(query.p);
  return {
    q:key(query.q,80),branch:key(query.branch),group:key(query.group),student:key(query.student),course:key(query.course),
    status:key(query.status,25),from:from.success?from.data:undefined,to:to.success?to.data:undefined,
    page:/^\d{1,4}$/.test(page)?Math.max(1,Number(page)):1,
  };
}
type Filters=ReturnType<typeof financeFilters>;

function invoiceScope(f?:Filters){
  return Prisma.sql`
    SELECT i.id,i.period,i."dueDate",i."amountDue" AS due,p.paid,i."amountDue"-p.paid AS balance,
      s.id AS "studentId",concat_ws(' ',s."firstName",s."lastName") AS "studentName",
      b.id AS "branchId",b.name AS "branchName",g.id AS "groupId",g.name AS "groupName",
      c.id AS "courseId",c.name AS "courseName"
    FROM "Invoice" i JOIN "Enrollment" e ON e.id=i."enrollmentId" JOIN "Student" s ON s.id=e."studentId"
    JOIN "Group" g ON g.id=e."groupId" JOIN "Course" c ON c.id=g."courseId" LEFT JOIN "Branch" b ON b.id=g."branchId"
    CROSS JOIN LATERAL (
      SELECT coalesce(sum(pay.amount),0) AS paid FROM "Payment" pay WHERE pay."invoiceId"=i.id AND pay.status='CONFIRMED'
    ) p
    WHERE true
      ${f?.branch?Prisma.sql`AND b.id=${f.branch}`:Prisma.empty}
      ${f?.group?Prisma.sql`AND g.id=${f.group}`:Prisma.empty}
      ${f?.student?Prisma.sql`AND s.id=${f.student}`:Prisma.empty}
      ${f?.course?Prisma.sql`AND c.id=${f.course}`:Prisma.empty}
      ${f?.from?Prisma.sql`AND i."dueDate">=${f.from}`:Prisma.empty}
      ${f?.to?Prisma.sql`AND i."dueDate"<=${f.to}`:Prisma.empty}
      ${f?.q?Prisma.sql`AND strpos(lower(concat_ws(' ',s."firstName",s."lastName",c.name,g.name,i.period)),lower(${f.q}))>0`:Prisma.empty}
  `;
}
function balanceFilter(f:Filters,debt:boolean){
  const conditions:Prisma.Sql[]=[];
  if(debt)conditions.push(Prisma.sql`balance>0`);
  if(f.status==='PAID')conditions.push(Prisma.sql`balance<=0`);
  if(f.status==='UNPAID')conditions.push(Prisma.sql`balance>0 AND paid=0`);
  if(f.status==='PARTIAL')conditions.push(Prisma.sql`balance>0 AND paid>0`);
  if(f.status==='OVERDUE')conditions.push(Prisma.sql`balance>0 AND "dueDate"<${today()}`);
  return conditions.length?Prisma.join(conditions,' AND '):Prisma.sql`true`;
}
type Aggregate={debt:string;count:number};
type InvoiceRow={
  id:string;period:string;dueDate:string;due:string;paid:string;balance:string;studentId:string;studentName:string;
  branchId:string|null;branchName:string|null;groupId:string;groupName:string;courseId:string;courseName:string;
};
export async function financeDebt(){
  const [summary]=await getPrisma().$queryRaw<Aggregate[]>`
    SELECT coalesce(sum(balance),0)::text AS debt,count(*)::int AS count FROM (${invoiceScope()}) balances WHERE balance>0
  `;
  return summary;
}
export async function listFinanceInvoices(f:Filters,debt:boolean){
  const condition=balanceFilter(f,debt),scope=invoiceScope(f);
  return getPrisma().$transaction(async db=>{
    const [summary]=await db.$queryRaw<Aggregate[]>`
      SELECT coalesce(sum(greatest(balance,0)),0)::text AS debt,count(*)::int AS count FROM (${scope}) balances WHERE ${condition}
    `;
    const page=Math.min(f.page,Math.max(1,Math.ceil(summary.count/financePageSize)));
    const rows=await db.$queryRaw<InvoiceRow[]>`
      SELECT id,period,"dueDate",due::text,paid::text,balance::text,"studentId","studentName","branchId","branchName",
        "groupId","groupName","courseId","courseName"
      FROM (${scope}) balances WHERE ${condition}
      ORDER BY "dueDate" DESC,id ASC LIMIT ${financePageSize} OFFSET ${(page-1)*financePageSize}
    `;
    return {rows,summary,page};
  },{isolationLevel:'RepeatableRead'});
}
const person={id:true,firstName:true,lastName:true} as const;
const course={id:true,name:true,monthlyPrice:true} as const;
const group={id:true,name:true,course:{select:course},branch:{select:{id:true,name:true}}} as const;
const enrollment={student:{select:person},group:{select:group}} as const;
const contains=(value:string)=>({contains:value,mode:Prisma.QueryMode.insensitive});
function groupWhere(f:Filters):Prisma.GroupWhereInput{
  return {id:f.group||undefined,branchId:f.branch||undefined,courseId:f.course||undefined};
}
function enrollmentWhere(f:Filters):Prisma.EnrollmentWhereInput{
  return {studentId:f.student||undefined,group:groupWhere(f)};
}
export async function listFinancePayments(f:Filters){
  const where:Prisma.PaymentWhereInput={
    invoice:{enrollment:enrollmentWhere(f)},status:['CONFIRMED','PENDING'].includes(f.status)?f.status:undefined,
    paidAt:f.from||f.to?{gte:f.from,lte:f.to}:undefined,
    AND:f.q?f.q.split(/\s+/).map(token=>({invoice:{OR:[
      {period:contains(token)},{enrollment:{student:{OR:[{firstName:contains(token)},{lastName:contains(token)}]}}},
      {enrollment:{group:{OR:[{name:contains(token)},{course:{name:contains(token)}}]}}},
    ]}})):undefined,
  };
  return getPrisma().$transaction(async db=>{
    const aggregate=await db.payment.aggregate({where,_count:true,_sum:{amount:true}});
    const count=aggregate._count;
    const page=Math.min(f.page,Math.max(1,Math.ceil(count/financePageSize)));
    const rows=await db.payment.findMany({where,orderBy:[{paidAt:'desc'},{createdAt:'desc'},{id:'asc'}],
      skip:(page-1)*financePageSize,take:financePageSize,
      select:{id:true,invoiceId:true,status:true,amount:true,method:true,paidAt:true,invoice:{select:{period:true,enrollment:{select:enrollment}}}},
    });
    return {rows,count,page,total:aggregate._sum.amount?.toFixed(0)??'0'};
  },{isolationLevel:'RepeatableRead'});
}
export function financeInvoice(id:string){
  return getPrisma().invoice.findUnique({where:{id},select:{
    id:true,enrollmentId:true,period:true,dueDate:true,amountDue:true,enrollment:{select:enrollment},
    paymentRecords:{orderBy:[{paidAt:'desc'},{createdAt:'desc'},{id:'asc'}],
      select:{id:true,amount:true,paidAt:true,method:true,status:true}},
  }});
}
export function financeEnrollments(f:Filters){
  if(!f.student)return Promise.resolve([]);
  return getPrisma().enrollment.findMany({where:enrollmentWhere(f),orderBy:[{leftAt:{sort:'asc',nulls:'first'}},{joinedAt:'desc'}],
    select:{id:true,joinedAt:true,leftAt:true,group:{select:group},invoiceRecords:{
      where:{period:today().slice(0,7)},select:{id:true},
    }},
  });
}
export function financeOptions(){
  const db=getPrisma();
  return Promise.all([
    db.branch.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.group.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.student.findMany({select:person,orderBy:[{lastName:'asc'},{firstName:'asc'},{id:'asc'}]}),
  ]);
}
export async function financePrices(f:Filters){
  const groupFilters=Boolean(f.group||f.branch||f.student);
  const where:Prisma.CourseWhereInput={id:f.course||undefined,name:f.q?contains(f.q):undefined,groupRecords:groupFilters?{some:{...groupWhere(f),
    enrollmentRecords:f.student?{some:{studentId:f.student}}:undefined}}:undefined};
  return getPrisma().$transaction(async db=>{
    const count=await db.course.count({where});
    const page=Math.min(f.page,Math.max(1,Math.ceil(count/financePageSize)));
    const rows=await db.course.findMany({where,orderBy:[{name:'asc'},{id:'asc'}],skip:(page-1)*financePageSize,take:financePageSize,
      select:{...course,duration:true,description:true,_count:{select:{groupRecords:true}}}});
    return {rows,count,page};
  },{isolationLevel:'RepeatableRead'});
}
