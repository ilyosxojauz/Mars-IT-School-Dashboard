import Link from 'next/link';
import { Download,FolderOpen } from 'lucide-react';
import { communityDate } from '@/lib/community-rules';
import { homeworkStatusLabels } from '@/lib/homework-shared';
import { portfolio,studentDiskFileLimit,studentDiskQuota,studentFiles,submittedAttempts } from '@/lib/student-work';
import { getStudentAccount } from '../data';
import { getStudentHomework } from '../learning';
import { HomeworkCard } from '../homework-card';
import { getStudentCourses,courseHref } from '../courses/course-data';
import { AssignmentList,Curriculum,CourseProgress } from '../courses/course-components';
import { PortfolioForm,RemoveWorkItem,UploadToDisk } from './work-actions';
import styles from '../community.module.css';
import services from '../services.module.css';

const tabs={tasks:'Vazifalar',portfolio:'Portfolio',history:'Topshirish tarixi',plan:'O‘quv rejasi',files:'Yuklangan fayllar',disk:'Shaxsiy disk'} as const;
const formatBytes=(size:number)=>size<1024?size+' B':size<1024**2?(size/1024).toFixed(1)+' KB':(size/1024**2).toFixed(1)+' MB';
const external=(value:string|null)=>{try{const url=new URL(value??'');return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}};

function Pagination({view,page,more,q}:{view:string;page:number;more:boolean;q?:string}){
  return page>1||more?<nav className={styles.paging} aria-label="Sahifalar">
    {page>1&&<Link href={'?'+new URLSearchParams({view,p:String(page-1),q:q??''})}>Oldingi</Link>}<span>{page}</span>
    {more&&<Link href={'?'+new URLSearchParams({view,p:String(page+1),q:q??''})}>Keyingi</Link>}
  </nav>:null;
}

async function Portfolio({studentId}:{studentId:string}){
  const projects=await portfolio(studentId);
  return <div className={styles.stack}>
    <details className={styles.card}><summary>Loyiha qo‘shish</summary><PortfolioForm/></details>
    {!projects.manual.length&&!projects.approved.length&&!projects.hack.length&&<section className={styles.card}><p className={services.empty}>Portfolio hozircha bo‘sh.</p></section>}
    <div className={styles.grid}>
      {projects.manual.map(item=><article className={styles.card} key={item.id}>
        <h2>{item.title}</h2><p className={styles.postBody}>{item.description}</p>
        <div className={styles.actions}><a className={styles.link} href={item.url} rel="noopener noreferrer" target="_blank">Loyiha havolasi</a>
          <RemoveWorkItem id={item.id} name={item.title} source="portfolio"/></div>
      </article>)}
      {projects.approved.map(item=><article className={styles.card} key={item.homework.id}>
        <span className={styles.badge}>Qabul qilingan loyiha</span><h2>{item.homework.title}</h2>
        <p>{item.homework.group.name}{item.grade===null?'':' · '+item.grade+' ball'}</p>
        <Link className={styles.link} href={'/student/work#homework-'+item.homework.id}>Topshiriqni ochish</Link>
      </article>)}
      {projects.hack.map(item=><article className={styles.card} key={item.id}>
        <span className={styles.badge}>Xakaton</span><h2>{item.title}</h2><p>{item.contest.title} · {item.score} ball</p>
        <p className={styles.postBody}>{item.summary}</p><a href={item.github} className={styles.link} target="_blank" rel="noopener noreferrer">GitHub</a>
      </article>)}
    </div>
  </div>;
}
async function History({studentId,page,attempt}:{studentId:string;page:number;attempt?:string}){
  const rows=await submittedAttempts(studentId,page,attempt);
  return <><section className={styles.card}><h2>Topshirilgan vazifalar tarixi</h2>
    {rows.length?<div className={styles.stack}>{rows.slice(0,15).map(item=>{
      const homework=item.submission.homework;
      const url=external(item.url);
      return <article className={services.noticeRow} id={'attempt-'+item.id} key={item.id}>
        <h3><Link className={styles.link} href={'/student/work#homework-'+homework.id}>{homework.title}</Link></h3>
        <p className={services.subtle}>{homework.group.name} · {item.number}-urinish · {communityDate.format(item.submittedAt)}</p>
        <p>{homeworkStatusLabels[item.status]}{item.grade!==null?' · '+item.grade+' ball':''}{item.coins?' · +'+item.coins+' Coin':''}</p>
        {item.content&&<p className={styles.postBody}>{item.content}</p>}
        {item.feedback&&<p className={styles.postBody}><strong>Ustoz izohi</strong> {item.feedback}</p>}
        <div className={styles.actions}>
          {url&&<a className={styles.link} href={url} target="_blank" rel="noopener noreferrer">Topshirilgan havola</a>}
          {item.file&&<a className={styles.link} href={'/api/homework/files/'+item.id}><Download size={15} aria-hidden/> {item.file.name}</a>}
        </div>
      </article>;
    })}</div>:<p className={services.empty}>Bu sahifada topshirilgan vazifa yo‘q.</p>}
  </section>{attempt?<Link className={styles.link} href="/student/work?view=history">Barcha urinishlar</Link>:
    <Pagination view="history" page={page} more={rows.length>15}/>}</>;
}
async function Plan(){
  const courses=await getStudentCourses();
  return courses.length?<div className={styles.stack}>{courses.map(course=><section className={styles.card} key={course.id}>
    <h2><Link className={styles.link} href={courseHref(course.id)}>{course.group.course.name}</Link></h2>
    <p>{course.group.name} · {course.group.schedule||'Jadval kiritilmagan'}</p>
    <CourseProgress done={course.completed} total={course.lessons.length}/><Curriculum course={course}/>
    {course.general.length>0&&<div><h3>Darsga biriktirilmagan topshiriqlar</h3><AssignmentList assignments={course.general}/></div>}
  </section>)}</div>:<section className={styles.card}><p className={services.empty}>Sizga biriktirilgan o‘quv rejasi hali yo‘q.</p></section>;
}
async function Files({studentId,source,q,page}:{studentId:string;source:'disk'|'files';q:string;page:number}){
  const disk=source==='disk';
  const {used,count,rows}=await studentFiles(studentId,disk?'disk':'homework',q,page);
  return <div className={styles.stack}>
    {disk&&<section className={styles.card}><h2>Shaxsiy disk</h2>
      <div className={services.meter}><p>{formatBytes(used)} / {formatBytes(studentDiskQuota)} band · {count} ta fayl</p>
        <progress className={services.diskProgress} aria-label="Disk bandligi" max={studentDiskQuota} value={used}/></div>
      <p className={services.subtle}>Bitta fayl 40 MB gacha. Vazifa fayllari shaxsiy disk limitiga kirmaydi.</p>
      <UploadToDisk maxSize={studentDiskFileLimit}/>
    </section>}
    <section className={styles.card}><h2>{disk?'Disk fayllari':'Vazifalarga yuklangan fayllar'}</h2>
      <form className={styles.form}><input type="hidden" name="view" value={source}/>
        <label>Fayl nomi<input name="q" type="search" defaultValue={q} maxLength={100} placeholder="Nom bo‘yicha qidirish"/></label>
        <button className={styles.button}>Qidirish</button>
      </form>
      {rows.length?<div className={services.scroll}><table className={services.table}><thead><tr><th>Fayl</th><th>Hajmi</th><th>Yuklangan sana</th><th>Amal</th></tr></thead>
        <tbody>{rows.slice(0,20).map(item=><tr key={item.id}>
          <td><strong>{item.name}</strong>{item.label&&<p className={services.subtle}>{item.label}</p>}</td>
          <td>{formatBytes(item.size)}</td><td>{communityDate.format(item.createdAt)}</td>
          <td><div className={styles.actions}><a className={styles.link} href={(disk?'/api/student/work/files/':'/api/homework/files/')+item.id}>Yuklab olish</a>
            {disk&&<RemoveWorkItem id={item.id} name={item.name} source="disk"/>}</div></td>
        </tr>)}</tbody></table></div>:<p className={services.empty}>{q?'So‘rovga mos fayl topilmadi.':'Fayllar hali yo‘q.'}</p>}
    </section>
    <Pagination view={source} page={page} q={q} more={rows.length>20}/>
  </div>;
}

