export const playCatalog = {
  memory: { name: 'Memory Game', detail: 'Orbita belgilarining yashirin juftlarini toping.', rules: 'Navbatdagi ikki kartani oching. Bir xil belgilar ochiq qoladi. Barcha sakkiz juftni imkon qadar kam yurishda toping.', ready: true },
  chess: { name: 'Shaxmat', detail: 'Shohni himoya qiling va raqibni mot qiling.', rules: 'Oq tomon boshlaydi. O‘z donangizni va katakni tanlang. Shohga tahdidni bartaraf eting. Mot g‘alaba, pat durang.', ready: true },
  checkers: { name: 'Shashka', detail: 'Diagonal yurishlar va majburiy urishlar.', rules: '8×8 taxtada Amerika shashkasi. Urish majburiy. Ketma-ket urishda o‘sha dona bilan davom eting. Oxirgi qatorga yetgan dona damka bo‘ladi.', ready: true },
  sudoku: { name: 'Sudoku', detail: '9×9 maydonni mantiq bilan to‘ldiring.', rules: 'Har qator, ustun va 3×3 blokda 1–9 raqamlari bir martadan qatnashadi. Tayyor kataklar o‘zgarmaydi.', ready: true },
  numbers: { name: 'Orbita raqamlari', detail: 'Suriladigan plitkalarni tartibga keltiring.', rules: 'Bo‘sh katak yonidagi plitkani bosing. 1–8 raqamlarini qatorma-qator tering va bo‘sh katakni oxiriga qo‘ying.', ready: true },
  cards: { name: 'Spektr kartalari', detail: 'Rang va raqamni moslab yo‘lingizni oching.', rules: 'Ochiq karta bilan rangi yoki raqami bir xil kartani yuring. Yurish qolmasa karta oling. Qo‘lingizdagi kartalarni tugatish maqsad.', ready: true },
  logic: { name: 'Signal mantiqi', detail: 'Mantiqiy ketma-ketliklarni yeching.', rules: 'Har bosqichda ketma-ketlik yoki shart uchun bitta javob tanlang. Natija oxirida to‘g‘ri javoblar bilan chiqadi.', ready: true },
  quiz: { name: 'Sinf viktorinasi', detail: 'Ustoz ochgan jonli ta’lim xonasiga qo‘shiling.', rules: 'Ustozning xona kodini kiriting. Har bir savolga muddat ichida bir marta javob bering. Ballar serverda hisoblanadi.', ready: true },
} as const;

export type PlayGame = keyof typeof playCatalog;
export const playGames = Object.keys(playCatalog) as PlayGame[];
