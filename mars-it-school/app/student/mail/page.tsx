import { requireRole } from '@/lib/session';
import { MailView,type MailQuery } from './mail-view';

export default async function StudentMail({searchParams}:{searchParams:Promise<MailQuery>}){
  const [user,query]=await Promise.all([requireRole('STUDENT'),searchParams]);
  return <MailView user={user} query={query}/>;
}
