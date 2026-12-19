import { getPrisma } from '@/lib/db';
import { getSessionUser } from '@/lib/session';
import { attachmentResponse } from '@/lib/student-work';

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}) {
  const [user,{id}]=await Promise.all([getSessionUser(),params]);
  if(!user)return new Response(null,{status:401});
  if(user.role!=='STUDENT'||!user.studentId)return new Response(null,{status:403});
  const file=await getPrisma().studentDiskFile.findUnique({
    where:{id,studentId:user.studentId},select:{name:true,data:true,size:true},
  });
  return file?attachmentResponse(file):new Response(null,{status:404});
}
