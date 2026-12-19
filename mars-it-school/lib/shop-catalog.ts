export const shopCategories = {
  PHYSICAL:'Jismoniy mahsulotlar', DIGITAL:'Raqamli mahsulotlar', CLOTHING:'Avatar kiyimlari',
  ACCESSORY:'Aksessuarlar', DECOR:'Profil bezaklari', STREAK:'Streak himoyasi',
} as const;

export const shopKinds = ['PHYSICAL','DIGITAL','CLOTHING','ACCESSORY','DECOR','STREAK'] as const;
export type ShopKind = typeof shopKinds[number];
export const orderStates = {
  PENDING:'Qabul qilindi', CONFIRMED:'Tasdiqlandi', PREPARING:'Tayyorlanmoqda', READY:'Olib ketishga tayyor', FULFILLED:'Bajarildi', CANCELLED:'Bekor qilindi',
} as const;
export type OrderState = keyof typeof orderStates;
export const avatarProductTone = {
  CLOTHING:['violet'], ACCESSORY:['goldbadge'], DECOR:['orbit','aurora'],
} as const;

export function nextOrderStates(status:string): OrderState[] {
  if(status==='PENDING')return ['CONFIRMED','PREPARING','READY','CANCELLED'];
  if(status==='CONFIRMED')return ['PREPARING','READY','CANCELLED'];
  if(status==='PREPARING')return ['READY','CANCELLED'];
  if(status==='READY')return ['FULFILLED','CANCELLED'];
  return [];
}
