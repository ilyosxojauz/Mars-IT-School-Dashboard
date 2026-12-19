import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { getPrisma, transaction, type Connection } from './db.ts';

export const SESSION_SECONDS = 8 * 60 * 60;
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export function createAccount(db:Connection, username:string, password:string, role:'ADMIN'|'STUDENT'|'TEACHER', profileId:string|null) {
  return db.run('INSERT INTO "User" ("id","username","passwordHash","role","studentId","teacherId","updatedAt") VALUES (?,?,public.crypt(?,public.gen_salt(\'bf\',12)),CAST(? AS "Role"),?,?,CURRENT_TIMESTAMP)',
    randomUUID(),username,password,role,role==='STUDENT'?profileId:null,role==='TEACHER'?profileId:null);
}

async function newSession(db:Connection,userId:string) {
  const token=randomBytes(32).toString('base64url');
  await db.run('INSERT INTO "Session" ("tokenHash","userId","expiresAt") VALUES (?,?,CAST(? AS TIMESTAMP))',tokenHash(token),userId,new Date(Date.now()+SESSION_SECONDS*1000).toISOString());
  return token;
}

export async function authenticate(username:string,password:string) {
  return transaction(async db=>{
    const [user]=await db.query('SELECT "id","role","passwordHash" FROM "User" WHERE "username" = ? FOR UPDATE', username);
    const [comparison]=await db.query(
      'SELECT CASE WHEN public.crypt(?, COALESCE(?, public.gen_salt(\'bf\',12))) = ? THEN 1 ELSE 0 END AS "valid"',
      password,user?.passwordHash??null,user?.passwordHash??null
    );
    if (!user || comparison.valid!==1) return null;
    await db.run('DELETE FROM "Session" WHERE "expiresAt" <= CAST(? AS TIMESTAMP)',new Date().toISOString());
    return {token:await newSession(db,user.id),role:user.role};
  });
}

export async function changePassword(userId:string, currentPassword:string, password:string) {
  return transaction(async db=>{
    const [user]=await db.query('SELECT "id", CASE WHEN public.crypt(?,"passwordHash") = "passwordHash" THEN 1 ELSE 0 END AS "valid" FROM "User" WHERE "id" = ? FOR UPDATE',currentPassword,userId);
    if (!user || user.valid!==1) return null;
    await resetPassword(db,user.id,password);
    return newSession(db,user.id);
  });
}

export async function resetPassword(db:Connection,userId:string,password:string) {
  await db.run('UPDATE "User" SET "passwordHash" = public.crypt(?,public.gen_salt(\'bf\',12)), "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?',password,userId);
  await db.run('DELETE FROM "Session" WHERE "userId" = ?',userId);
}

export async function endSession(token:string) {
  await getPrisma().session.deleteMany({where:{tokenHash:tokenHash(token)}});
}
