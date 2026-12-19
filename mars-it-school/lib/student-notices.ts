import { getPrisma } from './db.ts';
import { listNotifications,changeNotification } from './notifications.ts';
import { MutationError } from './mutations.ts';

export const noticeLabels={
  lesson:'Yangi dars',homework:'Yangi uyga vazifa',grade:'Baho',coin:'Coin',feedback:'Ustoz izohi',
  event:'Tadbir',payment:'To‘lov eslatmasi',
} as const;
async function owner(studentId:string){
  return (await getPrisma().user.findUnique({where:{studentId},select:{id:true}}))?.id;
}
// Compatibility for callers of the former Student endpoint. The store is shared by all roles.
export async function studentNotices(studentId:string,limit=30,skip=0){
  const user=await owner(studentId);
  if(!user)return {items:[],unread:0,total:0};
  const model=await listNotifications(user,{limit,page:1+Math.floor(skip/limit)});
  return {...model,items:model.items.map(item=>({key:item.id,kind:item.kind==='invoice'||item.kind==='payment_update'?'payment':item.kind,
    title:item.title,detail:item.body,href:item.href??'/student/notifications',at:item.createdAt,read:Boolean(item.readAt)}))};
}
export async function markNotices(studentId:string,key?:string){
  const user=await owner(studentId);
  if(!user)throw new MutationError('Akkaunt topilmadi.',404);
  await changeNotification(user,key?'read':'all',key);
}
