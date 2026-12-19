export const homeworkKinds = ['HOMEWORK', 'TEST', 'PROJECT'] as const;

export const homeworkKindLabels = {
  HOMEWORK: 'Uyga vazifa',
  TEST: 'Test',
  PROJECT: 'Loyiha ishi',
} as const;

export function availableHomework(joinedAt: string, date: string) {
  return { OR: [{ lessonId: null }, { lesson: { date: { gte: joinedAt, lte: date } } }] };
}
