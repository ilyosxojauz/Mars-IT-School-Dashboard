import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Award, BookOpen, CalendarCheck, ClipboardCheck, Coins, Flame, GraduationCap, History, Medal, PencilLine, Trophy, Zap } from 'lucide-react';
import { AuthForm } from '@/components/auth-form';
import { getPrisma } from '@/lib/db';
import { achievementTiers } from '@/lib/gamification-rules';
import { today } from '@/lib/entities';
import { getSchoolSettings } from '@/lib/settings';
import { groupRankings, profileActivity, studentGroups } from '@/lib/student-profile';
import { readAvatar } from '@/lib/student-avatar';
import { getStudentAccount, getStudentGame } from '../data';
import { AvatarThumb } from '../avatar-thumb';
import { LevelProgress } from '../gamification-ui';
import base from '../student.module.css';
import { AvatarStudio, ProfileEdit } from './profile-controls';
import styles from './profile.module.css';

const dateLabel = new Intl.DateTimeFormat('uz-Latn-UZ', { dateStyle: 'medium', timeZone: 'Asia/Tashkent' });

function certificateLink(value: string | null) {
  if (!value) return null;
  if (/^\/student\/hackathon\/certificate\/[a-zA-Z0-9_-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export default async function StudentProfilePage() {
  const student = await getStudentAccount();
  const date = today();
  const db = getPrisma();
  const [profile, game, groups, activity, settings, attendanceTotal, homework, exams, certificates, purchased] = await Promise.all([
    db.studentProfile.findUnique({ where: { studentId: student.id },
      select: { bio: true, avatar: true, photo: { select: { updatedAt: true } } } }),
    getStudentGame(student.id), studentGroups(student.id), profileActivity(student.id), getSchoolSettings(),
    db.attendance.count({ where: { enrollment: { studentId: student.id }, date: { lte: date }, status: { in: ['PRESENT', 'LATE', 'ABSENT'] } } }),
    db.homeworkSubmission.count({ where: { enrollment: { studentId: student.id }, homework: { kind: 'HOMEWORK' }, status: 'ACCEPTED' } }),
    db.homeworkSubmission.count({ where: { enrollment: { studentId: student.id }, homework: { kind: 'TEST' }, status: 'ACCEPTED', grade: { gte: 60 } } }),
    db.studentCertificate.findMany({ where: { studentId: student.id,revokedAt:null }, orderBy: [{ issuedAt: 'desc' }, { id: 'asc' }] }),
    db.coinPurchase.findMany({ where: { studentId: student.id,status:'FULFILLED',category:{in:['DECOR','CLOTHING','ACCESSORY']} }, select: { product: { select: { tone: true } } } }),
  ]);
  const activeGroups = groups.filter(group => !group.leftAt || group.leftAt >= date);
  const ranking = (await groupRankings(activeGroups.map(group => group.groupId))).filter(row => row.id === student.id);
  const avatar = readAvatar(profile?.avatar, game.avatarTone);
  const name = `${student.firstName} ${student.lastName}`;
  const attendance = attendanceTotal ? Math.round(game.attendance * 100 / attendanceTotal) : null;
  const achievements = [
    { name: 'Davomat', icon: CalendarCheck, value: game.attendance, tiers: achievementTiers.attendance, unit: 'qatnashilgan dars' },
    { name: 'Uyga vazifa', icon: ClipboardCheck, value: homework, tiers: achievementTiers.homework, unit: 'qabul qilingan ish' },
    { name: 'Imtihon', icon: GraduationCap, value: exams, tiers: achievementTiers.exams, unit: '60+ ball bilan qabul qilingan test' },
    { name: 'Coin', icon: Coins, value: game.wallet.earned, tiers: achievementTiers.coins, unit: 'yig‘ilgan Coin' },
    { name: 'XP', icon: Zap, value: game.xp, tiers: achievementTiers.xp, unit: 'XP' },
    { name: 'Streak', icon: Flame, value: game.longest, tiers: achievementTiers.streak, unit: 'eng uzun ketma-ketlik, kun' },
  ];
  const medals = ['Hali olinmagan', 'Bronza', 'Kumush', 'Oltin'];
  const activityIcons = { attendance: CalendarCheck, lesson: BookOpen, homework: ClipboardCheck, practice: Flame };

  return <div className={styles.profile}>
    <section className={`${base.card} ${styles.hero}`}>
      <div className={styles.identity}>
        {profile?.photo ? <Image className={styles.photo} src={`/api/student/profile/photo?v=${profile.photo.updatedAt.getTime()}`}
          alt={`${name} profil rasmi`} unoptimized width={104} height={104} /> : <AvatarThumb avatar={avatar} size={104} />}
        <div><p className={styles.muted}>@{student.username}</p><h1>{name}</h1>
          <p className={styles.bio}>{profile?.bio || 'Bio yozilmagan.'}</p></div>
      </div>
      <Link className={styles.secondary} href="#profil-tahriri"><PencilLine size={16} aria-hidden="true" /> Profilni tahrirlash</Link>
      <dl className={styles.stats}>
        <div><dt>Level</dt><dd>{game.level}</dd></div>
        <div><dt>Coin</dt><dd>{game.wallet.balance.toLocaleString('uz-Latn-UZ')}</dd></div>
        <div><dt>XP</dt><dd>{game.xp.toLocaleString('uz-Latn-UZ')}</dd></div>
        <div><dt>Davomat</dt><dd>{attendance === null ? '—' : `${attendance}%`}</dd></div>
      </dl>
    </section>

    <section className={`${base.card} ${styles.panel}`}>
      <div className={styles.panelHead}><h2>3D avatar studiyasi</h2><p>Sichqoncha, sensorli ekran yoki surgich bilan aylantiring.</p></div>
      <AvatarStudio initial={avatar} owned={purchased.map(item => item.product.tone)} />
    </section>

    <div className={styles.columns}>
      <section className={`${base.card} ${styles.panel}`}>
        <div className={styles.panelHead}><h2><BookOpen size={20} aria-hidden="true" /> Kurs va guruh</h2></div>
        {groups.length ? <ul className={styles.rows}>{groups.map(item => <li key={item.id}>
          <Link href={`/student/courses/${encodeURIComponent(item.id)}`}><strong>{item.group.course.name}</strong><span>{item.group.name}</span></Link>
          <small>{item.leftAt && item.leftAt < date ? 'Yakunlangan' : 'Faol'}</small>
        </li>)}</ul> : <p className={styles.muted}>Hali guruhga biriktirilmagansiz.</p>}
      </section>
      <section className={`${base.card} ${styles.panel}`}>
        <div className={styles.panelHead}><h2><Trophy size={20} aria-hidden="true" /> Reyting va daraja</h2></div>
        <LevelProgress game={game} />
        {ranking.length ? <ul className={styles.rows}>{ranking.map(row => <li key={row.groupId}>
          <span>{activeGroups.find(group => group.groupId === row.groupId)?.group.name}</span><strong>{row.position}-o‘rin</strong>
        </li>)}</ul> : <p className={styles.muted}>Faol guruh reytingida hali natija yo‘q.</p>}
        <Link className={base.textLink} href="/student/ranking">Guruh reytingi <ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
    </div>

    <section id="achievements" className={`${base.card} ${styles.panel}`} aria-labelledby="achievements-title">
      <div className={styles.panelHead}><h2 id="achievements-title"><Medal size={20} aria-hidden="true" /> Yutuqlar</h2></div>
      <div className={styles.achievements}>{achievements.map(({ name: title, icon: Icon, value, tiers, unit }) => {
        const tier = tiers.filter(target => value >= target).length;
        const next = tiers[Math.min(tier, tiers.length - 1)];
        return <article key={title} className={styles.medalCard} data-tier={tier}>
          <div><span className={styles.medal}><Icon size={21} aria-hidden="true" /></span><div><h3>{title}</h3><p>{medals[tier]}</p></div></div>
          <progress value={Math.min(value, next)} max={next} aria-label={`${title} medali progressi`} />
          <p><strong>{value} / {next}</strong> · {unit}</p>
        </article>;
      })}</div>
    </section>

    <div className={styles.columns}>
      <section className={`${base.card} ${styles.panel}`}>
        <div className={styles.panelHead}><h2><History size={20} aria-hidden="true" /> Faollik tarixi</h2></div>
        {activity.length ? <ul className={styles.timeline}>{activity.map(item => {
          const Icon = activityIcons[item.kind as keyof typeof activityIcons] ?? History;
          return <li key={item.id}><span className={styles.timelineIcon}><Icon size={17} aria-hidden="true" /></span>
            <div><strong>{item.title}</strong>{item.detail && <p>{item.detail}</p>}</div>
            <time dateTime={item.date}>{dateLabel.format(new Date(`${item.date}T00:00:00+05:00`))}</time>
          </li>;
        })}</ul> : <p className={styles.muted}>Hali o‘quv faolligi qayd etilmagan.</p>}
        <Link className={base.textLink} href="/student/attendance">Davomat kalendari <ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
      <section id="certificates" className={`${base.card} ${styles.panel}`}>
        <div className={styles.panelHead}><h2><Award size={20} aria-hidden="true" /> Sertifikatlar</h2></div>
        {certificates.length ? <ul className={styles.rows}>{certificates.map(item => {
          const url = certificateLink(item.verificationUrl);
          return <li key={item.id}><div><strong>{item.title}</strong><span>{dateLabel.format(item.issuedAt)}</span></div>
            {url && <a className={base.textLink} href={url} target="_blank" rel="noopener noreferrer">Tekshirish</a>}
          </li>;
        })}</ul> : <p className={styles.muted}>Hali sertifikat berilmagan.</p>}
      </section>
    </div>

    <section id="profil-tahriri" className={`${base.card} ${styles.panel}`}>
      <div className={styles.panelHead}><h2><PencilLine size={20} aria-hidden="true" /> Profilni tahrirlash</h2></div>
      <ProfileEdit bio={profile?.bio ?? ''} hasPhoto={Boolean(profile?.photo)} />
      <Link className={base.textLink} href="/student/notifications#preferences">Bildirishnoma sozlamalari <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
    <div className={styles.columns}>
      <section className={`${base.card} ${styles.panel} ${styles.password}`}>
        <div className={styles.panelHead}><h2>Parolni o‘zgartirish</h2></div>
        <AuthForm mode="password" />
      </section>
      {(settings.contactEmail || settings.contactPhone) && <section className={`${base.card} ${styles.panel}`}>
        <div className={styles.panelHead}><h2>Markaz bilan aloqa</h2></div>
        {settings.contactEmail && <a className={base.textLink} href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>}
        {settings.contactPhone && <a className={base.textLink} href={`tel:${settings.contactPhone.replace(/[ ()-]/g, '')}`}>{settings.contactPhone}</a>}
      </section>}
    </div>
  </div>;
}
