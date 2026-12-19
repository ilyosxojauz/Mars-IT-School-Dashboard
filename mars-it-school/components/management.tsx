'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Eye, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { fullName, statuses, uzMoney, type Dataset, type Entity, type Row } from '@/lib/entities';
import { config, fieldText, invoiceBalance, rowLabel } from './crm-config';
import { RecordEditor,RecordModal,type EditAction } from "./record-editor";

type DialogState = {action:EditAction|'detail';row?:Row};
function Related({title,children}:{title:string;children:ReactNode[]}) {
  return <section className="detail-section"><h3>{title}</h3>{children.length?<ul className="detail-list">{children}</ul>:<p>Yozuvlar yo‘q.</p>}</section>;
}
function Detail({entity,row,data}:{entity:Entity;row:Row;data:Dataset}) {
  function link(section:'teachers'|'students'|'courses'|'groups',id:string,label:string){
    return <Link href={'/'+section+'?profile='+encodeURIComponent(id)} className="table-person">{label}</Link>;
  }
  return <>
    <Related title="Ma’lumotlar">{config[entity].fields.map(field=>{
      const target=field.source==='teachers'||field.source==='courses'||field.source==='groups'||field.source==='students'?field.source:null;
      const text=fieldText(field,row,data);
      return <li key={field.key}><b>{field.label}</b> · {target&&row[field.key]?link(target,String(row[field.key]),text):text}</li>;
    })}</Related>
    {entity==='courses'&&<Related title="Guruhlar">{data.groups.filter(group=>group.courseId===row.id).map(group=>
      <li key={group.id}>{link('groups',group.id,String(group.name))} · {group.schedule}</li>)}</Related>}
    {entity==='groups'&&<Related title="O‘quvchilar">{data.enrollments.filter(item=>item.groupId===row.id).map(enrollment=>
      <li key={enrollment.id}>{link('students',String(enrollment.studentId),fullName(data.students.find(item=>item.id===enrollment.studentId)))}
        {' · '}{enrollment.leftAt?'Chiqarilgan':'Faol'}</li>)}</Related>}
    {entity==='invoices'&&<>
      <Related title={'To‘lov tarixi · Qoldiq '+uzMoney(invoiceBalance(row,data))}>{data.payments.filter(item=>item.invoiceId===row.id).map(item=><li key={item.id}>{item.paidAt} · {uzMoney(BigInt(item.amount??0))} · {statuses[String(item.status)]}</li>)}</Related>
      <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>window.print()}><Printer size={17}/> Chop etish</button></div>
    </>}
  </>;
}

