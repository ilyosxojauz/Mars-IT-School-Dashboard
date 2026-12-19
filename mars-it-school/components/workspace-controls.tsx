'use client';

import Link from 'next/link';
import type { ReactNode,RefObject } from 'react';
import { Check,Monitor,Moon,Orbit,Sun,X } from 'lucide-react';
import styles from '@/app/student/student.module.css';

export type WorkspaceTheme='light'|'dark'|'system';
const themes=[
  {id:'light',label:'Yorug‘',icon:Sun},
  {id:'dark',label:'Qorong‘i',icon:Moon},
  {id:'system',label:'Tizimga mos',icon:Monitor},
] as const;
export function WorkspaceBrand({home,schoolName,subtitle,onClick}:{home:string;schoolName:string;subtitle:string;onClick?:()=>void}) {
  return <Link href={home} className={styles.brand} title={schoolName} onClick={onClick}>
    <span className={styles.brandMark}><Orbit size={22} aria-hidden/></span>
    <span className={styles.brandCopy}><strong>{schoolName}</strong><small>{subtitle}</small></span>
  </Link>;
}
export function WorkspaceDrawer({drawer,id,label,brand,children}:{
  drawer:RefObject<HTMLDialogElement|null>;id:string;label:string;brand:ReactNode;children:ReactNode;
}) {
  const close=()=>drawer.current?.close();
  return <dialog id={id} ref={drawer} className={styles.drawer} aria-label={label}
    onClick={event=>{if(event.target===event.currentTarget)close();}}>
    <div className={styles.drawerContent}>
      <div className={styles.drawerTop}>{brand}
        <button type="button" className={styles.iconButton} aria-label="Navigatsiyani yopish" onClick={close}><X size={19} aria-hidden/></button>
      </div>
      {children}
    </div>
  </dialog>;
}
export function WorkspaceThemeMenu({id,theme,open,toggle,select}:{
  id:string;theme:WorkspaceTheme;open:boolean;toggle:(trigger:HTMLButtonElement)=>void;select:(theme:WorkspaceTheme)=>void;
}) {
  const Icon=themes.find(option=>option.id===theme)!.icon;
  return <div className={styles.headerAction}>
    <button className={styles.iconButton} type="button" aria-label="Dizayn rejimi" title="Dizayn rejimi"
      aria-expanded={open} aria-controls={open?id:undefined} onClick={event=>toggle(event.currentTarget)}><Icon size={18} aria-hidden/></button>
    {open&&<div id={id} className={styles.popover}>
      <p className={styles.popoverTitle}>Dizayn rejimi</p>
      {themes.map(({id:value,label,icon:Option})=><button key={value} type="button" className={styles.popoverItem}
        aria-pressed={theme===value} onClick={()=>select(value)}>
        <Option size={17} aria-hidden/>{label}{theme===value&&<Check className={styles.check} size={16} aria-hidden/>}
      </button>)}
    </div>}
  </div>;
}
