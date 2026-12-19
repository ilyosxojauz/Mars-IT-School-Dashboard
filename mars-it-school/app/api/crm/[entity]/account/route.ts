import { createAccount,resetPassword } from '@/lib/accounts';
import { credentials,passwordInput } from '@/lib/account-input';
import { transaction } from '@/lib/db';
import { getSessionUser,sameOrigin } from '@/lib/session';
import { z } from 'zod';

const input=z.object({id:z.string().min(1).max(160),password:passwordInput,username:z.string().max(40).optional()});
const error=(message:string,status:number)=>Response.json({error:message},{status});

export async function PATCH(request:Request,{params}:{params:Promise<{entity:string}>}) {
  const actor=await getSessionUser();
  if (!actor) return error('Avval tizimga kiring.',401);
  if (actor.role!=='ADMIN' || !sameOrigin(request)) return error('Ruxsat yo‘q.',403);
  const {entity}=await params;
  if (entity!=='students' && entity!=='teachers') return error('Bo‘lim topilmadi.',404);
  const student=entity==='students';
  const table=student?'"Student"':'"Teacher"';
  const profileKey=student?'"studentId"':'"teacherId"';
  const parsed=input.safeParse(await request.json().catch(()=>null));
  if (!parsed.success) return error(parsed.error.issues[0].message,400);
  const {id,password,username}=parsed.data;
  try {
    const status=await transaction(async db=>{
      const [profile]=await db.query('SELECT "id" FROM '+table+' WHERE "id" = ? FOR UPDATE',id);
      if (!profile) return 404;
      const [account]=await db.query('SELECT "id" FROM "User" WHERE '+profileKey+' = ? FOR UPDATE',id);
      if (account) await resetPassword(db,account.id,password);
      else {
        const accountInput=credentials.safeParse({username,password});
        if (!accountInput.success) return 400;
        await createAccount(db,accountInput.data.username,password,student?'STUDENT':'TEACHER',id);
      }
      return 200;
    });
    if (status===404) return error('Profil topilmadi.',404);
    if (status===400) return error('Yangi hisob uchun to‘g‘ri login kiriting.',400);
    return Response.json({ok:true});
  } catch (cause) {
    if (/23505|P2002|unique constraint/i.test(String(cause)+JSON.stringify(cause))) return error('Bu login band.',409);
    throw cause;
  }
}
