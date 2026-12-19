'use client';

import { useRef,useState,type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ActionFeedback } from './community-action';

function useService(path:string){
  const lock=useRef(false),router=useRouter();
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  async function send(body:object){
    if(lock.current)return false;
    lock.current=true;
    setBusy(true);setMessage('');setError('');
    try{
      const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw Error(data?.error??'Amal bajarilmadi.');
      setMessage(data.message);
      window.dispatchEvent(new Event('student-inbox-changed'));
      router.refresh();
      return true;
    }catch(error){setError(error instanceof Error?error.message:'Ulanishda xato yuz berdi.');return false;}
    finally{lock.current=false;setBusy(false);}
  }
  return {busy,message,error,send};
}
export function ServiceButton({path,action,children,buttonClass}:{path:string;action:object;children:ReactNode;buttonClass?:string}){
  const {busy,message,error,send}=useService(path);
  return <div><button type="button" className={buttonClass} disabled={busy} onClick={()=>void send(action)}>
    {busy?'Saqlanmoqda…':children}</button><ActionFeedback message={message} error={error}/></div>;
}
export function MailCompose({peerId,formClass,buttonClass}:{peerId:string;formClass:string;buttonClass:string}){
  const {busy,message,error,send}=useService('/api/mail');
  return <form className={formClass} onSubmit={async event=>{
    event.preventDefault();const form=event.currentTarget;
    if(await send({action:'send',peerId,body:new FormData(form).get('body')}))form.reset();
  }}>
    <label>Xabar<textarea name="body" required maxLength={2400} placeholder="Xabaringizni yozing…" disabled={busy}/></label>
    <button type="submit" className={buttonClass} disabled={busy}>{busy?'Yuborilmoqda…':'Yuborish'}</button>
    <ActionFeedback message={message} error={error}/>
  </form>;
}
type Target={id:string;name:string};
export function AnnouncementForm({groups,branches}:{groups:Target[];branches:Target[]}){
  const [audience,setAudience]=useState('center'),{busy,message,error,send}=useService('/api/mail');
  const list=audience==='group'?groups:branches;
  return <form className="dialog-body" onSubmit={async event=>{
    event.preventDefault();const form=event.currentTarget,values=new FormData(form);
    if(await send({action:'announce',title:values.get('title'),body:values.get('body'),audience,targetId:values.get('targetId')||undefined})){
      form.reset();setAudience('center');
    }
  }}>
    <div className="settings-grid">
      <label className="field">Sarlavha<input name="title" required minLength={3} maxLength={100}/></label>
      <label className="field">Qamrov<select value={audience} onChange={event=>setAudience(event.target.value)}>
        <option value="center">Umumiy markaz</option><option value="group">Guruh</option><option value="branch">Filial</option>
      </select></label>
      {audience!=='center'&&<label className="field">{audience==='group'?'Guruh':'Filial'}
        <select key={audience} name="targetId" required defaultValue=""><option value="">Tanlang</option>
          {list.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    </div>
    <label className="field">E’lon matni<textarea name="body" required maxLength={5000}/></label>
    <div><button type="submit" className="primary-button" disabled={busy}>{busy?'E’lon qilinmoqda…':'E’lon qilish'}</button></div>
    <ActionFeedback message={message} error={error}/>
  </form>;
}
