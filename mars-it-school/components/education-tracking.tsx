import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { nameOf,personHref } from '@/lib/admin-people';
import { homeworkKindLabels } from '@/lib/course-structure';
import { homeworkDownload,homeworkStatus,homeworkStatusLabels } from '@/lib/homework-shared';
import { today } from '@/lib/entities';
import { assignmentDetail,listAssignments,listMaterials,listSubmissions,materialDetail,submissionDetail,trackingFilters,
  trackingOptions,trackingPageSize,type TrackingQuery } from '@/lib/education-tracking';
import styles from './admin.module.css';
import people from './people.module.css';
import education from './education.module.css';

type View='assignments'|'submissions'|'materials';
const views={assignments:'Topshiriqlar',submissions:'Topshirilgan ishlar',materials:'O‘quv materiallari'};
const dateTime=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',dateStyle:'medium',timeStyle:'short'});
type Group=NonNullable<Awaited<ReturnType<typeof materialDetail>>>['group'];
export function trackingHref(view:View,query:Record<string,string>={}){
  const params=new URLSearchParams(query);
  return '/'+view+(params.size?'?'+params:'');
}
export function safeResource(raw:string|null){
  if(!raw)return undefined;
  try{const url=new URL(raw);return ['http:','https:'].includes(url.protocol)?url.href:undefined;}catch{return undefined;}
}
const curriculumHref=(group:string,lesson?:string)=>personHref('groups',group,{tab:'curriculum',...(lesson?{item:lesson}:{})})+(lesson?'#lesson-'+lesson:'#curriculum-admin');

