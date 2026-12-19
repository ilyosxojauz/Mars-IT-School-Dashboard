'use client';

import { useRef,useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '../community.module.css';
import services from '../services.module.css';
import { ActionFeedback } from '@/components/community-action';

type Input=File|object;
function useWork(){
  const router=useRouter(), locked=useRef(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  async function send(input:Input){
    if(locked.current)return false;
    locked.current=true;
    setBusy(true);setError('');setMessage('');
    try{
      const file=input instanceof File;
      const headers=file?{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(input.name)}:{'Content-Type':'application/json'};
      const response=await fetch('/api/student/work',{method:'POST',headers:headers as Record<string,string>,
        body:file?input:JSON.stringify(input)});
      const result=await response.json().catch(()=>null);
      if(!response.ok)throw Error(result?.error??'Amal bajarilmadi.');
      setMessage(result.message);
      router.refresh();
      return true;
    }catch(error){setError(error instanceof Error?error.message:'Ulanishda xato yuz berdi.');return false;}
    finally{locked.current=false;setBusy(false);}
  }
  return {busy,message,error,send,setError};
}
export function UploadToDisk({maxSize}:{maxSize:number}){
  const {busy,message,error,send,setError}=useWork();
  return <form className={styles.form} onSubmit={async event=>{
    event.preventDefault();
    const form=event.currentTarget, file=new FormData(form).get('file');
    if(!(file instanceof File)||file.size<1||file.size>maxSize){setError('1 baytdan 40 MB gacha fayl tanlang.');return;}
    if(await send(file))form.reset();
  }}>
    <label>Shaxsiy fayl<input name="file" type="file" required disabled={busy}/></label>
    <button type="submit" className={styles.primary} disabled={busy}>{busy?'Yuklanmoqda…':'Diskka yuklash'}</button>
    <ActionFeedback message={message} error={error}/>
  </form>;
}
export function PortfolioForm(){
  const {busy,message,error,send}=useWork();
  return <form className={styles.form} onSubmit={async event=>{
    event.preventDefault();const form=event.currentTarget, data=new FormData(form);
    if(await send({action:'portfolio',title:data.get('title'),description:data.get('description'),url:data.get('url')}))form.reset();
  }}>
    <label>Loyiha nomi<input name="title" minLength={3} maxLength={100} required/></label>
    <label>Tavsif<textarea name="description" maxLength={1200}/></label>
    <label>Loyiha havolasi<input name="url" type="url" placeholder="https://…" maxLength={500} required/></label>
    <button type="submit" className={styles.primary} disabled={busy}>{busy?'Saqlanmoqda…':'Loyihani qo‘shish'}</button>
    <ActionFeedback message={message} error={error}/>
  </form>;
}
export function RemoveWorkItem({id,source,name}:{id:string;source:'disk'|'portfolio';name:string}){
  const {busy,message,error,send}=useWork(),[confirm,setConfirm]=useState(false);
  return <div>
    {!confirm?<button type="button" className={services.danger} onClick={()=>setConfirm(true)}>O‘chirish</button>:
      <div className={styles.form}><p>«{name}» o‘chirilsinmi?</p><div className={styles.actions}>
        <button type="button" className={services.danger} disabled={busy} onClick={()=>void send({action:'remove',id,source})}>Tasdiqlash</button>
        <button type="button" className={styles.button} disabled={busy} onClick={()=>setConfirm(false)}>Bekor qilish</button>
      </div></div>}
    <ActionFeedback message={message} error={error}/>
  </div>;
}
