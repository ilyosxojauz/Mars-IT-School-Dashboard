import { z } from 'zod';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { studentNotices,markNotices } from '@/lib/student-notices';
import { unreadMail } from '@/lib/mailbox';
import { MutationError } from '@/lib/mutations';
import { readBounded } from '@/lib/community-input';

export async function GET() {
  const user=await getSessionUser();
  if(user?.role!=='STUDENT'||!user.studentId)return new Response(null,{status:403});
  const [notices,mail]=await Promise.all([studentNotices(user.studentId,6),unreadMail(user.id)]);
  return Response.json({...notices,mail},{headers:{'Cache-Control':'private, no-store'}});
}

const input=z.object({key:z.string().min(1).max(220).optional()}).strict();
export async function POST(request:Request) {
  const user=await getSessionUser();
  if(user?.role!=='STUDENT'||!user.studentId||!sameOrigin(request))return new Response(null,{status:403});
  const raw=await readBounded(request,4096);
  let data;
  try{data=raw?JSON.parse(raw.toString('utf8')):null;}catch{data=null;}
  const parsed=input.safeParse(data);
  if(!parsed.success)return Response.json({error:'Bildirishnomani tekshiring.'},{status:400});
  try{
    await markNotices(user.studentId,parsed.data.key);
    return Response.json({message:'Bildirishnoma o‘qilgan deb belgilandi.'});
  }catch(error){
    if(!(error instanceof MutationError))throw error;
    return Response.json({error:error.message},{status:error.status});
  }
}
