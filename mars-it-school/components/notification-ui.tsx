'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect,useRef,useState,type ReactNode } from 'react';
import { Bell,BookOpen,CalendarDays,Check,ClipboardList,Coins,Flag,FolderOpen,Gamepad2,Heart,Mail,MessageSquare,Rocket,ShoppingBag,Terminal,Trash2,Trophy,Wallet,X } from 'lucide-react';
import { notificationCategories,notificationHome,noticeTime,type NoticeItem,type Preference } from '@/lib/notifications-shared';
import styles from './notifications.module.css';

const icons={blog:Heart,comments:MessageSquare,lessons:BookOpen,homework:ClipboardList,rewards:Coins,
  games:Gamepad2,shop:ShoppingBag,hackathon:Rocket,mail:Mail,system:Flag,
  leaderboard:Trophy,algo:Terminal,events:CalendarDays,payments:Wallet,work:FolderOpen};
export async function writeNotice(input:object){
  const response=await fetch('/api/notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),keepalive:true});
  const result=await response.json().catch(()=>null);
  if(!response.ok)throw Error(result?.error??'Amal bajarilmadi.');
  window.dispatchEvent(new Event('mars-notifications-changed'));
  return result;
}
function NoticeAction({input,children,label,kind='button'}:{input:object;children:ReactNode;label?:string;kind?:'button'|'icon'}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const router=useRouter();
  return <div><button type="button" className={styles[kind]} aria-label={label} title={label} disabled={busy}
    onClick={async()=>{setBusy(true);setError('');try{await writeNotice(input);router.refresh();}catch(problem){setError((problem as Error).message);}finally{setBusy(false);}}}>{children}</button>
    {error&&<small role="alert" className={styles.error}>{error}</small>}</div>;
}
export function MarkAllNotifications(){return <NoticeAction input={{action:'all'}}>Barchasini o‘qilgan deb belgilash</NoticeAction>;}
export function NoticeRow({item,home,compact=false,onOpen}:{item:NoticeItem;home:string;compact?:boolean;onOpen?:()=>void}){
  const Icon=icons[item.category as keyof typeof icons]??Bell;
  return <article className={styles.row} data-fresh={!item.readAt} data-priority={item.priority}>
    {item.sender?.avatar?<Image src={item.sender.avatar} alt={item.sender.name} unoptimized width={32} height={32}/>:
      <span className={styles.badge} title={item.sender?.name}><Icon size={16} aria-hidden/></span>}
    <Link href={item.href??home} onClick={()=>{onOpen?.();if(!item.readAt)void writeNotice({action:'read',id:item.id}).catch(()=>undefined);}}>
      <strong className={styles.title}>{item.title}</strong><p>{compact?item.body.slice(0,130):item.body}</p>
      {!compact&&item.imageUrl&&<Image className={styles.cover} alt="" src={item.imageUrl} unoptimized width={240} height={130}/>}
      <small className={styles.muted}>{item.sender?.name?item.sender.name+' · ':''}{noticeTime.format(new Date(item.createdAt))} · {item.readAt?'O‘qilgan':'Yangi'}</small>
    </Link>
    <div className={styles.actions}>
      {!compact&&!item.readAt&&<NoticeAction kind="icon" input={{action:'read',id:item.id}} label="O‘qilgan deb belgilash"><Check size={14}/></NoticeAction>}
      <NoticeAction kind="icon" input={{action:'remove',id:item.id}} label="Bildirishnomani o‘chirish"><Trash2 size={14}/></NoticeAction>
    </div>
  </article>;
}
type Snapshot={items:NoticeItem[];changes:NoticeItem[];cursor:string;unread:number;total:number;mail:number;preferences:Preference};
export function TeacherMailLink(){
  const [unread,setUnread]=useState(0);
  useEffect(()=>{
    const update=(event:Event)=>setUnread((event as CustomEvent<number>).detail);
    window.addEventListener('mars-mail-summary',update);
    return ()=>window.removeEventListener('mars-mail-summary',update);
  },[]);
  return <Link className="secondary-button" href="/teacher/mail"><Mail size={16} aria-hidden/> Pochta
    {unread>0&&<span className={styles.count} aria-label={unread+' ta o‘qilmagan xabar'}>{unread>99?'99+':unread}</span>}</Link>;
}
export function NotificationBell({role,openPage=false}:{role:string;openPage?:boolean}){
  const [model,setModel]=useState<Snapshot|null>(null),[open,setOpen]=useState(false),[offline,setOffline]=useState(false);
  const [toast,setToast]=useState<NoticeItem|null>(null);
  const cursor=useRef(''), toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const root=useRef<HTMLDivElement>(null), home=notificationHome(role);
  const router=useRouter();
  useEffect(()=>{
    let source:EventSource|undefined,stopped=false,previousFeed='';
    const openStream=()=>{
      source?.close();
      source=new EventSource('/api/notifications/stream'+(cursor.current?'?cursor='+cursor.current:''));
      source.onopen=()=>setOffline(false);
      source.onerror=()=>setOffline(true);
      source.onmessage=event=>{
        if(stopped)return;
        const data=JSON.parse(event.data) as Snapshot;
        cursor.current=data.cursor;
        setModel(data);
        window.dispatchEvent(new CustomEvent('mars-mail-summary',{detail:data.mail}));
        const pointer=[data.cursor,data.total,data.unread,...data.items.map(item=>item.id+':'+item.readAt)].join(',');
        if(previousFeed&&previousFeed!==pointer&&
          (location.pathname===home||location.pathname==='/student/notices'))router.refresh();
        previousFeed=pointer;
        const latest=data.changes.at(-1);
        if(!latest||document.visibilityState!=='visible'||data.preferences.quiet&&!['SECURITY','REQUIRED'].includes(latest.priority))return;
        const display=()=>{
          const key='mars-notification-toast:'+role;
          try{const old=localStorage.getItem(key);if(old&&BigInt(old)>=BigInt(latest.sequence))return;localStorage.setItem(key,latest.sequence);}catch{/* Storage is optional. */}
          if(stopped)return;
          setToast(latest);
          clearTimeout(toastTimer.current);
          toastTimer.current=setTimeout(()=>setToast(null),4800);
          if(data.preferences.sound){
            try{
              const context=new AudioContext(),osc=context.createOscillator(),gain=context.createGain();
              gain.gain.value=.04;osc.frequency.value=570;osc.connect(gain).connect(context.destination);
              osc.start();osc.stop(context.currentTime+.13);osc.onended=()=>void context.close();
            }catch{/* The browser can block autoplay. */}
          }
        };
        if(navigator.locks)void navigator.locks.request('mars-notification-toast',display);
        else display();
      };
    };
    openStream();
    window.addEventListener('mars-notifications-changed',openStream);
    return ()=>{stopped=true;source?.close();clearTimeout(toastTimer.current);window.removeEventListener('mars-notifications-changed',openStream);};
  },[role,home,router]);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);root.current?.querySelector('button')?.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[open]);
  const label='Bildirishnomalar'+(model?.unread?' · '+model.unread+' ta yangi':'');
  const bell=<><Bell size={19} aria-hidden/>{Boolean(model?.unread)&&<span className={styles.count}>{model!.unread>99?'99+':model!.unread}</span>}</>;
  return <div className={styles.wrap} ref={root}>
    {openPage?<Link className={styles.bell} href={home} aria-label={label}>{bell}</Link>:
      <button className={styles.bell} type="button" aria-expanded={open} aria-label={label}
        onClick={()=>setOpen(value=>!value)}>{bell}</button>}
    {open&&<section className={styles.panel} aria-label="Bildirishnomalar">
      <div className={styles.bar}><strong>Bildirishnomalar</strong><Link href={home} onClick={()=>setOpen(false)}>Barchasini ko‘rish</Link></div>
      {offline&&<p role="status" className={styles.muted}>Internet aloqasi tiklanmoqda…</p>}
      {!model&&!offline?<p role="status">Yuklanmoqda…</p>:model?.items.length?<div className={styles.panelList}>
        {model.items.map(item=><NoticeRow key={item.id} item={item} home={home} compact onOpen={()=>setOpen(false)}/>)}</div>:<p>Bildirishnomalar yo‘q.</p>}
      {Boolean(model?.unread)&&<MarkAllNotifications/>}
    </section>}
    {toast&&<aside className={styles.toast} role="status"><div className={styles.bar}><Link href={toast.href??home}
      onClick={()=>{setToast(null);void writeNotice({action:'read',id:toast.id}).catch(()=>undefined);}}>{toast.title}</Link>
      <button type="button" className={styles.icon} aria-label="Yopish" onClick={()=>setToast(null)}><X size={15}/></button></div>
      <p>{toast.body.slice(0,130)}</p></aside>}
  </div>;
}

export {notificationCategories};
