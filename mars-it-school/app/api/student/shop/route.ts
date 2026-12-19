import { z } from 'zod';
import { buyShopItem, equipShopItem } from '@/lib/shop';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { MutationError } from '@/lib/mutations';

const productId=z.string().min(1).max(80);
const input=z.discriminatedUnion('action',[
  z.object({action:z.literal('purchase'),productId,price:z.number().int().positive().max(100_000),requestId:z.uuid()}).strict(),
  z.object({action:z.literal('equip'),productId}).strict(),
]);
export async function POST(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='STUDENT'||!user.studentId||!sameOrigin(request))return new Response(null,{status:403});
  const parsed=input.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return Response.json({error:'Xarid ma’lumotlari xato.'},{status:400});
  try {
    const p=parsed.data;
    return Response.json(p.action==='purchase'?await buyShopItem(user.studentId,p):await equipShopItem(user.studentId,p.productId));
  }catch(error){
    if(!(error instanceof MutationError))throw error;
    return Response.json({error:error.message},{status:error.status});
  }
}
