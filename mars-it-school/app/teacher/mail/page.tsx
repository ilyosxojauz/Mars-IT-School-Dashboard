import Link from 'next/link';
import { requireRole } from '@/lib/session';
import { NotificationBell } from '@/components/notification-ui';
import { MailView,type MailQuery } from '@/app/student/mail/mail-view';
import styles from '@/app/student/community.module.css';

export default async function TeacherMail({searchParams}:{searchParams:Promise<MailQuery>}){
  const [user,query]=await Promise.all([requireRole('TEACHER'),searchParams]);
  return <main className="content"><div className={styles.stack}>
    <Link className={styles.link} href="/teacher/dashboard">Ustoz paneliga qaytish</Link>
    <NotificationBell role="TEACHER"/>
    <MailView user={user} query={query}/>
  </div></main>;
}
