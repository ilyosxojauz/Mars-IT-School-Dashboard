'use client';

import { useRouter } from 'next/navigation';
import { useRef,useState,type FormEvent } from 'react';
import { amountText,statuses,uzMoney } from '@/lib/entities';
import styles from './finance.module.css';

function useFinanceSave(){
  const router=useRouter();
  const inFlight=useRef(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  async function save(endpoint:string,body:object,finished:(id:string)=>void,method='POST'){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');setNotice('');
    try{
      const response=await fetch('/api/crm/'+endpoint,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result=await response.json().catch(()=>null);
      if(!response.ok)throw Error(result?.error??'Ma’lumot saqlanmadi.');
      finished(result.id);
      setNotice('Saqlandi.');
      router.refresh();
    }catch(error){
      setError(error instanceof Error?error.message:'Ma’lumot saqlanmadi.');
    }finally{inFlight.current=false;setBusy(false);}
  }
  return {router,save,busy,error,notice};
}
function FieldMoney({label,value,onChange,placeholder}:{
  label:string;value?:string;onChange?:(value:string)=>void;placeholder?:string;
}){
  return <label className="field">{label}<input name="amount" type="text" inputMode="decimal" required maxLength={13}
    pattern="[0-9]{1,10}([.,][0-9]{1,2})?" defaultValue={onChange?undefined:value} value={onChange?value:undefined}
    onChange={onChange?event=>onChange(event.target.value):undefined} placeholder={placeholder}/></label>;
}
function Footer({busy,error,notice,label}:{busy:boolean;error:string;notice:string;label:string}){
  return <>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {notice&&<p role="status" className={styles.success}>{notice}</p>}
    <div className="form-actions"><button className="primary-button" type="submit" disabled={busy}>{busy?'Saqlanmoqda…':label}</button></div>
  </>;
}

type Option={id:string;group:string;course:string;price:string;leftAt:string|null};
export function CreateInvoiceForm({options,date}:{options:Option[];date:string}){
  const [enrollmentId,setEnrollment]=useState(options[0]?.id??'');
  const [amount,setAmount]=useState(amountText(options[0]?.price??null));
  const actions=useFinanceSave();
  const current=options.find(item=>item.id===enrollmentId);
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    void actions.save('invoices',{data:{enrollmentId,period:form.get('period'),dueDate:form.get('dueDate'),amountDue:amount}},
      id=>actions.router.push('/payments?invoice='+encodeURIComponent(id)));
  }
  return <form className="dialog-body" onSubmit={submit}>
    <fieldset className={styles.fields} disabled={actions.busy}>
      <label className="field">Kurs va guruh<select value={enrollmentId} required onChange={event=>{
        const id=event.target.value;setEnrollment(id);setAmount(amountText(options.find(item=>item.id===id)?.price??null));
      }}>
        {options.map(option=><option key={option.id} value={option.id}>{option.course} · {option.group}{option.leftAt?' · Arxiv':''}</option>)}
      </select></label>
      <label className="field">Hisob oyi<input type="month" name="period" defaultValue={date.slice(0,7)} required/></label>
      <label className="field">To‘lov muddati<input type="date" name="dueDate" defaultValue={date} required/></label>
      <FieldMoney label="Hisob summasi (so‘m)" value={amount} onChange={setAmount}/>
    </fieldset>
    {current&&<p className={styles.fieldNote}>Amaldagi oylik kurs narxi · {uzMoney(BigInt(current.price))}</p>}
    <Footer {...actions} label="Hisob yaratish"/>
  </form>;
}

type ExistingPayment={id:string;amount:string;paidAt:string;status:string;method:string};
export function FinancePaymentForm({invoiceId,date,balance,payment}:{
  invoiceId:string;date:string;balance:string;payment?:ExistingPayment;
}){
  const actions=useFinanceSave();
  const requestId=useRef<string|null>(null);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(actions.busy)return;
    const form=event.currentTarget;
    const values=Object.fromEntries(new FormData(form));
    if(!payment)requestId.current??=crypto.randomUUID();
    await actions.save('payments',{
      ...(payment?{id:payment.id}:{requestId:requestId.current}),
      data:{invoiceId,...values},
    },()=>{
      requestId.current=null;
      if(payment)actions.router.push('/payments?invoice='+encodeURIComponent(invoiceId));
      else form.reset();
    },payment?'PATCH':'POST');
  }
  return <form className="dialog-body" onSubmit={submit}>
    <fieldset className={styles.fields} disabled={actions.busy}>
      <FieldMoney label="To‘lov summasi (so‘m)" value={payment?amountText(payment.amount):undefined}
        placeholder={!payment?'Qoldiq '+amountText(balance):undefined}/>
      <label className="field">To‘lov sanasi<input name="paidAt" type="date" required defaultValue={payment?.paidAt??date}/></label>
      <label className="field">Usul<select name="method" defaultValue={payment?.method??'CASH'}>
        {['CASH','CARD','TRANSFER'].map(value=><option key={value} value={value}>{statuses[value]}</option>)}</select></label>
      <label className="field">Holat<select name="status" defaultValue={payment?.status??'CONFIRMED'}>
        {['CONFIRMED','PENDING'].map(value=><option key={value} value={value}>{statuses[value]}</option>)}</select></label>
    </fieldset>
    <Footer {...actions} label={payment?'O‘zgarishni saqlash':'To‘lovni saqlash'}/>
  </form>;
}
