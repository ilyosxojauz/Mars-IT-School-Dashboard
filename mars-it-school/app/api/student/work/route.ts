import { z } from 'zod';
import { communityId as id,projectLink,readBounded } from '@/lib/community-input';
import { removeWorkItem,savePortfolio,storeDiskFile,studentDiskFileLimit } from '@/lib/student-work';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';

const command=z.discriminatedUnion('action',[
  z.object({action:z.literal('portfolio'),title:z.string().trim().min(3).max(100),description:z.string().trim().max(1200),url:projectLink}).strict(),
  z.object({action:z.literal('remove'),id,source:z.enum(['disk','portfolio'])}).strict(),
]);
export async function POST(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  const upload=request.headers.get('content-type')?.split(';')[0]==='application/octet-stream';
  if(user.role!=='STUDENT'||!user.studentId||!sameOrigin(request,upload?'application/octet-stream':'application/json'))
    return new Response(null,{status:403});
  try{
    if(upload){
      let name='';
      try{name=decodeURIComponent(request.headers.get('x-file-name')??'').trim();}catch{/* invalid file name */}
      if(!name||name.length>180||/[\p{C}\\/]/u.test(name))throw new MutationError('Fayl nomini tekshiring.');
      const raw=await readBounded(request,studentDiskFileLimit);
      if(!raw)throw new MutationError('Faylni o‘qib bo‘lmadi yoki hajmi 40 MB dan katta.',413);
      const row=await storeDiskFile(user.studentId,name,Uint8Array.from(raw));
      return Response.json({...row,message:'Fayl shaxsiy diskka yuklandi.'},{status:201});
    }
    const raw=await readBounded(request,16_384);
    let data;
    try{data=raw?JSON.parse(raw.toString('utf8')):null;}catch{data=null;}
    const parsed=command.safeParse(data);
    if(!parsed.success)throw new MutationError('Portfolio ma’lumotlari yoki HTTPS havolasini tekshiring.');
    const item=parsed.data;
    if(item.action==='remove')await removeWorkItem(user.studentId,item.id,item.source);
    else await savePortfolio(user.studentId,{title:item.title,description:item.description,url:item.url});
    return Response.json({message:item.action==='remove'?'Yozuv o‘chirildi.':'Portfolio saqlandi.'});
  }catch(error){
    if(!(error instanceof MutationError))throw error;
    return Response.json({error:error.message},{status:error.status});
  }
}
