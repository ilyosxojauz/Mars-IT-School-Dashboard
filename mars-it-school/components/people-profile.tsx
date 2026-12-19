import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { KeyRound,Pencil,Plus,UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { getPrisma } from '@/lib/db';
import { currentlyEnrolled,editorData,nameOf,parentOptions,parentPerson,personHref,studentPerson,teacherPerson,type PeopleQuery,type PeopleSection } from '@/lib/admin-people';
import { today } from '@/lib/entities';
import { AvatarThumb } from '@/app/student/avatar-thumb';
import { readAvatar } from '@/lib/student-avatar';
import { RecordAction } from './record-editor';
import { StudentRecordTab,studentTabs,type StudentTab } from './student-record-tab';
import base from '@/app/student/student.module.css';
import styles from './admin.module.css';
import people from './people.module.css';

type Student=NonNullable<Awaited<ReturnType<typeof studentPerson>>>;
export const personDate=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',dateStyle:'medium'});

export function ProfileLink({section,id,children}:{section:PeopleSection|'groups'|'courses';id:string;children:ReactNode}){
  return <Link className={styles.tableLink} href={personHref(section,id)}>{children}</Link>;
}
function BranchLink({branch}:{branch:{id:string;name:string}}){
  return <Link className={styles.tableLink}
    href={'/branches?branch='+encodeURIComponent(branch.id)+'#branch-'+encodeURIComponent(branch.id)}>{branch.name}</Link>;
}
function Contact({phone,email}:{phone:string|null;email?:string|null}){
  return <dl className={people.profileMeta}>
    <div><dt>Telefon</dt><dd>{phone?<a className={styles.tableLink} href={'tel:'+phone.replace(/[^+0-9]/g,'')}>{phone}</a>:'—'}</dd></div>
    {email!==undefined&&<div><dt>Email</dt><dd>{email?<a className={styles.tableLink} href={'mailto:'+email}>{email}</a>:'—'}</dd></div>}
  </dl>;
}
function Identity({name,role,section,avatar,children}:{name:string;role:string;section:PeopleSection;avatar?:ReactNode;children?:ReactNode}){
  return <header className={`${base.card} ${people.profileHeader}`}>
    <div className={people.identity}>{avatar??<UserRound size={38} aria-hidden/>}
      <div><p className={people.small}>{role}</p><h1>{name}</h1></div>
      <Link className="secondary-button" href={'/'+section}>Ro‘yxatga qaytish</Link>
    </div>
    {children}
  </header>;
}
function StudentGroups({student,date}:{student:Student;date:string}){
  const groups=student.enrollmentRecords.filter(item=>currentlyEnrolled(item,date)).map(item=>item.group);
  const uniqueTeachers=[...new Map(groups.map(group=>[group.teacher.id,group.teacher])).values()];
  const branches=[...new Map(groups.flatMap(group=>group.branch?[[group.branch.id,group.branch] as const]:[])).values()];
  return <dl className={people.profileMeta}>
    <div><dt>Holat</dt><dd><span className={groups.length?'badge PRESENT':'badge'}>{groups.length?'Faol':'Faol guruhsiz'}</span></dd></div>
    <div><dt>Filial</dt><dd>{branches.length?branches.map(branch=><BranchLink key={branch.id} branch={branch}/>):'—'}</dd></div>
    <div><dt>Guruhlar</dt><dd>{groups.length?groups.map(group=><ProfileLink key={group.id} section="groups" id={group.id}>{group.name}</ProfileLink>):'—'}</dd></div>
    <div><dt>Ustozlar</dt><dd>{uniqueTeachers.length?uniqueTeachers.map(teacher=><ProfileLink key={teacher.id} section="teachers" id={teacher.id}>{nameOf(teacher)}</ProfileLink>):'—'}</dd></div>
  </dl>;
}
async function StudentProfile({id,query}:{id:string;query:PeopleQuery}){
  const [student,parents]=await Promise.all([studentPerson(id),parentOptions()]);
  if(!student)notFound();
  const tab:StudentTab=typeof query.tab==='string'&&Object.hasOwn(studentTabs,query.tab)?query.tab as StudentTab:'overview';
  const date=today();
  const name=nameOf(student);
  const row={id,firstName:student.firstName,lastName:student.lastName,phone:student.phone,parentId:student.parentId};
  const data=editorData({parents});
  const username=student.user?.username;
  const existingGroups=student.enrollmentRecords.filter(item=>!item.leftAt).map(item=>item.group.id);
  const options=tab==='groups'||tab==='overview'?await getPrisma().group.findMany({
    where:{id:{notIn:existingGroups}},select:{id:true,name:true},orderBy:{name:'asc'},
  }):[];
  const avatar=student.profile?.photo?
    <Image width={72} height={72} unoptimized alt="" src={'/api/admin/student-photo/'+encodeURIComponent(id)}/>:
    <AvatarThumb avatar={readAvatar(student.profile?.avatar,student.avatarProduct?.tone)} size={72}/>;
  return <div className={styles.stack} data-profile={id}>
    <Identity name={name} section="students" role="O‘quvchi" avatar={avatar}>
      <StudentGroups student={student} date={date}/>
      <div className="row-actions">
        <RecordAction entity="students" action="edit" row={row} data={data} label="Tahrirlash"><Pencil size={16}/> Tahrirlash</RecordAction>
        <RecordAction entity="students" action="account" row={row} data={data} username={username}
          label={username?'Parolni qayta o‘rnatish':'Akkaunt yaratish'}><KeyRound size={16}/> {username?'Parolni qayta o‘rnatish':'Akkaunt yaratish'}</RecordAction>
        {options.length>0&&<RecordAction entity="enrollments" action="add" data={editorData({students:[row],groups:options})}
          defaults={{studentId:id}} label="Guruhga biriktirish" className="primary-button"><Plus size={16}/> Guruhga biriktirish</RecordAction>}
      </div>
    </Identity>
    <nav className={`${base.card} ${people.tabs}`} aria-label="O‘quvchi profili">
      {Object.entries(studentTabs).map(([key,label])=><Link key={key} aria-current={key===tab?'page':undefined}
        href={personHref('students',id,{tab:key})}>{label}</Link>)}
    </nav>
    <section className="panel" aria-label={studentTabs[tab]}>
      {tab==='overview'?<div className={people.detail}>
        <Contact phone={student.phone}/>
        <dl className={people.profileMeta}>
          <div><dt>Login</dt><dd>{username??'Akkaunt ochilmagan'}</dd></div>
          <div><dt>Ro‘yxatga olingan sana</dt><dd>{personDate.format(student.createdAt)}</dd></div>
          <div><dt>Ota-ona</dt><dd><ProfileLink section="parents" id={student.parent.id}>{nameOf(student.parent)}</ProfileLink></dd></div>
        </dl>
        {student.profile?.bio&&<div><h2>Bio</h2><p>{student.profile.bio}</p></div>}
      </div>:tab==='parent'?<div className={people.detail}>
        <h2><ProfileLink section="parents" id={student.parent.id}>{nameOf(student.parent)}</ProfileLink></h2>
        <Contact phone={student.parent.phone} email={student.parent.email}/>
      </div>:<StudentRecordTab student={student} tab={tab} query={query} date={date}/>}
    </section>
  </div>;
}
async function TeacherProfile({id}:{id:string}){
  const teacher=await teacherPerson(id);
  if(!teacher)notFound();
  const {firstName,lastName,phone,email,specialty}=teacher;
  const row={id,firstName,lastName,phone,email,specialty},data=editorData();
  const username=teacher.user?.username;
  return <div className={styles.stack} data-profile={id}>
    <Identity name={nameOf(teacher)} section="teachers" role="Ustoz">
      <Contact phone={phone} email={email}/>
      <dl className={people.profileMeta}>
        <div><dt>Mutaxassislik</dt><dd>{specialty}</dd></div>
        <div><dt>Login</dt><dd>{username??'Akkaunt ochilmagan'}</dd></div>
      </dl>
      <div className="row-actions"><RecordAction entity="teachers" action="edit" row={row} data={data} label="Tahrirlash"><Pencil size={16}/> Tahrirlash</RecordAction>
        <RecordAction entity="teachers" action="account" row={row} data={data} username={username}
          label={username?'Parolni qayta o‘rnatish':'Akkaunt yaratish'}><KeyRound size={16}/> {username?'Parolni qayta o‘rnatish':'Akkaunt yaratish'}</RecordAction></div>
    </Identity>
    <section className="panel"><div className="panel-header"><h2>Guruhlar, kurslar va jadval</h2></div>
      {teacher.groupRecords.length?<div className="table-scroll"><table><thead><tr><th>Guruh</th><th>Kurs</th><th>Filial</th><th>Dars jadvali</th></tr></thead>
        <tbody>{teacher.groupRecords.map(group=><tr key={group.id}>
          <td><ProfileLink section="groups" id={group.id}>{group.name}</ProfileLink></td>
          <td><ProfileLink section="courses" id={group.course.id}>{group.course.name}</ProfileLink></td>
          <td>{group.branch?<BranchLink branch={group.branch}/>:'—'}</td><td>{group.schedule}</td>
        </tr>)}</tbody></table></div>:<p className="empty">Ustozga guruh biriktirilmagan.</p>}
    </section>
  </div>;
}

async function ParentProfile({id}:{id:string}){
  const parent=await parentPerson(id);
  if(!parent)notFound();
  const {firstName,lastName,phone,email}=parent;
  return <div className={styles.stack} data-profile={id}>
    <Identity name={nameOf(parent)} section="parents" role="Ota-ona">
      <Contact phone={phone} email={email}/>
      <div><RecordAction entity="parents" action="edit" row={{id,firstName,lastName,phone,email}} data={editorData()} label="Tahrirlash">
        <Pencil size={16}/> Tahrirlash</RecordAction></div>
    </Identity>
    <section className="panel"><div className="panel-header"><h2>Farzandlar</h2><span>{parent.studentRecords.length} nafar</span></div>
      {parent.studentRecords.length?<div className="table-scroll"><table><thead><tr><th>O‘quvchi</th><th>Telefon</th><th>Faol guruhlar</th></tr></thead>
        <tbody>{parent.studentRecords.map(child=><tr key={child.id}><td><ProfileLink section="students" id={child.id}>{nameOf(child)}</ProfileLink></td>
          <td>{child.phone||'—'}</td><td><div className={people.inlineLinks}>{child.enrollmentRecords.length?child.enrollmentRecords.map(({group})=>
            <ProfileLink key={group.id} section="groups" id={group.id}>{group.name}</ProfileLink>):'—'}</div></td></tr>)}</tbody>
      </table></div>:<p className="empty">Ota-onaga farzand biriktirilmagan.</p>}
    </section>
  </div>;
}

export function PeopleProfile({section,id,query}:{section:PeopleSection;id:string;query:PeopleQuery}){
  if(!id||id.length>160)notFound();
  if(section==='students')return <StudentProfile id={id} query={query}/>;
  if(section==='teachers')return <TeacherProfile id={id}/>;
  return <ParentProfile id={id}/>;
}
