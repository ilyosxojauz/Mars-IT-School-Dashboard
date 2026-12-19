import { Prisma, type Role } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';

type MailUser={id:string;role:Role;studentId:string|null;teacherId:string|null};
const identity={id:true,role:true,student:{select:{firstName:true,lastName:true}},teacher:{select:{firstName:true,lastName:true}}} as const;
export const mailName=(user:{student:{firstName:string;lastName:string}|null;teacher:{firstName:string;lastName:string}|null})=>{
  const person=user.student??user.teacher;
  return person?person.firstName+' '+person.lastName:'Faol bo‘lmagan akkaunt';
};
const active=(date:string)=>({joinedAt:{lte:date},OR:[{leftAt:null},{leftAt:{gte:date}}]});

function eligiblePeers(user:MailUser) {
  const db=getPrisma(), dates=active(today());
  if(user.role==='STUDENT'&&user.studentId)return db.user.findMany({where:{role:'TEACHER',
    teacher:{groupRecords:{some:{enrollmentRecords:{some:{studentId:user.studentId,...dates}}}}}},select:identity});
  if(user.role==='TEACHER'&&user.teacherId)return db.user.findMany({where:{role:'STUDENT',
    student:{enrollmentRecords:{some:{group:{teacherId:user.teacherId},...dates}}}},select:identity});
  return Promise.resolve([]);
}

export async function unreadMail(userId:string){
  const db=getPrisma();
  const [direct,announcements]=await Promise.all([
    db.directMessage.count({where:{recipientId:userId,readAt:null}}),
    db.announcementReceipt.count({where:{userId,readAt:null,announcement:{archivedAt:null}}}),
  ]);
  return direct+announcements;
}

export async function mailbox(user:MailUser,peer:string|undefined,page:number,announcementPage=1,focus?:{message?:string;announcement?:string}){
  const db=getPrisma();
  const [eligible,activity,announcements,unread]=await Promise.all([
    eligiblePeers(user),
    db.$queryRaw<{peer:string;last:Date;unread:number}[]>`
      SELECT CASE WHEN "senderId"=${user.id} THEN "recipientId" ELSE "senderId" END AS peer,
        max("createdAt") AS last,count(*) FILTER (WHERE "recipientId"=${user.id} AND "readAt" IS NULL)::int AS unread
      FROM "DirectMessage" WHERE "senderId"=${user.id} OR "recipientId"=${user.id} GROUP BY 1 ORDER BY last DESC
    `,
    db.announcementReceipt.findMany({where:{userId:user.id,announcementId:focus?.announcement,announcement:{archivedAt:null}},
      orderBy:[{announcement:{createdAt:'desc'}},{announcementId:'desc'}],skip:focus?.announcement?0:(announcementPage-1)*25,take:26,include:{
        announcement:{select:{id:true,title:true,body:true,createdAt:true}},
      }}),
    unreadMail(user.id),
  ]);
  const allowed=new Set(eligible.map(item=>item.id));
  const past=activity.map(row=>row.peer).filter(id=>!allowed.has(id));
  const profiles=[...eligible,...await db.user.findMany({where:{id:{in:past}},select:identity})];
  const contacts=profiles.map(item=>{
    const current=activity.find(row=>row.peer===item.id);
    return {id:item.id,name:mailName(item),canSend:allowed.has(item.id),unread:current?.unread??0,last:current?.last?.getTime()??0};
  }).sort((a,b)=>b.last-a.last||a.name.localeCompare(b.name));
  const current=contacts.find(item=>item.id===peer)??(!peer?contacts[0]:undefined);
  const messages=current?await db.directMessage.findMany({
    where:{id:focus?.message,OR:[{senderId:user.id,recipientId:current.id},{senderId:current.id,recipientId:user.id}]},
    orderBy:[{createdAt:'desc'},{id:'desc'}],skip:focus?.message?0:(page-1)*25,take:26,
    select:{id:true,senderId:true,recipientId:true,body:true,createdAt:true,readAt:true},
  }):[];
  return {contacts,current,messages,announcements,unread};
}

