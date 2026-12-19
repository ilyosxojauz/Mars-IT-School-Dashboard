import { dailyRules } from './gamification-rules.ts';

type Exercise = readonly [prompt: string, options: readonly string[], answer: number];

const exercises: readonly Exercise[] = [
  ['JavaScript’da 7 % 3 natijasi qanday?', ['0', '1', '2'], 1],
  ['HTML’da havola yaratish uchun qaysi teg ishlatiladi?', ['<img>', '<a>', '<p>'], 1],
  ['CSS’da matn rangini qaysi xossa belgilaydi?', ['color', 'padding', 'display'], 0],
  ['Massivdagi birinchi elementning indeksi nechaga teng?', ['−1', '1', '0'], 2],
  ['Git’da mahalliy o‘zgarishlarni ko‘rsatadigan buyruq qaysi?', ['git status', 'git clone', 'git init'], 0],
  ['16 sonining ikkilik sanoq tizimidagi yozuvi qaysi?', ['1000', '10000', '1111'], 1],
  ['CSS’da barcha tomonlardan ichki bo‘shliq berish uchun qaysi xossa ishlatiladi?', ['margin', 'border', 'padding'], 2],
  ['JavaScript’da Boolean turidagi qiymat qaysi?', ['true', '"true"', '1'], 0],
  ['8 elementli massivning oxirgi indeksi nechaga teng?', ['8', '7', '9'], 1],
  ['HTML’da tartiblangan ro‘yxat qaysi teg bilan boshlanadi?', ['<li>', '<ul>', '<ol>'], 2],
  ['3 × (4 + 2) ifodasining natijasi qanday?', ['18', '14', '20'], 0],
  ['Git tarixini ko‘rish uchun qaysi buyruq ishlatiladi?', ['git log', 'git add', 'git remote'], 0],
  ['JavaScript’da Number.isInteger(3.5) qanday qiymat qaytaradi?', ['true', '3', 'false'], 2],
  ['HTML tasvirining matnli muqobili qaysi atributda yoziladi?', ['src', 'alt', 'href'], 1],
  ['CSS’da elementni flex konteyner qilish uchun nima yoziladi?', ['position: flex', 'display: flex', 'flex: block'], 1],
  ['10 elementdan 4 tasi tanlansa, tanlangan ulush necha foiz?', ['25%', '60%', '40%'], 2],
  ['SQL’da jadvaldan ma’lumot o‘qish buyrug‘i qaysi?', ['SELECT', 'DELETE', 'INSERT'], 0],
  ['JavaScript’da "mars".length nimaga teng?', ['3', '4', '5'], 1],
  ['HTTP 404 nimani anglatadi?', ['So‘rov bajarildi', 'Manba topilmadi', 'Yangi manba yaratildi'], 1],
  ['5 va 10 sonlarining arifmetik o‘rtachasi nechaga teng?', ['7,5', '5', '15'], 0],
  ['CSS’da bitta qatordagi elementlar orasidagi masofani qaysi xossa boshqaradi?', ['height', 'opacity', 'gap'], 2],
];

function exercisesFor(date: string) {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  const offset = ((day * 5 % exercises.length) + exercises.length) % exercises.length;
  return Array.from({ length: dailyRules.taskCount }, (_, slot) => exercises[(offset + slot) % exercises.length]);
}

export function dailyQuestions(date: string) {
  return exercisesFor(date).map(([prompt, options]) => ({ prompt, options }));
}

export function correctDailyAnswer(date: string, slot: number, answer: number) {
  return exercisesFor(date)[slot]?.[2] === answer;
}
