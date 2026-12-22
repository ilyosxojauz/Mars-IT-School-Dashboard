import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPrisma } from '@/lib/db';
import { activeEnrollments,dashboardDay } from '@/lib/admin-operations';
import { nameOf,personHref } from '@/lib/admin-people';
import { today } from '@/lib/entities';
import { SaveForm } from '@/app/teacher/dashboard/save-form';
import styles from './admin.module.css';
import education from './education.module.css';

const statusLabels:Record<string,string>={PRESENT:'Bor',ABSENT:'Yo‘q',LATE:'Kechikkan'};
export function attendanceHref(group:string,date:string){
  return '/attendance?'+new URLSearchParams({group,date});
}
export async function AttendanceRoster({groupId,date,formTarget,embedded=false}:{
  groupId:string;date:string;formTarget:string;embedded?:boolean;
}){
  const db=getPrisma();
  const group=await db.group.findUnique({where:{id:groupId},select:{
    id:true,name:true,lessons:{where:{date},select:{id:true,title:true}},
    enrollmentRecords:{where:activeEnrollments(date),orderBy:[{student:{lastName:'asc'}},{student:{firstName:'asc'}},{id:'asc'}],select:{
      id:true,student:{select:{id:true,firstName:true,lastName:true}},
      attendanceRecords:{where:{date},select:{id:true,status:true}},
      lessonCoins:{where:{date},select:{amount:true}},
    }},
  }});
  if(!group)notFound();
  const roster=group.enrollmentRecords;
  const statuses=roster.map(record=>record.attendanceRecords[0]?.status);
  const present=statuses.filter(status=>status==='PRESENT'||status==='LATE').length;
  const absent=statuses.filter(status=>status==='ABSENT').length;
  const missing=statuses.filter(status=>!status).length;
  return <section className="panel">
    <div className="panel-header"><div><h2>{group.name}</h2><p>{group.lessons[0]?.title??'Kunlik davomat'}</p></div>
      {embedded?<Link className="secondary-button" href={attendanceHref(group.id,date)}>Davomat sahifasi</Link>:
        <Link className="secondary-button" href={personHref('groups',group.id)}>Guruh kartasi</Link>}</div>
    {embedded&&<form className="toolbar" action={formTarget}>
      <input type="hidden" name="profile" value={group.id}/><input type="hidden" name="tab" value="attendance"/>
      <label>Sana <input type="date" className="date-chip" name="date" aria-label="Davomat sanasi" defaultValue={date}/></label>
      <button className="secondary-button">Ochish</button>
    </form>}
    <div className={education.attendanceSummary}>
      <span className="badge PRESENT">{present} nafar qatnashgan</span>
      <span className="badge ABSENT">{absent} nafar yo‘q</span>
      <span className="badge">{missing} nafar hali belgilanmagan</span>
    </div>
    {roster.length?<div className="table-scroll"><table>
      <thead><tr><th>O‘quvchi</th><th>Holat</th><th>Dars uchun Coin</th><th>Amallar</th></tr></thead>
      <tbody>{roster.map(record=>{
        const mark=record.attendanceRecords[0];
        const status=mark?.status??'NONE';
        return <tr key={record.id} id={'enrollment-'+record.id} className={education.target} data-enrollment={record.id} data-attendance={status}>
          <td><Link className={styles.tableLink} href={personHref('students',record.student.id,{tab:'attendance',...(mark?{item:mark.id}:{})})}>{nameOf(record.student)}</Link></td>
          <td><span className={'badge '+status}>{statusLabels[status]??'Hali belgilanmagan'}</span></td>
          <td data-lesson-coins={record.lessonCoins[0]?.amount}>{record.lessonCoins[0]?.amount??'—'}</td>
          <td>{date<=today()?<SaveForm endpoint="/api/admin/classroom" action="attendance" context={{groupId,enrollmentId:record.id,date}}
            className={education.attendanceForm}>
            <button className="secondary-button" name="status" value="PRESENT" aria-pressed={status==='PRESENT'}>Bor</button>
            <button className="secondary-button" name="status" value="ABSENT" aria-pressed={status==='ABSENT'}>Yo‘q</button>
          </SaveForm>:'Dars kuni ochiladi'}</td>
        </tr>;
      })}</tbody>
    </table></div>:<p className="empty">Bu sanada guruhga biriktirilgan o‘quvchi yo‘q.</p>}
  </section>;
}
export async function AdminAttendance({group:groupParam,date:dateParam}:{group?:string;date?:string}){
  const groups=await getPrisma().group.findMany({select:{id:true,name:true},orderBy:{name:'asc'}});
  const selected=typeof groupParam==='string'?groups.find(group=>group.id===groupParam):groups[0];
  const date=dashboardDay(dateParam);
  return <div className={styles.stack}>
    <div className="page-heading"><div><h1>Davomat</h1><p>Guruh va sana bo‘yicha ro‘yxat.</p></div>
      <Link className="secondary-button" href={'/daily?'+new URLSearchParams({date,view:'attendance'})}>Kunlik davomat</Link></div>
    <section className="panel"><form className="toolbar" action="/attendance">
      <div className="toolbar-controls">
        <label>Guruh <select name="group" aria-label="Guruh" defaultValue={selected?.id??''} required>
          <option value="">Tanlang</option>{groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
        </select></label>
        <label>Sana <input className="date-chip" type="date" name="date" aria-label="Davomat sanasi" defaultValue={date} required/></label>
        <button className="secondary-button">Ochish</button>
      </div>
    </form></section>
    {selected?<AttendanceRoster groupId={selected.id} date={date} formTarget="/attendance"/>:<p className="empty">Davomatni ko‘rish uchun guruhni tanlang.</p>}
  </div>;
}
