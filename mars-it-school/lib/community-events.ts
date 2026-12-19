import { getPrisma } from './db.ts';
import { MutationError } from './mutations.ts';

export function upcomingEvents(studentId:string,view:string,page:number,id?:string){
  const now=new Date();
  return getPrisma().communityEvent.findMany({where:{status:'PUBLISHED',
    ...(id?{id}:view==='clubs'?{kind:'CLUB'}:view==='past'?{endsAt:{lte:now}}:{kind:'EVENT',endsAt:{gt:now}})},
    orderBy:[{startsAt:view==='past'?'desc':'asc'},{id:'asc'}],skip:id?0:(page-1)*12,take:13,
    include:{teacher:{select:{firstName:true,lastName:true}},registrations:{where:{studentId},select:{studentId:true}},
      _count:{select:{registrations:true}}}});
}

export function enrollEvent(studentId:string,eventId:string,join:boolean) {
  return getPrisma().$transaction(async db=>{
    await db.$queryRaw`SELECT id FROM "CommunityEvent" WHERE id=${eventId} FOR UPDATE`;
    const event=await db.communityEvent.findUnique({where:{id:eventId,status:'PUBLISHED'},
      include:{_count:{select:{registrations:true}}}});
    if(!event)throw new MutationError('Tadbir topilmadi.',404);
    const key={eventId,studentId};
    const exists=await db.eventRegistration.findUnique({where:{eventId_studentId:key},select:{eventId:true}});
    if(join===Boolean(exists))return {message:join?'Siz ro‘yxatdasiz.':'Siz ro‘yxatdan chiqqansiz.'};
    if(event.startsAt<=new Date())throw new MutationError('Ro‘yxatdan o‘tish vaqti tugagan.',409);
    if(join){
      if(event._count.registrations>=event.capacity)throw new MutationError('Bo‘sh joy qolmagan.',409);
      await db.eventRegistration.create({data:key});
    }else await db.eventRegistration.deleteMany({where:key});
    return {message:join?'Tadbirga ro‘yxatdan o‘tdingiz.':'Ro‘yxatdagi joyingiz bo‘shatildi.'};
  });
}

export function saveCommunityEvent(data:{id?:string;teacherId:string;title:string;description:string;kind:string;
  location:string;capacity:number;startsAt:Date;endsAt:Date;status:string}) {
  const {id,...fields}=data;
  if(fields.endsAt<=fields.startsAt)throw new MutationError('Tadbir tugash vaqti boshlanishidan keyin bo‘lsin.');
  return getPrisma().$transaction(async db=>{
    if(!id)return db.communityEvent.create({data:fields});
    await db.$queryRaw`SELECT id FROM "CommunityEvent" WHERE id=${id} FOR UPDATE`;
    const count=await db.eventRegistration.count({where:{eventId:id}});
    if(fields.capacity<count)throw new MutationError('Sig‘im ro‘yxatdan o‘tganlar sonidan kam bo‘la olmaydi.',409);
    return db.communityEvent.update({where:{id},data:fields});
  });
}
