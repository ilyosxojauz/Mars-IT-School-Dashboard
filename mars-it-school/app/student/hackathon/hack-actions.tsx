'use client';

import { useEffect,useRef,useState } from 'react';
import { useRouter } from 'next/navigation';
import { CommunityButton,CommunityForm,formText } from '@/components/community-action';
import styles from '../community.module.css';

export function Countdown({deadline,label,initial}:{deadline:number;label:string;initial:number}){
  const [remaining,setRemaining]=useState(()=>Math.max(0,Math.ceil((deadline-initial)/1000)));
  const router=useRouter(), finished=useRef(false);
  useEffect(()=>{
    const tick=()=>{
      const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
      setRemaining(seconds);
      if(!seconds&&!finished.current){finished.current=true;router.refresh();}
    };
    const timer=setInterval(tick,500);
    return ()=>clearInterval(timer);
  },[deadline,router]);
  const days=Math.floor(remaining/86400);
  const clock=[Math.floor(remaining/3600)%24,Math.floor(remaining/60)%60,remaining%60]
    .map(value=>String(value).padStart(2,'0')).join(':');
  return <div className={styles.timer}><span>{label}</span><strong>{days>0?days+' kun ':''}{clock}</strong></div>;
}

export function Registration({contestId,solo}:{contestId:string;solo:boolean}){
  return <div className={styles.stack}>
    {!solo?<CommunityButton buttonClass={styles.primary} action={{action:'solo',contestId}}>Yakka qatnashish</CommunityButton>:
      <p>Yakka ishtirokchi sifatida ro‘yxatdasiz. Tanlov boshlanguncha jamoaga o‘tishingiz mumkin.</p>}
    <div className={styles.grid}>
      <CommunityForm label="Jamoa yaratish" formClass={styles.form} buttonClass={styles.button}
        build={data=>({action:'team',contestId,name:formText(data,'name')})}>
        <label>Jamoa nomi<input name="name" minLength={2} maxLength={50} required/></label>
      </CommunityForm>
      <CommunityForm label="Jamoaga qo‘shilish" formClass={styles.form} buttonClass={styles.button}
        build={data=>({action:'join',contestId,code:formText(data,'code')})}>
        <label>Taklif kodi<input name="code" minLength={12} maxLength={12} required autoCapitalize="characters"/></label>
      </CommunityForm>
    </div>
  </div>;
}

type Entry={title:string;summary:string;topic:string;github:string;demo:string|null;video:string|null};
export function ProjectForm({contestId,topics,own}:{contestId:string;topics:string[];own?:Entry}){
  return <CommunityForm label={own?'Loyihani yangilash':'Loyiha topshirish'} formClass={styles.form} buttonClass={styles.primary}
    build={form=>({action:'submit',contestId,title:formText(form,'title'),topic:formText(form,'topic'),summary:formText(form,'summary'),
      github:formText(form,'github'),demo:formText(form,'demo'),video:formText(form,'video')})}>
    <label>Loyiha nomi<input name="title" defaultValue={own?.title} required minLength={3} maxLength={100}/></label>
    <label>Mavzu<select name="topic" defaultValue={own?.topic}>{topics.map(topic=><option key={topic}>{topic}</option>)}</select></label>
    <label>Tavsif<textarea name="summary" defaultValue={own?.summary} required minLength={5} maxLength={1600}/></label>
    <label>GitHub repozitoriysi<input name="github" type="url" defaultValue={own?.github} required maxLength={500} placeholder="https://github.com/…"/></label>
    <label>Demo havolasi<input name="demo" type="url" defaultValue={own?.demo??''} maxLength={500} placeholder="https://…"/></label>
    <label>Video havolasi<input name="video" type="url" defaultValue={own?.video??''} maxLength={500} placeholder="https://…"/></label>
  </CommunityForm>;
}
