import { getPrisma } from './db.ts';
import { lockWallet } from './gamification.ts';
import { MutationError } from './mutations.ts';

export const studentDiskQuota=200*1024*1024;
export const studentDiskFileLimit=40*1024*1024;

export function storeDiskFile(studentId:string,name:string,bytes:Uint8Array<ArrayBuffer>) {
  if(!bytes.length||bytes.length>studentDiskFileLimit)throw new MutationError('Fayl 1 baytdan 40 MB gacha bo‘lsin.',413);
  return getPrisma().$transaction(async db=>{
    await lockWallet(db,studentId);
    const used=(await db.studentDiskFile.aggregate({where:{studentId},_sum:{size:true}}))._sum.size??0;
    if(used+bytes.length>studentDiskQuota)throw new MutationError('Shaxsiy diskda yetarli joy yo‘q.',409);
    return db.studentDiskFile.create({data:{studentId,name,size:bytes.length,data:bytes},select:{id:true}});
  });
}

export function savePortfolio(studentId:string,input:{title:string;description:string;url:string}) {
  return getPrisma().studentPortfolio.create({data:{studentId,...input},select:{id:true}});
}

export async function removeWorkItem(studentId:string,id:string,type:'disk'|'portfolio') {
  const db=getPrisma();
  const result=type==='disk'?await db.studentDiskFile.deleteMany({where:{id,studentId}}):
    await db.studentPortfolio.deleteMany({where:{id,studentId}});
  if(!result.count)throw new MutationError('Yozuv topilmadi.',404);
}

export async function portfolio(studentId:string){
  const db=getPrisma();
  const [manual,approved,hack]=await Promise.all([
    db.studentPortfolio.findMany({where:{studentId},orderBy:{createdAt:'desc'}}),
    db.homeworkSubmission.findMany({where:{enrollment:{studentId},homework:{kind:'PROJECT'},status:'ACCEPTED'},
      select:{homework:{select:{id:true,title:true,group:{select:{name:true}}}},enrollmentId:true,grade:true,reviewedAt:true,url:true},
      orderBy:{reviewedAt:'desc'}}),
    db.hackEntry.findMany({where:{contest:{resultsAt:{not:null}},OR:[{studentId},{team:{members:{some:{studentId}}}}]},
      select:{id:true,title:true,summary:true,github:true,score:true,contest:{select:{title:true}}},orderBy:{submittedAt:'desc'}}),
  ]);
  return {manual,approved,hack};
}

export function submittedAttempts(studentId:string,page:number,attemptId?:string) {
  return getPrisma().homeworkAttempt.findMany({
    where:{id:attemptId,submission:{enrollment:{studentId}}},orderBy:[{submittedAt:'desc'},{id:'desc'}],
    skip:attemptId?0:(page-1)*15,take:attemptId?1:16,
    select:{id:true,number:true,status:true,url:true,grade:true,feedback:true,coins:true,content:true,reviewedAt:true,submittedAt:true,
      file:{select:{name:true,size:true}},submission:{select:{homework:{select:{id:true,title:true,group:{select:{name:true}}}}}}}});
}

export async function studentFiles(studentId:string,source:'homework'|'disk',query:string,page:number) {
  const db=getPrisma(), name=query?{contains:query,mode:'insensitive' as const}:undefined;
  const [usage,rows]=await Promise.all([
    db.studentDiskFile.aggregate({where:{studentId},_sum:{size:true},_count:{id:true}}),
    source==='disk'?db.studentDiskFile.findMany({where:{studentId,name},select:{id:true,name:true,size:true,createdAt:true},
      orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*20,take:21}).then(items=>items.map(item=>({...item,label:null}))):
      db.homeworkFile.findMany({where:{name,attempt:{submission:{enrollment:{studentId}}},
        },select:{attemptId:true,name:true,size:true,attempt:{select:{submittedAt:true,submission:{select:{homework:{select:{title:true}}}}}}},
        orderBy:[{attempt:{submittedAt:'desc'}},{attemptId:'desc'}],skip:(page-1)*20,take:21})
        .then(items=>items.map(item=>({id:item.attemptId,name:item.name,size:item.size,createdAt:item.attempt.submittedAt,
          label:item.attempt.submission.homework.title}))),
  ]);
  return {used:usage._sum.size??0,count:usage._count.id,rows};
}

export function attachmentResponse(file:{name:string;size:number;data:Uint8Array<ArrayBuffer>}) {
  const name=encodeURIComponent(file.name.toWellFormed()).replace(/['()*]/g,value=>'%'+value.charCodeAt(0).toString(16));
  return new Response(file.data,{headers:{'Content-Type':'application/octet-stream',
    'Content-Disposition':"attachment; filename=\"download\"; filename*=UTF-8''"+name,'Content-Length':String(file.size),
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
