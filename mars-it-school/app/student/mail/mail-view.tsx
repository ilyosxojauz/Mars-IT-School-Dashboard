import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { mailbox } from '@/lib/mailbox';
import type { requireRole } from '@/lib/session';
import { communityDate } from '@/lib/community-rules';
import { MailCompose,ServiceButton } from '@/components/service-actions';
import styles from '../community.module.css';
import services from '../services.module.css';

type MailUser=Awaited<ReturnType<typeof requireRole>>;
export type MailQuery={peer?:string;p?:string;view?:string;message?:string;announcement?:string};
export async function MailView({user,query}:{user:MailUser;query:MailQuery}){
  const teacher=user.role==='TEACHER', base=teacher?'/teacher/mail':'/student/mail';
  const page=typeof query.p==='string'&&/^\d{1,4}$/.test(query.p)?Math.max(1,Number(query.p)):1;
  const announcements=!teacher&&query.view==='announcements';
  const message=typeof query.message==='string'?query.message:undefined;
  const announcement=typeof query.announcement==='string'?query.announcement:undefined;
  const model=await mailbox(user,typeof query.peer==='string'?query.peer:undefined,announcements?1:page,announcements?page:1,{message,announcement});
  const {current}=model;
  const thread=(target:string,p=1)=>base+'?'+new URLSearchParams({peer:target,p:String(p)});
  return <div className={styles.stack}>
    <header className={styles.hero}><div><Inbox size={22} aria-hidden/><h1>Pochta</h1>
      <p>{model.unread} ta o‘qilmagan xabar</p></div></header>
    {!teacher&&<nav className={styles.chips} aria-label="Pochta bo‘limlari">
      <Link href={base} aria-current={!announcements?'page':undefined}>Suhbatlar</Link>
      <Link href={base+'?view=announcements'} aria-current={announcements?'page':undefined}>Admin e’lonlari</Link>
    </nav>}
    {announcements?<section className={styles.card}><h2>Admin e’lonlari</h2>
      {model.announcements.length?<div className={styles.stack}>{model.announcements.slice(0,25).map(({announcement,readAt})=>
        <article className={services.message} data-new={!readAt} key={announcement.id} id={'announcement-'+announcement.id}>
          <h3>{announcement.title}</h3><p className={services.subtle}>{communityDate.format(announcement.createdAt)} · {readAt?'O‘qilgan':'Yangi'}</p>
          <p className={styles.postBody}>{announcement.body}</p>
          {!readAt&&<ServiceButton path="/api/mail" action={{action:'read',type:'announcement',id:announcement.id}} buttonClass={styles.button}>
            O‘qilgan deb belgilash</ServiceButton>}
        </article>)}</div>:<p className={services.empty}>Bu sahifada e’lonlar yo‘q.</p>}
      {(page>1||model.announcements.length>25)&&<nav className={styles.paging} aria-label="E’lon sahifalari">
        {page>1&&<Link href={base+'?view=announcements&p='+(page-1)}>Yangiroq</Link>}
        <span>{page}</span>{model.announcements.length>25&&<Link href={base+'?view=announcements&p='+(page+1)}>Eskiroq</Link>}
      </nav>}
    </section>:<div className={services.thread}>
      <aside className={styles.card}><h2>{teacher?'O‘quvchilar':'Ustozlar'}</h2>
        {model.contacts.length?<ul className={services.threads}>{model.contacts.map(item=><li key={item.id}>
          <Link href={thread(item.id)} aria-current={item.id===current?.id?'page':undefined}>
            <span>{item.name}</span>{item.unread>0&&<small aria-label={item.unread+' ta yangi xabar'}>{item.unread}</small>}
          </Link>
        </li>)}</ul>:<p className={services.empty}>Mavjud suhbatlar yoki faol bog‘lanishlar yo‘q.</p>}
      </aside>
      <section className={styles.card}>
        {current?<div className={styles.stack}><h2>{current.name}</h2>
          {model.messages.length?<div className={styles.stack}>{model.messages.slice(0,25).reverse().map(message=>{
            const own=message.senderId===user.id, fresh=!own&&!message.readAt;
            return <article className={services.message} data-own={own} data-new={fresh} key={message.id} id={'message-'+message.id}>
              <p className={services.subtle}>{own?'Siz':current.name} · {communityDate.format(message.createdAt)}
                {message.readAt?' · O‘qilgan':' · O‘qilmagan'}</p>
              <p className={styles.postBody}>{message.body}</p>
              {fresh&&<ServiceButton path="/api/mail" action={{action:'read',type:'direct',id:message.id}} buttonClass={styles.button}>
                O‘qilgan deb belgilash</ServiceButton>}
            </article>;
          })}</div>:<p className={services.empty}>Bu suhbatda xabarlar hali yo‘q.</p>}
          {(page>1||model.messages.length>25)&&<nav className={styles.paging} aria-label="Suhbat sahifalari">
            {page>1&&<Link href={thread(current.id,page-1)}>Yangiroq</Link>}<span>{page}</span>
            {model.messages.length>25&&<Link href={thread(current.id,page+1)}>Eskiroq</Link>}
          </nav>}
          {message&&<Link className={styles.link} href={thread(current.id)}>To‘liq suhbat</Link>}
          {current.canSend?<MailCompose key={current.id} peerId={current.id} formClass={styles.form} buttonClass={styles.primary}/>:
            <p className={services.subtle}>Suhbat tarixi. Faol guruh bog‘lanishi tiklanganda xabar yuborish ochiladi.</p>}
        </div>:<p className={services.empty}>Suhbatni tanlang.</p>}
      </section>
    </div>}
  </div>;
}
