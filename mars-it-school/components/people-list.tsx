import Link from 'next/link';
import { Eye,KeyRound,Pencil,Plus,Search,Trash2 } from 'lucide-react';
import { listPeople,editorData,nameOf,normalizePeopleQuery,parentOptions,peoplePageSize,personHref,type PeopleQuery,type PeopleSection } from '@/lib/admin-people';
import type { Row } from '@/lib/entities';
import { AvatarThumb } from '@/app/student/avatar-thumb';
import { readAvatar } from '@/lib/student-avatar';
import { config } from './crm-config';
import { RecordAction } from './record-editor';
import styles from './admin.module.css';
import people from './people.module.css';

const personName={students:'O‘quvchi',teachers:'Ustoz',parents:'Ota-ona'};
export async function PeopleList({section,query}:{section:PeopleSection;query:PeopleQuery}){
  const filters=normalizePeopleQuery(query);
  const [result,parents]=await Promise.all([listPeople(section,filters),section==='students'?parentOptions():[]]);
  const data=editorData({parents});
  const base='/'+section;
  const maxPage=Math.max(1,Math.ceil(result.total/peoplePageSize));
  const link=(page:number)=>{
    const values={q:filters.q,group:filters.group,branch:filters.branch,course:filters.course,
      status:filters.status||filters.withChildren,account:filters.account,date:filters.rawDate,p:String(page)};
    return base+'?'+new URLSearchParams(Object.entries(values).filter(([,value])=>value));
  };
  const hasFilters=Boolean(filters.q||filters.group||filters.branch||filters.course||filters.status||filters.withChildren||filters.account);
  const groupNames=(groups:{id:string;name:string}[])=>groups.length?
    <div className={people.inlineLinks}>{groups.map(group=><Link className={styles.tableLink} key={group.id} href={personHref('groups',group.id)}>{group.name}</Link>)}</div>:'—';
  const actions=(row:Row,username?:string)=> <div className="row-actions">
    <Link className="icon-button" href={personHref(section,row.id)} aria-label="Profilni ochish" title="Profilni ochish"><Eye size={16}/></Link>
    <RecordAction entity={section} action="edit" row={row} data={data} label="Tahrirlash" className="icon-button"><Pencil size={16}/></RecordAction>
    {section!=='parents'&&<RecordAction entity={section} action="account" row={row} data={data} username={username}
      label={username?'Parolni qayta o‘rnatish':'Akkaunt yaratish'} className="icon-button"><KeyRound size={16}/></RecordAction>}
    <RecordAction entity={section} action="delete" row={row} data={data} label="O‘chirish" className="icon-button"><Trash2 size={16}/></RecordAction>
  </div>;
  return <div className={styles.stack}>
    <header className="page-heading"><div><h1>{config[section].title}</h1><p>{config[section].subtitle}</p></div>
      <RecordAction entity={section} action="add" data={data} label={personName[section]+' qo‘shish'} className="primary-button">
        <Plus size={17} aria-hidden/> {personName[section]} qo‘shish
      </RecordAction>
    </header>
    <section className="panel">
      <form className={people.filters} action={base}>
        {filters.rawDate&&<input type="hidden" name="date" value={filters.date}/>}
        <label className="search-field"><Search size={17} aria-hidden/><input name="q" aria-label="Ism yoki aloqa bo‘yicha qidirish"
          placeholder={section==='parents'?'Ism, aloqa yoki farzand':'Ism, aloqa yoki login'} maxLength={80} defaultValue={filters.q}/></label>
        {section==='students'&&<label>Holat<select name="status" defaultValue={filters.status}>
          <option value="">Barcha holatlar</option><option value="active">Faol</option><option value="inactive">Faol guruhsiz</option>
        </select></label>}
        {section!=='parents'&&<>
          <label>Filial<select name="branch" defaultValue={filters.branch}><option value="">Barcha filiallar</option>
            {result.branches.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Guruh<select name="group" defaultValue={filters.group}><option value="">Barcha guruhlar</option>
            {result.groups.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Kurs<select name="course" defaultValue={filters.course}><option value="">Barcha kurslar</option>
            {result.courses.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Akkaunt<select name="account" defaultValue={filters.account}><option value="">Barcha akkauntlar</option>
            <option value="has">Akkaunti bor</option><option value="none">Akkaunti yo‘q</option></select></label>
        </>}
        {section==='parents'&&<label>Farzandlar<select name="status" defaultValue={filters.withChildren}>
          <option value="">Barchasi</option><option value="with-children">Farzandi biriktirilgan</option><option value="without-children">Farzandi biriktirilmagan</option>
        </select></label>}
        <button className="secondary-button">Filtrlash</button>
        {hasFilters&&<Link className={styles.tableLink} href={base}>Tozalash</Link>}
      </form>
      <div className="panel-header"><strong>{result.total} ta yozuv</strong></div>
      {!result.rows.length?<p className="empty">Filtrga mos yozuv topilmadi.</p>:
        <div className="table-scroll"><table><thead><tr>
          <th>Ism-familiya</th><th>Aloqa</th>
          {result.section==='students'?<><th>Ota-ona</th><th>Faol guruhlar</th><th>Holat</th></>:
            result.section==='teachers'?<><th>Mutaxassislik</th><th>Guruhlar</th></>:<th>Farzandlar</th>}
          <th>Amallar</th>
        </tr></thead><tbody>
          {result.section==='students'?result.rows.map(row=><tr key={row.id} data-record={row.id}>
            <td><Link className="table-person" href={personHref('students',row.id)}>
              <AvatarThumb size={31} avatar={readAvatar(row.profile?.avatar,row.avatarProduct?.tone)}/>
              <span>{nameOf(row)}{row.user&&<small className={people.cellNote}>{row.user.username}</small>}</span>
            </Link></td>
            <td>{row.phone||'—'}</td>
            <td><Link className={styles.tableLink} href={personHref('parents',row.parent.id)}>{nameOf(row.parent)}</Link></td>
            <td>{groupNames(row.enrollmentRecords.map(item=>item.group))}</td>
            <td><span className={row.enrollmentRecords.length?'badge PRESENT':'badge'}>{row.enrollmentRecords.length?'Faol':'Faol guruhsiz'}</span></td>
            <td>{actions({id:row.id,firstName:row.firstName,lastName:row.lastName,phone:row.phone,parentId:row.parent.id},row.user?.username)}</td>
          </tr>):result.section==='teachers'?result.rows.map(row=><tr key={row.id} data-record={row.id}>
            <td><Link className={styles.tableLink} href={personHref('teachers',row.id)}>{nameOf(row)}</Link>
              {row.user&&<small className={people.cellNote}>{row.user.username}</small>}</td>
            <td>{row.phone||'—'}{row.email&&<small className={people.cellNote}>{row.email}</small>}</td>
            <td>{row.specialty}</td><td>{groupNames(row.groupRecords)}</td>
            <td>{actions({id:row.id,firstName:row.firstName,lastName:row.lastName,phone:row.phone,email:row.email,specialty:row.specialty},row.user?.username)}</td>
          </tr>):result.rows.map(row=><tr key={row.id} data-record={row.id}>
            <td><Link className={styles.tableLink} href={personHref('parents',row.id)}>{nameOf(row)}</Link></td>
            <td>{row.phone||'—'}{row.email&&<small className={people.cellNote}>{row.email}</small>}</td>
            <td>{row.studentRecords.length?<div className={people.inlineLinks}>{row.studentRecords.map(child=>
              <Link className={styles.tableLink} key={child.id} href={personHref('students',child.id)}>{nameOf(child)}</Link>)}</div>:'—'}</td>
            <td>{actions({id:row.id,firstName:row.firstName,lastName:row.lastName,phone:row.phone,email:row.email})}</td>
          </tr>)}
        </tbody></table></div>}
      {maxPage>1&&<nav className="toolbar" aria-label="Sahifalar">
        {result.page>1&&<Link className="secondary-button" href={link(result.page-1)}>Oldingi</Link>}
        <span>{result.page} / {maxPage} sahifa</span>
        {result.page<maxPage&&<Link className="secondary-button" href={link(result.page+1)}>Keyingi</Link>}
      </nav>}
    </section>
  </div>;
}
