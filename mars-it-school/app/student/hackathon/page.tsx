import Link from 'next/link';
import { ArrowUpRight,Rocket } from 'lucide-react';
import { hackList } from '@/lib/community-hack';
import { communityDate,hackPhase } from '@/lib/community-rules';
import { getStudentAccount } from '../data';
import styles from '../community.module.css';

const phaseName={upcoming:'Kutilmoqda',registration:'Ro‘yxat ochiq',live:'Davom etmoqda',review:'Baholanmoqda',results:'Natijalar tayyor'};
export default async function StudentHackathons(){
  const student=await getStudentAccount();
  const {contests,certificates}=await hackList(student.id);
  return <div className={styles.stack}>
    <header className={styles.hero}><div><Rocket size={23} aria-hidden/><h1>Xakaton</h1>
      <p>Tanlovga tayyorlaning, jamoa tuzing yoki yakka loyiha topshiring.</p></div></header>
    {contests.length?<div className={styles.grid}>{contests.map(contest=><article className={styles.card} key={contest.id}>
      <div className={styles.stack}><div><span className={styles.badge}>{phaseName[hackPhase(contest)]}</span>
        <h2>{contest.title}</h2><p className={styles.postBody}>{contest.description}</p></div>
        <p className={styles.meta}>{communityDate.format(contest.startsAt)} · {contest.participants.length>0?'Siz ro‘yxatdasiz':'Toshkent vaqti'}</p>
        <Link className={styles.button} href={'/student/hackathon/'+contest.id}>Tanlovni ochish <ArrowUpRight size={16} aria-hidden/></Link>
      </div>
    </article>)}</div>:<div className={styles.card}><p className={styles.empty}>Hali tanlov e’lon qilinmagan.</p></div>}
    <section className={styles.card}><h2>Sertifikatlarim</h2>
      {certificates.length?<ul className={styles.list}>{certificates.map(item=><li key={item.id}>
        <Link className={styles.link} href={'/student/hackathon/certificate/'+item.id}>{item.title}</Link></li>)}</ul>:
        <p className={styles.empty}>Sertifikatlar natija e’lon qilingach shu yerda chiqadi.</p>}
    </section>
  </div>;
}
