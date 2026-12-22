import Link from 'next/link';
import type { ReactNode } from 'react';
import { getPrisma } from '@/lib/db';
import { availableHomework,homeworkKindLabels } from '@/lib/course-structure';
import { getCoinHistory,getGamificationOverview } from '@/lib/gamification';
import { getMonth } from '@/lib/gamification-rules';
import { homeworkDownload,homeworkStatus,homeworkStatusLabels } from '@/lib/homework-shared';
import { currentlyEnrolled,nameOf,personHref,type PeopleQuery,type studentPerson } from '@/lib/admin-people';
import { statuses,uzMoney } from '@/lib/entities';
import { portfolio } from '@/lib/student-work';
import { adminRewardsHref,rewardSourceHref } from '@/lib/admin-rewards-links';
import { trackingHref } from './education-tracking';
import people from './people.module.css';
import styles from './admin.module.css';

export const studentTabs={
  overview:'Umumiy ma’lumot',parent:'Ota-ona',groups:'Kurs va guruhlar',attendance:'Davomat',
  homework:'Topshiriqlar',portfolio:'Portfolio',payments:'To‘lovlar',rewards:'Coin va XP',certificates:'Sertifikatlar',
} as const;
export type StudentTab=keyof typeof studentTabs;
type Student=NonNullable<Awaited<ReturnType<typeof studentPerson>>>;
const localDate=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',dateStyle:'medium'});
const localTime=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',dateStyle:'medium',timeStyle:'short'});
function external(raw:string|null){
  if(!raw)return undefined;
  try{const url=new URL(raw);return url.protocol==='https:'||url.protocol==='http:'?url.href:undefined;}catch{return undefined;}
}
function Relation({section,id,children,query}:{section:'groups'|'courses'|'teachers';id:string;children:ReactNode;query?:Record<string,string>}){
  return <Link href={personHref(section,id,query)} className={styles.tableLink}>{children}</Link>;
}
function Table({head,children}:{head:string[];children:ReactNode}){
  return <div className="table-scroll"><table><thead><tr>{head.map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{children}</tbody></table></div>;
}
function DataDetail({title,values,children}:{title:string;values:[string,ReactNode][];children?:ReactNode}){
  return <div className={people.detail} id="record-detail">
    <h2>{title}</h2>
    <dl className={people.profileMeta}>{values.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??'—'}</dd></div>)}</dl>
    {children}
  </div>;
}

