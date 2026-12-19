import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { getPrisma } from '@/lib/db';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';
import { saveShopProduct, updateShopOrder } from '@/lib/shop';
import { shopKinds } from '@/lib/shop-catalog';

const id=z.string().min(1).max(80);
const safeLink=z.string().trim().max(500).refine(raw=>{
  if(!raw)return true;
  if(raw==='/student/astronaut.webp'||raw==='/api/student/shop/study-planner')return true;
  if(/^\/shop-assets\/[A-Za-z0-9._/-]+$/.test(raw)&&!raw.split('/').some(part=>part==='.'||part==='..'))return true;
  try{const url=new URL(raw);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}
});
const input=z.discriminatedUnion('action',[
  z.object({action:z.literal('product'),id:id.optional(),name:z.string().trim().min(2).max(90),description:z.string().trim().max(300),
    price:z.number().int().positive().max(100_000),category:z.enum(shopKinds),tone:z.string().max(20),
    imageUrl:safeLink,deliveryUrl:safeLink,stockDelta:z.number().int().min(-1_000_000).max(1_000_000),active:z.boolean()}).strict(),
  z.object({action:z.literal('order'),id,status:z.enum(['CONFIRMED','PREPARING','READY','FULFILLED','CANCELLED'])}).strict(),
  z.object({action:z.literal('branch'),id:id.optional(),name:z.string().trim().min(2).max(90)}).strict(),
  z.object({action:z.literal('assign'),groupId:id,branchId:id.nullable()}).strict(),
]);
export async function POST(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='ADMIN'||!sameOrigin(request))return new Response(null,{status:403});
  const parsed=input.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return Response.json({error:'Ma’lumotlarni tekshiring. Havolalar HTTPS bo‘lishi kerak.'},{status:400});
  const {data}=parsed;
  try {
    const db=getPrisma();
    switch(data.action){
      case 'product':await saveShopProduct(data);break;
      case 'order':await updateShopOrder(data.id,data.status);break;
      case 'branch':
        if(data.id)await db.branch.update({where:{id:data.id},data:{name:data.name}});
        else await db.branch.create({data:{name:data.name}});
        break;
      case 'assign':await db.group.update({where:{id:data.groupId},data:{branchId:data.branchId}});break;
    }
    return Response.json({message:'Saqlandi.'});
  }catch(error){
    if(error instanceof MutationError)return Response.json({error:error.message},{status:error.status});
    if(error instanceof Prisma.PrismaClientKnownRequestError){
      if(error.code==='P2002')return Response.json({error:'Bu nom allaqachon mavjud.'},{status:409});
      if(error.code==='P2025'||error.code==='P2003')return Response.json({error:'Yozuv yoki filial topilmadi.'},{status:404});
    }
    throw error;
  }
}
