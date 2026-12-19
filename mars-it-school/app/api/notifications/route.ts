import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { changeNotification,createNotificationAnnouncement,listNotifications,notificationPreferences,publicPushKey } from '@/lib/notifications';
import { validPushEndpoint } from '@/lib/notification-push';
import { audiences,notificationCategories } from '@/lib/notifications-shared';
import { shopKinds } from '@/lib/shop-catalog';
import { localDateInput,projectLink,readBounded } from '@/lib/community-input';
import { MutationError } from '@/lib/mutations';

const id=z.string().min(1).max(180);
const route=z.string().max(500).regex(/^\/(?!\/)[^\\\s\x00-\x1f]*$/);
const actions=z.discriminatedUnion('action',[
  z.object({action:z.enum(['read','remove']),id}).strict(),
  z.object({action:z.literal('all')}).strict(),
  z.object({action:z.literal('preferences'),mutedCategories:z.array(z.string().refine(key=>Object.hasOwn(notificationCategories,key))).max(15),
    shopCategories:z.array(z.enum(shopKinds)).max(6),sound:z.boolean(),push:z.boolean(),quiet:z.boolean()}).strict(),
  z.object({action:z.enum(['subscribe','unsubscribe']),endpoint:z.string().max(2048).refine(validPushEndpoint)}).strict(),
  z.object({action:z.literal('announce'),requestId:z.uuid(),audience:z.enum(audiences),target:id.optional(),
    title:z.string().trim().min(3).max(100),body:z.string().trim().min(1).max(3000),href:route.optional(),
    imageUrl:projectLink.optional(),priority:z.enum(['NORMAL','HIGH','REQUIRED','SECURITY']),when:localDateInput.optional()}).strict(),
]);

export async function GET(request:Request){
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  const query=new URL(request.url).searchParams;
  const [feed,preferences]=await Promise.all([listNotifications(user.id,{q:(query.get('q')??'').slice(0,100),
    category:(query.get('category')??'').slice(0,40),status:query.get('status')??'',
    page:Math.min(10000,Number(query.get('p'))||1)>0?Math.max(1,Math.floor(Math.min(10000,Number(query.get('p'))||1))):1}),notificationPreferences(user.id)]);
  return Response.json({...feed,preferences,pushKey:publicPushKey()},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request){
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(!sameOrigin(request))return new Response(null,{status:403});
  const raw=await readBounded(request,16_384);
  let decoded;
  try{decoded=raw?JSON.parse(raw.toString('utf8')):null;}catch{decoded=null;}
  const parsed=actions.safeParse(decoded);
  if(!parsed.success)return Response.json({error:'Kiritilgan ma’lumotlarni tekshiring.'},{status:400});
  const item=parsed.data, db=getPrisma();
  try{
    switch(item.action){
      case 'read':case 'remove':case 'all':await changeNotification(user.id,item.action,'id' in item?item.id:undefined);break;
      case 'preferences': {
        const {mutedCategories,shopCategories,sound,push,quiet}=item;
        const settings={mutedCategories:[...new Set(mutedCategories)],shopCategories:[...new Set(shopCategories)],sound,push,quiet};
        await db.notificationPreference.upsert({where:{userId:user.id},create:{userId:user.id,...settings},update:settings});
        break;
      }
      case 'subscribe': {
        if(!publicPushKey())throw new MutationError('Browser Push serverida konfiguratsiya yo‘q.',503);
        await db.$transaction(async tx=>{
          await tx.$queryRaw`SELECT id FROM "User" WHERE id=${user.id} FOR NO KEY UPDATE`;
          if(await tx.pushSubscription.count({where:{userId:user.id}})>=10)throw new MutationError('Obuna qurilmalari limiti to‘lgan.',409);
          const prior=await tx.pushSubscription.findUnique({where:{endpoint:item.endpoint}});
          if(prior&&prior.userId!==user.id)throw new MutationError('Bu brauzerda boshqa akkaunt obunasi mavjud.',409);
          if(!prior)await tx.pushSubscription.create({data:{userId:user.id,endpoint:item.endpoint}});
          await tx.notificationPreference.upsert({where:{userId:user.id},create:{userId:user.id,push:true},update:{push:true}});
        });
        break;
      }
      case 'unsubscribe':await db.pushSubscription.deleteMany({where:{userId:user.id,endpoint:item.endpoint}});break;
      case 'announce': {
        if(user.role!=='ADMIN')return new Response(null,{status:403});
        const count=await createNotificationAnnouncement({actor:user.id,id:item.requestId,audience:item.audience,target:item.target,
          title:item.title,body:item.body,href:item.href,priority:item.priority,when:item.when,imageUrl:item.imageUrl});
        return Response.json({message:item.when?'E’lon navbatga qo‘yildi.':'E’lon yuborish uchun qabul qilindi.',count});
      }
    }
    return Response.json({message:'Saqlandi.'});
  }catch(error){
    if(!(error instanceof MutationError))throw error;
    return Response.json({error:error.message},{status:error.status});
  }
}
