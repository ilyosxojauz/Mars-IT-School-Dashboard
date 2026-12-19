import { getPrisma } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='ADMIN')return new Response(null,{status:403});
  const {id}=await params;
  if(!id||id.length>160)return new Response(null,{status:404});
  const photo=await getPrisma().studentProfilePhoto.findUnique({where:{studentId:id},select:{data:true}});
  return photo?new Response(photo.data,{headers:{
    'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  }}):new Response(null,{status:404});
}
