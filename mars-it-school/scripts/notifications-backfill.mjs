import { createHash } from 'node:crypto';
import { getPrisma } from '../lib/db.ts';
import { legacyStudentNotices } from '../lib/legacy-notice-import.ts';

const db=getPrisma(), marker='system:legacy-student-notices-imported';
const category={lesson:'lessons',homework:'homework',grade:'homework',feedback:'comments',coin:'rewards',event:'events',payment:'payments'};
try{
 if(!await db.notificationEvent.findUnique({where:{id:marker}})){
  const [migration]=await db.$queryRaw`SELECT started_at AS cutoff FROM "_prisma_migrations" WHERE migration_name='20261219000002_notification_service'`;
  const users=await db.user.findMany({where:{role:'STUDENT',studentId:{not:null}},select:{id:true,studentId:true}});
  let imported=0;
  for(const user of users){
    const [legacy,receipts]=await Promise.all([legacyStudentNotices(user.studentId,100000),
      db.studentNoticeReceipt.findMany({where:{studentId:user.studentId}})]);
    const reads=new Map(receipts.map(item=>[item.key,item.readAt]));
    const originals=legacy.items.filter(item=>new Date(item.at)<migration.cutoff);
    for(const source of originals){
      const id='legacy:'+createHash('sha256').update(user.id+'\n'+source.key).digest('hex');
      const entry={category:category[source.kind],kind:source.kind,title:source.title,body:source.detail,href:source.href,createdAt:new Date(source.at)};
      await db.$transaction(async tx=>{
        await tx.notificationEvent.createMany({data:{id,...entry},skipDuplicates:true});
        const result=await tx.notification.createMany({data:{eventId:id,recipientId:user.id,
          readAt:reads.get(source.key)??null,...entry},skipDuplicates:true});
        imported+=result.count;
      });
    }
  }
  await db.notificationEvent.createMany({data:{id:marker,category:'system',kind:'migration',title:'Legacy notices',body:'Import completed'},skipDuplicates:true});
  console.log('Imported '+imported+' existing notification records.');
 }
}finally{await db.$disconnect();}
