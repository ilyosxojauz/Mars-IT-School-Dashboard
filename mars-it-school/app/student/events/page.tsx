import Link from 'next/link';
import { CalendarDays,MapPin,Users } from 'lucide-react';
import { CommunityButton } from '@/components/community-action';
import { upcomingEvents } from '@/lib/community-events';
import { communityDate,eventKinds } from '@/lib/community-rules';
import { getStudentAccount } from '../data';
import styles from '../community.module.css';

const tabs={upcoming:'Kelajakdagi tadbirlar',past:'O‘tgan tadbirlar',clubs:'To‘garaklar'} as const;
export default async function StudentEvents({searchParams}:{searchParams:Promise<{view?:string;p?:string;event?:string}>}) {
  const [student,query]=await Promise.all([getStudentAccount(),searchParams]);
  const view=query.view&&Object.hasOwn(tabs,query.view)?query.view as keyof typeof tabs:'upcoming';
  const page=query.p&&/^\d{1,4}$/.test(query.p)?Math.max(1,Number(query.p)):1;
  const focus=typeof query.event==='string'?query.event:undefined;
  const events=await upcomingEvents(student.id,view,page,focus);
  const now=new Date();
  return <div className={styles.stack}>
    <header className={styles.hero}><div><CalendarDays size={23} aria-hidden/><h1>Tadbirlar va to‘garaklar</h1>
      <p>Markazdagi mashg‘ulot va uchrashuvlarni ko‘ring, bo‘sh joyga yoziling.</p></div></header>
    <nav className={styles.chips} aria-label="Tadbir turlari">
      {Object.entries(tabs).map(([id,label])=><Link key={id} href={'/student/events?view='+id} aria-current={view===id?'page':undefined}>{label}</Link>)}
    </nav>
    {events.length?<div className={styles.grid}>{events.slice(0,12).map(event=>{
      const registered=event.registrations.length>0;
      const left=event.capacity-event._count.registrations;
      const open=now<event.startsAt;
      return <article key={event.id} className={styles.card} id={'event-'+event.id}><div className={styles.stack}>
        <div><span className={styles.badge}>{eventKinds[event.kind as keyof typeof eventKinds]}</span><h2>{event.title}</h2>
          <p className={styles.postBody}>{event.description}</p></div>
        <dl className={styles.list}>
          <div><dt className={styles.meta}><CalendarDays size={15} aria-hidden/> Jadval · Toshkent vaqti</dt>
            <dd>Boshlanishi {communityDate.format(event.startsAt)}</dd><dd>Tugashi {communityDate.format(event.endsAt)}</dd></div>
          <div><dt className={styles.meta}><MapPin size={15} aria-hidden/> Manzil</dt><dd>{event.location}</dd></div>
          <div><dt className={styles.meta}><Users size={15} aria-hidden/> Ustoz</dt>
            <dd>{event.teacher?event.teacher.firstName+' '+event.teacher.lastName:'Biriktirilmagan'}</dd></div>
        </dl>
        <p>{left} / {event.capacity} ta bo‘sh joy {registered?' · Siz ro‘yxatdasiz':''}</p>
        {open?<CommunityButton buttonClass={registered?styles.button:styles.primary} disabled={!registered&&left<=0}
          action={{action:'event',eventId:event.id,join:!registered}}>
          {registered?'Ro‘yxatdan chiqish':left>0?'Ro‘yxatdan o‘tish':'Joy qolmagan'}
        </CommunityButton>:<span className={styles.meta}>{now>=event.endsAt?'Yakunlangan':'Davom etmoqda'}</span>}
      </div></article>;
    })}</div>:<div className={styles.card}><p className={styles.empty}>Bu bo‘limda tadbirlar hali yo‘q.</p></div>}
    {(page>1||events.length>12)&&<nav className={styles.paging} aria-label="Tadbir sahifalari">
      {page>1&&<Link href={'?view='+view+'&p='+(page-1)}>Oldingi</Link>}<span>{page}</span>
      {events.length>12&&<Link href={'?view='+view+'&p='+(page+1)}>Keyingi</Link>}
    </nav>}
  </div>;
}
