import { randomBytes, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { MutationError } from './mutations.ts';
import { hackPhase } from './community-rules.ts';

type Tx=Prisma.TransactionClient;
const person={select:{id:true,firstName:true,lastName:true}} as const;
async function lockContest(db:Tx,id:string) {
  await db.$queryRaw`SELECT id FROM "HackContest" WHERE id=${id} FOR UPDATE`;
  const contest=await db.hackContest.findUnique({where:{id}});
  if(!contest)throw new MutationError('Tanlov topilmadi.',404);
  return contest;
}
export async function hackList(studentId:string){
  const db=getPrisma();
  const [contests,certificates]=await Promise.all([
    db.hackContest.findMany({where:{status:'PUBLISHED'},orderBy:[{startsAt:'desc'},{id:'asc'}],
      select:{id:true,title:true,description:true,opensAt:true,startsAt:true,endsAt:true,resultsAt:true,
        participants:{where:{studentId},select:{studentId:true}}}}),
    db.studentCertificate.findMany({where:{studentId,revokedAt:null,hackEntryId:{not:null},hackEntry:{contest:{resultsAt:{not:null}}}},
      select:{id:true,title:true,verificationUrl:true},orderBy:{issuedAt:'desc'}}),
  ]);
  return {contests,certificates};
}
export async function hackView(id:string,studentId:string){
  const db=getPrisma();
  const contest=await db.hackContest.findUnique({where:{id,status:'PUBLISHED'},
    include:{teams:{orderBy:{name:'asc'},select:{id:true,name:true,captainId:true,members:{
      orderBy:{joinedAt:'asc'},select:{student:person},
    }}},participants:{where:{teamId:null},select:{student:person}}}});
  if(!contest)return null;
  const phase=hackPhase(contest);
  const member=await db.hackParticipant.findUnique({where:{contestId_studentId:{contestId:id,studentId}},
    select:{teamId:true,team:{select:{captainId:true,code:true}}}});
  const gallery=phase==='review'||phase==='results';
  const entries=await db.hackEntry.findMany({where:{contestId:id,
    ...(!gallery?(member?.teamId?{teamId:member.teamId}:{studentId}):{})},
    select:{id:true,studentId:true,teamId:true,title:true,summary:true,topic:true,github:true,demo:true,video:true,submittedAt:true,
      student:person,team:{select:{name:true}},...(phase==='results'?{score:true,feedback:true}:{})},
    orderBy:phase==='results'?[{score:{sort:'desc',nulls:'last'}},{submittedAt:'asc'},{id:'asc'}]:[{submittedAt:'desc'},{id:'asc'}],
  });
  const own=entries.find(entry=>member?.teamId?entry.teamId===member.teamId:entry.studentId===studentId);
  const certificate=phase==='results'&&own?await db.studentCertificate.findUnique({
    where:{studentId_hackEntryId:{studentId,hackEntryId:own.id},revokedAt:null},select:{id:true},
  }):null;
  return {contest,phase,member,gallery,entries,own,certificate};
}

type HackAction={action:'solo';contestId:string}
  |{action:'team';contestId:string;name:string}
  |{action:'join';contestId:string;code:string}
  |{action:'submit';contestId:string;title:string;topic:string;summary:string;github:string;demo?:string;video?:string};

export function mutateHack(studentId:string,input:HackAction) {
  return getPrisma().$transaction(async db=>{
    const contest=await lockContest(db,input.contestId);
    if(contest.status!=='PUBLISHED')throw new MutationError('Tanlov topilmadi.',404);
    const phase=hackPhase(contest);
    const key={contestId:contest.id,studentId};
    const member=await db.hackParticipant.findUnique({where:{contestId_studentId:key},
      select:{teamId:true,team:{select:{captainId:true}}}});
    if(input.action==='submit'){
      if(phase!=='live')throw new MutationError('Loyiha topshirish vaqti ochiq emas.',409);
      if(!member||member.teamId&&member.team?.captainId!==studentId)throw new MutationError('Loyihani yakka ishtirokchi yoki jamoa sardori yuboradi.',403);
      if(!contest.topics.includes(input.topic))throw new MutationError('Tanlov mavzularidan birini tanlang.');
      const data={title:input.title,summary:input.summary,topic:input.topic,github:input.github,
        demo:input.demo||null,video:input.video||null};
      await db.hackEntry.upsert({where:{contestId_studentId:key},create:{...key,teamId:member.teamId,...data},
        update:{...data,submittedAt:new Date()}});
      return {message:'Loyiha topshirildi.'};
    }
    if(phase!=='registration')throw new MutationError('Ro‘yxatdan o‘tish vaqti ochiq emas.',409);
    if(input.action==='solo'){
      if(member?.teamId)throw new MutationError('Siz jamoaga a’zosiz.',409);
      if(!member)await db.hackParticipant.create({data:key});
      return {message:'Yakka ishtirokchi sifatida ro‘yxatdasiz.'};
    }
    if(member?.teamId)throw new MutationError('Siz allaqachon jamoaga a’zosiz.',409);
    let teamId;
    if(input.action==='team'){
      const team=await db.hackTeam.create({data:{contestId:contest.id,captainId:studentId,name:input.name,
        code:randomBytes(6).toString('hex').toUpperCase()},select:{id:true}});
      teamId=team.id;
    }else{
      const team=await db.hackTeam.findUnique({where:{code:input.code,contestId:contest.id},select:{id:true,
        captainId:true,_count:{select:{members:true}}}});
      if(!team||!team.captainId)throw new MutationError('Bu tanlovda taklif kodi topilmadi.',404);
      if(team._count.members>=contest.teamLimit)throw new MutationError('Jamoada bo‘sh joy qolmagan.',409);
      teamId=team.id;
    }
    await db.hackParticipant.upsert({where:{contestId_studentId:key},create:{...key,teamId},update:{teamId}});
    return {message:input.action==='team'?'Jamoa yaratildi.':'Jamoaga qo‘shildingiz.'};
  });
}

type ContestInput={id?:string;title:string;description:string;preparation:string;topics:string[];teamLimit:number;
  opensAt:Date;startsAt:Date;endsAt:Date;status:string};
export function saveContest(input:ContestInput) {
  const {id,...data}=input;
  if(data.opensAt>=data.startsAt||data.startsAt>=data.endsAt)throw new MutationError('Ro‘yxat ochilishi, boshlanish va tugash vaqtlari ketma-ket bo‘lishi kerak.');
  return getPrisma().$transaction(async db=>{
    if(!id)return db.hackContest.create({data});
    const contest=await lockContest(db,id);
    if(contest.resultsAt)return db.hackContest.update({where:{id},data:{status:data.status==='DRAFT'?'ARCHIVED':data.status}});
    const max=await db.hackParticipant.groupBy({by:['teamId'],where:{contestId:id,teamId:{not:null}},_count:{teamId:true}});
    if(max.some(row=>row._count.teamId>data.teamLimit))throw new MutationError('Jamoa limiti mavjud tarkibdan kam bo‘la olmaydi.',409);
    const entries=await db.hackEntry.findMany({where:{contestId:id},select:{topic:true}});
    if(entries.some(entry=>!data.topics.includes(entry.topic)))throw new MutationError('Topshirilgan loyiha mavzusini o‘chirib bo‘lmaydi.',409);
    if(entries.length&&(data.startsAt.getTime()!==contest.startsAt.getTime()||data.endsAt<contest.endsAt))
      throw new MutationError('Loyiha topshirilgan tanlovning boshlanish vaqtini o‘zgartirish yoki muddatini qisqartirish mumkin emas.',409);
    return db.hackContest.update({where:{id},data});
  });
}

export function gradeHack(contestId:string,entryId:string,score:number,feedback:string){
  return getPrisma().$transaction(async db=>{
    const contest=await lockContest(db,contestId);
    if(hackPhase(contest)!=='review')throw new MutationError('Baholash topshirish muddati tugagach ochiladi.',409);
    const changed=await db.hackEntry.updateMany({where:{id:entryId,contestId},data:{score,feedback}});
    if(!changed.count)throw new MutationError('Loyiha topilmadi.',404);
  });
}

export function releaseHack(contestId:string){
  return getPrisma().$transaction(async db=>{
    const contest=await lockContest(db,contestId);
    if(contest.resultsAt)return;
    if(contest.status!=='PUBLISHED'||hackPhase(contest)!=='review')throw new MutationError('Natijalarni e’lon qilish vaqti kelmagan.',409);
    const entries=await db.hackEntry.findMany({where:{contestId},
      select:{id:true,studentId:true,score:true,team:{select:{members:{select:{studentId:true}}}}}});
    if(!entries.length||entries.some(entry=>entry.score===null))throw new MutationError('Natija uchun barcha topshirilgan loyihalarni baholang.',409);
    const now=new Date();
    await db.studentCertificate.createMany({data:entries.flatMap(entry=>
      (entry.team?.members??[{studentId:entry.studentId}]).map(({studentId})=>{
        const id=randomUUID();
        return {id,studentId,hackEntryId:entry.id,title:contest.title+' · Ishtirok sertifikati',
          issuedAt:now,verificationUrl:'/student/hackathon/certificate/'+id};
      })),skipDuplicates:true});
    await db.hackContest.update({where:{id:contestId},data:{resultsAt:now}});
  });
}
