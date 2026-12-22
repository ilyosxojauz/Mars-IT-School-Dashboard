import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpen,CalendarCheck,CalendarDays,Pencil,Plus,Users } from 'lucide-react';
import { getPrisma } from '@/lib/db';
import { editorData,nameOf,personHref,currentlyEnrolled } from '@/lib/admin-people';
import { dashboardDay } from '@/lib/admin-operations';
import { today,uzMoney } from '@/lib/entities';
import { homeworkKindLabels } from '@/lib/course-structure';
import { RecordAction } from './record-editor';
import { AssignBranchForm } from './admin-rewards';
import { AdminCurriculum } from './admin-curriculum';
import { AttendanceRoster,attendanceHref } from './admin-attendance';
import { trackingHref } from './education-tracking';
import styles from './admin.module.css';
import education from './education.module.css';

export type EducationQuery={profile?:string;tab?:string;date?:string;group?:string;branch?:string;item?:string};
const groupLink=(id:string,query?:Record<string,string>)=>personHref('groups',id,query);
const courseLink=(id:string,query?:Record<string,string>)=>personHref('courses',id,query);
export const branchLink=(id:string)=>'/branches?'+new URLSearchParams({branch:id})+'#branch-'+encodeURIComponent(id);
const groupTabs={overview:'O‘quvchilar',curriculum:'Modullar va darslar',attendance:'Davomat',homework:'Topshiriqlar'} as const;
const planLink=(id:string)=>'/daily?'+new URLSearchParams({group:id});

async function GroupHomework({groupId,selected}:{groupId:string;selected?:string}){
  const records=await getPrisma().homework.findMany({where:{groupId},orderBy:[{createdAt:'desc'},{id:'desc'}],select:{
    id:true,title:true,kind:true,dueDate:true,instructions:true,lesson:{select:{id:true,title:true}},
    _count:{select:{submissions:true}},
  }});
  return <section className="panel" id="group-homework"><div className="panel-header"><h2>Topshiriqlar</h2>
    <Link className="secondary-button" href={trackingHref('assignments',{group:groupId})}>Guruh topshiriqlari</Link></div>
    {records.length?<div className={education.curriculum}>{records.map(item=><details key={item.id} id={'homework-'+item.id}
      open={selected===item.id||undefined} className={education.target}>
      <summary>{item.title} <span className={education.sub}>· {homeworkKindLabels[item.kind]} · {item._count.submissions} ta topshirilgan</span></summary>
      <div>
        <dl className={education.meta}><div><dt>Muddat</dt><dd>{item.dueDate??'Belgilanmagan'}</dd></div>
          {item.lesson&&<div><dt>Dars</dt><dd><Link className={styles.tableLink}
            href={groupLink(groupId,{tab:'curriculum',item:item.lesson.id})+'#lesson-'+item.lesson.id}>{item.lesson.title}</Link></dd></div>}</dl>
        <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{item.instructions}</p>
        <Link className={styles.tableLink} href={trackingHref('assignments',{item:item.id})}>Topshiriq tafsiloti</Link>
      </div>
    </details>)}</div>:<p className="empty">Guruhda topshiriqlar yo‘q.</p>}
  </section>;
}

