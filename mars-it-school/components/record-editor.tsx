'use client';

import { useEffect,useId,useRef,useState,type FormEvent,type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { amountText,statuses,today,type Dataset,type Entity,type Row } from '@/lib/entities';
import { config,fieldText,rowLabel } from './crm-config';

export type EditAction='add'|'edit'|'delete'|'account';
export function RecordModal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const dialog=useRef<HTMLDialogElement>(null),label=useId();
  useEffect(()=>{const element=dialog.current;element?.showModal();return ()=>element?.close();},[]);
  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();close();}} aria-labelledby={label}>
    <div className="panel-header"><h2 id={label}>{title}</h2><button className="icon-button" type="button" onClick={close} aria-label="Yopish"><X size={18}/></button></div>
    <div className="dialog-body">{children}</div>
  </dialog>;
}
export function RecordEditor({entity,action,row,data,username,defaults,close,saved}:{
  entity:Entity;action:EditAction;row?:Row;data:Dataset;username?:string;defaults?:Record<string,string>;
  close:()=>void;saved:(message:string)=>void;
}){
  const [working,setWorking]=useState(false),[message,setMessage]=useState('');
  const inFlight=useRef(false);
  const person=entity==='students'||entity==='teachers';
  const label=action==='account'?(username?'Parolni qayta o‘rnatish':'Akkaunt yaratish'):action==='edit'?'Tahrirlash':
    action==='delete'?(entity==='enrollments'?'Guruhdan chiqarish':'Yozuvni o‘chirish'):
    entity==='enrollments'?'O‘quvchini guruhga biriktirish':'Yangi yozuv';
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(inFlight.current)return;
    const form=Object.fromEntries(new FormData(event.currentTarget));
    const method=action==='delete'?'DELETE':action==='add'?'POST':'PATCH';
    const isAccount=action==='account';
    setWorking(true);setMessage('');inFlight.current=true;
    try{
      const response=await fetch('/api/crm/'+entity+(isAccount?'/account':''),{
        method,headers:{'Content-Type':'application/json'},body:JSON.stringify(isAccount?{id:row?.id,...form}:{id:row?.id,data:form}),
      });
      const result=await response.json().catch(()=>null);
      if(!response.ok)throw Error(result?.error??'Amal bajarilmadi.');
      saved(action==='delete'?(entity==='enrollments'?'O‘quvchi guruhdan chiqarildi.':'Yozuv o‘chirildi.'):
        entity==='enrollments'&&action==='add'?'O‘quvchi guruhga biriktirildi.':'Ma’lumot saqlandi.');
    }catch(error){setMessage(error instanceof Error?error.message:'Amal bajarilmadi.');}
    finally{inFlight.current=false;setWorking(false);}
  }
  return <RecordModal title={label} close={()=>{if(!inFlight.current)close();}}>
    <form onSubmit={submit}>
      {action==='account'?<div className="field-grid">
        <label className="field">Login{username?<input value={username} readOnly/>:<input name="username" autoComplete="off" minLength={3} maxLength={40} required/>}</label>
        <label className="field">Yangi parol<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required/></label>
      </div>:action==='delete'?<p>{rowLabel(entity,row,data)} yozuvi uchun amalni tasdiqlang.</p>:<div className="field-grid">
        {config[entity].fields.map(field=>{
          const preset=defaults?.[field.key];
          const value=row?field.type==='money'?amountText(row[field.key]):String(row[field.key]??''):
            preset??(field.type==='date'?today():field.type==='month'?today().slice(0,7):field.options?.[0]??'');
          const common={name:field.key,defaultValue:value,required:!field.optional};
          if(field.source&&((row&&entity==='enrollments')||preset!==undefined))return <label className="field" key={field.key}>
            {field.label}<input value={row?fieldText(field,row,data):rowLabel(field.source,data[field.source].find(item=>item.id===value),data)} readOnly/>
            <input type="hidden" name={field.key} value={value}/>
          </label>;
          return <label className="field" key={field.key}><span>{field.label}</span>{field.source?<select {...common}>
            <option value="">Tanlang</option>{data[field.source].map(item=><option key={item.id} value={item.id}>{rowLabel(field.source!,item,data)}</option>)}
          </select>:field.options?<select {...common}>{field.options.map(option=><option key={option} value={option}>{statuses[option]}</option>)}</select>:
            field.type==='textarea'?<textarea {...common} required={false} rows={3}/>:
            <input {...common} type={field.type==='money'?'text':field.type??'text'} inputMode={field.type==='money'?'decimal':undefined}
              min={field.type==='number'?1:undefined} placeholder={field.key==='schedule'?'Dushanba, Chorshanba 14:00':field.key==='lessonDurationMinutes'?'90':undefined}/>}</label>;
        })}
        {person&&action==='add'&&<>
          <label className="field">Login (ixtiyoriy)<input name="username" autoComplete="off" minLength={3} maxLength={40}/></label>
          <label className="field">Boshlang‘ich parol<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72}/></label>
        </>}
      </div>}
      {message&&<p role="alert" className="form-error">{message}</p>}
      <div className="form-actions"><button type="button" className="secondary-button" disabled={working} onClick={close}>Bekor qilish</button>
        <button className={action==='delete'?'danger-button':'primary-button'} disabled={working} type="submit">
          {working?'Saqlanmoqda…':action==='delete'?'Tasdiqlash':'Saqlash'}
        </button>
      </div>
    </form>
  </RecordModal>;
}

export function RecordAction({entity,action,row,data,username,defaults,label,children,className='secondary-button'}:{
  entity:Entity;action:EditAction;row?:Row;data:Dataset;username?:string;defaults?:Record<string,string>;
  label:string;children:ReactNode;className?:string;
}){
  const [open,setOpen]=useState(false),[notice,setNotice]=useState('');
  const router=useRouter();
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3500);return ()=>clearTimeout(timer);},[notice]);
  return <>
    <button type="button" className={className} aria-label={label} title={label} onClick={()=>{setNotice('');setOpen(true);}}>{children}</button>
    {open&&<RecordEditor entity={entity} action={action} row={row} data={data} username={username} defaults={defaults} close={()=>setOpen(false)}
      saved={text=>{setOpen(false);setNotice(text);router.refresh();}}/>}
    {notice&&<div className="toast" role="status">{notice}</div>}
  </>;
}
