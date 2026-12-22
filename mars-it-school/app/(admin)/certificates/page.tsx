import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/session';
import { getPrisma } from '@/lib/db';
import { nameOf,personHref } from '@/lib/admin-people';
import { communityDate } from '@/lib/community-rules';
import { today } from '@/lib/entities';
import { trackingFilters,textMatch,trackingPageSize,type TrackingQuery } from '@/lib/education-tracking';
import { CertificateForm } from '@/components/certificate-form';
import { EducationTable,safeResource } from '@/components/education-tracking';
import styles from '@/components/admin.module.css';
import people from '@/components/people.module.css';
import education from '@/components/education.module.css';

const href=(query:Record<string,string>={})=>'/certificates?'+new URLSearchParams(query);
const certificateSelect={id:true,title:true,issuedAt:true,revokedAt:true,verificationUrl:true,hackEntryId:true,
  student:{select:{id:true,firstName:true,lastName:true}},course:{select:{id:true,name:true}}} as const;
function Fields({certificate}:{certificate?:{title:string;verificationUrl:string|null}}){
  return <>
    <label className="field">Sertifikat nomi<input name="title" defaultValue={certificate?.title??'Kurs sertifikati'} required minLength={2} maxLength={160}/></label>
    <label className="field">HTTPS tekshirish havolasi (ixtiyoriy)
      <input name="verificationUrl" type="url" defaultValue={certificate?.verificationUrl??''} maxLength={500}/>
    </label>
  </>;
}

