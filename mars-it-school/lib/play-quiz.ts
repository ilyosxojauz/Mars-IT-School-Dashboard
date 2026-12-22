import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';

export type QuizQuestion = { prompt: string; options: string[]; correct: number };
export type QuizMember = { studentId: string } | { teacherId: string };
export type QuizAction = { action:'create'; groupId:string; title:string; questions:QuizQuestion[] }
  | { action:'start'|'close'; id:string } | { action:'join'; code:string }
  | { action:'answer'; id:string; round:number; choice:number };
type Answer = { round:number; choice:number; score:number };
type Tx = Prisma.TransactionClient;
const countdown = 3_000;
const questionTime = 12_000;
const revealTime = 2_000;
export const quizRoundMs = questionTime+revealTime;

export function quizTimeline(quiz: { startsAt:Date|null; closedAt:Date|null }, count:number, now:number) {
  const start = quiz.startsAt?.getTime();
  if (quiz.closedAt) return { phase:'finished' as const, round:null, endsAt:null };
  if (start===undefined) return {phase:'waiting' as const, round:null, endsAt:null};
  const elapsed=now-start;
  if(elapsed<0) return {phase:'countdown' as const,round:null,endsAt:start};
  const round=Math.floor(elapsed/quizRoundMs);
  if(round>=count) return {phase:'finished' as const,round:null,endsAt:null};
  const opens=start+round*quizRoundMs;
  return elapsed%quizRoundMs<questionTime
    ? {phase:'question' as const,round,endsAt:opens+questionTime}
    : {phase:'reveal' as const,round,endsAt:opens+quizRoundMs};
}

const include = { seats: { include: { student: { select: { firstName:true,lastName:true } } } } } as const;
const getQuiz = (db:Tx,id:string) => db.playQuiz.findUnique({where:{id},include});
type Quiz = NonNullable<Awaited<ReturnType<typeof getQuiz>>>;
export const quizScore = (answers:Prisma.JsonValue) => (answers as unknown as Answer[]).reduce((total, answer)=>total+answer.score,0);
function present(quiz:Quiz,member:QuizMember, now:number) {
  const questions=quiz.questions as unknown as QuizQuestion[];
  const time=quizTimeline(quiz,questions.length,now);
  const question=time.round===null?null:questions[time.round];
  const mine='studentId' in member?quiz.seats.find(seat=>seat.studentId===member.studentId):undefined;
  const answer=(mine?.answers as unknown as Answer[]|undefined)?.find(item=>item.round===time.round);
  const ranked = time.phase==='finished'||time.phase==='reveal';
  return { id:quiz.id,title:quiz.title,code:quiz.code,...time,serverNow:now,total:questions.length,
    question:question?{prompt:question.prompt, options:question.options, correct:time.phase==='reveal'?question.correct:null}:null,
    ownChoice:answer?.choice??null, ownScore:ranked&&mine?quizScore(mine.answers):null,
    scoreboard:quiz.seats.map(seat=>({name:seat.student.firstName+' '+seat.student.lastName,score:ranked?quizScore(seat.answers):null,
      me:seat.studentId===mine?.studentId})).sort((a,b)=>(b.score??0)-(a.score??0)||a.name.localeCompare(b.name)),
  };
}
export type QuizRoom = ReturnType<typeof present>;

async function teacherGroup(db:Tx,teacherId:string,groupId:string) {
  const group=await db.group.findUnique({where:{id:groupId,teacherId},select:{id:true}});
  if(!group) throw new MutationError('Bu guruhga ruxsat yo‘q.',403);
}
async function studentGroup(db:Tx,studentId:string,groupId:string) {
  const date=today();
  const seat=await db.enrollment.findFirst({where:{groupId,studentId,joinedAt:{lte:date},
    OR:[{leftAt:null},{leftAt:{gte:date}}]},select:{id:true}});
  if(!seat) throw new MutationError('Bu viktorina sizning guruhingiz uchun ochilmagan.',403);
}
async function getRecord(db:Tx,studentId:string,now:number) {
  const seats=await db.playQuizSeat.findMany({where:{studentId},select:{answers:true,
    quiz:{select:{startsAt:true,closedAt:true,questions:true}}}});
  return seats.reduce<number|null>((best,{answers,quiz})=>{
    const finished=quizTimeline(quiz,(quiz.questions as unknown as QuizQuestion[]).length,now).phase==='finished';
    return finished&&(answers as unknown as Answer[]).length?Math.max(best??0,quizScore(answers)):best;
  },null);
}

