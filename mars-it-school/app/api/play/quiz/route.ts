import { z } from 'zod';
import { MutationError } from '@/lib/mutations';
import { mutateQuiz, quizSnapshot } from '@/lib/play-quiz';
import { getSessionUser, sameOrigin } from '@/lib/session';

const id=z.string().min(1).max(80);
const question=z.object({prompt:z.string().trim().min(1).max(180),
  options:z.array(z.string().trim().min(1).max(100)).length(4),
  correct:z.number().int().min(0).max(3)}).strict();
const data=z.discriminatedUnion('action',[
  z.object({action:z.literal('create'), groupId:id,title:z.string().trim().min(1).max(80), questions:z.array(question).min(1).max(12)}).strict(),
  z.object({action:z.enum(['start','close']),id}).strict(),
  z.object({action:z.literal('join'),code:z.string().regex(/^[A-Z0-9]{10}$/)}).strict(),
  z.object({action:z.literal('answer'),id,round:z.number().int().min(0).max(11),choice:z.number().int().min(0).max(3)}).strict()
]);
async function member() {
  const user=await getSessionUser();
  if(user?.role==='STUDENT'&&user.studentId) return {studentId:user.studentId};
  if(user?.role==='TEACHER'&&user.teacherId) return {teacherId:user.teacherId};
  return null;
}
function failure(error:unknown) {
  if(!(error instanceof MutationError)) throw error;
  return Response.json({error:error.message},{status:error.status});
}
export async function GET(request:Request) {
  const user=await member();
  if(!user) return new Response(null,{status:403});
  const query=new URL(request.url).searchParams;
  try {
    return Response.json(await quizSnapshot(user,query.get('id')??undefined,query.get('groupId')??undefined),
      {headers:{'Cache-Control':'private, no-store'}});
  } catch(error){return failure(error);}
}
export async function POST(request:Request) {
  const user=await member();
  if(!user||!sameOrigin(request)) return new Response(null,{status:403});
  const input=data.safeParse(await request.json().catch(()=>null));
  if(!input.success) return Response.json({error:'Viktorina ma’lumotlari yaroqsiz.'},{status:400});
  try {return Response.json(await mutateQuiz(user,input.data));}
  catch(error){return failure(error);}
}
