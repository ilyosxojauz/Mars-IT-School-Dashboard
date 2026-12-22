'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CalendarDays, ChevronDown, Coins, Menu, PanelLeftClose,
  PanelLeftOpen, UserRound, Zap,
} from 'lucide-react';
import { LogoutButton } from '@/components/auth-form';
import { AvatarThumb } from './avatar-thumb';
import type { StudentAvatar } from '@/lib/student-avatar';
import { NotificationBell } from '@/components/notification-ui';
import { gameNav, isStudentRoute, studentHref, studentNav, studentRoutes, type StudentRoute } from './navigation';
import styles from './student.module.css';
import { WorkspaceBrand,WorkspaceDrawer,WorkspaceThemeMenu,type WorkspaceTheme } from '@/components/workspace-controls';

export type StudentTheme = WorkspaceTheme;

function savePreference(key: string, value: string) {
  document.cookie = `mars_student_${key}=${value}; Path=/student; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}

function Navigation({ active, id, onNavigate, mail }: { active: StudentRoute | null; id: string; onNavigate?: () => void;mail:number }) {
  const inGames = active === 'games' || Boolean(active?.startsWith('games/'));
  const [gamesOpen, setGamesOpen] = useState(inGames);
  const gamesList = `${id}-games`;

  function navLink(route: StudentRoute) {
    const { icon: Icon, label } = studentRoutes[route];
    return (
      <Link href={studentHref(route)} className={styles.navLink} title={label} onClick={onNavigate}
        aria-current={active === route ? 'page' : undefined}>
        <Icon size={19} aria-hidden="true" /><span className={styles.navLabel}>{label}</span>
        {route==='mail'&&mail>0&&<small className={styles.inboxCount} aria-label={mail+' ta o‘qilmagan xabar'}>{mail>99?'99+':mail}</small>}
      </Link>
    );
  }

  return (
    <nav className={styles.nav} aria-label="O‘quvchi navigatsiyasi">
      <ul>
        {studentNav.map(route => (
          <li key={route}>
            {route === 'games' ? <>
              <div className={styles.navGroup} data-parent-active={inGames}>
                {navLink(route)}
                <button className={styles.navDisclosure} type="button" aria-label="O‘yin-kulgi ichki bo‘limlari"
                  aria-expanded={gamesOpen} aria-controls={gamesList} onClick={() => setGamesOpen(!gamesOpen)}>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              </div>
              <ul id={gamesList} className={styles.subNav} hidden={!gamesOpen}>
                {gameNav.map(item => <li key={item}>{navLink(item)}</li>)}
              </ul>
            </> : navLink(route)}
          </li>
        ))}
      </ul>
    </nav>
  );
}

type HeaderPanel = 'theme' | 'profile';

export function StudentShell({ schoolName, name, avatar, coins, xp, initialTheme, initialCompact, initialMail, children }: {
  schoolName: string; name: string; avatar: StudentAvatar; coins: number; xp: number;
  initialTheme: StudentTheme; initialCompact: boolean; initialMail:number;children: ReactNode;
}) {
  const pathname = usePathname();
  const segment = pathname.slice('/student/'.length);
  const active = isStudentRoute(segment) ? segment
    : segment.startsWith('courses/') || segment.startsWith('lesson/') ? 'courses'
    : segment.startsWith('algo/') ? 'algo' : segment.startsWith('hackathon/') ? 'hackathon'
    : segment.startsWith('certificates/') ? 'profile' : null;
  const inGames = active === 'games' || Boolean(active?.startsWith('games/'));
  const [theme, setTheme] = useState(initialTheme);
  const [compact, setCompact] = useState(initialCompact);
  const [openPanel, setOpenPanel] = useState<HeaderPanel | null>(null);
  const [mail,setMail]=useState(initialMail);
  const drawer = useRef<HTMLDialogElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const panelTrigger = useRef<HTMLButtonElement>(null);

  useEffect(()=>{
    const update=(event:Event)=>setMail((event as CustomEvent<number>).detail);
    window.addEventListener('mars-mail-summary',update);
    return ()=>window.removeEventListener('mars-mail-summary',update);
  },[]);

  useEffect(() => {
    if (!openPanel) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !controls.current?.contains(event.target)) setOpenPanel(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpenPanel(null);
      panelTrigger.current?.focus();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [openPanel]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 801px)');
    function closeOnDesktop() {
      if (desktop.matches) drawer.current?.close();
    }
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function togglePanel(panel: HeaderPanel, trigger: HTMLButtonElement) {
    panelTrigger.current = trigger;
    setOpenPanel(openPanel === panel ? null : panel);
  }

  const closeDrawer = () => drawer.current?.close();
  const layoutClass = `${styles.shell} ${compact ? styles.compact : ''} ${active === 'games/typing-arena' || active === 'games/battle' || active === 'games/play' || segment.startsWith('games/play/') ? styles.arenaShell : ''}`;

  return (
    <div className={layoutClass} data-theme={theme}>
      <a className={styles.skip} href="#student-content">Asosiy kontentga o‘tish</a>
      <aside className={styles.sidebar}>
        <WorkspaceBrand home={studentHref('dashboard')} schoolName={schoolName} subtitle="O‘quvchi kabineti"/>
        <Navigation key={String(inGames)} active={active} id="desktop-nav" mail={mail}/>
        <div className={styles.sidebarFooter}>
          <button type="button" className={styles.navLink}
            aria-label={compact ? 'Sidebarni kengaytirish' : 'Sidebarni yig‘ish'}
            title={compact ? 'Sidebarni kengaytirish' : 'Sidebarni yig‘ish'}
            onClick={() => { setCompact(!compact); savePreference('compact', compact ? '0' : '1'); }}>
            {compact ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
            <span className={styles.navLabel}>Sidebarni yig‘ish</span>
          </button>
        </div>
      </aside>

      <WorkspaceDrawer id="student-mobile-nav" drawer={drawer} label="O‘quvchi navigatsiyasi"
        brand={<WorkspaceBrand home={studentHref('dashboard')} schoolName={schoolName} subtitle="O‘quvchi kabineti" onClick={closeDrawer}/>}>
        <Navigation key={String(inGames)} active={active} id="mobile-nav" onNavigate={closeDrawer} mail={mail}/>
      </WorkspaceDrawer>

      <div className={styles.workspace}>
        <header className={styles.header}>
          <div className={styles.heading}>
            <button type="button" className={`${styles.iconButton} ${styles.mobileToggle}`} aria-label="Navigatsiyani ochish"
              aria-haspopup="dialog" aria-controls="student-mobile-nav"
              onClick={() => { setOpenPanel(null); drawer.current?.showModal(); }}>
              <Menu size={21} aria-hidden="true" />
            </button>
            <span className={styles.pageTitle}>{segment.startsWith('lesson/') ? 'Dars' : active ? studentRoutes[active].label : 'O‘quvchi kabineti'}</span>
          </div>
          <div className={styles.headerControls} ref={controls}>
            <div className={styles.balances}>
              <Link href={studentHref('coins')} className={styles.coin} title={`${coins.toLocaleString('uz-Latn-UZ')} Coin · Coin tarixi`}><Coins size={17} aria-hidden="true" />
                <strong data-header-coin={coins}>{coins.toLocaleString('uz-Latn-UZ')}</strong> <span>Coin</span>
              </Link>
              <Link href={studentHref('level')} className={styles.xp} title={`${xp.toLocaleString('uz-Latn-UZ')} XP · Daraja`}>
                <Zap size={16} aria-hidden="true" /><strong data-header-xp={xp}>{xp.toLocaleString('uz-Latn-UZ')}</strong><span>XP</span>
              </Link>
            </div>

            <WorkspaceThemeMenu id="student-theme" theme={theme} open={openPanel==='theme'}
              toggle={trigger=>togglePanel('theme',trigger)}
              select={value=>{setTheme(value);savePreference('theme',value);setOpenPanel(null);panelTrigger.current?.focus();}}/>

            <NotificationBell role="STUDENT"/>

            <div className={styles.headerAction}>
              <button className={styles.profileButton} type="button" aria-label={`Profil menyusi · ${name}`} title={name}
                aria-expanded={openPanel === 'profile'} aria-controls={openPanel === 'profile' ? 'student-profile' : undefined}
                onClick={event => togglePanel('profile', event.currentTarget)}>
                <AvatarThumb avatar={avatar} size={34} />
                <span className={styles.profileName}>{name}</span>
                <ChevronDown className={styles.profileChevron} size={14} aria-hidden="true" />
              </button>
              {openPanel === 'profile' && <div id="student-profile" className={styles.popover}>
                <p className={styles.popoverTitle}>{name}</p>
                <Link className={styles.popoverItem} href={studentHref('profile')} onClick={() => setOpenPanel(null)}>
                  <UserRound size={17} aria-hidden="true" /> Profil
                </Link>
                <Link className={styles.popoverItem} href={studentHref('attendance')} onClick={() => setOpenPanel(null)}>
                  <CalendarDays size={17} aria-hidden="true" /> Davomat
                </Link>
                <div className={styles.logout}><LogoutButton /></div>
              </div>}
            </div>
          </div>
        </header>
        <main id="student-content" className={styles.content} tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
