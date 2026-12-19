import { LevelProgress, ProfileBack } from '../gamification-ui';
import { getStudentAccount, getStudentGame } from '../data';
import { PageHeading } from '../ui';
import { xpRules } from '@/lib/gamification-rules';
import base from '../student.module.css';
import styles from '../gamification.module.css';

export default async function StudentLevel() {
  const student = await getStudentAccount();
  const game = await getStudentGame(student.id);
  return <div className={base.pageStack}>
    <ProfileBack />
    <PageHeading title="XP va daraja" description="XP o‘quv natijasi va faollikdan yig‘iladi." />
    <section className={`${base.card} ${styles.gameCard}`} aria-label="Daraja progressi">
      <LevelProgress game={game} />
      <p>Har {xpRules.levelStep} XP yangi daraja ochadi.</p>
      <ul className={styles.xpRules}>
        <li>Qabul qilingan topshiriq <strong>+{xpRules.homework} XP</strong></li>
        <li>Bajarilgan dars <strong>+{xpRules.lesson} XP</strong></li>
        <li>Darsda qatnashish <strong>+{xpRules.attendance} XP</strong></li>
        <li>To‘g‘ri kunlik mashq <strong>+{xpRules.practice} XP</strong></li>
        <li>Battle Arena mukofotlari <strong>{game.battleXp} XP</strong></li>
        <li>Algo masalalari <strong>{game.algoXp} XP</strong></li>
      </ul>
    </section>
    <dl className={styles.statGrid}>
      <div className={base.card}><dt>Bajarilgan topshiriqlar</dt><dd>{game.homework + game.practice}</dd>
        <p>{game.homework} ta qabul qilingan ish, {game.practice} ta kunlik mashq</p></div>
      <div className={base.card}><dt>Yig‘ilgan Coin</dt><dd>{game.wallet.earned.toLocaleString('uz-Latn-UZ')}</dd></div>
      <div className={base.card}><dt>Yakunlangan darslar</dt><dd>{game.lessons}</dd></div>
    </dl>
    <section className={styles.recordSection}>
      <h2>Mashq rekordlari</h2>
      <dl className={styles.statGrid}>
        <div className={base.card}><dt>Eng uzun Daily Streak</dt><dd>{game.longest} kun</dd></div>
        <div className={base.card}><dt>Uchala mashq bajarilgan kunlar</dt><dd>{game.perfect}</dd></div>
        <div className={base.card}><dt>Bir kundagi eng yaxshi natija</dt><dd>{game.bestDay} / 3</dd></div>
      </dl>
    </section>
  </div>;
}
