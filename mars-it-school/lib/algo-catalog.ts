export const algoCategories = {
  python: 'Python',
  javascript: 'JavaScript',
  algorithms: 'Algoritmlar',
  logic: 'Mantiqiy masalalar',
  arrays: 'Massivlar',
  functions: 'Funksiyalar',
  business: 'Biznes vaziyatlari',
} as const;

type Category = keyof typeof algoCategories;
export type AlgoValue = number | string | boolean | null | AlgoValue[];
export type Language = 'python' | 'javascript';
type Example = { args: AlgoValue[]; expected: AlgoValue };
export type Problem = { id:string; category:Category; title:string; description:string; input:string; output:string;
  params:string[]; level:'Boshlang‘ich'|'O‘rta'; xp:number; examples:Example[]; languages:Language[] };
function test(expected:AlgoValue,...args:AlgoValue[]): Example { return {args,expected}; }

export const algoProblems: Omit<Problem,'languages'>[] = [
  {id:'sensor-count',category:'python',title:'Issiq sensorlar',description:'Issiqxonadagi harorat o‘lchovlari orasida chegaraga teng yoki undan katta qiymatlar sonini toping.',
    input:'values — −50 dan 100 gacha butun sonlar massivi (0–100 ta), limit — butun chegara.',output:'Shartga mos qiymatlar soni.',
    params:['values','limit'],level:'Boshlang‘ich',xp:15,examples:[test(3,[11,20,20,31],20),test(0,[],5)]},
  {id:'air-filter',category:'python',title:'Havo filtri',description:'Datchik aylanish tezligi 0 dan kichik bo‘lsa 0, maksimaldan katta bo‘lsa maksimal qiymat bilan almashtiring. Tartibni saqlang.',
    input:'speeds — 0–100 ta butun o‘lchov, maximum — 0 dan 10000 gacha.',output:'Me’yorga keltirilgan yangi massiv.',
    params:['speeds','maximum'],level:'O‘rta',xp:25,examples:[test([0,42,80],[-3,42,121],80),test([],[],10)]},
  {id:'display-beats',category:'javascript',title:'Reklama ekrani',description:'Ekran har bir reklama uchun bir xil soniya ajratadi. Berilgan vaqt ichida nechta reklama to‘liq ko‘rsatiladi?',
    input:'seconds — 0 dan 10000 gacha, duration — 1 dan 10000 gacha butun son.',output:'To‘liq ko‘rsatilgan reklamalar soni.',
    params:['seconds','duration'],level:'Boshlang‘ich',xp:15,examples:[test(4,62,15),test(0,3,8)]},
  {id:'cargo-pairs',category:'javascript',title:'Yuk juftliklari',description:'Og‘irliklar massivida yig‘indisi maqsadga teng bo‘lgan indeks juftliklarini sanang. Har bir juftlikda i < j.',
    input:'weights — 0–100 ta butun og‘irlik, target — kutilgan butun yig‘indi.',output:'Mos indeks juftliklari soni.',
    params:['weights','target'],level:'O‘rta',xp:25,examples:[test(2,[1,3,1,5],4),test(3,[2,2,2],4)]},
  {id:'first-orbit',category:'algorithms',title:'Birinchi signal',description:'O‘sish tartibida joylashgan signallar ichidan maqsadga teng birinchi signal indeksini toping. Takrorlar bo‘lishi mumkin.',
    input:'signals — 0–100 ta tartiblangan butun son, target — izlanadigan son.',output:'Noldan boshlangan indeks. Signal topilmasa −1.',
    params:['signals','target'],level:'O‘rta',xp:25,examples:[test(1,[1,3,3,7],3),test(-1,[1,4,8],5)]},
  {id:'shared-cycle',category:'algorithms',title:'Umumiy sikl',description:'Ikki mexanizm davrining eng katta umumiy bo‘luvchisini hisoblang.',
    input:'a va b — 1 dan 1000000 gacha butun davrlar.',output:'Ikkalasini ham qoldiqsiz bo‘ladigan eng katta butun son.',
    params:['a','b'],level:'O‘rta',xp:25,examples:[test(6,54,24),test(1,11,19)]},
  {id:'gate-permit',category:'logic',title:'Kosmodrom ruxsati',description:'Pilotning ruxsatnomasi bo‘lsa va shamol 40 km/soatdan oshmasa parvoz mumkin. Favqulodda parvoz uchun faqat shamol talabi saqlanadi.',
    input:'permit va emergency — mantiqiy qiymatlar, wind — manfiy bo‘lmagan butun son.',output:'Parvoz mumkin bo‘lsa true, aks holda false.',
    params:['permit','emergency','wind'],level:'Boshlang‘ich',xp:15,examples:[test(true,false,true,40),test(false,true,false,55)]},
  {id:'balanced-berth',category:'logic',title:'Muvozanatli stansiya',description:'Uch bo‘limdan biridagi massa qolgan ikkitasining yig‘indisiga teng bo‘lsa, stansiya muvozanatli.',
    input:'a, b, c — 0 dan 10000 gacha butun massalar.',output:'Muvozanat bo‘lsa true, aks holda false.',
    params:['a','b','c'],level:'Boshlang‘ich',xp:15,examples:[test(true,4,9,5),test(false,4,4,4)]},
  {id:'adjacent-energy',category:'arrays',title:'Energiyaning sakrashi',description:'Qo‘shni o‘lchovlar orasidagi mutlaq farqlardan eng kattasini toping. Ikkitadan kam o‘lchov uchun nol qaytaring.',
    input:'readings — 0–100 ta butun qiymat, har biri −1000 dan 1000 gacha.',output:'Eng katta manfiy bo‘lmagan farq.',
    params:['readings'],level:'Boshlang‘ich',xp:15,examples:[test(12,[4,-2,10,11]),test(0,[1])]},
  {id:'zero-reports',category:'arrays',title:'Bo‘sh hisobotlar',description:'Noldan farqli hisobot qiymatlarini dastlabki tartibda qoldiring va barcha nollarni massiv oxiriga o‘tkazing.',
    input:'reports — 0–100 ta butun qiymat.',output:'Elementlar soni o‘zgarmagan yangi massiv.',
    params:['reports'],level:'O‘rta',xp:25,examples:[test([4,-1,3,0,0],[0,4,-1,0,3]),test([0,0],[0,0])]},
  {id:'tiles-needed',category:'functions',title:'To‘liq plitkalar',description:'Uzunligi length bo‘lgan yo‘lakni size uzunlikdagi plitkalar bilan qoplang. Qoldiq joy bo‘lsa, yana bitta plitka kerak.',
    input:'length — 0 dan 100000 gacha, size — 1 dan 100000 gacha butun son.',output:'Sotib olinadigan eng kam plitkalar soni.',
    params:['length','size'],level:'Boshlang‘ich',xp:15,examples:[test(4,10,3),test(3,9,3)]},
  {id:'sum-digits',category:'functions',title:'Yorliq raqamlari',description:'Yorliq raqamini tashkil qilgan raqamlarni qo‘shing. Masalan, 4057 uchun 4 + 0 + 5 + 7.',
    input:'label — 0 dan 999999999 gacha butun son.',output:'Raqamlar yig‘indisi.',
    params:['label'],level:'O‘rta',xp:25,examples:[test(16,4057),test(0,0)]},
  {id:'delivery-margin',category:'business',title:'Yetkazishdan tushum',description:'Har buyurtma uchun buyurtma narxidan yetkazish xarajatini ayiring. Manfiy foyda bo‘lsa ham barcha buyurtmalarni jamlang.',
    input:'orders — 0–100 ta buyurtma narxi, fee — har bir buyurtma uchun manfiy bo‘lmagan xarajat. Hammasi so‘mda, butun.',
    output:'Jami sof tushum.',params:['orders','fee'],level:'Boshlang‘ich',xp:15,examples:[test(16000,[12000,8000,5000],3000),test(-1000,[2000],3000)]},
  {id:'stock-order',category:'business',title:'Omborni to‘ldirish',description:'Har mahsulot uchun minimal zaxiradan qancha yetishmayotganini toping. Zaxirasi yetarli mahsulot uchun nol qo‘shing va jami buyurtmani hisoblang.',
    input:'stock va minimum — bir xil uzunlikdagi 0–100 ta manfiy bo‘lmagan butun qiymatlar.',output:'Jami buyurtma qilinadigan birliklar.',
    params:['stock','minimum'],level:'O‘rta',xp:25,examples:[test(6,[3,20,1],[5,10,5]),test(0,[6],[2])]},
];

export function findAlgoProblem(id:string) {return algoProblems.find(item=>item.id===id);}
export function starterCode(problem:Pick<Problem,'params'>,language:Language) {
  const args=problem.params.join(', ');
  return language==='python'?'def solve('+args+'):\n    # Yechimingizni yozing\n    return None\n':
    'function solve('+args+') {\n  // Yechimingizni yozing\n  return null;\n}\n';
}
