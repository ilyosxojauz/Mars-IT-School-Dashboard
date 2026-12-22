'use client';
import { useRouter } from 'next/navigation';
import { useRef,useState,type FormEvent,type ReactNode } from 'react';

export function CertificateForm({action,children,id}:{action:'issue'|'edit'|'revoke';children?:ReactNode;id?:string}){
  const router=useRouter(),saving=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(saving.current)return;
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    saving.current=true;setBusy(true);setError('');setNotice('');
    try{
      const response=await fetch('/api/admin/certificates',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...fields,action,id})});
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw Error(data?.error??'Amal bajarilmadi.');
      if(action==='issue')router.push('/certificates?item='+encodeURIComponent(data.id));
      else{
        setNotice(action==='edit'?'Saqlandi.':'Sertifikat bekor qilindi.');
        router.refresh();
      }
    }catch(error){setError(error instanceof Error?error.message:'Amal bajarilmadi.');}
    finally{saving.current=false;setBusy(false);}
  }
  return <form onSubmit={submit} className="dialog-body">
    {children}
    <div className="form-actions"><button className={action==='revoke'?'danger-button':'primary-button'} disabled={busy}>
      {busy?'Saqlanmoqda…':action==='issue'?'Sertifikat berish':action==='edit'?'Saqlash':'Bekor qilishni tasdiqlash'}
    </button></div>
    {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  </form>;
}