export default async function StudentWork({searchParams}:{searchParams:Promise<{view?:string;p?:string;q?:string;attempt?:string}>}){
  const [student,query]=await Promise.all([getStudentAccount(),searchParams]);
  const view=typeof query.view==='string'&&Object.hasOwn(tabs,query.view)?query.view as keyof typeof tabs:'tasks';
  const page=typeof query.p==='string'&&/^\d{1,4}$/.test(query.p)?Math.max(1,Number(query.p)):1;
  const q=typeof query.q==='string'?query.q.trim().slice(0,100):'';
  const attempt=typeof query.attempt==='string'&&query.attempt.length<=80?query.attempt:undefined;
  const homework=view==='tasks'?await getStudentHomework():[];
  return <div className={styles.stack}>
    <header className={styles.hero}><div><FolderOpen size={23} aria-hidden/><h1>Mening ishlarim</h1>
      <p>Vazifalar, loyihalar, o‘quv rejasi va shaxsiy fayllaringiz.</p></div></header>
    <nav className={styles.chips} aria-label="Mening ishlarim bo‘limlari">{Object.entries(tabs).map(([key,label])=>
      <Link href={key==='tasks'?'/student/work':'/student/work?view='+key} aria-current={view===key?'page':undefined} key={key}>{label}</Link>)}</nav>
    {view==='portfolio'?<Portfolio studentId={student.id}/>:view==='history'?<History studentId={student.id} page={page} attempt={attempt}/>:view==='plan'?<Plan/>:
      view==='files'||view==='disk'?<Files studentId={student.id} source={view} q={q} page={page}/>:
      homework.length?homework.map(item=><HomeworkCard key={item.id} item={item}/>):
      <section className={styles.card}><p className={services.empty}>Faol guruhlaringizga hali uyga vazifa berilmagan.</p></section>}
  </div>;
}