export async function quizSnapshot(member:QuizMember,id?:string,groupId?:string) {
  const db=getPrisma();
  if('teacherId' in member) {
    if(id){
      const quiz=await getQuiz(db,id);
      if(!quiz) throw new MutationError('Viktorina topilmadi.',404);
      await teacherGroup(db,member.teacherId,quiz.groupId);
      return {room:present(quiz,member,Date.now()),best:null};
    }
    if(!groupId) throw new MutationError('Guruhni tanlang.');
    await teacherGroup(db,member.teacherId,groupId);
    const quiz=await db.playQuiz.findFirst({where:{groupId},orderBy:{createdAt:'desc'},include});
    return {room:quiz?present(quiz,member,Date.now()):null,best:null};
  }
  const now=Date.now();
  const best=await getRecord(db,member.studentId,now);
  if(!id) return {room:null,best};
  const quiz=await getQuiz(db,id);
  if(!quiz||!quiz.seats.some(seat=>seat.studentId===member.studentId)) throw new MutationError('Viktorina topilmadi.',404);
  await studentGroup(db,member.studentId,quiz.groupId);
  return {room:present(quiz,member,now),best};
}

export function mutateQuiz(member:QuizMember,input:QuizAction) {
  return getPrisma().$transaction(async db=>{
    if(input.action==='create'){
      if(!('teacherId' in member)) throw new MutationError('Xonani faqat ustoz ochadi.',403);
      await teacherGroup(db,member.teacherId,input.groupId);
      const quiz=await db.playQuiz.create({data:{groupId:input.groupId,code:randomBytes(5).toString('hex').toUpperCase(),
        title:input.title,questions:input.questions},include});
      return {room:present(quiz,member,Date.now())};
    }
    const match=input.action==='join'?await db.playQuiz.findUnique({where:{code:input.code},select:{id:true}}):input;
    if(!match) throw new MutationError('Xona kodi topilmadi.',404);
    await db.$queryRaw`SELECT id FROM "PlayQuiz" WHERE id = ${match.id} FOR UPDATE`;
    let quiz=await getQuiz(db,match.id);
    if(!quiz) throw new MutationError('Viktorina topilmadi.',404);
    const questions=quiz.questions as unknown as QuizQuestion[];
    const now=Date.now();
    const time=quizTimeline(quiz,questions.length,now);
    if(input.action==='start'||input.action==='close'){
      if(!('teacherId' in member)) throw new MutationError('Bu amal ustoz uchun.',403);
      await teacherGroup(db,member.teacherId,quiz.groupId);
      if(input.action==='start'&&(quiz.startsAt||quiz.closedAt||!quiz.seats.length)) throw new MutationError('Boshlash uchun kamida bitta o‘quvchi kerak.',409);
      if(input.action==='close'&&time.phase==='finished') throw new MutationError('Viktorina yakunlangan.',409);
      quiz=await db.playQuiz.update({where:{id:quiz.id},data:input.action==='start'?{startsAt:new Date(now+countdown)}:{closedAt:new Date(now)},include});
    } else {
      if(!('studentId' in member)) throw new MutationError('Bu amal o‘quvchi uchun.',403);
      const studentId=member.studentId;
      await studentGroup(db,studentId,quiz.groupId);
      const seat=quiz.seats.find(item=>item.studentId===studentId);
      if(input.action==='join'){
        if(!seat){
          if(time.phase==='finished'||time.phase==='reveal'&&time.round===questions.length-1) throw new MutationError('Viktorina yakunlanmoqda.',409);
          await db.playQuizSeat.create({data:{quizId:quiz.id,studentId}});
        }
      } else if(input.action==='answer'){
        if(!seat||time.phase!=='question'||input.round!==time.round) throw new MutationError('Bu savolga javob berish vaqti tugagan.',409);
        const answers=seat.answers as unknown as Answer[];
        if(answers.some(answer=>answer.round===input.round)) throw new MutationError('Javobingiz avval saqlangan.',409);
        const correct=questions[input.round].correct===input.choice;
        const score=correct?100+Math.floor(50*(time.endsAt-now)/questionTime):0;
        await db.playQuizSeat.update({where:{quizId_studentId:{quizId:quiz.id,studentId}},data:{answers:[...answers,{round:input.round,choice:input.choice,score}]}});
      }
      quiz=await getQuiz(db,quiz.id);
      if(!quiz) throw new MutationError('Viktorina topilmadi.',404);
    }
    return {room:present(quiz,member,now)};
  });
}
