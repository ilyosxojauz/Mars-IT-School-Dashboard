import type { Prisma } from '@prisma/client';
import { getPrisma } from '@/lib/db';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { gameContentInput, lockTypingDay } from '@/lib/game-content';
import { builtInBattleQuestion } from '@/lib/battle-questions';
import { MutationError } from '@/lib/mutations';

export async function POST(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='ADMIN'||!sameOrigin(request))return new Response(null,{status:403});
  const parsed=gameContentInput.safeParse(await request.json().catch(()=>null));
  if(!parsed.success){
    const issue=parsed.error.issues[0];
    return Response.json({error:'Maydonni tekshiring — '+issue.path.join(' / ')+'. '+issue.message},{status:400});
  }
  const {kind,key,data}=parsed.data;
  if(kind==='battle'&&key.startsWith('bank-')){
    const builtIn=builtInBattleQuestion(key);
    if(!builtIn||builtIn.category!==data.category||builtIn.difficulty!==data.difficulty){
      return Response.json({error:'Standart savolning mavzusi va qiyinligi saqlanadi. Yangi savolga alohida identifikator kiriting.'},{status:400});
    }
  }
  try{
    await getPrisma().$transaction(async db=>{
      if(kind==='typing'){
        await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('mars-typing-content'))`;
        const old=await db.gameContent.findUnique({where:{kind_key:{kind,key}}});
        const prior=old?.data as {date?:string}|undefined;
        for(const date of [...new Set([prior?.date,data.date].filter((value):value is string=>Boolean(value)))].sort()){
          await lockTypingDay(db,date);
          if(await db.typingRun.findFirst({where:{dailyDate:date},select:{id:true}})){
            throw new MutationError('Kunlik musobaqa boshlangan. Shu sana uchun matn saqlandi va endi tahrirlanmaydi.',409);
          }
          if(date===data.date&&data.enabled&&await db.gameContent.findFirst({
            where:{kind,key:{not:key},AND:[{data:{path:['date'],equals:date}},{data:{path:['enabled'],equals:true}}]},select:{key:true},
          }))throw new MutationError('Bu sana uchun faol musobaqa matni mavjud.',409);
        }
      }
      await db.gameContent.upsert({where:{kind_key:{kind,key}},create:{kind,key,data:data as Prisma.InputJsonObject},
        update:{data:data as Prisma.InputJsonObject}});
    });
    return Response.json({key});
  }catch(error){
    if(error instanceof MutationError)return Response.json({error:error.message},{status:error.status});
    throw error;
  }
}
