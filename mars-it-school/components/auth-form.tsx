'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, LogOut } from 'lucide-react';

async function send(action:string,data:Record<string,unknown>) {
  const response=await fetch('/api/auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await response.json();
  if (!response.ok) throw new Error(result.error??'So‘rov bajarilmadi.');
  return result;
}

export function LogoutButton() {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  return <>
    <button type="button" className="icon-button" aria-label="Chiqish" title="Chiqish" disabled={busy} onClick={async()=>{
      setBusy(true);setError('');
      try { const result=await send('logout',{});window.location.replace(result.next); }
      catch {setError('Chiqishda xato yuz berdi.');setBusy(false);}
    }}><LogOut size={17}/></button>
    {error&&<span className="toast error" role="alert">{error}</span>}
  </>;
}

export function AuthForm({mode}:{mode:'login'|'password'}) {
  const login=mode==='login';
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<{text:string;error:boolean}|null>(null);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form=event.currentTarget;
    const data=Object.fromEntries(new FormData(form));
    setBusy(true);setMessage(null);
    try {
      const result=await send(mode,data);
      if (login) {window.location.replace(result.next);return;}
      form.reset();
      setMessage({text:'Parol o‘zgartirildi.',error:false});
    } catch (error) {
      setMessage({text:error instanceof Error?error.message:'So‘rov bajarilmadi.',error:true});
    } finally {setBusy(false);}
  }
  return <form className="auth-form" method="post" action={'/api/auth/'+mode} onSubmit={submit}>
    {login?<label className="field">Login<input name="username" autoComplete="username" required maxLength={40}/></label>
      :<label className="field">Joriy parol<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={72}/></label>}
    <label className="field">{login?'Parol':'Yangi parol'}<input name="password" type="password" autoComplete={login?'current-password':'new-password'} required minLength={login?undefined:10} maxLength={72}/></label>
    {message&&<p className={message.error?'form-error':'auth-success'} role={message.error?'alert':'status'}>{message.text}</p>}
    <button className="primary-button" type="submit" disabled={busy}>{busy?'Tekshirilmoqda…':login?'Kirish':'Parolni almashtirish'}{login?<ArrowRight size={17}/>:<KeyRound size={17}/>}</button>
  </form>;
}

