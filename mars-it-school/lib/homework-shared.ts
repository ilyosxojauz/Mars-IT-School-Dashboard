export const homeworkFileLimit = 40 * 1024 * 1024;
export const homeworkCommentLimit = 256;

export const homeworkStatusLabels = {
  MISSING: 'Topshirilmagan',
  PENDING: 'Tekshiruvda',
  ACCEPTED: 'Qabul qilindi',
  RETURNED: 'Qayta ishlashga yuborildi',
  OVERDUE: 'Muddati o‘tgan',
} as const;

export function homeworkStatus(
  status: 'PENDING' | 'ACCEPTED' | 'RETURNED' | undefined,
  dueDate: string | null,
  date: string,
): keyof typeof homeworkStatusLabels {
  return status ?? (dueDate && dueDate < date ? 'OVERDUE' : 'MISSING');
}

export const homeworkDownload = (attemptId: string) => `/api/homework/files/${encodeURIComponent(attemptId)}`;
