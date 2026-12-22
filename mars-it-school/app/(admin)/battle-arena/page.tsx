import { requireRole } from '@/lib/session';
import { AdminGame,type GameQuery } from '@/components/admin-games';

export default async function Page({searchParams}:{searchParams:Promise<GameQuery>}){
  const [,query]=await Promise.all([requireRole('ADMIN'),searchParams]);
  return <AdminGame game="battle" query={query}/>;
}
