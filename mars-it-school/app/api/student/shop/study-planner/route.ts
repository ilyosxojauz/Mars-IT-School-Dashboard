import { getPrisma } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

const planner=[
  '# Orbita haftalik mashg‘ulot rejasi',
  '',
  'Hafta: __________________',
  'Bu haftadagi asosiy maqsad: ____________________________________',
  '',
  '| Kun | Mavzu | Mashq | Qayta ko‘riladigan savol |',
  '| --- | --- | --- | --- |',
  '| Dushanba | | | |',
  '| Seshanba | | | |',
  '| Chorshanba | | | |',
  '| Payshanba | | | |',
  '| Juma | | | |',
  '| Shanba | | | |',
  '| Yakshanba | | | |',
  '',
  'Hafta yakuni',
  '- Qaysi masalani mustaqil yecha oldim?',
  '- Qayerda to‘xtadim va keyingi qadamim nima?',
  '- Keyingi hafta qaysi mavzuni takrorlayman?',
].join('\n');

export async function GET() {
  const user=await getSessionUser();
  if(user?.role!=='STUDENT'||!user.studentId)return new Response(null,{status:403});
  const owned=await getPrisma().coinPurchase.findFirst({
    where:{studentId:user.studentId,productId:'orbit-study-planner',status:'FULFILLED'},select:{id:true},
  });
  if(!owned)return new Response(null,{status:404});
  return new Response(planner,{headers:{'Content-Type':'text/markdown; charset=utf-8',
    'Content-Disposition':'attachment; filename="orbita-haftalik-reja.md"','Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff'}});
}