export async function StudentRecordTab({student,tab,query,date}:{
  student:Student;tab:Exclude<StudentTab,'overview'|'parent'>;query:PeopleQuery;date:string;
}){
  const db=getPrisma(),studentId=student.id;
  const item=typeof query.item==='string'?query.item.slice(0,160):'';
  const url=(id:string,extra:Record<string,string>={})=>personHref('students',studentId,{tab,item:id,...extra})+'#record-detail';
  const recordLink=(id:string,label:ReactNode,extra?:Record<string,string>)=><Link className={styles.tableLink} href={url(id,extra)}
    aria-current={item===id?'location':undefined}>{label}</Link>;
  if(tab==='groups'){
    return student.enrollmentRecords.length?<Table head={['Kurs','Guruh','Filial','Ustoz','Jadval','Biriktirilgan','Holat']}>
      {student.enrollmentRecords.map(enrollment=>{
        const group=enrollment.group;
        return <tr key={enrollment.id} data-enrollment={enrollment.id}>
          <td><Relation section="courses" id={group.course.id} query={{group:group.id}}>{group.course.name}</Relation></td>
          <td><Relation section="groups" id={group.id}>{group.name}</Relation></td>
          <td>{group.branch?.name??'—'}</td><td><Relation section="teachers" id={group.teacher.id}>{nameOf(group.teacher)}</Relation></td>
          <td>{group.schedule}</td><td>{enrollment.joinedAt}{enrollment.leftAt&&' – '+enrollment.leftAt}</td>
          <td>{currentlyEnrolled(enrollment,date)?<span className="badge PRESENT">Faol</span>:<span className="badge">Arxiv</span>}</td>
        </tr>;
      })}
    </Table>:<p className="empty">Hali guruhga biriktirilmagan.</p>;
  }
  if(tab==='attendance'){
    const rows=await db.attendance.findMany({where:{enrollment:{studentId}},orderBy:[{date:'desc'},{id:'asc'}],select:{
      id:true,date:true,status:true,enrollment:{select:{group:{select:{id:true,name:true,teacher:{select:{id:true,firstName:true,lastName:true}}}}}},
    }});
    const chosen=rows.find(row=>row.id===item);
    return rows.length?<><Table head={['Sana','Guruh','Holat']}>{rows.map(row=><tr key={row.id}>
      <td>{recordLink(row.id,row.date)}</td><td><Relation section="groups" id={row.enrollment.group.id}>{row.enrollment.group.name}</Relation></td>
      <td><span className={'badge '+row.status}>{statuses[row.status]??row.status}</span></td>
    </tr>)}</Table>
      {chosen&&<DataDetail title="Davomat tafsiloti" values={[
        ['Sana',chosen.date],['Holat',statuses[chosen.status]],['Guruh',chosen.enrollment.group.name],
        ['Ustoz',<Relation section="teachers" id={chosen.enrollment.group.teacher.id}>{nameOf(chosen.enrollment.group.teacher)}</Relation>],
      ]}/>}</>:<p className="empty">Davomat yozuvlari yo‘q.</p>;
  }
  if(tab==='homework'){
    const active=student.enrollmentRecords.filter(enrollment=>currentlyEnrolled(enrollment,date));
    const submitted={submissions:{some:{enrollment:{studentId}}}};
    const enrolled={OR:[submitted,...active.map(enrollment=>({groupId:enrollment.group.id,...availableHomework(enrollment.joinedAt,date)}))]};
    const homeworkSelect={id:true,title:true,dueDate:true,kind:true,group:{select:{id:true,name:true}},lesson:{select:{title:true,date:true}}} as const;
    const rows=await db.homework.findMany({where:enrolled,orderBy:[{createdAt:'desc'},{id:'asc'}],
      select:{...homeworkSelect,submissions:{where:{enrollment:{studentId}},select:{status:true,grade:true}}}});
    const task=item?await db.homework.findFirst({where:{...enrolled,id:item},select:{
      ...homeworkSelect,instructions:true,example:true,criteria:true,maxCoins:true,
      submissions:{where:{enrollment:{studentId}},select:{feedback:true,coins:true,attempts:{orderBy:{number:'desc'},
        select:{id:true,number:true,content:true,url:true,submittedAt:true,grade:true,status:true,file:{select:{name:true}}}}}},
    }}):null;
    return <><div className="panel-header"><h2>Topshiriqlar</h2>
      <Link className="secondary-button" href={trackingHref('submissions',{student:studentId})}>Topshirilgan ishlar</Link></div>
      {rows.length?<><Table head={['Topshiriq','Turi','Guruh','Muddat','Holat','Baho']}>
      {rows.map(row=>{
        const submission=row.submissions[0];
        return <tr key={row.id}><td>{recordLink(row.id,row.title)}</td><td>{homeworkKindLabels[row.kind]}</td>
          <td><Relation section="groups" id={row.group.id}>{row.group.name}</Relation></td><td>{row.dueDate??'—'}</td>
          <td>{homeworkStatusLabels[homeworkStatus(submission?.status,row.dueDate,date)]}</td><td>{submission?.grade??'—'}</td></tr>;
      })}
    </Table>{task&&<DataDetail title={task.title} values={[
      ['Dars',task.lesson?.title],['Muddat',task.dueDate],['Maksimal Coin',task.maxCoins],['Berilgan Coin',task.submissions[0]?.coins],
    ]}>
      <p>{task.instructions}</p>{task.example&&<div><h3>Namuna</h3><p>{task.example}</p></div>}
      {task.criteria&&<div><h3>Mezonlar</h3><p>{task.criteria}</p></div>}
      {task.submissions[0]?.feedback&&<div><h3>Ustoz izohi</h3><p>{task.submissions[0].feedback}</p></div>}
      {!!task.submissions[0]?.attempts.length&&<div><h3>Topshirish tarixi</h3><ul className={people.history}>
        {task.submissions[0].attempts.map(attempt=>{
          const project=external(attempt.url);
          return <li key={attempt.id}><strong>{attempt.number}-urinish</strong> · {localTime.format(attempt.submittedAt)} · {homeworkStatusLabels[attempt.status]}
            {attempt.grade!==null&&' · '+attempt.grade+' ball'}{attempt.content&&<p>{attempt.content}</p>}
            {project&&<a className={styles.tableLink} href={project} target="_blank" rel="noopener noreferrer">Loyiha havolasi</a>}
            {attempt.file&&<p><a className={styles.tableLink} href={homeworkDownload(attempt.id)}>{attempt.file.name}</a></p>}
          </li>;
        })}</ul></div>}
    </DataDetail>}</>:<p className="empty">Topshiriqlar hali yo‘q.</p>}</>;
  }
  if(tab==='portfolio'){
    const {manual,approved,hack}=await portfolio(studentId);
    const projects=[
      ...manual.map(row=>({id:row.id,title:row.title,detail:row.description,url:external(row.url),kind:'Portfolio loyihasi',score:null,submission:null})),
      ...approved.map(row=>({id:row.homework.id,title:row.homework.title,detail:row.homework.group.name,url:external(row.url),
        kind:'Qabul qilingan loyiha ishi',score:row.grade,
        submission:trackingHref('submissions',{task:row.homework.id,enrollment:row.enrollmentId})})),
      ...hack.map(row=>({id:row.id,title:row.title,detail:row.contest.title,url:external(row.github),kind:'Xakaton loyihasi',score:row.score,submission:null})),
    ];
    return <><div className="panel-header"><h2>Portfolio</h2></div>
      {projects.length?<Table head={['Loyiha','Manba','Baho','Havola']}>{projects.map(project=><tr key={project.kind+project.id}>
        <td>{project.submission?<Link className={styles.tableLink} href={project.submission}>{project.title}</Link>:project.title}
          {project.detail&&<p className={people.small}>{project.detail}</p>}</td>
        <td>{project.kind}</td><td>{project.score??'—'}</td>
        <td>{project.url?<a className={styles.tableLink} href={project.url} target="_blank" rel="noopener noreferrer">Loyihani ochish</a>:'—'}</td>
      </tr>)}</Table>:<p className="empty">Portfolio loyihalari yo‘q.</p>}
    </>;
  }
  if(tab==='payments'){
    const rows=await db.invoice.findMany({where:{enrollment:{studentId}},orderBy:[{period:'desc'},{id:'asc'}],select:{
      id:true,period:true,dueDate:true,amountDue:true,enrollment:{select:{group:{select:{id:true,name:true}}}},
      paymentRecords:{orderBy:[{paidAt:'desc'},{id:'asc'}],select:{id:true,amount:true,status:true,paidAt:true,method:true}},
    }});
    const chosen=rows.find(row=>row.id===item||row.paymentRecords.some(payment=>payment.id===item));
    const confirmed=(row:(typeof rows)[number])=>row.paymentRecords.filter(payment=>payment.status==='CONFIRMED')
      .reduce((sum,payment)=>sum+BigInt(payment.amount.toFixed(0)),0n);
    return <><div className="panel-header"><h2>Hisoblar va to‘lovlar</h2><Link className="secondary-button"
      href={'/payments?'+new URLSearchParams({student:studentId})}>O‘quvchi moliyasi</Link></div>
      {rows.length?<><Table head={['Hisob oyi','Guruh','Hisob summasi','To‘langan','Qoldiq','Muddat']}>
      {rows.map(row=><tr key={row.id}><td>{recordLink(row.id,row.period)}</td>
        <td><Relation section="groups" id={row.enrollment.group.id}>{row.enrollment.group.name}</Relation></td>
        <td>{uzMoney(BigInt(row.amountDue.toFixed(0)))}</td><td>{uzMoney(confirmed(row))}</td>
        <td>{uzMoney(BigInt(row.amountDue.toFixed(0))-confirmed(row))}</td><td>{row.dueDate}</td></tr>)}
    </Table>
      {rows.some(row=>row.paymentRecords.length>0)&&<><div className="panel-header"><h2>To‘lov tarixi</h2></div>
        <Table head={['Sana','Hisob oyi','Summa','Holat']}>
          {rows.flatMap(row=>row.paymentRecords.map(payment=>({payment,period:row.period})))
            .sort((a,b)=>b.payment.paidAt.localeCompare(a.payment.paidAt)).map(({payment,period})=><tr key={payment.id}>
              <td>{recordLink(payment.id,payment.paidAt)}</td><td>{period}</td>
              <td>{uzMoney(BigInt(payment.amount.toFixed(0)))}</td><td><span className={'badge '+payment.status}>{statuses[payment.status]}</span></td>
            </tr>)}
        </Table></>}
      {chosen&&<DataDetail title="Hisob-faktura tafsiloti" values={[
        ['Hisob oyi',chosen.period],['Muddat',chosen.dueDate],['Guruh',chosen.enrollment.group.name],
        ['Summa',uzMoney(BigInt(chosen.amountDue.toFixed(0)))],['Tasdiqlangan to‘lovlar',uzMoney(confirmed(chosen))],
        ['Moliya',<Link className={styles.tableLink} href={'/payments?'+new URLSearchParams({invoice:chosen.id})}>Hisobni boshqarish</Link>],
        ...chosen.paymentRecords.filter(payment=>payment.id===item).flatMap(payment=>[
          ['To‘lov sanasi',payment.paidAt],['Usul',statuses[payment.method]],['Holat',statuses[payment.status]],
        ] as [string,ReactNode][]),
      ]}/>}
    </>:<p className="empty">Hisob-faktura va to‘lovlar yo‘q.</p>}</>;
  }
  if(tab==='rewards'){
    const month=getMonth(typeof query.month==='string'?query.month:undefined,date);
    const [overview,history]=await Promise.all([getGamificationOverview(studentId),getCoinHistory(studentId,month.start,month.end)]);
    const selected=history.find(row=>row.id===item);
    return <>
      <div className="panel-header"><h2>Coin va XP</h2><Link className="secondary-button"
        href={adminRewardsHref({student:studentId,month:month.month})}>Coin va XP tafsilotlari</Link></div>
      <div className={people.detail}>
        <div className={people.cardGrid}>
          <div><span>Coin balansi</span><h2>{overview.wallet.balance}</h2></div>
          <div><span>Jami XP</span><h2>{overview.xp}</h2></div>
          <div><span>Daraja</span><h2>{overview.level}</h2></div>
        </div>
        <form className="toolbar-controls">
          <input type="hidden" name="profile" value={studentId}/><input type="hidden" name="tab" value="rewards"/>
          <label>Oy <input type="month" name="month" className="date-chip" max={date.slice(0,7)} defaultValue={month.month}/></label>
          <button className="secondary-button">Filtrlash</button>
        </form>
      </div>
      {history.length?<Table head={['Sana','Sabab','Guruh','Coin']}>{history.map(row=><tr key={row.id}>
        <td>{row.date}</td><td><Link className={styles.tableLink}
          href={rewardSourceHref(row,studentId,'coins',month.month)}>{row.reason}</Link></td><td>{row.group??'—'}</td>
        <td>{row.amount>0?'+':''}{row.amount}</td>
      </tr>)}</Table>:<p className="empty">Tanlangan oyda Coin harakati yo‘q.</p>}
      {selected&&<DataDetail title="Coin harakati" values={[
        ['Sabab',selected.reason],['Sana',selected.date],['Guruh',selected.group],['Coin',selected.amount],
      ]}/>}
    </>;
  }
  const certificates=await db.studentCertificate.findMany({where:{studentId},orderBy:[{issuedAt:'desc'},{id:'asc'}]});
  const selected=certificates.find(row=>row.id===item);
  const verification=selected&&!selected.revokedAt?external(selected.verificationUrl):undefined;
  return <><div className="panel-header"><h2>Sertifikatlar</h2><Link className="secondary-button"
    href={'/certificates?'+new URLSearchParams({student:studentId})}>Boshqarish</Link></div>
    {certificates.length?<><Table head={['Sertifikat','Berilgan sana','Holat']}>
    {certificates.map(row=><tr key={row.id}><td>{row.courseId?<Link className={styles.tableLink}
      href={'/certificates?item='+encodeURIComponent(row.id)}>{row.title}</Link>:recordLink(row.id,row.title)}</td>
      <td>{localDate.format(row.issuedAt)}</td><td>{row.revokedAt?'Bekor qilingan':'Amalda'}</td></tr>)}
  </Table>{selected&&<DataDetail title={selected.title} values={[
    ['Berilgan sana',localDate.format(selected.issuedAt)],['Holat',selected.revokedAt?'Bekor qilingan':'Amalda'],
    ...(selected.revokedAt?[['Bekor qilingan sana',localDate.format(selected.revokedAt)] as [string,ReactNode]]:[]),
  ]}>{verification&&<a className={styles.tableLink} href={verification} target="_blank" rel="noopener noreferrer">Sertifikatni tekshirish</a>}</DataDetail>}</>:
    <p className="empty">Sertifikatlar hali berilmagan.</p>}</>;
}
