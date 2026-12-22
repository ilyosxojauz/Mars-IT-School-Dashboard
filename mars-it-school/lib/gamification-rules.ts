export const dailyRules = { taskCoin: 1, allBonus: 2, streakEvery: 3, streakBonus: 3, taskCount: 3 } as const;
export const xpRules = { attendance: 5, lesson: 10, homework: 20, practice: 5, levelStep: 100 } as const;
export const achievementTiers = {
  attendance:[5,20,50], homework:[1,10,30], exams:[1,5,10],
  coins:[20,100,300], xp:[100,500,1500], streak:[3,7,14],
} as const;
export type AchievementKey=keyof typeof achievementTiers;
const achievementLabels:Record<AchievementKey,{name:string;unit:string}>={
  attendance:{name:'Davomat',unit:'qatnashilgan dars'},
  homework:{name:'Uyga vazifa',unit:'qabul qilingan ish'},
  exams:{name:'Imtihon',unit:'60+ ball bilan qabul qilingan test'},
  coins:{name:'Coin',unit:'yig‘ilgan Coin'},
  xp:{name:'XP',unit:'XP'},
  streak:{name:'Streak',unit:'eng uzun ketma-ketlik, kun'},
};
const medals=['Hali olinmagan','Bronza','Kumush','Oltin'] as const;
export function achievementProgress(values:Record<AchievementKey,number>){
  return (Object.keys(achievementTiers) as AchievementKey[]).map(key=>{
    const tiers=achievementTiers[key],value=values[key];
    const tier=tiers.filter(target=>value>=target).length;
    return {key,...achievementLabels[key],tiers,value,tier,medal:medals[tier],
      target:tiers[Math.min(tier,tiers.length-1)],nextMedal:medals[tier+1]??null};
  });
}

export const tashkentDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function shiftDay(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function getMonth(raw: string | undefined, date: string) {
  const current = date.slice(0, 7);
  const month = raw && /^20\d\d-(0[1-9]|1[0-2])$/.test(raw) && raw <= current ? raw : current;
  const start = `${month}-01`;
  const adjust = (offset: number) => {
    const value = new Date(`${start}T00:00:00Z`);
    value.setUTCMonth(value.getUTCMonth() + offset);
    return value.toISOString().slice(0, 10);
  };
  return { month, start, end: adjust(1), prev: adjust(-1).slice(0, 7), next: month < current ? adjust(1).slice(0, 7) : null };
}
