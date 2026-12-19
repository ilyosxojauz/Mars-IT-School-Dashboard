import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getSchoolSettings } from '@/lib/settings';
import { getStudentAccount, getStudentGame } from './data';
import { StudentShell, type StudentTheme } from './student-shell';
import { readAvatar } from '@/lib/student-avatar';
import { unreadMail } from '@/lib/mailbox';

export const metadata: Metadata = { title: 'O‘quvchi kabineti | MARS IT School' };

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const student = await getStudentAccount();
  const [{ schoolName }, game, preferences, mail] = await Promise.all([
    getSchoolSettings(), getStudentGame(student.id), cookies(), unreadMail(student.userId),
  ]);
  const storedTheme = preferences.get('mars_student_theme')?.value;
  const theme: StudentTheme = storedTheme === 'dark' || storedTheme === 'system' ? storedTheme : 'light';
  return (
    <StudentShell schoolName={schoolName} name={`${student.firstName} ${student.lastName}`}
      initialMail={mail}
      avatar={readAvatar(student.profile?.avatar, game.avatarTone)} coins={game.wallet.balance} xp={game.xp} initialTheme={theme}
      initialCompact={preferences.get('mars_student_compact')?.value === '1'}>
      {children}
    </StudentShell>
  );
}
