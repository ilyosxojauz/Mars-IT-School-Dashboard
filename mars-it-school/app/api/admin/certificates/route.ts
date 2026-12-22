import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { today } from '@/lib/entities';
import { MutationError } from '@/lib/mutations';

const id=z.string().min(1).max(160);
const fields={
  title:z.string().trim().min(2).max(160),
  verificationUrl:z.union([z.url({protocol:/^https$/i}).max(500),z.literal('')]).transform(value=>value||null),
};
const actions=z.discriminatedUnion('action',[
  z.object({action:z.literal('issue'),studentId:id,courseId:id,...fields}).strict(),
  z.object({action:z.literal('edit'),id,...fields}).strict(),
  z.object({action:z.literal('revoke'),id}).strict(),
]);
export async function POST(request:Request){
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='ADMIN'||!sameOrigin(request))return new Response(null,{status:403});
  const parsed=actions.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return Response.json({error:'Sertifikat ma’lumotlarini tekshiring.'},{status:400});
  const action=parsed.data;
  try{
    const certificate=await getPrisma().$transaction(async db=>{
      if(action.action==='issue'){
        const enrollment=await db.enrollment.findFirst({
          where:{studentId:action.studentId,group:{courseId:action.courseId},joinedAt:{lte:today()}},select:{id:true},
        });
        if(!enrollment)throw new MutationError('O‘quvchi tanlangan kursga biriktirilmagan.',409);
        return db.studentCertificate.create({data:{studentId:action.studentId,courseId:action.courseId,
          title:action.title,issuedAt:new Date(),verificationUrl:action.verificationUrl},select:{id:true}});
      }
      const update=action.action==='edit'?{title:action.title,verificationUrl:action.verificationUrl}:{revokedAt:new Date()};
      const result=await db.studentCertificate.updateMany({
        where:{id:action.id,courseId:{not:null},hackEntryId:null,revokedAt:null},data:update,
      });
      if(!result.count)throw new MutationError('Amaldagi kurs sertifikati topilmadi.',404);
      return {id:action.id};
    });
    return Response.json(certificate,{status:action.action==='issue'?201:200});
  }catch(error){
    if(error instanceof MutationError)return Response.json({error:error.message},{status:error.status});
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002'){
      return Response.json({error:'Bu o‘quvchi va kurs uchun amaldagi sertifikat bor.'},{status:409});
    }
    throw error;
  }
}
