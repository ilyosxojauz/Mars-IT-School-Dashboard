import { getSessionUser,sameOrigin } from '@/lib/session';
import { mutate, MutationError } from '@/lib/mutations';
import { entities, type Entity } from '@/lib/entities';
import { listRecords } from '@/lib/db';
type Context = { params:Promise<{entity:string}> };
export async function GET(request:Request,{params}:Context) {
  const user=await getSessionUser();
  if (!user) return Response.json({error:'Avval tizimga kiring.'},{status:401});
  if (user.role!=='ADMIN') return Response.json({error:'Ruxsat yo‘q.'},{status:403});
  const {entity}=await params;
  if (!entities.includes(entity as Entity)) return Response.json({error:'Bo‘lim topilmadi.'},{status:404});
  const id=new URL(request.url).searchParams.get('id');
  const rows=await listRecords(entity as Entity,id);
  if (id && !rows.length) return Response.json({error:'Yozuv topilmadi.'},{status:404});
  return Response.json(id?rows[0]:rows,{headers:{'Cache-Control':'private, no-store'}});
}
async function write(request:Request, context:Context) {
  const user=await getSessionUser();
  if (!user) return Response.json({error:'Avval tizimga kiring.'},{status:401});
  const { entity } = await context.params;
  const teacherId=user.role==='TEACHER' && entity==='attendance' ? user.teacherId : null;
  if ((!teacherId && user.role!=='ADMIN') || !sameOrigin(request)) return Response.json({error:'Ruxsat yo‘q.'},{status:403});
  if (!entities.includes(entity as Entity)) return Response.json({error:'Bo‘lim topilmadi.'},{status:404});
  let input = await request.json().catch(() => null);
  const requestKey=entity==='payments'&&request.method==='POST'?request.headers.get('Idempotency-Key'):null;
  if(requestKey&&input&&typeof input==='object'&&!Array.isArray(input)){
    if(input.requestId!==undefined&&input.requestId!==requestKey){
      return Response.json({error:'To‘lov so‘rov raqamlari mos kelmadi.'},{status:400});
    }
    input={...input,requestId:requestKey};
  }
  try {
    const id = await mutate(entity as Entity,request.method,input,teacherId??undefined);
    return Response.json({id},{status:request.method === 'POST' ? 201 : 200});
  } catch (error) {
    if (error instanceof MutationError) return Response.json({error:error.message},{status:error.status});
    console.error(error);
    return Response.json({error:'Bazaga yozishda xato yuz berdi.'},{status:500});
  }
}
export { write as POST, write as PATCH, write as DELETE };

