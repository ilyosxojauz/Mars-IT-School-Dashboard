import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { getPrisma } from '@/lib/db';
import { MutationError } from '@/lib/mutations';
import { moderateBlog } from '@/lib/community-blog';
import { saveCommunityEvent } from '@/lib/community-events';
import { gradeHack,releaseHack,saveContest } from '@/lib/community-hack';
import { communityId as id,localDateInput,readBounded } from '@/lib/community-input';

const title=z.string().trim().min(3).max(100), description=z.string().trim().min(1).max(1800);
const status=z.enum(['DRAFT','PUBLISHED','ARCHIVED']);
const input=z.discriminatedUnion('action',[
  z.object({action:z.literal('moderate'),postId:id,commentId:id.optional(),hidden:z.boolean()}).strict(),
  z.object({action:z.literal('resolve'),reportId:id,hide:z.boolean()}).strict(),
  z.object({action:z.literal('event'),id:id.optional(),teacherId:id,title,description,kind:z.enum(['EVENT','CLUB']),
    location:z.string().trim().min(2).max(150),capacity:z.number().int().min(1).max(10000),startsAt:localDateInput,endsAt:localDateInput,status}).strict(),
  z.object({action:z.literal('contest'),id:id.optional(),title,description,preparation:z.string().trim().max(3000),
    topics:z.array(z.string().trim().min(1).max(100)).min(1).max(15).refine(items=>new Set(items).size===items.length),
    teamLimit:z.number().int().min(2).max(12),opensAt:localDateInput,startsAt:localDateInput,endsAt:localDateInput,status}).strict(),
  z.object({action:z.literal('grade'),contestId:id,entryId:id,score:z.number().int().min(0).max(100),feedback:z.string().trim().max(1000)}).strict(),
  z.object({action:z.literal('results'),contestId:id}).strict(),
  z.object({action:z.literal('revokeCertificate'),id,contestId:id}).strict(),
]);

export async function POST(request:Request){
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='ADMIN'||!sameOrigin(request))return new Response(null,{status:403});
  const raw=await readBounded(request,32_768);
  let decoded;
  try{decoded=raw?JSON.parse(raw.toString('utf8')):null;}catch{decoded=null;}
  const parsed=input.safeParse(decoded);
  if(!parsed.success)return Response.json({error:'Majburiy maydonlar, vaqt va qiymatlarni tekshiring.'},{status:400});
  const d=parsed.data;
  try{
    switch(d.action){
      case 'moderate':case 'resolve':return Response.json(await moderateBlog(d,user.id));
      case 'event': {
        const {action,...fields}=d;
        if(action==='event')await saveCommunityEvent(fields);
        break;
      }
      case 'contest': {
        const {action,...fields}=d;
        if(action==='contest')await saveContest(fields);
        break;
      }
      case 'grade':await gradeHack(d.contestId,d.entryId,d.score,d.feedback);break;
      case 'results':await releaseHack(d.contestId);break;
      case 'revokeCertificate': {
        const changed=await getPrisma().studentCertificate.updateMany({
          where:{id:d.id,revokedAt:null,hackEntry:{contestId:d.contestId}},data:{revokedAt:new Date()},
        });
        if(!changed.count)throw new MutationError('Faol sertifikat topilmadi.',404);
        break;
      }
    }
    return Response.json({message:'Saqlandi.'});
  }catch(error){
    if(error instanceof MutationError)return Response.json({error:error.message},{status:error.status});
    if(error instanceof Prisma.PrismaClientKnownRequestError&&['P2003','P2025'].includes(error.code))
      return Response.json({error:'Yozuv topilmadi.'},{status:404});
    throw error;
  }
}
