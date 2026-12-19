'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { getSchoolSettings } from '@/lib/settings';

export function SettingsForm({settings}:{settings:Awaited<ReturnType<typeof getSchoolSettings>>}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<{text:string;error:boolean}>();

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setMessage(undefined);
    try {
      const response=await fetch('/api/settings',{
        method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
      });
      const result=await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage({text:'Sozlamalar saqlandi.',error:false});
      router.refresh();
    } catch (error) {
      setMessage({text:error instanceof Error?error.message:'Sozlamalarni saqlab bo‘lmadi.',error:true});
    } finally {
      setBusy(false);
    }
  }

  return <form className="auth-form" onSubmit={save}>
    <label className="field">Markaz nomi<input name="schoolName" defaultValue={settings.schoolName} required minLength={2} maxLength={100}/></label>
    <label className="field">Aloqa emaili<input name="contactEmail" type="email" defaultValue={settings.contactEmail} maxLength={160}/></label>
    <label className="field">Telefon<input name="contactPhone" type="tel" defaultValue={settings.contactPhone} maxLength={32}/></label>
    {message&&<p className={message.error?'form-error':'auth-success'} role={message.error?'alert':'status'}>{message.text}</p>}
    <button className="primary-button" type="submit" disabled={busy}>{busy?'Saqlanmoqda…':'Saqlash'}</button>
  </form>;
}
