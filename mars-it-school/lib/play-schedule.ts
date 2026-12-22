const weekdays = [
  /^(dushanba|dush|du|monday|mon|понедельник|пн)$/,
  /^(seshanba|sesh|se|tuesday|tue|вторник|вт)$/,
  /^(chorshanba|chor|ch|wednesday|wed|среда|ср)$/,
  /^(payshanba|pay|pa|thursday|thu|четверг|чт)$/,
  /^(juma|jum|ju|friday|fri|пятница|пт)$/,
  /^(shanba|shan|sh|saturday|sat|суббота|сб)$/,
  /^(yakshanba|yak|ya|sunday|sun|воскресенье|вс)$/,
];

const dayMs = 86_400_000;
const shift = 5 * 60 * 60_000;
const parseTime = (value: string) => {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
};

export function scheduledBlocks(schedule: string, duration: number) {
  // A start time applies to all weekdays listed before it. Semicolons or a new
  // time expression allow separate start times in the existing schedule text.
  const runs = /\b([01]?\d|2[0-3]):([0-5]\d)(?:\s*[-–—]\s*([01]?\d|2[0-3]):([0-5]\d))?/g;
  const blocks: { days: number[]; start: number; length: number }[] = [];
  let cursor = 0;
  let previousDays: number[] = [];
  for (const match of schedule.toLowerCase().matchAll(runs)) {
    const tokens = schedule.slice(cursor, match.index).toLowerCase().match(/\p{L}+/gu) ?? [];
    const expressions = tokens.map(token => weekdays.findIndex(pattern => pattern.test(token))).filter(day => day >= 0);
    const days = expressions.length ? [...new Set(expressions)] : previousDays;
    const start = parseTime(`${match[1]}:${match[2]}`);
    const end = match[3] ? parseTime(`${match[3]}:${match[4]}`) : null;
    if (days.length) blocks.push({ days, start, length: end === null ? duration : (end - start + 1440) % 1440 });
    previousDays = days;
    cursor = match.index + match[0].length;
  }
  return blocks;
}

const weekday=(day:number)=>(new Date(day).getUTCDay()+6)%7;
export const slotTime=(start:number)=>String(Math.floor(start/60)).padStart(2,'0')+':'+String(start%60).padStart(2,'0');

export function scheduledStartsForDay(schedule:string,duration:number,date:string){
  const day=weekday(Date.parse(date+'T00:00:00Z'));
  return [...new Set(scheduledBlocks(schedule,duration).filter(block=>block.days.includes(day)).map(block=>block.start))]
    .sort((a,b)=>a-b);
}

export function nextScheduledSlot(schedule:string,duration:number,leftAt:string|null,now=Date.now()){
  const midnight=Math.floor((now+shift)/dayMs)*dayMs;
  for(let offset=0;offset<=7;offset++){
    const date=new Date(midnight+offset*dayMs).toISOString().slice(0,10);
    if(leftAt&&date>leftAt)return null;
    const start=scheduledStartsForDay(schedule,duration,date).find(time=>midnight+offset*dayMs-shift+time*60_000>=now);
    if(start!==undefined)return {date,time:slotTime(start)};
  }
  return null;
}

type Timetable = { schedule:string; lessonDurationMinutes:number };

export function lessonWindowsForDay(group:Timetable,date:string) {
  const midnight=Date.parse(date+'T00:00:00Z');
  return scheduledBlocks(group.schedule,group.lessonDurationMinutes).flatMap(block=>
    [0,-1].flatMap(offset=>{
      const day=midnight+offset*dayMs;
      if(!block.days.includes(weekday(day)))return [];
      const start=day-shift+block.start*60_000;
      const until=start+block.length*60_000;
      if(until<=midnight-shift||start===until)return [];
      return [{date:new Date(day).toISOString().slice(0,10),start,until}];
    })).sort((a,b)=>a.start-b.start);
}

export function activeLesson(groups: { name: string; schedule: string; lessonDurationMinutes: number; joinedAt: string; leftAt: string | null }[], now = Date.now()) {
  const localDate = new Date(now + shift).toISOString().slice(0,10);
  let latest: { group: string; until: number } | null = null;
  for (const group of groups) for (const {date,start,until} of lessonWindowsForDay(group,localDate)) {
    if (date < group.joinedAt || (group.leftAt && date > group.leftAt)) continue;
    if (start <= now && now < until && (!latest || until > latest.until)) latest = { group: group.name, until };
  }
  return latest;
}
