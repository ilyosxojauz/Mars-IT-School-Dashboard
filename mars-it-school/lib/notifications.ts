import { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';
import { avatarImage,readAvatar } from './student-avatar.ts';
import { unreadMail } from './mailbox.ts';
import { defaults,notificationHome,type Audience,type NoticeItem } from './notifications-shared.ts';
import { publicPushKey } from './notification-push.ts';

type Tx=Prisma.TransactionClient;
export type NoticeEvent={id:string;recipients:string[];actor?:string;category:string;kind:string;
  title:string;body:string;objectId?:string;href?:string;at?:Date;guard?:object;priority?:string;imageUrl?:string};
export function emitNotification(tx:Tx,event:NoticeEvent){
  return tx.$queryRaw`SELECT 1 FROM mars_notice(${event.id},${event.recipients}::text[],${event.actor??null},${event.category},
    ${event.kind},${event.title},${event.body},${event.objectId??null},${event.href??null},
    coalesce(${event.at??null}::timestamp,CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),${event.guard?JSON.stringify(event.guard):null}::jsonb,
    ${event.priority??'NORMAL'},${event.imageUrl??null})`;
}
export async function notificationPreferences(userId:string){
  const entry=await getPrisma().notificationPreference.findUnique({where:{userId},select:{
    mutedCategories:true,shopCategories:true,sound:true,push:true,quiet:true,
  }});
  return entry??defaults;
}
const include={event:{select:{imageUrl:true}},sender:{select:{role:true,username:true,teacher:{select:{firstName:true,lastName:true}},
  student:{select:{firstName:true,lastName:true,profile:{select:{avatar:true}},avatarProduct:{select:{tone:true}}}},
}}} as const;
type NoticeRecord=Prisma.NotificationGetPayload<{include:typeof include}>;
function present(row:NoticeRecord):NoticeItem{
  const {sender}=row,person=sender?.student??sender?.teacher;
  const name=person?person.firstName+' '+person.lastName:sender?.role==='ADMIN'?'Administrator':sender?.username;
  return {id:row.id,sequence:String(row.sequence),title:row.title,body:row.body,category:row.category,kind:row.kind,
    priority:row.priority,href:row.href,createdAt:row.createdAt.toISOString(),readAt:row.readAt?.toISOString()??null,
    imageUrl:row.event.imageUrl,sender:name?{name,avatar:sender?.student?
      avatarImage(readAvatar(sender.student.profile?.avatar,sender.student.avatarProduct?.tone)):null}:null};
}
export async function listNotifications(userId:string,{q='',category='',status='',page=1,limit=25}={}){
  const db=getPrisma();
  const base={recipientId:userId,deletedAt:null};
  const where:Prisma.NotificationWhereInput={...base,...(category?{category}:{}),...(status==='new'?{readAt:null}:{}),
    ...(q?{OR:[{title:{contains:q,mode:'insensitive'}},{body:{contains:q,mode:'insensitive'}}]}:{})};
  const [rows,total,unread]=await Promise.all([
    db.notification.findMany({where,include,orderBy:{sequence:'desc'},skip:(page-1)*limit,take:limit}),
    db.notification.count({where}),db.notification.count({where:{...base,readAt:null}}),
  ]);
  return {items:rows.map(present),total,unread};
}
export async function liveNotifications(userId:string,role:string,cursor?:bigint){
  const db=getPrisma();
  const [latest,changes,preferences,mail]=await Promise.all([
    listNotifications(userId,{limit:8}),
    cursor===undefined?Promise.resolve([]):db.notification.findMany({
      where:{recipientId:userId,sequence:{gt:cursor}},include,orderBy:{sequence:'asc'},take:80}),
    notificationPreferences(userId),
    role==='STUDENT'||role==='TEACHER'?unreadMail(userId):Promise.resolve(0),
  ]);
  return {...latest,mail,preferences,changes:changes.filter(item=>!item.deletedAt&&!item.readAt).map(present),
    cursor:changes.length?String(changes.at(-1)!.sequence):cursor===undefined?(latest.items[0]?.sequence??'0'):String(cursor),
    more:changes.length===80};
}
export async function changeNotification(userId:string,action:'read'|'all'|'remove',id?:string){
  const db=getPrisma(), base={recipientId:userId,deletedAt:null};
  if(action==='all'){
    await db.notification.updateMany({where:{...base,readAt:null},data:{readAt:new Date()}});
    return;
  }
  const result=await db.notification.updateMany({where:{...base,id},data:action==='remove'?{deletedAt:new Date()}:{readAt:new Date()}});
  if(!result.count)throw new MutationError('Bildirishnoma topilmadi.',404);
}
export async function createNotificationAnnouncement(input:{
  actor:string;id:string;audience:Audience;target?:string;title:string;body:string;href?:string;imageUrl?:string;priority:string;when?:Date;
}){
  return getPrisma().$transaction(async tx=>{
    const role=input.audience==='students'?'STUDENT':input.audience==='teachers'?'TEACHER':null;
    const dimension=input.audience==='group'?Prisma.sql`g.id`:input.audience==='branch'?Prisma.sql`g."branchId"`:Prisma.sql`g."courseId"`;
    const date=today();
    const where=input.audience==='all'?Prisma.empty:role?Prisma.sql`WHERE u.role::text=${role}`:
      input.audience==='user'?Prisma.sql`WHERE u.id=${input.target??''}`:
      Prisma.sql`WHERE EXISTS(SELECT 1 FROM "Group" g WHERE ${dimension}=${input.target??''}
        AND (g."teacherId"=u."teacherId" OR EXISTS(
          SELECT 1 FROM "Enrollment" e WHERE e."groupId"=g.id AND e."studentId"=u."studentId"
          AND e."joinedAt"<=${date} AND (e."leftAt" IS NULL OR e."leftAt">=${date}))))`;
    const people=await tx.$queryRaw<{id:string}[]>`SELECT u.id FROM "User" u ${where}`;
    const recipients=people.filter(row=>row.id!==input.actor).map(row=>row.id);
    if(!recipients.length)throw new MutationError('Qamrovda qabul qiluvchilar yo‘q.',409);
    await emitNotification(tx,{id:'admin:'+input.actor+':'+input.id,recipients,actor:input.actor,category:'system',
      kind:'admin_announcement',title:input.title,body:input.body,at:input.when,href:input.href,priority:input.priority,imageUrl:input.imageUrl,
      guard:{scope:'announcement',audience:input.audience,id:input.target}});
    return recipients.length;
  });
}
export async function announcementTargets(){
  const db=getPrisma();
  const [branches,groups,courses,users]=await Promise.all([
    db.branch.findMany({orderBy:{name:'asc'},select:{id:true,name:true}}),db.group.findMany({orderBy:{name:'asc'},select:{id:true,name:true}}),
    db.course.findMany({orderBy:{name:'asc'},select:{id:true,name:true}}),
    db.user.findMany({orderBy:{username:'asc'},select:{id:true,username:true,role:true}}),
  ]);
  return {branch:branches,group:groups,course:courses,user:users.map(row=>({id:row.id,name:row.username+' · '+row.role}))};
}
export {publicPushKey,notificationHome};