export async function sendMessage(user:MailUser,peerId:string,body:string){
  const db=getPrisma();
  return db.$transaction(async tx=>{
    const peer=await tx.user.findUnique({where:{id:peerId},select:{id:true,role:true,studentId:true,teacherId:true}});
    const studentId=user.role==='STUDENT'&&peer?.role==='TEACHER'?user.studentId:
      user.role==='TEACHER'&&peer?.role==='STUDENT'?peer.studentId:null;
    const teacherId=user.role==='TEACHER'&&peer?.role==='STUDENT'?user.teacherId:
      user.role==='STUDENT'&&peer?.role==='TEACHER'?peer.teacherId:null;
    if(!studentId||!teacherId)throw new MutationError('Bu suhbat uchun ruxsat yo‘q.',403);
    const date=today();
    const [membership]=await tx.$queryRaw<{id:string}[]>`
      SELECT e.id FROM "Enrollment" e JOIN "Group" g ON g.id=e."groupId"
      WHERE e."studentId"=${studentId} AND g."teacherId"=${teacherId} AND e."joinedAt"<=${date}
        AND (e."leftAt" IS NULL OR e."leftAt">=${date})
      LIMIT 1 FOR SHARE OF e,g
    `;
    if(!membership)throw new MutationError('Xabar yuborish uchun faol o‘qituvchi va o‘quvchi bog‘lanishi kerak.',403);
    return tx.directMessage.create({data:{senderId:user.id,recipientId:peerId,body},select:{id:true}});
  });
}

export async function readMail(userId:string,type:'direct'|'announcement',id:string) {
  const db=getPrisma();
  if(type==='direct'){
    const row=await db.directMessage.findUnique({where:{id,recipientId:userId},select:{id:true}});
    if(!row)throw new MutationError('Xabar topilmadi.',404);
    await db.directMessage.updateMany({where:{id,recipientId:userId,readAt:null},data:{readAt:new Date()}});
  }else{
    const where={announcementId:id,userId,announcement:{archivedAt:null}};
    const row=await db.announcementReceipt.findFirst({where,select:{userId:true}});
    if(!row)throw new MutationError('E’lon topilmadi.',404);
    await db.announcementReceipt.updateMany({where:{...where,readAt:null},data:{readAt:new Date()}});
  }
}

export async function publishAnnouncement(authorId:string,title:string,body:string,audience:'center'|'group'|'branch',id?:string){
  const db=getPrisma();
  const date=today();
  return db.$transaction(async tx=>{
    const group=audience==='group'?await tx.group.findUnique({where:{id:id??''},select:{name:true}}):null;
    const branch=audience==='branch'?await tx.branch.findUnique({where:{id:id??''},select:{name:true}}):null;
    if(audience==='group'&&!group||audience==='branch'&&!branch)throw new MutationError('E’lon qamrovi topilmadi.',404);
    const post=await tx.schoolAnnouncement.create({data:{authorId,title,body,
      audience:group?'Guruh · '+group.name:branch?'Filial · '+branch.name:'Umumiy markaz'},select:{id:true}});
    const scope=audience==='center'?Prisma.empty:Prisma.sql`AND EXISTS (
      SELECT 1 FROM "Enrollment" e JOIN "Group" g ON g.id=e."groupId"
      WHERE e."studentId"=u."studentId" AND e."joinedAt"<=${date} AND (e."leftAt" IS NULL OR e."leftAt">=${date})
      AND ${group?Prisma.sql`g.id=${id}`:Prisma.sql`g."branchId"=${id}`}
    )`;
    const delivered=await tx.$executeRaw`
      INSERT INTO "AnnouncementReceipt"("announcementId","userId")
      SELECT ${post.id},u.id FROM "User" u WHERE u.role='STUDENT' AND u."studentId" IS NOT NULL ${scope}
    `;
    if(!delivered)throw new MutationError('Bu qamrovda Student akkauntlari yo‘q.',409);
    return {...post,delivered};
  });
}

export async function archiveAnnouncement(id:string){
  const db=getPrisma();
  const result=await db.schoolAnnouncement.updateMany({where:{id,archivedAt:null},data:{archivedAt:new Date()}});
  if(!result.count)throw new MutationError('Faol e’lon topilmadi.',404);
}
