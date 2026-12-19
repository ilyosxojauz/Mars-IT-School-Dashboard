import Link from 'next/link';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Flame, ListChecks, Zap } from 'lucide-react';
import { dailyRules, xpRules } from '@/lib/gamification-rules';
import type { getGamificationOverview } from '@/lib/gamification';
import { DailyQuestion } from './gamification-controls';
import { DailyTimer } from './learning-controls';
import base from './student.module.css';
import learning from './learning.module.css';
import styles from './gamification.module.css';

type Overview = Awaited<ReturnType<typeof getGamificationOverview>>;
const monthFormat = new Intl.DateTimeFormat('uz-Latn-UZ', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function PeriodPicker({ href, month, prev, next }: { href: string; month: string; prev: string; next: string | null }) {
  const separator = href.includes('?') ? '&' : '?';
  const url = (target: string) => `${href}${separator}month=${target}`;
  return <nav className={styles.period} aria-label="Oyni tanlash">
    {prev >= '2000-01' ? <Link href={url(prev)} className={styles.monthButton} aria-label="Oldingi oy"><ChevronLeft size={19} aria-hidden="true" /></Link>
      : <span className={styles.monthButton} aria-disabled="true"><ChevronLeft size={19} aria-hidden="true" /></span>}
    <strong>{monthFormat.format(new Date(`${month}-01T00:00:00Z`))}</strong>
    {next ? <Link href={url(next)} className={styles.monthButton} aria-label="Keyingi oy"><ChevronRight size={19} aria-hidden="true" /></Link>
      : <span className={styles.monthButton} aria-disabled="true"><ChevronRight size={19} aria-hidden="true" /></span>}
  </nav>;
}

export function ProfileBack() {
  return <Link className={base.textLink} href="/student/profile"><ArrowLeft size={16} aria-hidden="true" /> Profilga qaytish</Link>;
}

export function LevelProgress({ game }: { game: Overview }) {
  return <div className={styles.levelProgress}>
    <div><strong>{game.level}-daraja</strong><span>{game.xp.toLocaleString('uz-Latn-UZ')} XP</span></div>
    <progress value={game.levelXp} max={xpRules.levelStep} aria-label="Keyingi darajaga progress" />
    <p>{game.level + 1}-daraja uchun yana <strong>{game.remainingXp} XP</strong> kerak.</p>
  </div>;
}

export function LevelCard({ game }: { game: Overview }) {
  return <section className={`${base.card} ${styles.gameCard}`}>
    <h2><Zap size={19} aria-hidden="true" /> XP va daraja</h2>
    <LevelProgress game={game} />
    <Link href="/student/level" className={base.textLink}>Natijalar va rekordlar <ArrowRight size={16} aria-hidden="true" /></Link>
  </section>;
}

export function DailyPractice({ game }: { game: Overview }) {
  const { daily, streak } = game;
  return <section className={learning.daily} id="kunlik-mashqlar" aria-labelledby="daily-title">
    <div className={learning.dailyHeader}>
      <div><h2 id="daily-title"><ListChecks size={22} aria-hidden="true" /> Kunlik topshiriqlar</h2>
        <p>Har bir to‘g‘ri javob +1 Coin. Uchalasi bajarilsa yana +{dailyRules.allBonus} Coin.</p></div>
      <DailyTimer resetsAt={daily.resetsAt} />
    </div>
    <div className={learning.dailyMetrics}>
      <div className={learning.progress}>
        <div><span>Bajarilgan mashqlar</span><strong>{daily.completed.length} / {dailyRules.taskCount}</strong></div>
        <progress value={daily.completed.length} max={dailyRules.taskCount} aria-label="Kunlik mashqlar progressi" />
      </div>
      <span className={learning.streak}><Flame size={18} aria-hidden="true" /><strong>{streak} kun</strong><span>Daily Streak</span></span>
    </div>
    <p className={styles.streakNote}>Har {dailyRules.streakEvery} ketma-ket to‘liq kun uchun +{dailyRules.streakBonus} Coin.
      {daily.streakBonus > 0 && <strong> Bugungi bonus olindi.</strong>}
    </p>
    <ol className={styles.questions}>
      {daily.questions.map((question, slot) => <DailyQuestion key={`${daily.date}-${slot}`} {...question}
        date={daily.date} slot={slot} complete={daily.completed.includes(slot)} />)}
    </ol>
    <Link className={learning.dailyLink} href="/student/games/typing-arena?mode=daily">
      3-topshiriqni Typing Arena orqali bajarish <ArrowRight size={15} aria-hidden="true" />
    </Link>
  </section>;
}
