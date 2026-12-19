import { requireRole } from '@/lib/session';
import { NotificationPage,type NoticeQuery } from '@/components/notification-page';
export default async function AdminNotifications({searchParams}:{searchParams:Promise<NoticeQuery>}){
  const [user,query]=await Promise.all([requireRole('ADMIN'),searchParams]);
  return <NotificationPage user={user} query={query}/>;
}
