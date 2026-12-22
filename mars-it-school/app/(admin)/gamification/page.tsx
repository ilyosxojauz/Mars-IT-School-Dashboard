import { requireRole } from '@/lib/session';
import { AdminGamification,type RewardQuery } from '@/components/admin-gamification';

export default async function Page({searchParams}:{searchParams:Promise<RewardQuery>}){
  const [,query]=await Promise.all([requireRole('ADMIN'),searchParams]);
  return <AdminGamification query={query}/>;
}
