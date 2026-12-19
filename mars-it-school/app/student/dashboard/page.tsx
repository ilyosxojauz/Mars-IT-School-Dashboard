import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight, BookOpen, CalendarDays, ChevronDown, CircleCheck, Layers3,
  LockKeyhole, MessageSquare, Play, Sparkles, Star, Trophy, UsersRound, WalletCards,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { getLearningDashboard } from '../learning';
import { RatingForm } from '../learning-controls';
import { getStudentGame } from '../data';
import { AvatarThumb } from '../avatar-thumb';
import { DailyPractice, LevelCard } from '../gamification-ui';
import { studentHref } from '../navigation';
import styles from '../learning.module.css';
import base from '../student.module.css';

const dateLabel = new Intl.DateTimeFormat('uz-Latn-UZ', {
  timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});
const lessonHref = (id: string) => `/student/lesson/${encodeURIComponent(id)}`;
const homeworkHref = (id: string) => `${studentHref('work')}#homework-${id}`;

function Panel({ title, icon: Icon, children, id }: { title: string; icon: LucideIcon; children: ReactNode; id?: string }) {
  return <section className={`${base.card} ${styles.panel}`} id={id}>
    <h2 className={styles.panelTitle}><span className={styles.panelIcon}><Icon size={19} aria-hidden="true" /></span>{title}</h2>
    {children}
  </section>;
}

function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  if (!total) return null;
  const percent = Math.round(done / total * 100);
  return <div className={styles.progress}>
    <div><span>{label}</span><strong>{`${percent}%`}</strong></div>
    <progress value={done} max={total} aria-label={label} />
  </div>;
}