export async function AdminGroupProfile({id,query}:{id:string;query:EducationQuery}){
  if(!id||id.length>160)notFound();
  const db=getPrisma(),date=dashboardDay(query.date),current=today();
  const group=await db.group.findUnique({where:{id},select:{
    id:true,name:true,schedule:true,capacity:true,lessonDurationMinutes:true,branchId:true,
    branch:{select:{id:true,name:true}},course:{select:{id:true,name:true}},teacher:{select:{id:true,firstName:true,lastName:true}},
    enrollmentRecords:{select:{id:true,joinedAt:true,leftAt:true,student:{select:{id:true,firstName:true,lastName:true}}},
      orderBy:[{student:{lastName:'asc'}},{student:{firstName:'asc'}},{id:'asc'}]},
  }});
  if(!group)notFound();
  const [teachers,courses,branches,students]=await Promise.all([
    db.teacher.findMany({select:{id:true,firstName:true,lastName:true},orderBy:[{lastName:'asc'},{firstName:'asc'}]}),
    db.course.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.branch.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.student.findMany({where:{id:{notIn:group.enrollmentRecords.filter(record=>!record.leftAt).map(record=>record.student.id)}},
      select:{id:true,firstName:true,lastName:true},orderBy:[{lastName:'asc'},{firstName:'asc'}]}),
  ]);
  const row={id,name:group.name,courseId:group.course.id,teacherId:group.teacher.id,schedule:group.schedule,
    capacity:group.capacity,lessonDurationMinutes:group.lessonDurationMinutes};
  const data=editorData({groups:[{id,name:group.name}],teachers,courses,students});
  const tab=typeof query.tab==='string'&&Object.hasOwn(groupTabs,query.tab)?query.tab as keyof typeof groupTabs:'overview';
  const selected=typeof query.item==='string'?query.item:undefined;
  const active=group.enrollmentRecords.filter(record=>currentlyEnrolled(record,current)).length;
  return <div className={styles.stack} data-profile={id}>
    <div className="page-heading"><div><h1>{group.name}</h1><p>Guruh kartasi</p></div><div className={education.links}>
      <Link className="secondary-button" href="/groups">Barcha guruhlar</Link>
      <RecordAction entity="groups" action="edit" row={row} data={data} label="Guruhni tahrirlash">
        <Pencil size={16}/> Guruhni tahrirlash
      </RecordAction>
    </div></div>
    <section className="panel"><div className="dialog-body">
      <dl className={education.meta}>
        <div><dt>Filial</dt><dd>{group.branch?<Link className={styles.tableLink} href={branchLink(group.branch.id)}>{group.branch.name}</Link>:'Belgilanmagan'}</dd></div>
        <div><dt>Kurs</dt><dd><Link className={styles.tableLink} href={courseLink(group.course.id,{group:id})}>{group.course.name}</Link></dd></div>
        <div><dt>Ustoz</dt><dd><Link className={styles.tableLink} href={personHref('teachers',group.teacher.id)}>{nameOf(group.teacher)}</Link></dd></div>
        <div><dt>Dars jadvali</dt><dd><Link className={styles.tableLink} href={planLink(id)}>{group.schedule}</Link> · {group.lessonDurationMinutes} daqiqa</dd></div>
        <div><dt>Guruh tarkibi</dt><dd>{active} / {group.capacity}</dd></div>
      </dl>
      <details><summary>Filialni biriktirish</summary><AssignBranchForm key={group.branchId??'none'} group={group} branches={branches}/></details>
    </div></section>
    <nav className={`${education.tabs} panel`} aria-label="Guruh bo‘limlari">
      {Object.entries(groupTabs).map(([key,label])=><Link href={groupLink(id,{tab:key,...(key==='attendance'?{date}:{})})} key={key}
        aria-current={key===tab?'page':undefined}>{label}</Link>)}
    </nav>
    {tab==='attendance'?<AttendanceRoster groupId={id} date={date} formTarget="/groups" embedded/>:
      tab==='curriculum'?<AdminCurriculum groupId={id} selected={selected}/>:
      tab==='homework'?<GroupHomework groupId={id} selected={selected}/>:<>
        <section className="panel"><div className="panel-header"><h2>O‘quvchilar</h2>
          {students.length>0&&<RecordAction entity="enrollments" action="add" data={data} defaults={{groupId:id}} label="O‘quvchini biriktirish" className="primary-button">
            <Plus size={16}/> O‘quvchini biriktirish
          </RecordAction>}
        </div>
          {group.enrollmentRecords.length?<div className="table-scroll"><table><thead><tr><th>O‘quvchi</th><th>Biriktirilgan</th><th>Chiqqan</th><th>Holat</th><th>Amal</th></tr></thead><tbody>
            {group.enrollmentRecords.map(record=>{
              const active=currentlyEnrolled(record,current);
              const enrollment={id:record.id,groupId:id,studentId:record.student.id,joinedAt:record.joinedAt};
              const original=editorData({students:[record.student],groups:[{id,name:group.name}]});
              return <tr key={record.id} data-enrollment={record.id}><td><Link className={styles.tableLink} href={personHref('students',record.student.id)}>{nameOf(record.student)}</Link></td>
                <td>{record.joinedAt}</td><td>{record.leftAt??'—'}</td><td><span className={active?'badge PRESENT':'badge'}>{active?'Faol':'Arxiv'}</span></td>
                <td><div className={education.links}><RecordAction entity="enrollments" action="edit" row={enrollment} data={original}
                  label="Biriktirish sanasini tahrirlash" className="icon-button"><Pencil size={16}/></RecordAction>
                  {!record.leftAt&&<RecordAction entity="enrollments" action="delete" row={enrollment} data={original} label="Guruhdan chiqarish">
                    Guruhdan chiqarish</RecordAction>}</div></td>
              </tr>;
            })}
          </tbody></table></div>:<p className="empty">Bu guruhga hali o‘quvchi biriktirilmagan.</p>}
        </section>
        <section className="panel"><div className="panel-header"><h2>Darslar va davomat</h2></div><div className={`${education.links} dialog-body`}>
          <Link className="secondary-button" href={planLink(id)}><CalendarDays size={16}/> Dars jadvali</Link>
          <Link className="secondary-button" href={attendanceHref(id,date)}><CalendarCheck size={16}/> Davomat</Link>
          <Link className="secondary-button" href={groupLink(id,{tab:'curriculum'})}><BookOpen size={16}/> Modullar va darslar tarixi</Link>
        </div></section>
        <GroupHomework groupId={id} selected={selected}/>
      </>}
  </div>;
}

