import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { createAccount } from '../lib/accounts.ts';
import { getPrisma, transaction } from '../lib/db.ts';

const database=new URL(process.env.DATABASE_URL);
if (process.env.AUTH_LOCAL_HTTP!=='1' || !['127.0.0.1','localhost','[::1]'].includes(database.hostname)) {
  throw new Error('Demo accounts require a local PostgreSQL database and AUTH_LOCAL_HTTP=1.');
}
const path='.env.demo';
if (!existsSync(path)) {
  const keys=['DEMO_ADMIN_PASSWORD','DEMO_STUDENT1_PASSWORD','DEMO_STUDENT2_PASSWORD'];
  writeFileSync(path,keys.map(key=>key+'=Mars-'+randomBytes(12).toString('base64url')).join('\n')+'\n',{flag:'wx'});
}
process.loadEnvFile(path);
const users=[
  {username:'mars.admin',password:process.env.DEMO_ADMIN_PASSWORD,role:'ADMIN',studentId:null},
  {username:'mars.student1',password:process.env.DEMO_STUDENT1_PASSWORD,role:'STUDENT',studentId:'student-0'},
  {username:'mars.student2',password:process.env.DEMO_STUDENT2_PASSWORD,role:'STUDENT',studentId:'student-1'}
];
try {
  await transaction(async db=>{
    for (const {username,password,role,studentId} of users) {
      const [existing]=await db.query('SELECT "role","studentId" FROM "User" WHERE "username" = ?',username);
      if (!existing) await createAccount(db,username,password,role,studentId);
      else if (existing.role!==role || existing.studentId!==studentId) throw new Error('Demo username already in use: '+username);
    }
  });
  console.log('3 ta lokal demo akkaunt mavjud.');
} finally { await getPrisma().$disconnect(); }
