import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { tokenHash, SESSION_SECONDS } from './accounts.ts';
import { getPrisma } from './db.ts';
import type { Role } from '@prisma/client';

const localHttp = process.env.AUTH_LOCAL_HTTP === '1';
const cookieName = localHttp ? 'mars_session' : '__Host-mars_session';
const cookieOptions = {httpOnly:true,secure:!localHttp,sameSite:'strict' as const,path:'/'};

export const roleHome = (role:Role|string|number|null) => role==='ADMIN' ? '/' : role==='TEACHER' ? '/teacher/dashboard' : '/student/dashboard';

export async function readToken() {
  const value=(await cookies()).get(cookieName)?.value;
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
}
export async function getSessionUser() {
  const token=await readToken();
  if (!token) return null;
  const session=await getPrisma().session.findUnique({
    where:{tokenHash:tokenHash(token),expiresAt:{gt:new Date()}},
    select:{user:{select:{id:true,role:true,username:true,studentId:true,teacherId:true}}}
  });
  return session?.user??null;
}
export async function requireRole(role:Role) {
  const user=await getSessionUser();
  if (!user) redirect('/login');
  if (user.role!==role) redirect(roleHome(user.role));
  return user;
}
export async function setSession(token:string,maxAge=SESSION_SECONDS) {
  (await cookies()).set(cookieName,token,{...cookieOptions,maxAge});
}
export function sameOrigin(request:Request, mediaType = 'application/json') {
  const origin=request.headers.get('origin');
  const host=request.headers.get('host');
  if (!origin || !host || request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== mediaType) return false;
  try {
    const url=new URL(origin);
    if (process.env.AUTH_ORIGIN) return url.origin===process.env.AUTH_ORIGIN;
    return url.host===host && (url.protocol==='https:' || (localHttp && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)));
  } catch { return false; }
}
