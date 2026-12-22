import { randomInt } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { battleCategories, battleDifficulties, battleTiming, type BattleCategory, type BattleDifficulty } from './battle-rules.ts';
import { contentOf, type QuestionItem } from './game-content.ts';

type Entry = readonly [prompt: string, correct: string, wrong1: string, wrong2: string, wrong3: string];
type Bank = Record<BattleCategory, Record<BattleDifficulty, readonly Entry[]>>;

const bank: Bank = {
  Frontend: {
    easy: [
      ['Stansiya sahifasidagi havola manzili qaysi atributga yoziladi?', 'href', 'src', 'alt', 'title'],
      ['Panelning fon rangini qaysi CSS xossasi belgilaydi?', 'background-color', 'color', 'font-size', 'border-width'],
      ['Forma tugmasini bosganda ma’lumot yuborilishi uchun button turi qanday?', 'submit', 'image', 'label', 'output'],
      ['HTML hujjatida eng yuqori darajali sarlavha qaysi?', '<h1>', '<h6>', '<head>', '<header>'],
    ],
    medium: [
      ['Bir qatordagi flex elementlar orasidagi bo‘shliq uchun qanday xossa mos?', 'gap', 'line-height', 'z-index', 'opacity'],
      ['CSS’da 1rem qaysi o‘lchamga bog‘liq?', 'Ildiz elementining shrift o‘lchamiga', 'Joriy element kengligiga', 'Ota element balandligiga', 'Viewport balandligiga'],
      ['Klaviaturada fokuslangan tugmaga maxsus uslub beradigan selektor qaysi?', ':focus-visible', ':checked', '::before', ':first-child'],
      ['Ekran o‘lchamiga qarab maketni almashtirish uchun qaysi CSS qoidasi ishlatiladi?', '@media', '@keyframes', '@font-face', '@charset'],
    ],
    hard: [
      ['CSS Grid’da minmax(0, 1fr) ichidagi 0 nimaga yordam beradi?', 'Yo‘lakning kontent minimumidan kichrayishiga', 'Yo‘lakni doim 0 piksel qilishga', 'Elementni yashirishga', 'Grid qatorlarini teskari aylantirishga'],
      ['Button ichidagi ikonka bosilganda, handler biriktirilgan button qaysi event xossasida turadi?', 'currentTarget', 'target', 'relatedTarget', 'detail'],
      ['Qaysi holat yangi CSS stacking context yaratadi?', 'Elementda opacity: .8 bo‘lishi', 'Elementda margin: 8px bo‘lishi', 'Elementda gap: 8px bo‘lishi', 'Elementda color: blue bo‘lishi'],
      ['Gorizontal flex yo‘nalishida elementlarning vertikal joylashuvini qaysi xossa boshqaradi?', 'align-items', 'justify-content', 'grid-template-columns', 'float'],
    ],
  },
  Backend: {
    easy: [
      ['Ombordagi mahsulotni o‘qish uchun odatda qaysi HTTP metodi ishlatiladi?', 'GET', 'DELETE', 'PATCH', 'CONNECT'],
      ['Topilmagan resurs uchun odatiy HTTP kodi qaysi?', '404', '200', '201', '503'],
      ['SQL’da jadvaldan ma’lumot o‘qish buyrug‘i qaysi?', 'SELECT', 'DROP', 'UPDATE', 'INSERT'],
      ['Foydalanuvchi kimligini tekshirish jarayoni nima?', 'Autentifikatsiya', 'Keshlash', 'Sahifalash', 'Siqish'],
    ],
    medium: [
      ['Yangi resurs muvaffaqiyatli yaratilganini qaysi kod ifodalaydi?', '201', '204', '302', '409'],
      ['SQL’da guruhlangan natijani SUM bo‘yicha filtrlash qayerda yoziladi?', 'HAVING', 'WHERE', 'ORDER BY', 'OFFSET'],
      ['Foreign key asosiy vazifasi nima?', 'Bog‘langan jadvalda mos yozuv mavjudligini ta’minlash', 'Har bir matnni shifrlash', 'Jadvalni avtomatik tartiblash', 'Satrlarni diskdan o‘chirish'],
      ['Katta ro‘yxatni bo‘laklab berish usuli qanday ataladi?', 'Pagination', 'Compilation', 'Serialization', 'Replication'],
    ],
    hard: [
      ['Pul o‘tkazmasining ikki yozuvi birga saqlanishi yoki birga bekor qilinishi qaysi xossa?', 'Atomarlik', 'Keshlash', 'Sahifalash', 'Normalizatsiya'],
      ['Bir tranzaksiya hali commit qilmagan yozuvni boshqasi o‘qishi nima deyiladi?', 'Dirty read', 'Lost update', 'Deadlock', 'Cache miss'],
      ['Bir xil so‘rovni qayta yuborganda yakuniy holat bir xil qolishi qanday xossa?', 'Idempotentlik', 'Rekursiya', 'Sharding', 'Sezgirlik'],
      ['Ma’lumotlar bazasida indeksning odatiy savdosi qaysi?', 'Qidirish tezlashishi, yozish uchun qo‘shimcha ish', 'Har qanday yozuv tezlashadi, o‘qish o‘zgarmaydi', 'Indeks disk joyi ishlatmaydi', 'Indeks tarmoq protokolini o‘zgartiradi'],
    ],
  },
  Python: {
    easy: [
      ['len(["Mars", "Oy"]) nimani qaytaradi?', '2', '1', '5', '0'],
      ['Python’da izoh qaysi belgi bilan boshlanadi?', '#', '//', '<!--', '**'],
      ['range(3) bo‘yicha yurilganda qaysi qiymatlar olinadi?', '0, 1, 2', '1, 2, 3', '0, 1, 2, 3', 'Faqat 3'],
      ['Lug‘at uchun qaysi literal to‘g‘ri?', '{"kema": 1}', '["kema", 1]', '("kema", 1)', '{"kema", 1}'],
    ],
    medium: [
      ['[3, 7, 11][-1] qaysi qiymat?', '11', '3', '7', 'IndexError'],
      ['list.append hamda list.extend orasidagi farq nima?', 'append bitta obyekt, extend iteratsiya elementlarini qo‘shadi', 'Ikkalasi ro‘yxatni o‘chiradi', 'append faqat matn qabul qiladi', 'Funktsiyalar aynan bir xil'],
      ['"orbit"[1:4] natijasi qaysi?', 'rbi', 'orbi', 'rbit', 'bit'],
      ['set([1, 1, 2]) nechta alohida elementga ega?', '2', '1', '3', '0'],
    ],
    hard: [
      ['Funktsiya argumenti x=[] bo‘lsa, ro‘yxat qachon yaratiladi?', 'Funktsiya aniqlanganda', 'Har bir chaqiruvda', 'Hech qachon', 'Faqat funktsiya return qilganda'],
      ['Generator funksiyasida qiymat berib, ijroni vaqtincha to‘xtatadigan kalit so‘z qaysi?', 'yield', 'raise', 'with', 'break'],
      ['Ikki o‘zgaruvchi aynan bir obyektga ishora qilishini nima tekshiradi?', 'is', '==', 'in', 'not'],
      ['Faylni blok oxirida yopishni ta’minlaydigan odatiy shakl qaysi?', 'with open(...) as file:', 'if open(...) as file:', 'for open(...) as file:', 'try open(...) as file:'],
    ],
  },
  JavaScript: {
    easy: [
      ['[5, 8, 13].length qiymati qancha?', '3', '2', '13', '0'],
      ['Qayta qiymat berish mumkin bo‘lgan blok o‘zgaruvchisi qaysi so‘z bilan e’lon qilinadi?', 'let', 'const', 'class', 'return'],
      ['5 === "5" natijasi nima?', 'false', 'true', 'undefined', '5'],
      ['"Mars".toLowerCase() natijasi qanday?', '"mars"', '"MARS"', '"Mars"', 'null'],
    ],
    medium: [
      ['massiv.map(fn) odatda nimani qaytaradi?', 'Har bir element o‘zgartirilgan yangi massivni', 'Asl massivning uzunligini', 'Faqat birinchi elementni', 'Faqat mantiqiy qiymatni'],
      ['Promise natijasini async funktsiyada kutish operatori qaysi?', 'await', 'yield', 'typeof', 'delete'],
      ['[1, 2, 3].filter(n => n > 1) natijasi qaysi?', '[2, 3]', '[1, 2, 3]', '[1]', '3'],
      ['const obyektining mavjud xossasini o‘zgartirish odatda mumkinmi?', 'Ha, bog‘lanish boshqa obyektga o‘tmasa', 'Yo‘q, obyekt doim muzlatilgan', 'Faqat xossa raqam bo‘lsa', 'Faqat brauzerda'],
    ],
    hard: [
      ['Promise.then callback va setTimeout(..., 0) bir xil sinxron blokda yozilsa, odatda qaysi birinchi bajariladi?', 'Promise.then callback', 'setTimeout callback', 'Har doim ikkalasi bir vaqtda', 'Har doim tasodifiy'],
      ['const copy = {...source} ichma-ich obyektlar uchun qanday nusxa?', 'Sayoz nusxa', 'Chuqur nusxa', 'Muzlatilgan nusxa', 'Xotirasiz nusxa'],
      ['Object.is(NaN, NaN) natijasi nima?', 'true', 'false', 'NaN', 'TypeError'],
      ['Function closure nimani saqlab qoladi?', 'Tashqi leksik hudud o‘zgaruvchilariga kirishni', 'Brauzer tarixini', 'Barcha obyektlarni muzlatilgan nusxada', 'Faqat fayl nomini'],
    ],
  },
  Beginner: {
    easy: [
      ['Tartib bilan bajariladigan amallar to‘plamini nima deyiladi?', 'Algoritm', 'Monitor', 'Parol', 'Piksel'],
      ['8 bilan 5 yig‘indisi nechaga teng?', '13', '12', '14', '40'],
      ['Kod yozish uchun odatda qaysi qurilma ishlatiladi?', 'Klaviatura', 'Printer', 'Proyektor', 'Router'],
      ['Qaysi fayl kengaytmasi tasvir formatiga tegishli?', '.png', '.txt', '.py', '.js'],
    ],
    medium: [
      ['Bir amalni 7 marta takrorlash uchun qaysi tushuncha mos?', 'Sikl', 'Havola', 'Sarlavha', 'Izoh'],
      ['Agar har bir ekipajda 4 kishi bo‘lsa, 3 ekipajda qancha kishi bor?', '12', '7', '9', '16'],
      ['Mantiqiy AND qachon rost bo‘ladi?', 'Ikkala shart ham rost bo‘lsa', 'Faqat bitta shart rost bo‘lsa', 'Ikkala shart ham yolg‘on bo‘lsa', 'Istalgan holda'],
      ['Versiya nazoratida oldingi saqlangan holatlarni ko‘rish nimaga yordam beradi?', 'O‘zgarish tarixini kuzatishga', 'Internet tezligini oshirishga', 'Diskni formatlashga', 'Monitor rangini sozlashga'],
    ],
    hard: [
      ['1101 ikkilik soni o‘nlikda nechaga teng?', '13', '11', '12', '14'],
      ['Tartiblangan ro‘yxatni teng ikkiga bo‘lib izlash qanday usul?', 'Ikkilik qidiruv', 'Chiziqli qidiruv', 'Matn siqish', 'Tasodifiy saralash'],
      ['3, 6, 12, 24 qatorida keyingi son qaysi?', '48', '36', '30', '72'],
      ['Navbatda FIFO nimani anglatadi?', 'Birinchi kirgan birinchi chiqadi', 'Oxirgi kirgan birinchi chiqadi', 'Barcha elementlar bir vaqtda chiqadi', 'Eng katta element birinchi chiqadi'],
    ],
  },
};

