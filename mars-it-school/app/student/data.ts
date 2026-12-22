import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getPrisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { getGamificationOverview } from '@/lib/gamification';

export const getStudentAccount = cache(async () => {
  const user = await requireRole('STUDENT');
  if (!user.studentId) redirect('/login');
  const student = await getPrisma().student.findUniqueOrThrow({
    where: { id: user.studentId, user: { id: user.id } },
    select: { id: true, firstName: true, lastName: true, profile: { select: { avatar: true } } },
  });
  return { ...student, username: user.username, userId:user.id };
});

export const getStudentGame = cache(getGamificationOverview);

export async function getStudentRecords() {
  const { id: studentId } = await getStudentAccount();
  const groups = await getPrisma().enrollment.findMany({
    where: { studentId },
    orderBy: { joinedAt: 'desc' },
    select: {
      id: true,
      leftAt: true,
      group: { select: {
        name: true, schedule: true, course: { select: { id: true, name: true, monthlyPrice: true } },
        teacher: { select: { firstName: true, lastName: true } },
      } },
      invoiceRecords: { select: { id: true, period: true, amountDue: true, dueDate: true,
        paymentRecords: { select: { id: true, amount: true, paidAt: true, method: true, status: true } },
      } },
      attendanceRecords: { select: { id: true, date: true, status: true } },
    },
  });
  const invoices = groups.flatMap(({ group, invoiceRecords }) => invoiceRecords.map(invoice => {
    const due = BigInt(invoice.amountDue.toFixed(0));
    const paid = invoice.paymentRecords.reduce((sum, payment) =>
      payment.status === 'CONFIRMED' ? sum + BigInt(payment.amount.toFixed(0)) : sum, 0n);
    return { ...invoice, group: group.name, course:group.course.name, due, paid, balance: due - paid };
  })).sort((a, b) => b.period.localeCompare(a.period));
  const payments = invoices.flatMap(invoice => invoice.paymentRecords.map(payment => ({
    ...payment, group: invoice.group, period: invoice.period,
  }))).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const attendance = groups.flatMap(({ group, attendanceRecords }) => attendanceRecords.map(record => ({
    ...record, group: group.name,
  }))).sort((a, b) => b.date.localeCompare(a.date));
  return { groups, invoices, payments, attendance, debt: invoices.reduce((sum, item) => sum+(item.balance>0n?item.balance:0n),0n) };
}
