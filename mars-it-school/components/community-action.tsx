'use client';

import { useRef,useState,type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

export const formText=(data:FormData,key:string)=>String(data.get(key)??'').trim();

export function useCommunityAction(admin=false) {
  const router=useRouter(), sending=useRef(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  async function send(input:object|FormData) {
    if(sending.current)return false;
    sending.current=true;
    setBusy(true);setMessage('');setError('');
    try{
      const upload=input instanceof FormData;
      const response=await fetch(admin?'/api/admin/community':'/api/student/community',{method:'POST',
        headers:upload?undefined:{'Content-Type':'application/json'},body:upload?input:JSON.stringify(input)});
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw Error(data?.error??'Amalni bajarib bo‘lmadi.');
      setMessage(data.message??'Saqlandi.');
      router.refresh();
      return true;
    }catch(error){setError(error instanceof Error?error.message:'Ulanishda xato yuz berdi.');return false;}
    finally{sending.current=false;setBusy(false);}
  }
  return {busy,message,error,send};
}

export function ActionFeedback({message,error}:{message:string;error:string}) {
  return <>{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</>;
}

export function CommunityForm({admin=false,children,label,build,reset=false,formClass,buttonClass}:{
  admin?:boolean;children:ReactNode;label:string;build:(data:FormData)=>object|FormData;reset?:boolean;
  formClass?:string;buttonClass?:string;
}) {
  const {busy,message,error,send}=useCommunityAction(admin);
  return <form className={formClass} onSubmit={async event=>{
    event.preventDefault();const form=event.currentTarget;
    if(await send(build(new FormData(form)))&&reset)form.reset();
  }}>
    {children}
    <button type="submit" className={buttonClass} disabled={busy}>{busy?'Saqlanmoqda…':label}</button>
    <ActionFeedback message={message} error={error}/>
  </form>;
}

export function CommunityButton({admin=false,action,children,disabled,buttonClass,pressed}:{
  admin?:boolean;action:object;children:ReactNode;disabled?:boolean;buttonClass?:string;pressed?:boolean;
}) {
  const {busy,message,error,send}=useCommunityAction(admin);
  return <div>
    <button type="button" className={buttonClass} aria-pressed={pressed} disabled={disabled||busy}
      onClick={()=>void send(action)}>{busy?'Saqlanmoqda…':children}</button>
    <ActionFeedback message={message} error={error}/>
  </div>;
}
