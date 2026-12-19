import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft,Rocket,Trophy } from 'lucide-react';
import { hackView } from '@/lib/community-hack';
import { communityDate } from '@/lib/community-rules';
import { getStudentAccount } from '../../data';
import { Countdown,ProjectForm,Registration } from '../hack-actions';
import styles from '../../community.module.css';

export default async function StudentContest({params}:{params:Promise<{id:string}>}){
  const [student,{id}]=await Promise.all([getStudentAccount(),params]);
  const model=await hackView(id,student.id);
  if(!model)notFound();
  const {contest,phase,member,entries,own,gallery,certificate}=model;
  const timer=phase==='upcoming'?{date:contest.opensAt,label:'Ro‘yxat ochilishiga'}:phase==='registration'?
    {date:contest.startsAt,label:'Tanlov boshlanishiga'}:phase==='live'?{date:contest.endsAt,label:'Topshirish tugashiga'}:null;
  const canSubmit=phase==='live'&&member&&(!member.teamId||member.team?.captainId===student.id);
  let rankCounter=0, previousScore:number|null|undefined, lastRank=0;
  return <div className={styles.stack}>
    <Link className={styles.link} href="/student/hackathon"><ArrowLeft size={16} aria-hidden/> Tanlovlar</Link>
    <header className={styles.hero}><div><Rocket size={23} aria-hidden/><h1>{contest.title}</h1><p className={styles.postBody}>{contest.description}</p></div>
      {timer&&<Countdown key={timer.date.toISOString()} deadline={timer.date.getTime()} label={timer.label} initial={Date.now()}/>}
    </header>
    <div className={styles.grid}>
      <section className={styles.card}><h2>Tayyorgarlik va jadval</h2>
        <p className={styles.postBody}>{contest.preparation||'Tayyorgarlik bo‘yicha ma’lumot hali qo‘shilmagan.'}</p>
        <ul className={styles.list}>
          <li>Ro‘yxat ochilishi · {communityDate.format(contest.opensAt)}</li>
          <li>Tanlov boshlanishi · {communityDate.format(contest.startsAt)}</li>
          <li>Topshirish muddati · {communityDate.format(contest.endsAt)}</li>
        </ul>
      </section>
      <section className={styles.card}><h2>Mavzular</h2><ul className={styles.list}>{contest.topics.map(topic=><li key={topic}>{topic}</li>)}</ul></section>
    </div>
    <section className={styles.card}><h2>Ishtirok</h2>
      {member?.team?<p>Jamoangiz kodi <strong>{member.team.code}</strong> · Maksimal tarkib {contest.teamLimit} kishi.</p>:
        phase==='registration'?<Registration contestId={id} solo={Boolean(member)}/>:
        <p>{member?'Yakka ishtirokchi sifatida ro‘yxatdasiz.':'Bu tanlovga ro‘yxatdan o‘tmagansiz.'}</p>}
    </section>
    <div className={styles.grid}><section className={styles.card}><h2>Jamoalar</h2>
      {contest.teams.length?<ul className={styles.members}>{contest.teams.map(team=><li key={team.id}><h3>{team.name}</h3>
        <p>{team.members.map(({student:person})=>person.firstName+' '+person.lastName+(person.id===team.captainId?' (sardor)':'')).join(', ')||'A’zolar yo‘q.'}</p></li>)}</ul>:
        <p>Hali jamoa tuzilmagan.</p>}</section>
      <section className={styles.card}><h2>Yakka ishtirokchilar</h2>
        {contest.participants.length?<ul className={styles.members}>{contest.participants.map(({student:person})=>
          <li key={person.id}>{person.firstName+' '+person.lastName}</li>)}</ul>:<p>Hali yakka ishtirokchi yo‘q.</p>}
      </section>
    </div>
    {canSubmit?<section className={styles.card}><h2>Loyiha topshirish</h2>
      <ProjectForm contestId={id} topics={contest.topics} own={own}/></section>:phase==='live'&&member?.teamId?
      <section className={styles.card}><p>Loyihani jamoa sardori topshiradi.</p></section>:null}
    {!gallery&&own&&<section className={styles.card}><h2>Topshirgan loyihangiz</h2><p>{own.title}</p></section>}
    <section className={styles.card}><h2>{phase==='results'?<><Trophy size={17} aria-hidden/> Natijalar</>:'Loyihalar galereyasi'}</h2>
      {certificate&&<Link className={styles.primary} href={'/student/hackathon/certificate/'+certificate.id}>Sertifikatni ochish</Link>}
      {!gallery?<p>Galereya loyiha topshirish muddati tugagach ochiladi.</p>:
        entries.length?<div className={styles.grid}>{entries.map(entry=>{
          if(phase==='results'&&entry.score!==null&&entry.score!==undefined){
            rankCounter++;
            if(previousScore!==entry.score)lastRank=rankCounter;
            previousScore=entry.score;
          }
          return <article key={entry.id} className={styles.post} id={'entry-'+entry.id}>
            <h3>{entry.title}</h3><p className={styles.meta}>{entry.team?.name??entry.student.firstName+' '+entry.student.lastName} · {entry.topic}</p>
            <p className={styles.postBody}>{entry.summary}</p>
            <div className={styles.actions}>{[['GitHub',entry.github],['Demo',entry.demo],['Video',entry.video]].map(([label,url])=>
              url?<a className={styles.link} key={label} href={url} target="_blank" rel="noopener noreferrer">{label}</a>:null)}</div>
            {phase==='results'&&entry.score!==null&&entry.score!==undefined&&<p><strong>#{lastRank} · {entry.score} / 100</strong></p>}
            {phase==='results'&&entry.feedback&&<p className={styles.postBody}>{entry.feedback}</p>}
          </article>;
        })}</div>:<p>Loyihalar topshirilmagan.</p>}
    </section>
  </div>;
}
