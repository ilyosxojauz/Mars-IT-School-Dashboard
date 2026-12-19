import { z } from 'zod';
import { judgeAlgo } from '@/lib/algo';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';

const input=z.object({problemId:z.string().min(1).max(50),language:z.enum(['python','javascript']),
  action:z.enum(['run','submit']),code:z.string().trim().min(1).max(6000)}).strict();

async function payload(request:Request) {
  const reader=request.body?.getReader();
  if(!reader)return null;
  const decoder=new TextDecoder();
  let raw='',size=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>30_000){await reader.cancel();return null;}
    raw+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(raw+decoder.decode());
}

export async function POST(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='STUDENT'||!user.studentId||!sameOrigin(request))return new Response(null,{status:403});
  const parsed=input.safeParse(await payload(request).catch(()=>null));
  if(!parsed.success)return Response.json({error:'Masala yoki kod ma’lumotlari yaroqsiz.'},{status:400});
  const {problemId,language,code,action}=parsed.data;
  try {
    return Response.json(await judgeAlgo(user.studentId,problemId,language,code,action==='submit'));
  } catch(error) {
    if(!(error instanceof MutationError))throw error;
    return Response.json({error:error.message},{status:error.status});
  }
}
