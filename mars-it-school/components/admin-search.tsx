'use client';

import Link from 'next/link';
import { Search,X } from 'lucide-react';
import { useEffect,useState,type RefObject } from 'react';
import shell from '@/app/student/student.module.css';
import styles from './admin.module.css';

type Result={id:string;name:string;detail:string;kind:'students'|'teachers'|'groups'};
const types={students:'O‘quvchi',teachers:'Ustoz',groups:'Guruh'};
export function AdminSearch({dialog}:{dialog:RefObject<HTMLDialogElement|null>}) {
  const [value,setValue]=useState('');
  const [result,setResult]=useState<{query:string;items:Result[];error?:boolean}|null>(null);
  const query=value.trim();
  useEffect(()=>{
    if(query.length<2)return;
    const abort=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch('/api/admin/search?'+new URLSearchParams({q:query}),{signal:abort.signal});
        if(!response.ok)throw new Error('Search failed');
        const items:Result[]=await response.json();
        if(!abort.signal.aborted)setResult({query,items});
      }catch {
        if(!abort.signal.aborted)setResult({query,items:[],error:true});
      }
    },180);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[query]);
  const current=result?.query===query?result:null;
  function close(){dialog.current?.close();}
  return <>
    <button className={styles.searchTrigger} type="button" aria-label="Tez qidirish" aria-haspopup="dialog"
      onClick={()=>dialog.current?.showModal()}><Search size={17} aria-hidden/><span>O‘quvchi, ustoz yoki guruh</span></button>
    <dialog ref={dialog} className={styles.searchDialog} aria-labelledby="admin-search-title" onClose={()=>setValue('')}
      onClick={event=>{if(event.target===event.currentTarget)close();}}>
      <section>
        <div className={styles.searchHeader}><h2 id="admin-search-title">Tez qidirish</h2>
          <button type="button" className={shell.iconButton} aria-label="Qidiruvni yopish" onClick={close}><X size={17} aria-hidden/></button>
        </div>
        <label className={styles.searchInput}><Search size={17} aria-hidden/><input type="search" autoFocus aria-label="O‘quvchi, ustoz yoki guruh"
          value={value} maxLength={80} onChange={event=>setValue(event.target.value)} placeholder="Ism, login yoki guruh nomi"/></label>
        <div className={styles.searchResults} aria-live="polite">
          {query.length<2?<p>Kamida 2 ta belgi kiriting.</p>:!current?<p>Qidirilmoqda…</p>:current.error?
            <p>Qidiruv amalga oshmadi. Qayta urinib ko‘ring.</p>:!current.items.length?<p>Natija topilmadi.</p>:
            <ul>{current.items.map(item=><li key={item.kind+':'+item.id}>
              <Link href={'/'+item.kind+'?profile='+encodeURIComponent(item.id)} onClick={close}>
                <strong>{item.name}</strong><small>{types[item.kind]}{item.detail?' · '+item.detail:''}</small>
              </Link>
            </li>)}</ul>}
        </div>
      </section>
    </dialog>
  </>;
}