export default async function StudentDashboard({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const data = await getLearningDashboard((await searchParams).group);
  const { student, enrollment, enrollments } = data;
  const game = await getStudentGame(student.id);
  const module = enrollment && data.modules.find(item => item.id === (data.target?.moduleId ?? 'unassigned'));
  const lesson = enrollment && data.target;

  return <div className={styles.dashboard}>
    <header className={styles.pageHead}>
      <div><h1>Salom, {student.firstName}!</h1><p>O‘quv jarayoningiz va navbatdagi vazifalar.</p></div>
      {enrollments.length > 1 && <nav className={styles.groupPicker} aria-label="Kurs guruhini tanlash">
        {enrollments.map(item => <Link key={item.id} href={`${studentHref('dashboard')}?group=${encodeURIComponent(item.groupId)}`}
          aria-current={item.id === enrollment?.id ? 'page' : undefined}>{item.group.name}</Link>)}
      </nav>}
    </header>

    <div className={styles.columns}>
      <div className={styles.mainColumn}>
        <section className={`${base.card} ${styles.lessonCard}`} aria-labelledby="current-lesson">
          <div className={styles.lessonContent}>
            <p className={styles.lessonLabel}><BookOpen size={16} aria-hidden="true" /> {lesson && lesson.locked ? 'Navbatdagi dars' : 'Joriy dars'}</p>
            <h2 id="current-lesson">{enrollment ? data.group.course.name : 'Faol kurs yo‘q'}</h2>
            {enrollment ? <>
              <div className={styles.lessonMeta}>
                <span><Layers3 size={15} aria-hidden="true" /> {module && module.id !== 'unassigned' ? module.title : 'Modul belgilanmagan'}</span>
                <span><Sparkles size={15} aria-hidden="true" /> {enrollment.learningLevel || `${game.level}-daraja`}</span>
              </div>
              <p className={styles.lessonName}>{lesson ? lesson.title : 'Darslar hali kiritilmagan'}</p>
              {lesson?.locked && <p className={styles.muted}>Dars {lesson.date} kuni ochiladi.</p>}
              {data.nextSchedule&&<p className={styles.muted}>Keyingi rejalashtirilgan dars · <time
                dateTime={data.nextSchedule.date+'T'+data.nextSchedule.time+'+05:00'}>{data.nextSchedule.date} · {data.nextSchedule.time}</time></p>}
              <Progress done={data.completed} total={data.lessons.length} label={`${data.completed} / ${data.lessons.length} dars bajarildi`} />
            </> : <p className={styles.muted}>Guruhga biriktirilganingizdan so‘ng kurs va darslar shu yerda chiqadi.</p>}
            <div className={styles.lessonActions}>
              {lesson && !lesson.locked ? <Link className={base.primary} href={lessonHref(lesson.id)}><Play size={16} aria-hidden="true" />{lesson.done ? 'Darsni ko‘rish' : 'Darsni boshlash'}</Link>
                : <button className={base.primary} type="button" disabled><Play size={16} aria-hidden="true" />Darsni boshlash</button>}
              <Link className={styles.secondary} href={module ? `#module-${module.id}` : '#kurs-xaritasi'}>Modul haqida</Link>
            </div>
          </div>
          <div className={styles.lessonArt} aria-hidden="true">
            <div /><Image src="/student/astronaut.webp" alt="" width={279} height={590} unoptimized priority />
          </div>
        </section>

        <DailyPractice game={game} />

        <Panel title="Mening guruhim" icon={UsersRound}>
          {enrollment ? <><p className={styles.groupName}>{data.group.name} <span>{data.group.enrollmentRecords.length} o‘quvchi</span></p>
            <ul className={styles.members}>{data.members.map(member => <li key={member.id} data-self={member.id === student.id}>
              <AvatarThumb avatar={member.avatar} size={32} /><span>{member.firstName} {member.lastName}{member.id === student.id && <small>Siz</small>}</span>
            </li>)}</ul></> : <p className={styles.muted}>Hozircha faol guruhga biriktirilmagansiz.</p>}
        </Panel>

        <Panel title="Kurs xaritasi" icon={Layers3} id="kurs-xaritasi">
          {enrollment && data.modules.length ? <div className={styles.modules}>{data.modules.map((item, index) => {
            const done = item.lessons.filter(entry => entry.done).length;
            return <details key={item.id} id={`module-${item.id}`} open={item.id === module?.id || (!module && index === 0)}>
              <summary><Layers3 size={17} aria-hidden="true" /><strong>{item.title}</strong>
                <span>{done}/{item.lessons.length} dars</span><ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className={styles.moduleBody}>
                {item.description && <p className={styles.prewrap}>{item.description}</p>}
                <Progress done={done} total={item.lessons.length} label="Modul bo‘yicha progress" />
                {item.lessons.length ? <ul>{item.lessons.map(entry => {
                  const isCurrent = entry.id === data.current?.id;
                  const Icon = entry.done ? CircleCheck : entry.locked ? LockKeyhole : isCurrent ? Play : BookOpen;
                  const status = entry.done ? 'Bajarilgan' : entry.locked ? 'Qulflangan' : isCurrent ? 'Joriy' : 'Ochiq';
                  return <li key={entry.id} data-state={entry.done ? 'done' : isCurrent ? 'current' : undefined}>
                    <Icon size={17} aria-hidden="true" />
                    {entry.locked ? <span>{entry.title}</span> : <Link href={lessonHref(entry.id)}>{entry.title}</Link>}
                    <small>{status}{entry.locked ? ` · ${entry.date}` : ''}</small>
                  </li>;
                })}</ul> : <p className={styles.muted}>Bu modulga hali dars qo‘shilmagan.</p>}
              </div>
            </details>;
          })}</div> : <p className={styles.muted}>Kurs darslari va modullar kiritilgach, xarita shu yerda ko‘rinadi.</p>}
        </Panel>
      </div>

      <aside className={styles.rightColumn} aria-label="Guruh natijalari va yordamchi bo‘limlar">
        <LevelCard game={game} />
        <Panel title="Top 3 reyting" icon={Trophy}>
          {enrollment && data.ranking.length ? <ol className={styles.ranking}>{data.ranking.map(member =>
            <li key={member.id}><AvatarThumb avatar={member.avatar} size={32} /><span>{member.firstName} {member.lastName}</span><strong>{member.coins.toLocaleString('uz-Latn-UZ')} Coin</strong></li>)}</ol>
            : <p className={styles.muted}>Guruhda Coin berilgach, reyting shu yerda ko‘rinadi.</p>}
          <Link className={base.textLink} href={studentHref('ranking')}>Guruh reytingi <ArrowRight size={15} aria-hidden="true" /></Link>
        </Panel>
        <Panel title="Qo‘shimcha darslar" icon={CalendarDays} id="supplemental">
          {enrollment && data.group.supplementalLessons.length ? <ul className={styles.sideList}>{data.group.supplementalLessons.map(item =>
            <li key={item.id}><strong>{item.title}</strong><p>{dateLabel.format(item.startsAt)}{item.location ? ` · ${item.location}` : ''}</p></li>)}</ul>
            : <p className={styles.muted}>Hozircha qo‘shimcha dars belgilanmagan.</p>}
        </Panel>
        <Panel title="Tezkor mashqlar" icon={Sparkles}>
          {enrollment && data.quickHomework.length ? <ul className={styles.sideList}>{data.quickHomework.map(item => <li key={item.id}><Link href={homeworkHref(item.id)}>{item.title}<ArrowRight size={15} aria-hidden="true" /></Link></li>)}</ul>
            : <p className={styles.muted}>Yechish uchun ochiq mashqlar yo‘q.</p>}
          <Link className={base.textLink} href={studentHref('work')}>Mening ishlarim <ArrowRight size={15} aria-hidden="true" /></Link>
        </Panel>
        <Panel title="Darsni baholash" icon={Star}>
          {enrollment && data.reviewLesson ? <><p className={styles.muted}>{data.reviewLesson.title}</p>
            <RatingForm key={data.reviewLesson.id} lessonId={data.reviewLesson.id} rating={data.reviewLesson.progress[0]?.rating ?? null} /></>
            : <p className={styles.muted}>Dars ochilgach, uni 1–5 yulduz bilan baholaysiz.</p>}
        </Panel>
        <Panel title="Oxirgi ustoz izohi" icon={MessageSquare}>
          {enrollment && data.feedback ? <div className={styles.sideList}><strong>{data.feedback.submission.homework.title}</strong>
            <blockquote className={styles.prewrap}>{data.feedback.feedback}</blockquote>
            <p>{data.feedback.reviewedAt && dateLabel.format(data.feedback.reviewedAt)}{data.feedback.grade !== null && ` · ${data.feedback.grade}/100`}</p></div>
            : <p className={styles.muted}>Hozircha tekshirilgan vazifaga izoh yozilmagan.</p>}
        </Panel>
        <Link className={`${base.card} ${styles.balanceLink}`} href={studentHref('payments')}><WalletCards size={18} aria-hidden="true" />To‘lovlar va qarzdorlik<ArrowRight size={16} aria-hidden="true" /></Link>
      </aside>
    </div>
  </div>;
}
