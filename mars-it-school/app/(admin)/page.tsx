import { AdminOverview } from '@/components/admin-overview';
import { requireRole } from '@/lib/session';
import { today } from '@/lib/entities';

export default async function Page(){
  await requireRole('ADMIN');
  return <AdminOverview date={today()}/>;
}
