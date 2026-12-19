'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect,useRef,useState,type ReactNode } from 'react';
import { ChevronDown,Menu,PanelLeftClose,PanelLeftOpen,Settings,UserRound } from 'lucide-react';
import { adminNavigation } from '@/lib/admin-navigation';
import { LogoutButton } from './auth-form';
import { NotificationBell } from './notification-ui';
import { AdminSearch } from './admin-search';
import { WorkspaceBrand,WorkspaceDrawer,WorkspaceThemeMenu,type WorkspaceTheme } from './workspace-controls';
import base from '@/app/student/student.module.css';
import styles from './admin.module.css';

function savePreference(key:string,value:string){
  document.cookie=`mars_admin_${key}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol==='https:'?'; Secure':''}`;
}
function AdminNavigation({path,compact=false,onNavigate,onExpand}:{
  path:string;compact?:boolean;onNavigate?:()=>void;onExpand?:()=>void;
}){
  const [expanded,setExpanded]=useState<Record<string,boolean>>({});
  const link=({href,label,icon:Icon}:(typeof adminNavigation)[number]['links'][number])=><Link
    className={base.navLink} href={href} aria-current={path===href?'page':undefined} onClick={onNavigate} title={label}>
    <Icon size={18} aria-hidden/><span className={base.navLabel}>{label}</span>
  </Link>;
  return <nav className={base.nav} aria-label="Admin navigatsiyasi"><ul>
    {adminNavigation.map(({label,icon:Icon,links})=>{
      if(!links.length)return <li key={label}><span className={`${base.navLink} ${styles.unavailable}`}
        aria-disabled="true" title={label+' · Keyingi bosqich'}><Icon size={18} aria-hidden/><span className={base.navLabel}>{label}</span></span></li>;
      if(links.length===1)return <li key={label}>{link({...links[0],label})}</li>;
      const current=links.some(item=>item.href===path);
      const open=expanded[label]??current;
      return <li key={label}>
        <button type="button" className={`${base.navLink} ${styles.group}`} data-current={current} aria-expanded={!compact&&open}
          title={label} onClick={()=>{setExpanded({...expanded,[label]:compact||!open});if(compact)onExpand?.();}}>
          <Icon size={18} aria-hidden/><span className={base.navLabel}>{label}</span><ChevronDown size={15} aria-hidden className={styles.chevron}/>
        </button>
        {!compact&&open&&<ul className={base.subNav}>{links.map(item=><li key={item.href}>{link(item)}</li>)}</ul>}
      </li>;
    })}
  </ul></nav>;
}
export function Shell({children,schoolName,username,initialTheme,initialCompact}:{
  children:ReactNode;schoolName:string;username:string;initialTheme:WorkspaceTheme;initialCompact:boolean;
}) {
  const path=usePathname();
  const [theme,setTheme]=useState(initialTheme);
  const [compact,setCompact]=useState(initialCompact);
  const [menu,setMenu]=useState<'theme'|'profile'|null>(null);
  const drawer=useRef<HTMLDialogElement>(null), search=useRef<HTMLDialogElement>(null);
  const controls=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const title=adminNavigation.flatMap(item=>item.links).find(item=>item.href===path)?.label??'Boshqaruv paneli';
  function updateCompact(next:boolean){setCompact(next);savePreference('compact',next?'1':'0');}
  function toggleMenu(value:'theme'|'profile',button:HTMLButtonElement){trigger.current=button;setMenu(menu===value?null:value);}
  function closeDrawer(){drawer.current?.close();}
  useEffect(()=>{
    const desktop=window.matchMedia('(min-width: 801px)');
    function close(){if(desktop.matches)drawer.current?.close();}
    desktop.addEventListener('change',close);
    return ()=>desktop.removeEventListener('change',close);
  },[]);
  useEffect(()=>{
    if(!menu)return;
    function outside(event:PointerEvent){if(event.target instanceof Node&&!controls.current?.contains(event.target))setMenu(null);}
    function escape(event:KeyboardEvent){if(event.key==='Escape'){setMenu(null);trigger.current?.focus();}}
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[menu]);
  return <div data-admin-shell="" data-theme={theme} className={`${base.shell} ${styles.shell} ${compact?`${base.compact} ${styles.compact}`:''}`}>
    <a className={base.skip} href="#admin-content">Asosiy kontentga o‘tish</a>
    <aside className={base.sidebar}>
      <WorkspaceBrand home="/" schoolName={schoolName} subtitle="Admin paneli"/>
      <AdminNavigation path={path} compact={compact} onExpand={()=>updateCompact(false)}/>
      <div className={base.sidebarFooter}><button className={base.navLink} type="button" onClick={()=>updateCompact(!compact)}
        aria-label={compact?'Sidebarni kengaytirish':'Sidebarni yig‘ish'}>
        {compact?<PanelLeftOpen size={19} aria-hidden/>:<PanelLeftClose size={19} aria-hidden/>}<span className={base.navLabel}>Sidebarni yig‘ish</span>
      </button></div>
    </aside>
    <WorkspaceDrawer drawer={drawer} id="admin-mobile-nav" label="Admin navigatsiyasi"
      brand={<WorkspaceBrand home="/" schoolName={schoolName} subtitle="Admin paneli" onClick={closeDrawer}/>}>
      <AdminNavigation path={path} onNavigate={closeDrawer}/>
    </WorkspaceDrawer>
    <div className={base.workspace}>
      <header className={`${base.header} ${styles.header}`}>
        <div className={base.heading}>
          <button className={`${base.iconButton} ${base.mobileToggle}`} type="button" aria-label="Navigatsiyani ochish"
            aria-haspopup="dialog" aria-controls="admin-mobile-nav" onClick={()=>{setMenu(null);drawer.current?.showModal();}}>
            <Menu size={21} aria-hidden/>
          </button>
          <span className={base.pageTitle}>{title}</span>
        </div>
        <div className={base.headerControls} ref={controls}>
          <AdminSearch dialog={search}/>
          <WorkspaceThemeMenu id="admin-theme" theme={theme} open={menu==='theme'} toggle={button=>toggleMenu('theme',button)}
            select={value=>{setTheme(value);savePreference('theme',value);setMenu(null);trigger.current?.focus();}}/>
          <NotificationBell role="ADMIN" openPage/>
          <div className={base.headerAction}>
            <button className={base.profileButton} type="button" aria-label={'Profil menyusi · '+username} aria-expanded={menu==='profile'}
              onClick={event=>toggleMenu('profile',event.currentTarget)}>
              <span className={base.avatar}><UserRound size={16} aria-hidden/></span><span className={base.profileName}>{username}</span>
            </button>
            {menu==='profile'&&<div className={base.popover}>
              <p className={base.popoverTitle}>{username}</p>
              <Link className={base.popoverItem} href="/settings" onClick={()=>setMenu(null)}><Settings size={17} aria-hidden/>Profil sozlamalari</Link>
              <div className={base.logout}><LogoutButton/></div>
            </div>}
          </div>
        </div>
      </header>
      <main className={`${base.content} ${styles.content}`} id="admin-content" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
