export const entities = ['teachers','courses','parents','students','groups','enrollments','invoices','payments','attendance'] as const;
export type Entity = typeof entities[number];
export type Row = { id: string } & Record<string, string | number | null>;
export type Dataset = Record<Entity, Row[]>;
export const tables: Record<Entity,string> = {
  teachers:'Teacher', courses:'Course', parents:'Parent', students:'Student', groups:'Group',
  enrollments:'Enrollment', invoices:'Invoice', payments:'Payment', attendance:'Attendance'
};
export const statuses: Record<string,string> = {
  PRESENT:'Keldi', ABSENT:'Kelmadi', LATE:'Kechikdi', CONFIRMED:'Tasdiqlangan', PENDING:'Kutilmoqda',
  CASH:'Naqd', CARD:'Karta', TRANSFER:'O‘tkazma'
};
export const uzMoney = (amount: number | bigint) => {
  const minor = BigInt(amount);
  const fraction = (minor < 0n ? -minor : minor) % 100n;
  const whole = (minor / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0');
  return (minor < 0n && minor > -100n ? '−' : '') + whole + (fraction ? ',' + String(fraction).padStart(2,'0') : '') + ' so‘m';
};
export const amountText = (amount: number | string | null) => {
  const minor = BigInt(amount ?? 0);
  return String(minor / 100n) + '.' + String(minor % 100n).padStart(2,'0');
};
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone:'Asia/Tashkent', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
export const fullName = (row?: Row) => row ? [row.firstName,row.lastName].join(' ') : '—';
