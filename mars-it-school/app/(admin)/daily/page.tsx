import { DailyOverview } from '@/components/admin-overview';
import { dashboardDay } from '@/lib/admin-operations';
import { requireRole } from '@/lib/session';

export default async function AdminDaily({searchParams}:{searchParams:Promise<{date?:string;view?:string;group?:string}>}){
  const [,query]=await Promise.all([requireRole('ADMIN'),searchParams]);
  return <DailyOverview date={dashboardDay(query.date)} view={query.view==='attendance'?'attendance':'lessons'}
    groupId={typeof query.group==='string'?query.group:undefined}/>;
}
