import Link from 'next/link';
import { ArrowRight,ArrowUpRight,CalendarCheck,CalendarDays,GraduationCap,ShoppingBag,Wallet } from 'lucide-react';
import { adminOverview,dailyOperations } from '@/lib/admin-operations';
import { uzMoney } from '@/lib/entities';
import { getPrisma } from '@/lib/db';
import base from '@/app/student/student.module.css';
import styles from './admin.module.css';

type Lesson=(Awaited<ReturnType<typeof dailyOperations>>)['lessons'][number];
const groupHref=(id:string)=>'/groups?profile='+encodeURIComponent(id);
const name=(person:{firstName:string;lastName:string})=>person.firstName+' '+person.lastName;
const dayHref=(view:string,date:string,group?:string)=>'/daily?'+new URLSearchParams({view,date,...(group?{group}:{})});
const dateLabel=new Intl.DateTimeFormat('uz-Latn-UZ',{
  timeZone:'Asia/Tashkent',weekday:'long',day:'numeric',month:'long',year:'numeric',
});

export function LessonTable({lessons}:{lessons:Lesson[]}){
  return lessons.length?<div className="table-scroll"><table>
    <thead><tr><th>Vaqt</th><th>Dars</th><th>Guruh</th><th>Ustoz</th><th>Turi</th></tr></thead>
    <tbody>{lessons.map(lesson=><tr key={lesson.id} data-lesson={lesson.id}>
      <td>{lesson.time??'—'}</td><td>{lesson.recordId?<Link className={styles.tableLink}
        href={groupHref(lesson.groupId)+'&tab=curriculum&item='+encodeURIComponent(lesson.recordId)+'#lesson-'+encodeURIComponent(lesson.recordId)}>{lesson.title}</Link>:lesson.title}</td>
      <td><Link className={styles.tableLink} href={groupHref(lesson.groupId)}>{lesson.groupName}</Link></td>
      <td>{name(lesson.teacher)}</td><td>{lesson.type}</td>
    </tr>)}</tbody>
  </table></div>:<p className="empty">Bu sanaga dars kiritilmagan.</p>;
}
export async function AdminOverview({date}:{date:string}){
  const data=await adminOverview(date);
  const cards=[
    {key:'lessons',label:'Bugungi darslar',value:data.lessons.length,detail:'Darslar va qo‘shimcha mashg‘ulotlar',href:dayHref('lessons',date),icon:CalendarDays},
    {key:'active',label:'Faol o‘quvchilar',value:data.active,detail:'Faol guruh a’zoligi bor',href:'/students?view=active&date='+date,icon:GraduationCap},
    {key:'attendance',label:'Davomat kutilayotgan guruhlar',value:data.pending.length,detail:'Davomat belgilanmagan o‘quvchilar bor',href:dayHref('attendance',date),icon:CalendarCheck},
    {key:'debt',label:'Jami qarzdorlik',value:uzMoney(data.debt),detail:data.debtCount+' ta qoldiqli hisob',href:'/payments?view=debt',icon:Wallet},
    {key:'shop',label:'Kutilayotgan Shop buyurtmalari',value:data.orders,detail:'Qabul qilingan buyurtmalar',href:'/mars-shop?status=PENDING#orders-admin',icon:ShoppingBag},
  ];
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>Boshqaruv paneli</h1></div>
      <span className="date-chip"><CalendarDays size={16} aria-hidden/>{dateLabel.format(new Date(date+'T12:00:00+05:00'))}</span></div>
    <div className={styles.metricGrid}>{cards.map(({key,label,value,detail,href,icon:Icon})=>
      <Link key={key} href={href} className={`${base.card} ${styles.metric}`} data-metric={key}>
        <div className={styles.metricTop}><span><Icon size={19} aria-hidden/></span><ArrowUpRight size={16} aria-hidden/></div>
        <p>{label}</p><strong data-value={String(value)}>{value}</strong><small>{detail}</small>
      </Link>)}</div>
    <section className="panel"><div className="panel-header"><h2>Bugungi dars jadvali</h2>
      <Link className="secondary-button" href={dayHref('lessons',date)}>Barcha darslar <ArrowRight size={16} aria-hidden/></Link></div>
      <LessonTable lessons={data.lessons.slice(0,8)}/>
    </section>
  </div>;
}

export async function DailyOverview({date,view,groupId}:{date:string;view:'lessons'|'attendance';groupId?:string}){
  const groups=await getPrisma().group.findMany({select:{id:true,name:true},orderBy:{name:'asc'}});
  const selected=groups.find(group=>group.id===groupId);
  const {lessons,pending}=await dailyOperations(date,selected?.id);
  const attendance=view==='attendance';
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>{attendance?'Davomat kutilayotgan guruhlar':'Dars jadvali'}</h1></div>
      <Link className="secondary-button" href="/">Bosh sahifa</Link></div>
    <section className="panel">
      <div className="toolbar"><nav className="toolbar-controls" aria-label="Kunlik ro‘yxatlar">
        <Link className="secondary-button" aria-current={!attendance?'page':undefined} href={dayHref('lessons',date,selected?.id)}>Darslar</Link>
        <Link className="secondary-button" aria-current={attendance?'page':undefined} href={dayHref('attendance',date,selected?.id)}>Davomat kutilmoqda</Link>
      </nav>
      <form className="toolbar-controls"><input type="hidden" name="view" value={view}/>
        <select name="group" aria-label="Guruh" defaultValue={selected?.id??''}>
          <option value="">Barcha guruhlar</option>{groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
        <input className="date-chip" type="date" name="date" defaultValue={date} aria-label="Sana" required/>
        <button className="secondary-button">Filtrlash</button></form></div>
      <div className="panel-header"><strong>{attendance?pending.length+' ta guruh':lessons.length+' ta dars'}</strong></div>
      {attendance?pending.length?<div className="table-scroll"><table>
        <thead><tr><th>Guruh</th><th>Ustoz</th><th>Belgilanmagan</th><th>Davomat</th></tr></thead>
        <tbody>{pending.map(group=><tr key={group.id} data-pending-group={group.id}>
          <td><Link className={styles.tableLink} href={groupHref(group.id)}>{group.name}</Link></td>
          <td>{name(group.teacher)}</td><td>{group.missing} / {group.total}</td>
          <td><Link className="secondary-button" href={'/attendance?'+new URLSearchParams({date,group:group.id})}>Davomatni ko‘rish</Link></td>
        </tr>)}</tbody>
      </table></div>:<p className="empty">Bu sanaga kutilayotgan davomat yo‘q.</p>:<LessonTable lessons={lessons}/>}
    </section>
  </div>;
}
