import { getPrisma } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}) {
  const [user,{id}]=await Promise.all([getSessionUser(),params]);
  if(user?.role!=='STUDENT'&&user?.role!=='ADMIN')return new Response(null,{status:403});
  const image=await getPrisma().communityImage.findUnique({
    where:{postId:id,...(user.role==='STUDENT'?{post:{hidden:false}}:{})},select:{data:true},
  });
  if(!image)return new Response(null,{status:404});
  return new Response(Uint8Array.from(image.data),{headers:{
    'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  }});
}
