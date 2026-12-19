import { cookies } from 'next/headers';
import { requireRole } from '@/lib/session';
import { getSchoolSettings } from '@/lib/settings';
import { Shell } from '@/components/shell';

export default async function AdminLayout({children}:{children:React.ReactNode}) {
  const admin=await requireRole('ADMIN');
  const [settings,prefs]=await Promise.all([getSchoolSettings(),cookies()]);
  const appearance=prefs.get('mars_admin_theme')?.value;
  return <Shell schoolName={settings.schoolName} username={admin.username}
    initialTheme={appearance==='light'||appearance==='dark'?appearance:'system'}
    initialCompact={prefs.get('mars_admin_compact')?.value==='1'}>
    {children}
  </Shell>;
}
