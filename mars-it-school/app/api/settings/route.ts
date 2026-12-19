import { getPrisma } from '@/lib/db';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { getSchoolSettings, schoolSettingsInput } from '@/lib/settings';

const error=(message:string,status:number)=>Response.json({error:message},{status});

export async function GET() {
  const user=await getSessionUser();
  if (!user) return error('Avval tizimga kiring.',401);
  if (user.role!=='ADMIN') return error('Ruxsat yo‘q.',403);
  return Response.json(await getSchoolSettings(),{headers:{'Cache-Control':'private, no-store'}});
}

export async function PATCH(request:Request) {
  const user=await getSessionUser();
  if (!user) return error('Avval tizimga kiring.',401);
  if (user.role!=='ADMIN'||!sameOrigin(request)) return error('Ruxsat yo‘q.',403);
  const input=schoolSettingsInput.safeParse(await request.json().catch(()=>null));
  if (!input.success) return error(input.error.issues[0].message,400);
  const settings=await getPrisma().schoolSettings.update({where:{id:1},data:input.data,omit:{id:true}});
  return Response.json(settings);
}
