import { CreditCard } from 'lucide-react';
import { statuses,today,uzMoney } from '@/lib/entities';
import { getStudentRecords } from '../data';
import { RecordTable } from '../ui';
import styles from '../community.module.css';
import services from '../services.module.css';

export default async function PaymentsPage(){
  const {groups,invoices,payments}=await getStudentRecords();
  const date=today();
  const paid=invoices.reduce((sum,item)=>sum+item.paid,0n);
  const debt=invoices.reduce((sum,item)=>sum+(item.balance>0n?item.balance:0n),0n);
  return <div className={styles.stack}>
    <header className={styles.hero}><div><CreditCard size={23} aria-hidden/><h1>To‘lovlar</h1>
      <p>CRM’da administrator kiritgan hisob-fakturalar va haqiqiy to‘lov yozuvlari.</p></div></header>
    <div className={services.statGrid}>
      <section className={styles.card}><h2>To‘langan jami</h2><strong>{uzMoney(paid)}</strong></section>
      <section className={styles.card}><h2>Jami qarzdorlik</h2><strong>{uzMoney(debt)}</strong></section>
    </div>
    <section className={styles.card}><h2>Kurs narxlari</h2>
      {groups.length?<div className={services.scroll}><table className={services.table}><thead><tr><th>Kurs</th><th>Guruh</th><th>Oylik narx</th></tr></thead>
        <tbody>{groups.map(group=><tr key={group.id}><td>{group.group.course.name}</td><td>{group.group.name}</td>
          <td><strong>{uzMoney(BigInt(group.group.course.monthlyPrice.toFixed(0)))}</strong></td></tr>)}</tbody></table></div>:
        <p>Kurs ma’lumoti yo‘q.</p>}
    </section>
    <RecordTable title="Hisob-fakturalar" id="hisoblar" columns={['Davr','Guruh','Muddat','Hisob','To‘langan','Qoldiq','Holat']}
      empty="Hisob-fakturalar yo‘q." rows={invoices.map(item=>({id:'invoice-'+item.id,cells:[item.period,item.group,item.dueDate,uzMoney(item.due),
        uzMoney(item.paid),uzMoney(item.balance),item.balance<=0n?'To‘langan':item.dueDate<date?'Muddati o‘tgan':'To‘lanishi kerak']}))}/>
    <RecordTable title="To‘lovlar tarixi" id="tolovlar" columns={['Sana','Davr','Guruh','Summa','Usul','Holat']}
      empty="To‘lov yozuvlari yo‘q." rows={payments.map(item=>({id:'payment-'+item.id,cells:[item.paidAt,item.period,item.group,
        uzMoney(BigInt(item.amount.toFixed(0))),statuses[item.method]??item.method,statuses[item.status]??item.status]}))}/>
    <p className={services.subtle}>Onlayn to‘lov provayderi ulanmagan.</p>
  </div>;
}
