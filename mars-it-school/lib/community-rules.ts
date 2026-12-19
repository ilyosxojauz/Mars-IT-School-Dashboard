export const eventKinds={EVENT:'Tadbir',CLUB:'To‘garak'} as const;
export const contentStates={DRAFT:'Qoralama',PUBLISHED:'E’lon qilingan',ARCHIVED:'Arxiv'} as const;
export const communityDate=new Intl.DateTimeFormat('uz-Latn-UZ',{
  timeZone:'Asia/Tashkent',dateStyle:'medium',timeStyle:'short',
});
const localTime=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',
});
export const localInput=(value:Date)=>localTime.format(value).replace(' ','T');

export function hackPhase(contest:{opensAt:Date;startsAt:Date;endsAt:Date;resultsAt:Date|null},now=new Date()){
  if(contest.resultsAt)return 'results';
  if(now<contest.opensAt)return 'upcoming';
  if(now<contest.startsAt)return 'registration';
  if(now<contest.endsAt)return 'live';
  return 'review';
}
