import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { notificationHome } from '@/lib/notifications-shared';
export default async function NotificationInbox(){
  const user=await getSessionUser();
  redirect(user?notificationHome(user.role):'/login');
}