export default async function CertificatesPage({searchParams}:{searchParams:Promise<TrackingQuery>}){
  const [,query]=await Promise.all([requireRole('ADMIN'),searchParams]);
  const f=trackingFilters(query);
  const db=getPrisma();
  const issue=query.issue==='1';
  const item=typeof query.item==='string'&&query.item.length<=160?query.item:'';
  if(item){
    const certificate=await db.studentCertificate.findUnique({where:{id:item},select:certificateSelect});
    if(!certificate)notFound();
    const canEdit=Boolean(certificate.course&&!certificate.revokedAt&&!certificate.hackEntryId);
    const verification=!certificate.revokedAt?safeResource(certificate.verificationUrl):null;
    return <div className={styles.stack}>
      <div className="page-heading"><div><h1>{certificate.title}</h1></div><Link className="secondary-button" href="/certificates">Ro‘yxatga qaytish</Link></div>
      <section className="panel"><div className={people.detail}>
        <dl className={education.meta}>
          <div><dt>O‘quvchi</dt><dd><Link className={styles.tableLink} href={personHref('students',certificate.student.id,{tab:'certificates'})}>{nameOf(certificate.student)}</Link></dd></div>
          <div><dt>Kurs</dt><dd>{certificate.course?<Link className={styles.tableLink}
            href={personHref('courses',certificate.course.id)}>{certificate.course.name}</Link>:certificate.hackEntryId?'Xakaton':'—'}</dd></div>
          <div><dt>Berilgan sana</dt><dd>{communityDate.format(certificate.issuedAt)}</dd></div>
          <div><dt>Holat</dt><dd>{certificate.revokedAt?'Bekor qilingan':'Amalda'}</dd></div>
          {certificate.revokedAt&&<div><dt>Bekor qilingan sana</dt><dd>{communityDate.format(certificate.revokedAt)}</dd></div>}
        </dl>
        {verification&&<a className={styles.tableLink} href={verification} target="_blank" rel="noopener noreferrer">Tekshirish havolasi</a>}
        {!certificate.course&&certificate.hackEntryId&&<Link className={styles.tableLink} href="/community?view=hack">Xakaton boshqaruvi</Link>}
      </div></section>
      {canEdit&&<>
        <section className="panel"><div className="panel-header"><h2>Tahrirlash</h2></div>
          <CertificateForm action="edit" id={item}><div className="field-grid"><Fields certificate={certificate}/></div></CertificateForm>
        </section>
        <section className="panel"><details className="dialog-body"><summary>Sertifikatni bekor qilish</summary>
          <CertificateForm action="revoke" id={item}><p>Bekor qilingandan so‘ng sertifikat Student profilidan ochilmaydi.</p></CertificateForm>
        </details></section>
      </>}
    </div>;
  }
  const courses=await db.course.findMany({
    where:issue&&f.student?{groupRecords:{some:{enrollmentRecords:{some:{studentId:f.student,joinedAt:{lte:today()}}}}}}:undefined,
    select:{id:true,name:true},orderBy:{name:'asc'},
  });
  if(issue){
    const students=await db.student.findMany({where:{id:f.student||undefined,
      enrollmentRecords:{some:{joinedAt:{lte:today()},group:{courseId:f.course||undefined}}}},
      select:{id:true,firstName:true,lastName:true},orderBy:[{lastName:'asc'},{firstName:'asc'}]});
    return <div className={styles.stack}>
      <div className="page-heading"><div><h1>Sertifikat berish</h1></div><Link className="secondary-button" href="/certificates">Ro‘yxatga qaytish</Link></div>
      <section className="panel"><CertificateForm action="issue">
        <div className="field-grid">
          <label className="field">O‘quvchi<select name="studentId" required defaultValue={f.student}>
            <option value="">Tanlang</option>{students.map(student=><option key={student.id} value={student.id}>{nameOf(student)}</option>)}</select></label>
          <label className="field">Kurs<select name="courseId" required defaultValue={f.course}>
            <option value="">Tanlang</option>{courses.map(course=><option key={course.id} value={course.id}>{course.name}</option>)}</select></label>
          <Fields/>
        </div>
      </CertificateForm></section>
    </div>;
  }
  const status=query.status==='active'||query.status==='revoked'?query.status:'';
  const period=f.from||f.to?{
    gte:f.from?new Date(f.from+'T00:00:00+05:00'):undefined,
    lt:f.to?new Date(Date.parse(f.to+'T00:00:00+05:00')+86_400_000):undefined,
  }:undefined;
  const rows=await db.studentCertificate.findMany({where:{studentId:f.student||undefined,courseId:f.course||undefined,issuedAt:period,
    revokedAt:status==='active'?null:status==='revoked'?{not:null}:undefined,
    AND:f.q?f.q.split(/\s+/).map(word=>({OR:[{title:textMatch(word)},{student:{firstName:textMatch(word)}},{student:{lastName:textMatch(word)}}]})):undefined},
    select:certificateSelect,orderBy:[{issuedAt:'desc'},{id:'asc'}],skip:(f.page-1)*trackingPageSize,take:trackingPageSize+1});
  const pagination=(p:number)=>href({q:f.q,course:f.course,student:f.student,status,from:f.from??'',to:f.to??'',p:String(p)});
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>Sertifikatlar</h1></div>
      <Link className="primary-button" href={href({issue:'1',...(f.course?{course:f.course}:{}),...(f.student?{student:f.student}:{})})}>Sertifikat berish</Link>
    </div>
    <section className="panel">
      <form className={people.filters} action="/certificates">
        {f.student&&<input type="hidden" name="student" value={f.student}/>}
        <label className="search-field"><input name="q" defaultValue={f.q} placeholder="Sertifikat yoki o‘quvchi" aria-label="Qidirish" maxLength={80}/></label>
        <label>Kurs<select name="course" defaultValue={f.course}><option value="">Barchasi</option>
          {courses.map(course=><option key={course.id} value={course.id}>{course.name}</option>)}</select></label>
        <label>Holat<select name="status" defaultValue={status}><option value="">Barchasi</option><option value="active">Amalda</option>
          <option value="revoked">Bekor qilingan</option></select></label>
        <label>Sanadan <input className="date-chip" name="from" type="date" defaultValue={f.from}/></label>
        <label>Sanagacha <input className="date-chip" name="to" type="date" defaultValue={f.to}/></label>
        <button className="secondary-button">Filtrlash</button><Link className={styles.tableLink} href="/certificates">Tozalash</Link>
      </form>
      {rows.length?<EducationTable headers={['Sertifikat','O‘quvchi','Kurs','Berilgan sana','Holat']}>
        {rows.slice(0,trackingPageSize).map(row=><tr key={row.id} data-certificate={row.id}>
          <td><Link className={styles.tableLink} href={href({item:row.id})}>{row.title}</Link></td>
          <td><Link className={styles.tableLink} href={personHref('students',row.student.id,{tab:'certificates'})}>{nameOf(row.student)}</Link></td>
          <td>{row.course?.name??(row.hackEntryId?'Xakaton':'—')}</td><td>{communityDate.format(row.issuedAt)}</td>
          <td>{row.revokedAt?'Bekor qilingan':'Amalda'}</td>
        </tr>)}
      </EducationTable>:<p className="empty">Mos sertifikat topilmadi.</p>}
      {(f.page>1||rows.length>trackingPageSize)&&<nav className="toolbar" aria-label="Sahifalar">
        {f.page>1&&<Link className="secondary-button" href={pagination(f.page-1)}>Oldingi</Link>}
        <span>{f.page}-sahifa</span>{rows.length>trackingPageSize&&<Link className="secondary-button" href={pagination(f.page+1)}>Keyingi</Link>}
      </nav>}
    </section>
  </div>;
}
