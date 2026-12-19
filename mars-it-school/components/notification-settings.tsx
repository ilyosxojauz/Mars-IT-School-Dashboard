'use client';
import { useRef,useState } from 'react';
import { useRouter } from 'next/navigation';
import { notificationCategories,type Preference } from '@/lib/notifications-shared';
import { shopCategories } from '@/lib/shop-catalog';
import { writeNotice } from './notification-ui';
import styles from './notifications.module.css';

export function NotificationSettings({initial,pushKey}:{initial:Preference;pushKey:string|null}){
  const [values,setValues]=useState(initial),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  function toggle(group:'mutedCategories'|'shopCategories',key:string){
    setValues(current=>({...current,[group]:current[group].includes(key)?current[group].filter(item=>item!==key):[...current[group],key]}));
  }
  async function push(){
    setBusy(true);setMessage('');
    try{
      if(!pushKey||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))
        throw Error('Bu brauzerda yoki serverda Browser Push mavjud emas.');
      const registration=await navigator.serviceWorker.register('/mars-notifications-sw.js');
      await navigator.serviceWorker.ready;
      const existing=await registration.pushManager.getSubscription();
      if(existing&&values.push){
        await writeNotice({action:'unsubscribe',endpoint:existing.endpoint});
        await existing.unsubscribe();
        const {mutedCategories,shopCategories,sound,quiet}=values;
        await writeNotice({action:'preferences',mutedCategories,shopCategories,sound,quiet,push:false});
        setValues(current=>({...current,push:false}));setMessage('Browser Push o‘chirildi.');return;
      }
      if(await Notification.requestPermission()!=='granted')throw Error('Brauzer ruxsati berilmadi.');
      const raw=atob(pushKey.replaceAll('-','+').replaceAll('_','/'));
      const subscription=existing??await registration.pushManager.subscribe({userVisibleOnly:true,
        applicationServerKey:Uint8Array.from(raw,char=>char.charCodeAt(0))});
      try{await writeNotice({action:'subscribe',endpoint:subscription.endpoint});}catch(error){if(!existing)await subscription.unsubscribe();throw error;}
      setValues(current=>({...current,push:true}));setMessage('Browser Push obunasi saqlandi.');
    }catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
  }
  return <details className={styles.card}><summary>Bildirishnoma sozlamalari</summary>
    <form className={styles.form} onSubmit={async event=>{
      event.preventDefault();setBusy(true);
      try{await writeNotice({action:'preferences',...values});setMessage('Sozlamalar saqlandi.');}
      catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
    }}>
      <p>Muhim xavfsizlik va majburiy xabarlar profil sozlamalaridan qat’i nazar keladi.</p>
      <fieldset><legend>Kategoriyalar</legend><div className={styles.checkboxGrid}>
        {Object.entries(notificationCategories).map(([id,label])=><label key={id}><input type="checkbox"
          checked={!values.mutedCategories.includes(id)} onChange={()=>toggle('mutedCategories',id)}/>{label}</label>)}
      </div></fieldset>
      <fieldset><legend>Mars Shop yangi mahsulotlariga obuna</legend><div className={styles.checkboxGrid}>
        {Object.entries(shopCategories).map(([id,label])=><label key={id}><input type="checkbox" checked={values.shopCategories.includes(id)}
          onChange={()=>toggle('shopCategories',id)}/>{label}</label>)}
      </div></fieldset>
      <div className={styles.checkboxGrid}>
        <label><input type="checkbox" checked={values.sound} onChange={event=>setValues({...values,sound:event.target.checked})}/>Ovozli signal</label>
        <label><input type="checkbox" checked={values.quiet} onChange={event=>setValues({...values,quiet:event.target.checked})}/>Bezovta qilmaslik</label>
      </div>
      <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy}>Saqlash</button>
        <button type="button" className={styles.button} onClick={()=>void push()} disabled={!pushKey||busy}>
          {values.push?'Push obunasini o‘chirish':'Browser Push ruxsati'}</button></div>
      {!pushKey&&<small>Browser Push uchun server kaliti sozlanadi.</small>}
      {message&&<p role="status">{message}</p>}
    </form></details>;
}

const labels={all:'Barcha foydalanuvchilar',students:'Barcha o‘quvchilar',teachers:'Barcha ustozlar',
  branch:'Filial',group:'Guruh',course:'Kurs',user:'Alohida foydalanuvchi'} as const;
type Target={id:string;name:string};
export function NotificationAnnouncement({targets}:{targets:Record<'branch'|'group'|'course'|'user',Target[]>}){
  const router=useRouter(),request=useRef<string|null>(null);
  const [audience,setAudience]=useState<keyof typeof labels>('all'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const need=Object.hasOwn(targets,audience);
  return <details className={styles.card}><summary>Yangi markaziy e’lon</summary>
    <form className={styles.form} onSubmit={async event=>{
      event.preventDefault();const form=event.currentTarget;const data=new FormData(form);
      const get=(name:string)=>String(data.get(name)??'').trim();
      request.current??=crypto.randomUUID();
      setBusy(true);
      try{
        const result=await writeNotice({action:'announce',requestId:request.current,audience,target:get('target')||undefined,
          title:get('title'),body:get('body'),imageUrl:get('image')||undefined,href:get('href')||undefined,
          when:get('when')||undefined,priority:get('priority')});
        request.current=null;form.reset();setAudience('all');setMessage(result.message+' · '+result.count+' ta qabul qiluvchi');router.refresh();
      }catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
    }}>
      <div className={styles.filters}>
        <label>Auditoriya<select value={audience} onChange={event=>setAudience(event.target.value as keyof typeof labels)}>
          {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        {need&&<label>Qamrov<select key={audience} name="target" defaultValue="" required><option value="">Tanlang</option>
          {targets[audience as keyof typeof targets].map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      </div>
      <label>Sarlavha<input name="title" minLength={3} maxLength={100} required/></label>
      <label>Matn<textarea name="body" maxLength={3000} required/></label>
      <div className={styles.filters}>
        <label>Rasm manzili<input name="image" type="url" placeholder="https://…" maxLength={500}/></label>
        <label>Ichki havola<input name="href" placeholder="/student/…" maxLength={500}/></label>
        <label>Muhimlik<select name="priority"><option value="NORMAL">Oddiy</option><option value="HIGH">Muhim</option>
          <option value="REQUIRED">Majburiy</option><option value="SECURITY">Xavfsizlik</option></select></label>
        <label>Yuborish vaqti (Toshkent)<input name="when" type="datetime-local"/></label>
      </div>
      <button className={styles.primary} type="submit" disabled={busy}>E’lonni yuborish</button>
      {message&&<p role="status">{message}</p>}
    </form></details>;
}