export async function AdminCourseProfile({id,query}:{id:string;query:EducationQuery}){
  if(!id||id.length>160)notFound();
  const course=await getPrisma().course.findUnique({where:{id},select:{
    id:true,name:true,description:true,monthlyPrice:true,duration:true,
    groupRecords:{orderBy:{name:'asc'},select:{id:true,name:true,schedule:true,branch:{select:{id:true,name:true}},
      teacher:{select:{id:true,firstName:true,lastName:true}},_count:{select:{modules:true,lessons:true}}}},
  }});
  if(!course)notFound();
  const selected=typeof query.group==='string'?course.groupRecords.find(group=>group.id===query.group):course.groupRecords[0];
  const row={id,name:course.name,description:course.description,monthlyPrice:course.monthlyPrice.toFixed(0),duration:course.duration};
  return <div className={styles.stack} data-profile={id}>
    <div className="page-heading"><div><h1>{course.name}</h1><p>Kurs kartasi</p></div><div className={education.links}>
      <Link className="secondary-button" href="/courses">Barcha kurslar</Link>
      <RecordAction entity="courses" action="edit" row={row} data={editorData()} label="Kursni tahrirlash"><Pencil size={16}/> Tahrirlash</RecordAction>
    </div></div>
    <section className="panel"><div className="dialog-body"><dl className={education.meta}>
      <div><dt>Davomiyligi</dt><dd>{course.duration} oy</dd></div>
      <div><dt>Oylik narx</dt><dd>{uzMoney(BigInt(row.monthlyPrice))}</dd></div>
      <div><dt>Guruhlar</dt><dd>{course.groupRecords.length}</dd></div>
    </dl>{course.description&&<p style={{marginTop:12,whiteSpace:'pre-wrap'}}>{course.description}</p>}</div></section>
    <nav className={education.links} aria-label="Kurs yozuvlari">
      <Link className="secondary-button" href={trackingHref('assignments',{course:id})}>Topshiriqlar, testlar va loyihalar</Link>
      <Link className="secondary-button" href={trackingHref('submissions',{course:id})}>Topshirilgan ishlar</Link>
      <Link className="secondary-button" href={trackingHref('materials',{course:id})}>O‘quv materiallari</Link>
      <Link className="secondary-button" href={'/certificates?'+new URLSearchParams({course:id})}>Sertifikatlar</Link>
      <Link className="secondary-button" href={'/payments?'+new URLSearchParams({view:'prices',course:id})}>Kurs narxi</Link>
      {selected&&<Link className="secondary-button" href="#curriculum-admin">O‘quv rejasi</Link>}
    </nav>
    <section className="panel"><div className="panel-header"><h2><Users size={16}/> Guruhlar va o‘quv dasturi</h2></div>
      {course.groupRecords.length?<div className="table-scroll"><table><thead><tr><th>Guruh</th><th>Filial</th><th>Ustoz</th><th>Jadval</th><th>O‘quv dasturi</th></tr></thead><tbody>
        {course.groupRecords.map(group=><tr key={group.id}>
          <td><Link className={styles.tableLink} href={groupLink(group.id)}>{group.name}</Link></td>
          <td>{group.branch?<Link className={styles.tableLink} href={branchLink(group.branch.id)}>{group.branch.name}</Link>:'—'}</td>
          <td><Link className={styles.tableLink} href={personHref('teachers',group.teacher.id)}>{nameOf(group.teacher)}</Link></td>
          <td>{group.schedule}</td>
          <td><Link className="secondary-button" aria-current={group.id===selected?.id?'page':undefined}
            href={courseLink(id,{group:group.id})+'#curriculum-admin'}>{group._count.modules} modul · {group._count.lessons} dars</Link></td>
        </tr>)}
      </tbody></table></div>:<p className="empty">Kursga guruh biriktirilmagan. Guruh yaratganda shu kursni tanlang.</p>}
    </section>
    {selected&&<AdminCurriculum groupId={selected.id} selected={typeof query.item==='string'?query.item:undefined}/>}
  </div>;
}
