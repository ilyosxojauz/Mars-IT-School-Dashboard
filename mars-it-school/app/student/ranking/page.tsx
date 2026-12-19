import Link from 'next/link';
import { ArrowLeft, ArrowRight, Medal, Trophy } from 'lucide-react';
import { leaderboard, rankModes, rankPageSize } from '@/lib/leaderboard';
import { getStudentAccount } from '../data';
import { AvatarThumb } from '../avatar-thumb';
import styles from '../rewards.module.css';

type Entry=Awaited<ReturnType<typeof leaderboard>>['top'][number];
const number=new Intl.NumberFormat('uz-Latn-UZ');

function RankingTable({title,rows,studentId,mode}: {title:string;rows:Entry[];studentId:string;mode:keyof typeof rankModes}) {
  return <section className={styles.card}><h2>{title}</h2>
    {rows.length?<div className={styles.tableScroll}><table className={styles.table}><thead><tr><th>O‘rin</th><th>O‘quvchi</th><th>Natija</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.id} data-self={row.id===studentId}>
        <td>#{row.rank}</td><td><span className={styles.name}><AvatarThumb avatar={row.avatar} size={36}/><strong>{row.firstName+' '+row.lastName}</strong>
          {row.id===studentId&&<small>Siz</small>}</span></td>
        <td><strong>{number.format(row.score)} {rankModes[mode].unit}</strong>
          {mode==='typing'&&<small>{row.tie}% aniqlik</small>}{mode==='battle'&&<small>{row.tie} g‘alaba</small>}</td>
      </tr>)}</tbody></table></div>:<p className={styles.empty}>Bu ko‘rinishda hali reyting natijalari yo‘q.</p>}
  </section>;
}

export default async function StudentRanking({searchParams}: {searchParams:Promise<{mode?:string;scope?:string;month?:string;page?:string}>}) {
  const [student,query]=await Promise.all([getStudentAccount(),searchParams]);
  const data=await leaderboard(student.id,query);
  const {mode,scope,month}=data;
  const pages=Math.max(1,Math.ceil(data.total/rankPageSize));
  const url=(next:string=mode,page=1)=>'/student/ranking?'+new URLSearchParams({mode:next,scope,month:month.month,page:String(page)});
  return <div className={styles.stack}>
    <header className={styles.hero}>
      <div><p><Trophy size={18} aria-hidden/> MARS IT School</p><h1>Reyting</h1><p>{rankModes[mode].description}</p></div>
      <div className={styles.heroStat}><span>Sizning o‘rningiz</span><strong>{data.mine?'#'+data.mine.rank:'—'}</strong>
        <span>{data.mine?number.format(data.mine.score)+' '+rankModes[mode].unit:'Ushbu jadvalda natija hali yo‘q'}</span></div>
    </header>
    <section className={styles.card}>
      <nav aria-label="Reyting turi" className={styles.tabs}>{Object.entries(rankModes).map(([key,item])=>
        <Link key={key} aria-current={key===mode?'page':undefined} href={url(key)}>{item.label}</Link>)}</nav>
      <form className={styles.filters}>
        <input type="hidden" name="mode" value={mode}/>
        <label>Qamrov<select name="scope" defaultValue={scope}>
          <option value="center">Umumiy markaz</option>
          {data.groups.length>0&&<optgroup label="Mening guruhlarim">{data.groups.map(group=><option key={group.id} value={'group:'+group.id}>{group.name}</option>)}</optgroup>}
          {data.branches.length>0&&<optgroup label="Filiallar">{data.branches.map(branch=><option key={branch.id} value={'branch:'+branch.id}>{branch.name}</option>)}</optgroup>}
        </select></label>
        {mode==='coins'&&<label>Oy<input name="month" type="month" defaultValue={month.month} min="2000-01" max={new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tashkent'}).slice(0,7)}/></label>}
        <button className={styles.primary} type="submit">Ko‘rsatish</button>
      </form>
    </section>
    {data.top.length>0&&<section className={styles.card}><h2>Top 3 podium</h2>
      <ol className={styles.podium}>{data.top.slice(0,3).map(row=><li key={row.id} data-place={row.position}>
        <span className={styles.place}><Medal size={17} aria-hidden/> #{row.rank}</span>
        <AvatarThumb avatar={row.avatar} size={65}/>
        <strong>{row.firstName+' '+row.lastName}</strong><span>{number.format(row.score)} {rankModes[mode].unit}</span>
      </li>)}</ol>
    </section>}
    <RankingTable title="Top 10" rows={data.top} studentId={student.id} mode={mode}/>
    <RankingTable title={'Umumiy jadval · '+number.format(data.total)} rows={data.table} studentId={student.id} mode={mode}/>
    {pages>1&&<nav className={styles.paging} aria-label="Jadval sahifalari">
      {data.page>1&&<Link href={url(mode,Math.min(pages,data.page-1))}><ArrowLeft size={16} aria-hidden/> Oldingi</Link>}
      <span>{data.page} / {pages}</span>
      {data.page<pages&&<Link href={url(mode,data.page+1)}>Keyingi <ArrowRight size={16} aria-hidden/></Link>}
    </nav>}
  </div>;
}
