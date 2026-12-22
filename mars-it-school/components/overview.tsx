import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CircleDollarSign, GraduationCap, Users, WalletCards } from 'lucide-react';
import { dataset } from '@/lib/db';
import { fullName, today, uzMoney } from '@/lib/entities';
import { financeDebt } from '@/lib/finance';
import { RevenueChart } from './revenue-chart';

const sum = (items:{amount:string|number|null}[]) => items.reduce((total,item)=>total+BigInt(item.amount??0),0n);
const monthNames=['Yan','Fev','Mar','Apr','May','Iyun','Iyul','Avg','Sen','Okt','Noy','Dek'];
export async function Overview({analytics=false,month}:{analytics?:boolean;month?:string}) {
  const [data,finance]=await Promise.all([dataset(),financeDebt()]);
  const date=today();
  const now=typeof month==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)?month:date.slice(0,7);
  const confirmed=data.payments.filter(row=>row.status==='CONFIRMED');
  const [yr,mo]=now.split('-').map(Number);
  const series=Array.from({length:6},(_,i)=>{
    const monthDate=new Date(Date.UTC(yr,mo-6+i,1));
    const period=monthDate.toISOString().slice(0,7);
    const payments=confirmed.filter(row=>String(row.paidAt).startsWith(period));
    const attendance=data.attendance.filter(row=>String(row.date).startsWith(period));
    return { name:monthNames[monthDate.getUTCMonth()], amount:Number(sum(payments.map(row=>({amount:row.amount}))))/100, students:data.students.filter(row=>String(row.createdAt).slice(0,7)<=period).length, attendance:attendance.length ? Math.round(100*attendance.filter(row=>row.status!=='ABSENT').length/attendance.length) : 0 };
  });
  const current=series.at(-1)!;
  const previous=series.at(-2)!;
  const movement=previous.amount ? Math.round(100*(current.amount-previous.amount)/previous.amount) : null;
  const debt=BigInt(finance.debt);
  const periodEnd=new Date(Date.UTC(yr,mo,0)).toISOString().slice(0,10);
  const paymentsHref='/payments?'+new URLSearchParams({view:'history',status:'CONFIRMED',from:now+'-01',to:periodEnd});
  const monthlyRevenue=sum(confirmed.filter(row=>String(row.paidAt).startsWith(now)).map(row=>({amount:row.amount})));
  const studentNow=data.students.filter(row=>String(row.createdAt).startsWith(now)).length;
  const recentlyJoined=[...data.students].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,5);
  const attendanceStatuses=[['PRESENT','Keldi','#FACC15'],['LATE','Kechikdi','#F59E0B'],['ABSENT','Kelmadi','#494852']] as const;
  const attendance=data.attendance.filter(row=>String(row.date).startsWith(now));
  const distribution=attendanceStatuses.map(([status,label,color])=>({label,color,count:attendance.filter(row=>row.status===status).length}));
  let offset=0;
  const segments=distribution.filter(item=>item.count).map(item=>{const from=offset;offset+=item.count/attendance.length*100;return item.color+' '+from+'% '+offset+'%';});
  const cards=[
    {label:'Jami o‘quvchilar',value:data.students.length,icon:GraduationCap,tone:'amber',note:studentNow ? '+'+studentNow+' shu oyda' : 'Ro‘yxatdagi o‘quvchilar',href:'/students'},
    {label:'Guruhlar',value:data.groups.length,icon:Users,tone:'blue',note:data.teachers.length+' ustoz · '+data.courses.length+' kurs',href:'/groups'},
    {label:'Oylik tushum',value:uzMoney(monthlyRevenue),icon:CircleDollarSign,tone:'green',note:movement===null?'Tasdiqlangan to‘lovlar':(movement>0?'+':'')+movement+'% o‘tgan oyga nisbatan',href:paymentsHref,negative:movement!==null&&movement<0},
    {label:'Jami qarzdorlik',value:uzMoney(debt),icon:WalletCards,tone:'rose',note:finance.count+' ta qarzdor hisob',href:'/payments?view=debt'}
  ];
  return <>
    <div className="page-heading"><div><h1>{analytics?'Analitika':'Boshqaruv paneli'}</h1><p>{analytics?'O‘quvchilar, davomat va moliyaviy ko‘rsatkichlar.':'O‘quv markazingiz faoliyati bir joyda.'}</p></div><div className="date-chip"><CalendarDays size={17}/>{new Intl.DateTimeFormat('uz-UZ',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Tashkent'}).format(new Date())}</div></div>
    {!analytics&&<section className="hero"><div className="hero-art" aria-hidden="true"><span/><span/><span/><i/></div><div className="hero-content"><div className="hero-brand"><span/> MARS IT SCHOOL</div><h2>Kunlik ishlaringiz<br/>bir panelda.</h2><Link href="/analytics" className="hero-button">Analitikani ko‘rish <ArrowUpRight size={16}/></Link></div></section>}
    {analytics&&<form action="/analytics" className="flex flex-wrap items-center gap-3 pb-4">
      <label>Hisobot oyi <input type="month" name="month" className="date-chip" defaultValue={now}/></label>
      <button type="submit" className="secondary-button">Filtrlash</button>
    </form>}
    <div className="stats-grid">{cards.map(({label,value,icon:Icon,tone,note,href,negative})=><Link className="stat-card" key={label} href={href} data-revenue={href===paymentsHref?monthlyRevenue.toString():undefined}><div className="stat-top"><span className={'stat-icon '+tone}><Icon size={20}/></span><ArrowUpRight size={16} className="stat-arrow"/></div><div className="stat-label">{label}</div><strong>{value}</strong><div className={'stat-note '+(negative?'negative':'')}>{negative&&<ArrowDownRight size={15}/>} {note}</div></Link>)}</div>
    <div className="chart-grid">
      <section className="panel"><div className="panel-header"><div><h2>Tushum dinamikasi</h2><p>So‘nggi olti oydagi tasdiqlangan to‘lovlar</p></div><span className="pill">6 oy</span></div><RevenueChart series={series} field="amount"/></section>
      <section className="panel"><div className="panel-header"><div><h2>Davomat</h2><p>Joriy oy bo‘yicha</p></div><Link className="icon-button" href="/attendance" aria-label="Davomat sahifasi"><ArrowUpRight size={18}/></Link></div><div className="donut" style={{background:segments.length?'conic-gradient('+segments.join(',')+')':'#eeeef2'}}><div><b>{current.attendance}%</b><small>qatnashuv</small></div></div><div className="legend">{distribution.map(item=><div key={item.label}><span style={{background:item.color}}/>{item.label}<b>{item.count}</b></div>)}</div></section>
      {analytics&&<>
        <section className="panel"><div className="panel-header"><div><h2>O‘quvchilar soni</h2><p>Har oy yakunidagi jami o‘quvchilar</p></div></div><RevenueChart series={series} field="students"/></section>
        <section className="panel"><div className="panel-header"><div><h2>Kurslar kesimida</h2><p>Faol o‘quvchilar soni</p></div><BookOpen size={20}/></div><div className="course-bars">{data.courses.map(course=>{const groups=new Set(data.groups.filter(group=>group.courseId===course.id).map(group=>group.id));const count=new Set(data.enrollments.filter(enrollment=>!enrollment.leftAt&&groups.has(String(enrollment.groupId))).map(enrollment=>enrollment.studentId)).size;return <div key={course.id}><div>{course.name}<b>{count}</b></div><progress max={data.students.length||1} value={count}/></div>;})}</div></section>
        <section className="panel"><div className="panel-header"><div><h2>Davomat dinamikasi</h2><p>Har oy kelgan yoki kechikkan o‘quvchilar ulushi</p></div></div><RevenueChart series={series} field="attendance"/></section>
      </>}
    </div>
    {!analytics&&<section className="panel recent"><div className="panel-header"><div><h2>So‘nggi qo‘shilgan o‘quvchilar</h2><p>Yangi ro‘yxatdan o‘tganlar</p></div><Link className="secondary-button" href="/students">Barchasi <ArrowRight size={16}/></Link></div><div className="table-scroll"><table><thead><tr><th>O‘quvchi</th><th>Ota-ona</th><th>Telefon</th><th>Qo‘shilgan sana</th></tr></thead><tbody>{recentlyJoined.map(row=><tr key={row.id}><td><span className="table-person"><span className="initials">{String(row.firstName).slice(0,1)}{String(row.lastName).slice(0,1)}</span>{fullName(row)}</span></td><td>{fullName(data.parents.find(parent=>parent.id===row.parentId))}</td><td>{row.phone||'—'}</td><td>{String(row.createdAt).slice(0,10)}</td></tr>)}</tbody></table></div></section>}
  </>;
}