export function EducationTable({headers,children}:{headers:string[];children:ReactNode}){
  return <div className="table-scroll"><table><thead><tr>{headers.map(header=><th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{children}</tbody></table></div>;
}
function Place({group}:{group:Group}){
  return <div className={education.links}>
    <Link className={styles.tableLink} href={personHref('groups',group.id)}>{group.name}</Link>
    <Link className={styles.tableLink} href={personHref('courses',group.course.id,{group:group.id})}>{group.course.name}</Link>
    {group.branch&&<Link className={styles.tableLink} href={'/branches?branch='+encodeURIComponent(group.branch.id)+'#branch-'+group.branch.id}>{group.branch.name}</Link>}
    <Link className={styles.tableLink} href={personHref('teachers',group.teacher.id)}>{nameOf(group.teacher)}</Link>
  </div>;
}
function Mark({status}:{status:keyof typeof homeworkStatusLabels}){
  return <span className={'badge '+(status==='ACCEPTED'?'PRESENT':status==='OVERDUE'||status==='RETURNED'?'ABSENT':status==='PENDING'?'PENDING':'')}>
    {homeworkStatusLabels[status]}
  </span>;
}
function MaterialText({notes}:{notes:string}){
  return <div className={people.detail}><p>{notes}</p>
    {Array.from(new Set(notes.match(/https?:\/\/[^\s<>"']+/gi)??[])).map(text=>{
      const url=safeResource(text.replace(/[.,);]+$/,''));
      return url?<a className={styles.tableLink} key={text} href={url} target="_blank" rel="noopener noreferrer">{url}</a>:null;
    })}
  </div>;
}
function Back({view}:{view:View}){
  return <Link className="secondary-button" href={trackingHref(view)}>Ro‘yxatga qaytish</Link>;
}
async function Assignment({id}:{id:string}){
  const task=await assignmentDetail(id);
  if(!task)notFound();
  const day=today();
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>{task.title}</h1><p>{homeworkKindLabels[task.kind]}</p></div><Back view="assignments"/></div>
    <section className="panel"><div className={people.detail}><Place group={task.group}/>
      <dl className={education.meta}>
        <div><dt>Muddat</dt><dd>{task.dueDate??'Belgilanmagan'}</dd></div>
        <div><dt>Maksimal Coin</dt><dd>{task.maxCoins}</dd></div>
        {task.lesson&&<div><dt>Dars</dt><dd><Link className={styles.tableLink} href={curriculumHref(task.group.id,task.lesson.id)}>{task.lesson.title}</Link></dd></div>}
      </dl>
      <div><h2>Shart</h2><p>{task.instructions}</p></div>
      {task.example&&<div><h3>Namuna</h3><p>{task.example}</p></div>}
      {task.criteria&&<div><h3>Bajarish mezonlari</h3><p>{task.criteria}</p></div>}
      {!!task.checklist.length&&<div><h3>Checklist</h3><ul>{task.checklist.map((text,i)=><li key={i}>{text}</li>)}</ul></div>}
    </div></section>
    <section className="panel"><div className="panel-header"><h2>O‘quv materiallari</h2></div>
      {task.lesson?.notes.trim()?<><MaterialText notes={task.lesson.notes}/>
        <div className="dialog-body"><Link className={styles.tableLink} href={trackingHref('materials',{item:task.lesson.id})}>Material tafsiloti</Link></div></>:
        <p className="empty">Darsga alohida material kiritilmagan.</p>}
    </section>
    <section className="panel"><div className="panel-header"><h2>O‘quvchilar holati</h2>
      <Link className="secondary-button" href={trackingHref('submissions',{task:task.id})}>Topshirilgan ishlar</Link></div>
      {task.roster.length?<EducationTable headers={['O‘quvchi','Holat','Baho','Coin','Ish']}>
        {task.roster.map(row=>{
          const work=row.homeworkSubmissions[0],status=homeworkStatus(work?.status,task.dueDate,day);
          return <tr key={row.id} data-work-status={status}>
            <td><Link className={styles.tableLink} href={personHref('students',row.student.id,{tab:'homework',item:task.id})}>{nameOf(row.student)}</Link></td>
            <td><Mark status={status}/></td><td>{work?.grade??'—'}</td><td>{work?.coins??'—'}</td>
            <td>{work?<Link className={styles.tableLink} href={trackingHref('submissions',{task:task.id,enrollment:row.id})}>Ishni ochish</Link>:'—'}</td>
          </tr>;
        })}
      </EducationTable>:<p className="empty">Bu topshiriq uchun o‘quvchilar ro‘yxati bo‘sh.</p>}
    </section>
  </div>;
}
async function Submission({task,enrollment}:{task:string;enrollment:string}){
  const work=await submissionDetail(task,enrollment);
  if(!work)notFound();
  const student=work.enrollment.student;
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>{work.homework.title}</h1><p>Topshirilgan ish</p></div><Back view="submissions"/></div>
    <section className="panel"><div className={people.detail}><Place group={work.homework.group}/>
      <dl className={education.meta}>
        <div><dt>O‘quvchi</dt><dd><Link className={styles.tableLink} href={personHref('students',student.id)}>{nameOf(student)}</Link></dd></div>
        <div><dt>Holat</dt><dd><Mark status={work.status}/></dd></div>
        <div><dt>Baho</dt><dd data-submission-grade={work.grade??undefined}>{work.grade??'—'}</dd></div>
        <div><dt>Berilgan Coin</dt><dd data-submission-coins={work.coins}>{work.coins}</dd></div>
        <div><dt>Joriy urinish</dt><dd>{work.attemptNumber}</dd></div>
      </dl>
      {work.feedback&&<div><h2>Ustoz izohi</h2><p>{work.feedback}</p></div>}
      <Link className={styles.tableLink} href={trackingHref('assignments',{item:work.homework.id})}>Topshiriq sharti va materiallari</Link>
    </div></section>
    <section className="panel"><div className="panel-header"><h2>Urinishlar tarixi</h2></div>
      <div className={education.curriculum}>{work.attempts.map(item=>{
        const url=safeResource(item.url);
        return <details open={item.number===work.attemptNumber||undefined} data-attempt={item.number} key={item.id}>
          <summary>{item.number}-urinish · {dateTime.format(item.submittedAt)} · {homeworkStatusLabels[item.status]}</summary>
          <div>
            <dl className={education.meta}><div><dt>Baho</dt><dd>{item.grade??'—'}</dd></div>
              <div><dt>Coin</dt><dd>{item.coins}</dd></div>
              <div><dt>Tekshirilgan</dt><dd>{item.reviewedAt?dateTime.format(item.reviewedAt):'—'}</dd></div></dl>
            {item.content&&<p>{item.content}</p>}{item.feedback&&<p><strong>Ustoz izohi · </strong>{item.feedback}</p>}
            {url&&<a className={styles.tableLink} href={url} target="_blank" rel="noopener noreferrer">Yuborilgan havola</a>}
            {item.file&&<a className={styles.tableLink} href={homeworkDownload(item.id)}>{item.file.name} · {item.file.size.toLocaleString('uz-Latn-UZ')} bayt</a>}
          </div>
        </details>;
      })}</div>
    </section>
  </div>;
}
async function Material({id}:{id:string}){
  const lesson=await materialDetail(id);
  if(!lesson)notFound();
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>{lesson.title}</h1><p>{lesson.date}</p></div><Back view="materials"/></div>
    <section className="panel"><div className={people.detail}>
      <Place group={lesson.group}/>
      <dl className={education.meta}><div><dt>Modul</dt><dd>{lesson.module?.title??'—'}</dd></div>
        <div><dt>Blok</dt><dd>{lesson.block?.title??'—'}</dd></div></dl>
      <Link className={styles.tableLink} href={curriculumHref(lesson.group.id,lesson.id)}>O‘quv rejasida tahrirlash</Link>
    </div><MaterialText notes={lesson.notes}/></section>
  </div>;
}

async function FilterForm({view,filters}:{view:View;filters:ReturnType<typeof trackingFilters>}){
  const {branches,groups,courses,teachers}=await trackingOptions();
  const options=([['branch','Filial',branches],['group','Guruh',groups],['course','Kurs',courses],
    ['teacher','Ustoz',teachers.map(teacher=>({...teacher,name:nameOf(teacher)}))]] as const);
  return <form className={people.filters} action={trackingHref(view)}>
    {view==='submissions'&&filters.task&&<input type="hidden" name="task" value={filters.task}/>}
    {filters.student&&<input type="hidden" name="student" value={filters.student}/>}
    <label className="search-field"><input name="q" defaultValue={filters.q} maxLength={80} placeholder="Qidirish" aria-label="Qidirish"/></label>
    {options.map(([field,label,rows])=><label key={field}>{label}
      <select name={field} defaultValue={filters[field]}><option value="">Barchasi</option>
        {rows.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select>
    </label>)}
    {view!=='materials'&&<>
      <label>Topshiriq turi<select name="kind" defaultValue={filters.kind??''}><option value="">Barchasi</option>
        {Object.entries(homeworkKindLabels).map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</select></label>
      <label>Holat<select name="status" defaultValue={filters.status??''}><option value="">Barchasi</option>
        {Object.entries(homeworkStatusLabels).filter(([status])=>view==='assignments'||!['MISSING','OVERDUE'].includes(status))
          .map(([status,label])=><option key={status} value={status}>{label}</option>)}</select></label>
    </>}
    <label>{view==='materials'?'Dars sanasidan':'Muddat boshidan'}<input className="date-chip" type="date" name="from" defaultValue={filters.from}/></label>
    <label>{view==='materials'?'Dars sanasigacha':'Muddat oxirigacha'}<input className="date-chip" type="date" name="to" defaultValue={filters.to}/></label>
    <button className="secondary-button">Filtrlash</button>
    <Link className={styles.tableLink} href={trackingHref(view)}>Tozalash</Link>
  </form>;
}
async function List({view,query}:{view:View;query:TrackingQuery}){
  const filters=trackingFilters(query);
  const records=view==='assignments'?{view,rows:await listAssignments(filters)}:
    view==='submissions'?{view,rows:await listSubmissions(filters)}:{view,rows:await listMaterials(filters)};
  const href=(page:number)=>trackingHref(view,{
    ...Object.fromEntries(Object.entries(query).filter(([key,value])=>key!=='p'&&typeof value==='string'&&value).map(([key,value])=>[key,String(value)])),
    p:String(page),
  });
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>{views[view]}</h1></div></div>
    <section className="panel"><FilterForm view={view} filters={filters}/>
      {!records.rows.length?<p className="empty">Mos yozuv topilmadi.</p>:
        records.view==='assignments'?<EducationTable headers={['Topshiriq','Guruh va kurs','Turi','Muddat','Maksimal Coin','Topshirilgan']}>
          {records.rows.slice(0,trackingPageSize).map(task=><tr key={task.id} data-assignment={task.id}>
            <td><Link className={styles.tableLink} href={trackingHref('assignments',{item:task.id})}>{task.title}</Link></td>
            <td><Place group={task.group}/></td><td>{homeworkKindLabels[task.kind]}</td><td>{task.dueDate??'—'}</td>
            <td>{task.maxCoins}</td><td>{task._count.submissions}</td>
          </tr>)}
        </EducationTable>:records.view==='submissions'?<EducationTable headers={['Topshiriq','O‘quvchi','Guruh va kurs','Topshirilgan','Holat','Baho','Coin']}>
          {records.rows.slice(0,trackingPageSize).map(row=><tr key={row.homeworkId+':'+row.enrollmentId}>
            <td><Link className={styles.tableLink} href={trackingHref('submissions',{task:row.homeworkId,enrollment:row.enrollmentId})}>{row.homework.title}</Link></td>
            <td>{nameOf(row.enrollment.student)}</td><td><Place group={row.homework.group}/></td><td>{dateTime.format(row.submittedAt)}</td>
            <td><Mark status={row.status}/></td><td>{row.grade??'—'}</td><td>{row.coins}</td>
          </tr>)}
        </EducationTable>:<EducationTable headers={['Dars materiali','Guruh va kurs','Modul','Blok','Dars sanasi']}>
          {records.rows.slice(0,trackingPageSize).map(lesson=><tr key={lesson.id}>
            <td><Link className={styles.tableLink} href={trackingHref('materials',{item:lesson.id})}>{lesson.title}</Link></td>
            <td><Place group={lesson.group}/></td><td>{lesson.module?.title??'—'}</td><td>{lesson.block?.title??'—'}</td><td>{lesson.date}</td>
          </tr>)}
        </EducationTable>}
      {(filters.page>1||records.rows.length>trackingPageSize)&&<nav className="toolbar" aria-label="Sahifalar">
        {filters.page>1&&<Link className="secondary-button" href={href(filters.page-1)}>Oldingi</Link>}
        <span>{filters.page}-sahifa</span>
        {records.rows.length>trackingPageSize&&<Link className="secondary-button" href={href(filters.page+1)}>Keyingi</Link>}
      </nav>}
    </section>
  </div>;
}

export function EducationTracking({view,query}:{view:View;query:TrackingQuery}){
  const item=typeof query.item==='string'&&query.item.length<=160?query.item:'';
  const task=typeof query.task==='string'&&query.task.length<=160?query.task:'';
  const enrollment=typeof query.enrollment==='string'&&query.enrollment.length<=160?query.enrollment:'';
  if(view==='assignments'&&item)return <Assignment id={item}/>;
  if(view==='submissions'&&task&&enrollment)return <Submission task={task} enrollment={enrollment}/>;
  if(view==='materials'&&item)return <Material id={item}/>;
  return <List view={view} query={query}/>;
}
