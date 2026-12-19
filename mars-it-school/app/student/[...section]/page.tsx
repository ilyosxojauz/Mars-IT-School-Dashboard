import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getStudentAccount } from '../data';
import { gameNav, isStudentRoute, studentHref, studentRoutes } from '../navigation';
import { PageHeading } from '../ui';
import styles from '../student.module.css';

export default async function StudentSection({ params }: { params: Promise<{ section: string[] }> }) {
  await getStudentAccount();
  const route = (await params).section.join('/');
  if (!isStudentRoute(route) || route === 'dashboard') notFound();
  const { label, icon: Icon } = studentRoutes[route];

  return <div className={styles.pageStack}>
      <PageHeading title={label} />
      {route === 'games' ? (
        <div className={styles.gameGrid}>
          {gameNav.map(game => {
            const { icon: GameIcon, label: name } = studentRoutes[game];
            return <Link key={game} className={`${styles.card} ${styles.stat}`} href={studentHref(game)}>
              <span className={styles.tile} data-tone="blue"><GameIcon size={20} aria-hidden="true" /></span>
              <span className={styles.statCopy}><strong>{name}</strong><span>{game === 'games/typing-arena' ? 'Tez yozish maydoni' : game === 'games/battle' ? 'Jonli bilim musobaqasi' : 'O‘yinlar markazi'}</span></span>
              <ArrowRight className={styles.statArrow} size={17} aria-hidden="true" />
            </Link>;
          })}
        </div>
      ) : (
        <section className={`${styles.card} ${styles.unavailable}`}>
          <span className={styles.tile} data-tone="blue"><Icon size={24} aria-hidden="true" /></span>
          <h2>Bo‘lim tayyorlanmoqda</h2>
          <p>Bu funksiya hali ishga tushirilmagan.</p>
          <Link className={styles.textLink} href={studentHref(route.startsWith('games/') ? 'games' : 'dashboard')}>
            {route.startsWith('games/') ? 'O‘yin-kulgiga qaytish' : 'Asosiy sahifaga qaytish'} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      )}
  </div>;
}
