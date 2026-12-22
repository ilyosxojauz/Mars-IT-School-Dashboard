export const notificationCategories={
  blog:'Blog va Like',comments:'Izohlar va javoblar',lessons:'Darslar va davomat',homework:'Uyga vazifalar va imtihon',
  rewards:'Coin, XP va yutuqlar',leaderboard:'Reyting va rekordlar',games:'O‘yinlar',algo:'Algo',
  shop:'Mars Shop',hackathon:'Xakaton',events:'Tadbirlar',mail:'Pochta',payments:'To‘lovlar',
  work:'Portfolio va disk',system:'Tizim va e’lonlar',
} as const;
export type Category=keyof typeof notificationCategories;
export const audiences=['all','students','teachers','branch','group','course','user'] as const;
export type Audience=typeof audiences[number];
export const notificationHome=(role:string)=>role==='ADMIN'?'/notifications':role==='TEACHER'?'/teacher/notifications':'/student/notifications';
export const noticeTime=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});
export const noticeDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'});
export const defaults={mutedCategories:[] as string[],shopCategories:[] as string[],sound:false,push:false,quiet:false};
export type Preference=typeof defaults;
export type NoticeItem={id:string;sequence:string;title:string;body:string;category:string;kind:string;priority:string;
  href:string|null;createdAt:string;readAt:string|null;imageUrl:string|null;sender:{name:string;avatar:string|null}|null};
