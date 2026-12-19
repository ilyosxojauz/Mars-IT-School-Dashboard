import { requireRole } from '@/lib/session';
import { NotificationPage,type NoticeQuery } from '@/components/notification-page';
export default async function StudentNotifications({searchParams}:{searchParams:Promise<NoticeQuery>}){
  const [user,query]=await Promise.all([requireRole('STUDENT'),searchParams]);
  return <NotificationPage user={user} query={query}/>;
}
