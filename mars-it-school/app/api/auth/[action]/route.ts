import { authenticate, changePassword, endSession } from '@/lib/accounts';
import { changeInput, loginInput } from '@/lib/account-input';
import { getSessionUser, readToken, roleHome, sameOrigin, setSession } from '@/lib/session';

const error = (message:string,status:number) => Response.json({error:message},{status});

export async function POST(request:Request,{params}:{params:Promise<{action:string}>}) {
  if (!sameOrigin(request)) return error('So‘rov manzili yaroqsiz.',403);
  const {action}=await params;
  if (action==='logout') {
    const token=await readToken();
    if (token) await endSession(token);
    await setSession('',0);
    return Response.json({next:'/login'});
  }
  const input=await request.json().catch(()=>null);
  if (action==='login') {
    const parsed=loginInput.safeParse(input);
    const session=parsed.success && await authenticate(parsed.data.username,parsed.data.password);
    if (!session) return error('Login yoki parol noto‘g‘ri.',401);
    const oldToken=await readToken();
    if (oldToken) await endSession(oldToken);
    await setSession(session.token);
    return Response.json({next:roleHome(session.role)});
  }
  if (action==='password') {
    const user=await getSessionUser();
    if (!user) return error('Avval tizimga kiring.',401);
    const parsed=changeInput.safeParse(input);
    if (!parsed.success) return error(parsed.error.issues[0].message,400);
    const token=await changePassword(user.id,parsed.data.currentPassword,parsed.data.password);
    if (!token) return error('Joriy parol noto‘g‘ri.',400);
    await setSession(token);
    return Response.json({ok:true});
  }
  return error('Amal topilmadi.',404);
}