export type BattleQuestion = { prompt: string; options: string[]; correct: number };

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

const names=(category:BattleCategory,difficulty:BattleDifficulty)=>bank[category][difficulty].map(
  ([prompt,answer,...wrong],index)=>({key:`bank-${category.toLowerCase()}-${difficulty}-${index+1}`,
    data:{category,difficulty,prompt,options:[answer,...wrong],correct:0}}));

const defaults=battleCategories.flatMap(category=>battleDifficulties.flatMap(difficulty=>names(category,difficulty)));
export function builtInBattleQuestion(key:string) {
  return defaults.find(item=>item.key===key)?.data;
}

export async function battleBank(db:Pick<Prisma.TransactionClient,'gameContent'>) {
  const edits=new Map((await contentOf<QuestionItem>(db,'battle')).map(item=>[item.key,item.data]));
  return [
    ...defaults.map(item=>{
      const data=edits.get(item.key);
      edits.delete(item.key);
      return {...item,data:data??item.data,custom:Boolean(data)};
    }),
    ...[...edits].map(([key,data])=>({key,data,custom:true})),
  ];
}

export async function battleQuestions(db:Prisma.TransactionClient,category:BattleCategory,difficulty:BattleDifficulty):Promise<BattleQuestion[]> {
  const matching=(await battleBank(db)).filter(item=>item.data.category===category&&item.data.difficulty===difficulty);
  const selected=[...shuffle(matching.filter(item=>item.custom)),...shuffle(matching.filter(item=>!item.custom))];
  return shuffle(selected.slice(0,battleTiming.rounds)).map(({data})=>{
    const answer=data.options[data.correct];
    const options=shuffle(data.options);
    return {prompt:data.prompt,options,correct:options.indexOf(answer)};
  });
}