export function Management({section,data,initialGroup='',initialDate='',initialView}:{
  section:Entity;data:Dataset;initialGroup?:string;initialDate?:string;initialView?:'debt';
}) {
  const router=useRouter();
  const [entity,setEntity]=useState<Entity>(initialView==='debt'?'invoices':section);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('');
  const [dateFilter,setDateFilter]=useState(initialDate);
  const [groupFilter,setGroupFilter]=useState(initialGroup);
  const [dialog,setDialog]=useState<DialogState|null>(null);
  const [toast,setToast]=useState<{message:string;error?:boolean}|null>(null);
  const current=config[entity];
  const row=dialog?.row;
  const columns=current.fields.filter(field=>field.type!=='textarea');
  const statusField=current.fields.find(field=>field.key==='status');
  const lookup=(item:Row)=>entity==='enrollments'?String(item.groupId):String(data.enrollments.find(enrollment=>enrollment.id===item.enrollmentId)?.groupId??'');
  const shown=data[entity].filter(item=>{
    if(entity==='invoices'&&initialView==='debt'&&invoiceBalance(item,data)<=0n)return false;
    if (filter && (entity==='enrollments' ? (filter==='active')===Boolean(item.leftAt) : item.status!==filter)) return false;
    if (groupFilter&&lookup(item)!==groupFilter) return false;
    if (dateFilter&&item.date!==dateFilter) return false;
    const search=[rowLabel(entity,item,data),...columns.map(field=>fieldText(field,item,data))].join(' ').toLowerCase();
    return search.includes(query.trim().toLowerCase());
  });
  const [page,setPage]=useState(1);
  const pageSize=20;
  const maxPage=Math.max(1,Math.ceil(shown.length/pageSize));
  const activePage=Math.min(page,maxPage);
  const rows=shown.slice((activePage-1)*pageSize,activePage*pageSize);
  const open=setDialog;
  const navigate=(value:Entity)=>{setEntity(value);setQuery('');setFilter('');setPage(1);setGroupFilter('');setDateFilter('');};
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(null),3500);return ()=>clearTimeout(timer);},[toast]);

  return <>
    <div className="page-heading"><div><h1>{config[section].title}</h1><p>{config[section].subtitle}</p></div><button className="primary-button" onClick={()=>open({action:'add'})}><Plus size={19}/>{entity==='enrollments'?'O‘quvchi biriktirish':entity==='invoices'?'Hisob yaratish':'Yangi qo‘shish'}</button></div>
    {initialView&&<div className="tabs"><span className="date-chip">Qarzdor hisoblar</span>
      <Link className="secondary-button" href={'/'+section}>Filtrni tozalash</Link></div>}
    {(section==='groups'||section==='payments')&&<div className="tabs">{(section==='groups'?['groups','enrollments'] as const:['payments','invoices'] as const).map(tab=><button className="secondary-button" key={tab} aria-pressed={entity===tab} onClick={()=>navigate(tab)}>{config[tab].title}</button>)}</div>}
    <section className="panel"><div className="panel-header"><div><h2>{current.title}</h2><p>{shown.length} ta yozuv</p></div></div>
      <div className="toolbar"><div className="toolbar-controls">
        <label className="search-field"><Search size={17}/><input aria-label="Qidirish" value={query} placeholder="Qidirish..." onChange={event=>{setQuery(event.target.value);setPage(1);}}/></label>
        {(statusField||entity==='enrollments')&&<select aria-label="Holat" value={filter} onChange={event=>{setFilter(event.target.value);setPage(1);}}><option value="">Barcha holatlar</option>{(statusField?.options??['active','inactive']).map(value=><option key={value} value={value}>{statuses[value]??(value==='active'?'Faol':'Chiqarilgan')}</option>)}</select>}
        {(entity==='attendance'||entity==='enrollments')&&<select aria-label="Guruh" value={groupFilter} onChange={event=>{setGroupFilter(event.target.value);setPage(1);}}><option value="">Barcha guruhlar</option>{data.groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select>}
        {entity==='attendance'&&<input className="date-chip" type="date" aria-label="Dars sanasi" value={dateFilter} onChange={event=>{setDateFilter(event.target.value);setPage(1);}}/>}
      </div></div>
      {!shown.length?<div className="empty">Yozuvlar topilmadi.</div>:<div className="table-scroll"><table><thead><tr>{columns.map(field=><th key={field.key}>{field.label}</th>)}{entity==='groups'&&<th>Tarkib</th>}{entity==='invoices'&&<th>Qarzdorlik</th>}{entity==='enrollments'&&<th>Holat</th>}<th>Amallar</th></tr></thead>
      <tbody>{rows.map(item=><tr key={item.id} data-record={item.id}>
        {columns.map(field=><td key={field.key}>{field.key==='status'?<span className={'badge '+item.status}>{fieldText(field,item,data)}</span>:
          field.key==='name'&&(entity==='groups'||entity==='courses')?<Link className="table-person"
            href={'/'+entity+'?profile='+encodeURIComponent(item.id)}>{fieldText(field,item,data)}</Link>:fieldText(field,item,data)}</td>)}
        {entity==='groups'&&<td>{data.enrollments.filter(enrollment=>enrollment.groupId===item.id&&!enrollment.leftAt).length} / {item.capacity}</td>}
        {entity==='invoices'&&<td>{uzMoney(invoiceBalance(item,data))}</td>}
        {entity==='enrollments'&&<td><span className="badge">{item.leftAt?'Chiqarilgan':'Faol'}</span></td>}
        <td><div className="row-actions">{entity==='groups'||entity==='courses'?
          <Link className="icon-button" aria-label="Kartani ochish" href={'/'+entity+'?profile='+encodeURIComponent(item.id)}><Eye size={16}/></Link>:
          <button className="icon-button" aria-label="Batafsil" title="Batafsil" onClick={()=>open({action:'detail',row:item})}><Eye size={16}/></button>}
          <button className="icon-button" aria-label="Tahrirlash" title="Tahrirlash" onClick={()=>open({action:'edit',row:item})}><Pencil size={16}/></button>
          {(entity!=='enrollments'||!item.leftAt)&&<button className="icon-button" aria-label={entity==='enrollments'?'Guruhdan chiqarish':'O‘chirish'} title={entity==='enrollments'?'Guruhdan chiqarish':'O‘chirish'} onClick={()=>open({action:'delete',row:item})}><Trash2 size={16}/></button>}
        </div></td>
      </tr>)}</tbody></table></div>}
      {maxPage>1&&<div className="toolbar"><span>{activePage} / {maxPage} sahifa</span><div className="toolbar-controls"><button className="secondary-button" disabled={activePage===1} onClick={()=>setPage(activePage-1)}>Oldingi</button><button className="secondary-button" disabled={activePage===maxPage} onClick={()=>setPage(activePage+1)}>Keyingi</button></div></div>}
    </section>
    {dialog?.action==='detail'&&row&&<RecordModal title={rowLabel(entity,row,data)} close={()=>setDialog(null)}>
      <Detail entity={entity} row={row} data={data}/>
    </RecordModal>}
    {dialog&&dialog.action!=='detail'&&<RecordEditor entity={entity} action={dialog.action} row={row} data={data}
      close={()=>setDialog(null)}
      saved={message=>{setDialog(null);setToast({message});router.refresh();}}/>}
    {toast&&<div className={'toast '+(toast.error?'error':'')} role={toast.error?'alert':'status'}>{!toast.error&&<Check className="inline mr-2" size={16}/>} {toast.message}</div>}
  </>;
}



