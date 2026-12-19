import sharp from 'sharp';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';
import { createCommunityPost,mutateBlog } from '@/lib/community-blog';
import { enrollEvent } from '@/lib/community-events';
import { mutateHack } from '@/lib/community-hack';
import { communityId as id,githubLink,optionalLink,readBounded } from '@/lib/community-input';

const create=z.object({title:z.string().trim().min(3).max(100),
  body:z.string().trim().min(1).max(2500),groupId:id.optional(),projectUrl:optionalLink}).strict();
const actions=z.discriminatedUnion('action',[
  z.object({action:z.literal('like'),postId:id,liked:z.boolean()}).strict(),
  z.object({action:z.literal('comment'),postId:id,parentId:id.optional(),body:z.string().trim().min(1).max(800)}).strict(),
  z.object({action:z.literal('report'),postId:id,commentId:id.optional(),reason:z.string().trim().min(5).max(350)}).strict(),
  z.object({action:z.literal('event'),eventId:id,join:z.boolean()}).strict(),
  z.object({action:z.literal('solo'),contestId:id}).strict(),
  z.object({action:z.literal('team'),contestId:id,name:z.string().trim().min(2).max(50)}).strict(),
  z.object({action:z.literal('join'),contestId:id,code:z.string().trim().toUpperCase().regex(/^[A-F0-9]{12}$/)}).strict(),
  z.object({action:z.literal('submit'),contestId:id,title:z.string().trim().min(3).max(100),topic:z.string().trim().min(1).max(100),
    summary:z.string().trim().min(5).max(1600),github:githubLink,demo:optionalLink,video:optionalLink}).strict(),
]);

async function publish(request:Request,studentId:string) {
  const limit=4*1024*1024;
  const bytes=await readBounded(request,limit+24_576);
  if(!bytes)return Response.json({error:'Rasm 4 MB dan oshmasligi kerak.'},{status:413});
  const form=await new Response(bytes,{headers:{'Content-Type':request.headers.get('content-type')??''}}).formData().catch(()=>null);
  if(!form)return Response.json({error:'Yuklangan ma’lumotlarni o‘qib bo‘lmadi.'},{status:400});
  const input=create.safeParse({title:form.get('title'),body:form.get('body'),
    groupId:form.get('groupId')||undefined,projectUrl:form.get('projectUrl')||undefined});
  if(!input.success)return Response.json({error:'Sarlavha, matn va loyiha havolasini tekshiring.'},{status:400});
  const upload=form.get('image');
  if(typeof upload==='string'&&upload)return Response.json({error:'Rasm faylini tanlang.'},{status:400});
  let image:Uint8Array<ArrayBuffer>|undefined;
  if(upload&&typeof upload!=='string'&&upload.size){
    if(upload.size>limit)return Response.json({error:'Rasm 4 MB dan oshmasligi kerak.'},{status:413});
    try{
      const instance=sharp(Buffer.from(await upload.arrayBuffer()),{limitInputPixels:16_000_000,failOn:'error'});
      const info=await instance.metadata();
      if(!info.format||!['jpeg','png','webp'].includes(info.format))throw Error('Format');
      image=Uint8Array.from(await instance.rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer());
    }catch{return Response.json({error:'JPEG, PNG yoki WebP formatidagi rasm yuklang.'},{status:400});}
  }
  return Response.json(await createCommunityPost(studentId,input.data,image),{status:201});
}

export async function POST(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  const multipart=request.headers.get('content-type')?.startsWith('multipart/form-data;')??false;
  if(user.role!=='STUDENT'||!user.studentId||!sameOrigin(request,multipart?'multipart/form-data':'application/json'))return new Response(null,{status:403});
  const studentId=user.studentId;
  try{
    if(multipart)return await publish(request,studentId);
    const raw=await readBounded(request,16_384);
    let decoded;
    try{decoded=raw?JSON.parse(raw.toString('utf8')):null;}catch{decoded=null;}
    const parsed=actions.safeParse(decoded);
    if(!parsed.success)return Response.json({error:'Maydonlar yoki HTTPS havolalarini tekshiring.'},{status:400});
    const input=parsed.data;
    switch(input.action){
      case 'like':case 'comment':case 'report':return Response.json(await mutateBlog(studentId,input));
      case 'event':return Response.json(await enrollEvent(studentId,input.eventId,input.join));
      default:return Response.json(await mutateHack(studentId,input));
    }
  }catch(error){
    if(error instanceof MutationError)return Response.json({error:error.message},{status:error.status});
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002')
      return Response.json({error:'Bu jamoa nomi band. Boshqa nomni tanlang.'},{status:409});
    throw error;
  }
}
