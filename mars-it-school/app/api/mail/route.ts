import { z } from 'zod';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { archiveAnnouncement,publishAnnouncement,readMail,sendMessage } from '@/lib/mailbox';
import { communityId as id,readBounded } from '@/lib/community-input';
import { MutationError } from '@/lib/mutations';

const action=z.discriminatedUnion('action',[
  z.object({action:z.literal('send'),peerId:id,body:z.string().trim().min(1).max(2400)}).strict(),
  z.object({action:z.literal('read'),type:z.enum(['direct','announcement']),id}).strict(),
  z.object({action:z.literal('announce'),title:z.string().trim().min(3).max(100),body:z.string().trim().min(1).max(5000),
    audience:z.enum(['center','group','branch']),targetId:id.optional()}).strict(),
  z.object({action:z.literal('archive'),id}).strict(),
]);
export async function POST(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(!sameOrigin(request))return new Response(null,{status:403});
  const raw=await readBounded(request,32_768);
  let body;
  try{body=raw?JSON.parse(raw.toString('utf8')):null;}catch{body=null;}
  const parsed=action.safeParse(body);
  if(!parsed.success)return Response.json({error:'Xabar maydonlarini tekshiring.'},{status:400});
  const a=parsed.data, admin=a.action==='announce'||a.action==='archive';
  if(admin?user.role!=='ADMIN':!['STUDENT','TEACHER'].includes(user.role))return new Response(null,{status:403});
  try {
    switch(a.action){
      case 'send':return Response.json({...await sendMessage(user,a.peerId,a.body),message:'Xabar yuborildi.'},{status:201});
      case 'read':await readMail(user.id,a.type,a.id);break;
      case 'announce': {
        const result=await publishAnnouncement(user.id,a.title,a.body,a.audience,a.targetId);
        return Response.json({...result,message:result.delivered+' ta o‘quvchiga e’lon yuborildi.'},{status:201});
      }
      case 'archive':await archiveAnnouncement(a.id);break;
    }
    return Response.json({message:'Saqlandi.'});
  }catch(error){
    if(!(error instanceof MutationError))throw error;
    return Response.json({error:error.message},{status:error.status});
  }
}
