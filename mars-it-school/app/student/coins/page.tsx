import { today } from '@/lib/entities';
import { getCoinHistory } from '@/lib/gamification';
import { getMonth } from '@/lib/gamification-rules';
import { getStudentAccount, getStudentGame } from '../data';
import { PeriodPicker, ProfileBack } from '../gamification-ui';
import { PageHeading, RecordTable } from '../ui';
import base from '../student.module.css';
import styles from '../gamification.module.css';

export default async function StudentCoinHistory({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [student, query] = await Promise.all([getStudentAccount(), searchParams]);
  const month = getMonth(query.month, today());
  const [game, history] = await Promise.all([getStudentGame(student.id), getCoinHistory(student.id, month.start, month.end)]);
  return <div className={base.pageStack}>
    <ProfileBack />
    <PageHeading title="Coin tarixi" description="Ustoz mukofotlari, uyga vazifalar, kunlik mashqlar va xaridlar." />
    <dl className={styles.statGrid}>
      <div className={base.card}><dt>Joriy balans</dt><dd>{game.wallet.balance.toLocaleString('uz-Latn-UZ')} Coin</dd></div>
      <div className={base.card}><dt>Jami yig‘ilgan</dt><dd>{game.wallet.earned.toLocaleString('uz-Latn-UZ')} Coin</dd></div>
      <div className={base.card}><dt>Xaridlarga sarflangan</dt><dd>{game.wallet.spent.toLocaleString('uz-Latn-UZ')} Coin</dd></div>
    </dl>
    <PeriodPicker href="/student/coins" {...month} />
    <RecordTable id="coin-history" title="Oylik operatsiyalar" columns={['Sana', 'Sabab', 'Guruh', 'Miqdor']}
      empty="Bu oyda Coin operatsiyalari yo‘q." rows={history.map(item => ({ id: item.id, cells: [
        <time dateTime={item.date}>{item.date}</time>, item.reason, item.group ?? '—',
        <strong className={styles.amount} data-negative={item.amount < 0}>
          {`${item.amount > 0 ? '+' : ''}${item.amount.toLocaleString('uz-Latn-UZ')} Coin`}
        </strong>,
      ] }))} />
  </div>;
}
