import { getSessionUser } from '@/lib/session';
import { getPrisma } from '@/lib/db';

type Person={id:string;name:string;detail:string};
export async function GET(request:Request) {
  const user=await getSessionUser();
  if(!user)return new Response(null,{status:401});
  if(user.role!=='ADMIN')return new Response(null,{status:403});
  const q=(new URL(request.url).searchParams.get('q')??'').trim().replace(/\s+/g,' ').slice(0,80);
  const headers={'Cache-Control':'private, no-store'};
  if(q.length<2)return Response.json([],{headers});
  const db=getPrisma();
  const [students,teachers,groups]=await Promise.all([
    db.$queryRaw<Person[]>`
      SELECT s.id,concat_ws(' ',s."firstName",s."lastName") AS name,coalesce(u.username,'') AS detail
      FROM "Student" s LEFT JOIN "User" u ON u."studentId"=s.id
      WHERE strpos(lower(concat_ws(' ',s."firstName",s."lastName")),lower(${q}))>0 OR strpos(lower(u.username),lower(${q}))>0
      ORDER BY name,s.id LIMIT 5`,
    db.$queryRaw<Person[]>`
      SELECT t.id,concat_ws(' ',t."firstName",t."lastName") AS name,t.specialty AS detail
      FROM "Teacher" t LEFT JOIN "User" u ON u."teacherId"=t.id
      WHERE strpos(lower(concat_ws(' ',t."firstName",t."lastName")),lower(${q}))>0 OR strpos(lower(u.username),lower(${q}))>0
      ORDER BY name,t.id LIMIT 5`,
    db.$queryRaw<Person[]>`
      SELECT g.id,g.name,c.name AS detail FROM "Group" g JOIN "Course" c ON c.id=g."courseId"
      WHERE strpos(lower(g.name),lower(${q}))>0 ORDER BY g.name,g.id LIMIT 5`,
  ]);
  return Response.json([
    ...students.map(item=>({...item,kind:'students'})),
    ...teachers.map(item=>({...item,kind:'teachers'})),
    ...groups.map(item=>({...item,kind:'groups'})),
  ],{headers});
}
