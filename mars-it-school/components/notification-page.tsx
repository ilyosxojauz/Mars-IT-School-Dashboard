import Link from 'next/link';
import { announcementTargets,listNotifications,notificationPreferences,publicPushKey } from '@/lib/notifications';
import { notificationCategories,notificationHome,noticeDay,noticeTime } from '@/lib/notifications-shared';
import { shiftDay } from '@/lib/gamification-rules';
import { getPrisma } from '@/lib/db';
import { NoticeRow,MarkAllNotifications } from './notification-ui';
import { NotificationAnnouncement,NotificationSettings } from './notification-settings';
import styles from './notifications.module.css';
export type NoticeQuery={q?:string;category?:string;status?:string;p?:string};

export async function NotificationPage({user,query}:{user:{id:string;role:string};query:NoticeQuery}){
  const home=notificationHome(user.role);
  const q=typeof query.q==='string'?query.q.trim().slice(0,100):'';
  const category=typeof query.category==='string'&&Object.hasOwn(notificationCategories,query.category)?query.category:'';
  const status=query.status==='new'?'new':'';
  const page=typeof query.p==='string'&&/^\d{1,4}$/.test(query.p)?Math.max(1,Number(query.p)):1;
  const [data,preferences,targets,scheduled]=await Promise.all([
    listNotifications(user.id,{q,category,status,page}),notificationPreferences(user.id),
    user.role==='ADMIN'?announcementTargets():null,
    user.role==='ADMIN'?getPrisma().notificationOutbox.findMany({where:{processedAt:null,event:{senderId:user.id,kind:'admin_announcement'}},
      orderBy:{availableAt:'asc'},take:20,select:{eventId:true,availableAt:true,event:{select:{title:true}}}}):[],
  ]);
  const now=noticeDay.format(new Date()),yesterday=shiftDay(now,-1);
  const groups=[{name:'Bugun',accept:(day:string)=>day===now},{name:'Kecha',accept:(day:string)=>day===yesterday},
    {name:'Avvalgi',accept:(day:string)=>day!==now&&day!==yesterday}];
  const url=(p:number)=>home+'?'+new URLSearchParams({p:String(p),q,category,status});
  return <div className={styles.stack}>
    <header className={styles.hero}><h1>Bildirishnomalar</h1><p>{data.unread} ta o‘qilmagan</p></header>
    {targets&&<NotificationAnnouncement targets={targets}/>}
    {scheduled.length>0&&<section className={styles.card}><h2>Rejalashtirilgan e’lonlar</h2>
      <ul>{scheduled.map(item=><li key={item.eventId}>{item.event.title} · {noticeTime.format(item.availableAt)}</li>)}</ul></section>}
    <div id="preferences"><NotificationSettings initial={preferences} pushKey={publicPushKey()}/></div>
    <section className={styles.card}>
      <form className={styles.filters}>
        <label>Qidiruv<input name="q" defaultValue={q} maxLength={100}/></label>
        <label>Kategoriya<select name="category" defaultValue={category}><option value="">Hammasi</option>
          {Object.entries(notificationCategories).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label>Holat<select name="status" defaultValue={status}><option value="">Barchasi</option><option value="new">O‘qilmagan</option></select></label>
        <button className={styles.button}>Filtrlash</button>
      </form>
      {data.unread>0&&<MarkAllNotifications/>}
      {!data.items.length&&<p className={styles.empty}>Bu ko‘rinishda bildirishnomalar yo‘q.</p>}
      {groups.map(group=>{
        const items=data.items.filter(item=>group.accept(noticeDay.format(new Date(item.createdAt))));
        return items.length?<section key={group.name}><h2 className={styles.group}>{group.name}</h2>
          {items.map(item=><NoticeRow key={item.id} item={item} home={home}/>)}</section>:null;
      })}
    </section>
    {(page>1||data.total>page*25)&&<nav className={styles.pager} aria-label="Sahifalar">
      {page>1&&<Link href={url(page-1)}>Yangiroq</Link>}<span>{page}</span>{data.total>page*25&&<Link href={url(page+1)}>Eskiroq</Link>}
    </nav>}
  </div>;
}
