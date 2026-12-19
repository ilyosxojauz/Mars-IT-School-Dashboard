'use client';

import { useRef,useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShoppingBag } from 'lucide-react';
import styles from '../rewards.module.css';

export function ShopAction({productId,name,price,balance,stock,owned,wearable,equipped}: {
  productId:string;name:string;price:number;balance:number;stock:number;
  owned:boolean;wearable:boolean;equipped:boolean;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const requestId=useRef('');
  const inFlight=useRef(false);
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const unavailable=stock<=0||balance<price;
  async function send(action:'purchase'|'equip') {
    if(inFlight.current)return;
    inFlight.current=true;
    setBusy(true);setError('');setMessage('');
    try{
      const response=await fetch('/api/student/shop',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,productId,...(action==='purchase'?{price,requestId:requestId.current}:{})})});
      const result=await response.json();
      if(!response.ok)throw Error(result.error??'Xarid amalga oshmadi.');
      dialog.current?.close();
      setMessage(result.message);
      router.refresh();
    }catch(error){
      setError(error instanceof Error?error.message:'Xarid amalga oshmadi.');
      router.refresh();
    }finally {inFlight.current=false;setBusy(false);}
  }
  return <>
    <button type="button" className={styles.primary} disabled={busy||(owned?(!wearable||equipped):unavailable)}
      onClick={()=>{
        if(owned){void send('equip');return;}
        requestId.current=crypto.randomUUID();
        setError('');setMessage('');
        dialog.current?.showModal();
      }}>
      <ShoppingBag size={16} aria-hidden/>
      {owned?(wearable?(equipped?'Qo‘llangan':'Avatarga qo‘llash'):'Xarid qilingan'):
        stock<=0?'Mavjud emas':balance<price?'Coin yetarli emas':'Sotib olish'}
    </button>
    {message&&<p role="status">{message}</p>}
    {owned&&error&&<p className={styles.error} role="alert">{error}</p>}
    <dialog ref={dialog} className={styles.dialog} aria-label="Xaridni tasdiqlash" onCancel={event=>{if(busy)event.preventDefault();}}>
      <h2>Xaridni tasdiqlash</h2><p><strong>{name}</strong> · {price} Coin</p>
      <p>Xariddan keyingi balans <strong>{balance-price} Coin</strong></p>
      {error&&<p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>Bekor qilish</button>
        <button type="button" className={styles.primary} disabled={busy||unavailable} onClick={()=>void send('purchase')}>{busy?'Saqlanmoqda…':'Tasdiqlash'}</button>
      </div>
    </dialog>
  </>;
}
