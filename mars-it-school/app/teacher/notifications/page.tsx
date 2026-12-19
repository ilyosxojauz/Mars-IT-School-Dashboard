import Link from 'next/link';
import { requireRole } from '@/lib/session';
import { NotificationPage,type NoticeQuery } from '@/components/notification-page';
import { NotificationBell,TeacherMailLink } from '@/components/notification-ui';
export default async function TeacherNotifications({searchParams}:{searchParams:Promise<NoticeQuery>}){
  const [user,query]=await Promise.all([requireRole('TEACHER'),searchParams]);
  return <main className="content"><header className="toolbar">
    <Link className="secondary-button" href="/teacher/dashboard">Ustoz paneli</Link>
    <div className="toolbar-controls"><TeacherMailLink/><NotificationBell role="TEACHER"/></div>
  </header>
    <NotificationPage user={user} query={query}/></main>;
}
