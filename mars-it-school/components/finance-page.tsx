import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { editorData,nameOf,personHref } from '@/lib/admin-people';
import { statuses,today,uzMoney } from '@/lib/entities';
import { financeEnrollments,financeFilters,financeInvoice,financeOptions,financePageSize,financePrices,
  listFinanceInvoices,listFinancePayments,type FinanceQuery } from '@/lib/finance';
import { RecordAction } from './record-editor';
import { CreateInvoiceForm,FinancePaymentForm } from './finance-forms';
import { EducationTable } from './education-tracking';
import admin from './admin.module.css';
import people from './people.module.css';
import styles from './finance.module.css';

const tabs={invoices:'Hisob-fakturalar',history:'To‘lovlar tarixi',debt:'Qarzdorlik',prices:'Kurs narxlari'} as const;
type View=keyof typeof tabs;
type Filters=ReturnType<typeof financeFilters>;
const href=(params:Record<string,string>={})=>{
  const values=new URLSearchParams(Object.entries(params).filter(([,val])=>val));
  return '/payments'+(values.size?'?'+values:'');
};
const invoiceHref=(invoice:string,payment?:string)=>href({invoice,payment:payment??''});
const invoiceStatus=(balance:bigint,paid:bigint,dueDate:string,date:string)=>{
  if(balance<=0n)return <span className="badge PRESENT">To‘langan</span>;
  if(dueDate<date)return <span className="badge ABSENT">Muddati o‘tgan{paid>0n?' · Qisman to‘langan':''}</span>;
  return <span className="badge PENDING">{paid>0n?'Qisman to‘langan':'To‘lanishi kerak'}</span>;
};
function Pager({page,count,url}:{page:number;count:number;url:(page:number)=>string}){
  const max=Math.max(1,Math.ceil(count/financePageSize));
  return max>1?<nav className="toolbar" aria-label="Sahifalar">
    {page>1&&<Link className="secondary-button" href={url(page-1)}>Oldingi</Link>}
    <span>{page} / {max} sahifa</span>
    {page<max&&<Link className="secondary-button" href={url(page+1)}>Keyingi</Link>}
  </nav>:null;
}
function PriceAndBalance({due,paid,balance}:{due:bigint;paid:bigint;balance:bigint}){
  return <dl className={styles.totals}>
    <div><dt>Hisob summasi</dt><dd data-invoice-due={String(due)}>{uzMoney(due)}</dd></div>
    <div><dt>Tasdiqlangan to‘lov</dt><dd data-invoice-paid={String(paid)}>{uzMoney(paid)}</dd></div>
    <div><dt>Qolgan qarz</dt><dd data-invoice-balance={String(balance)}>{uzMoney(balance)}</dd></div>
  </dl>;
}
async function Invoice({id,payment}:{id:string;payment?:string}){
  const invoice=await financeInvoice(id);
  if(!invoice)notFound();
  const selected=payment?invoice.paymentRecords.find(row=>row.id===payment):undefined;
  if(payment&&!selected)notFound();
  const {student,group}=invoice.enrollment;
  const due=BigInt(invoice.amountDue.toFixed(0));
  const paid=invoice.paymentRecords.reduce((sum,row)=>row.status==='CONFIRMED'?sum+BigInt(row.amount.toFixed(0)):sum,0n);
  const balance=due-paid;
  const date=today();
  const editRow={id,enrollmentId:invoice.enrollmentId,period:invoice.period,amountDue:String(due),dueDate:invoice.dueDate};
  const editor=editorData({enrollments:[{id:invoice.enrollmentId,studentId:student.id,groupId:group.id}],
    students:[student],groups:[{id:group.id,name:group.name}]});
  return <div className={admin.stack}>
    <div className="page-heading"><div><h1>Hisob-faktura</h1><p>{invoice.period} · {group.course.name}</p></div>
      <div className={styles.toolbar}>
        <Link className="secondary-button" href={href({student:student.id})}>O‘quvchi hisoblari</Link>
        <RecordAction entity="invoices" action="edit" row={editRow} data={editor} defaults={{enrollmentId:invoice.enrollmentId}}
          label="Hisob-fakturani tahrirlash"><Pencil size={16}/> Tahrirlash</RecordAction>
      </div>
    </div>
    <section className="panel" data-record={id}><div className={people.detail}>
      <div className={styles.line}>
        <Link className={admin.tableLink} href={personHref('students',student.id,{tab:'payments'})}>{nameOf(student)}</Link>
        <Link className={admin.tableLink} href={personHref('groups',group.id)}>{group.name}</Link>
        {group.branch&&<Link className={admin.tableLink} href={'/branches?branch='+encodeURIComponent(group.branch.id)}>{group.branch.name}</Link>}
      </div>
      <dl className={people.profileMeta}>
        <div><dt>Kurs</dt><dd><Link className={admin.tableLink} href={personHref('courses',group.course.id,{group:group.id})}>{group.course.name}</Link></dd></div>
        <div><dt>Hisob davri</dt><dd>{invoice.period}</dd></div>
        <div><dt>To‘lov muddati</dt><dd>{invoice.dueDate}</dd></div>
        <div><dt>Holat</dt><dd>{invoiceStatus(balance,paid,invoice.dueDate,date)}</dd></div>
      </dl>
      <PriceAndBalance due={due} paid={paid} balance={balance}/>
    </div></section>
    {(balance>0n||selected)&&<section className="panel" id="payment-form">
      <div className="panel-header"><h2>{selected?'To‘lovni tahrirlash':'To‘lov kiritish'}</h2>
        {selected&&<Link className="secondary-button" href={invoiceHref(id)}>Hisobga qaytish</Link>}</div>
      <FinancePaymentForm key={selected?.id??id} invoiceId={id} date={date} balance={String(balance)}
        payment={selected?{...selected,amount:selected.amount.toFixed(0)}:undefined}/>
    </section>}
    <section className="panel"><div className="panel-header"><h2>To‘lovlar tarixi</h2></div>
      {invoice.paymentRecords.length?<EducationTable headers={['Sana','Summa','Usul','Holat','Amal']}>
        {invoice.paymentRecords.map(row=><tr key={row.id} data-payment={row.id}>
          <td>{row.paidAt}</td><td>{uzMoney(BigInt(row.amount.toFixed(0)))}</td><td>{statuses[row.method]??row.method}</td>
          <td><span className={'badge '+row.status}>{statuses[row.status]??row.status}</span></td>
          <td><Link className={admin.tableLink} href={invoiceHref(id,row.id)+'#payment-form'}>Tahrirlash</Link></td>
        </tr>)}
      </EducationTable>:<p className="empty">Bu hisobga to‘lov kiritilmagan.</p>}
    </section>
  </div>;
}

async function FilterForm({view,f}:{view:View;f:Filters}){
  const [branches,groups,students]=await financeOptions();
  const states=view==='history'?{CONFIRMED:'Tasdiqlangan',PENDING:'Kutilmoqda'}:
    view==='debt'?{UNPAID:'To‘lanmagan',PARTIAL:'Qisman to‘langan',OVERDUE:'Muddati o‘tgan'}:
    {PAID:'To‘langan',UNPAID:'To‘lanmagan',PARTIAL:'Qisman to‘langan',OVERDUE:'Muddati o‘tgan'};
  return <form className={people.filters} action="/payments">
    <input type="hidden" name="view" value={view}/>
    {f.course&&<input type="hidden" name="course" value={f.course}/>}
    <label className="search-field"><input name="q" aria-label="Qidirish" placeholder={view==='prices'?'Kurs nomi':'O‘quvchi, kurs yoki davr'}
      maxLength={80} defaultValue={f.q}/></label>
    <label>Filial<select name="branch" defaultValue={f.branch}><option value="">Barchasi</option>
      {branches.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
    <label>Guruh<select name="group" defaultValue={f.group}><option value="">Barchasi</option>
      {groups.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
    <label>O‘quvchi<select name="student" defaultValue={f.student}><option value="">Barchasi</option>
      {students.map(row=><option key={row.id} value={row.id}>{nameOf(row)}</option>)}</select></label>
    {view!=='prices'&&<>
      <label>Holat<select name="status" defaultValue={f.status}><option value="">Barchasi</option>
        {Object.entries(states).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>{view==='history'?'To‘lov sanasidan':'Muddat boshidan'}
        <input className="date-chip" name="from" type="date" defaultValue={f.from}/></label>
      <label>{view==='history'?'To‘lov sanasigacha':'Muddat oxirigacha'}
        <input className="date-chip" name="to" type="date" defaultValue={f.to}/></label>
    </>}
    <button className="secondary-button">Filtrlash</button>
    <Link className={admin.tableLink} href={href({view})}>Tozalash</Link>
  </form>;
}
async function BillingOptions({f,date}:{f:Filters;date:string}){
  const rows=await financeEnrollments(f);
  if(!f.student)return null;
  return <section className="panel"><div className="panel-header"><div><h2>O‘quvchining kurslari</h2>
    <p>{date.slice(0,7)} davri uchun kurs narxi va hisoblar</p></div></div>
    {rows.length?<><EducationTable headers={['Kurs','Guruh','Oylik narx','Joriy oy hisobi']}>
      {rows.map(row=><tr key={row.id}>
        <td><Link className={admin.tableLink} href={personHref('courses',row.group.course.id,{group:row.group.id})}>{row.group.course.name}</Link></td>
        <td>{row.group.name}{row.leftAt?' · Arxiv':''}</td>
        <td>{uzMoney(BigInt(row.group.course.monthlyPrice.toFixed(0)))}</td>
        <td>{row.invoiceRecords[0]?<Link className={admin.tableLink} href={invoiceHref(row.invoiceRecords[0].id)}>Hisobni ochish</Link>:'Hisob yaratilmagan'}</td>
      </tr>)}
    </EducationTable>
    <details className="dialog-body"><summary>Hisob-faktura yaratish</summary>
      <CreateInvoiceForm key={f.student+':'+f.group} date={date} options={rows.map(row=>({
        id:row.id,group:row.group.name,course:row.group.course.name,price:row.group.course.monthlyPrice.toFixed(0),leftAt:row.leftAt,
      }))}/>
    </details></>:<p className="empty">Filtrga mos kurs a’zoligi topilmadi.</p>}
  </section>;
}
async function Invoices({view,f,pageUrl,date}:{view:'invoices'|'debt';f:Filters;pageUrl:(p:number)=>string;date:string}){
  const {rows,summary,page}=await listFinanceInvoices(f,view==='debt');
  return <>
    {view==='invoices'&&!f.student&&<p className={styles.fieldNote}>Yangi hisob yaratish uchun o‘quvchini filtrdan tanlang.</p>}
    {view==='invoices'&&<BillingOptions f={f} date={date}/>}
    <section className="panel">
      <div className="panel-header"><div><h2>{view==='debt'?'Qarzdor hisoblar':'Hisob-fakturalar'}</h2><p>{summary.count} ta hisob</p></div>
        <span className="date-chip">Jami qarzdorlik <strong data-finance-debt={summary.debt}>{uzMoney(BigInt(summary.debt))}</strong></span></div>
      {rows.length?<EducationTable headers={['O‘quvchi','Kurs va guruh','Davr','Muddat','Hisob','To‘langan','Qoldiq','Holat','Amal']}>
        {rows.map(row=><tr key={row.id} data-record={row.id}>
          <td><Link className={admin.tableLink} href={href({view,student:row.studentId})}>{row.studentName}</Link></td>
          <td><div className={styles.notes}><Link className={admin.tableLink} href={personHref('courses',row.courseId,{group:row.groupId})}>{row.courseName}</Link>
            <Link href={personHref('groups',row.groupId)}>{row.groupName}</Link>{row.branchName&&<small>{row.branchName}</small>}</div></td>
          <td><Link className={admin.tableLink} href={invoiceHref(row.id)}>{row.period}</Link></td><td>{row.dueDate}</td>
          <td>{uzMoney(BigInt(row.due))}</td><td>{uzMoney(BigInt(row.paid))}</td><td>{uzMoney(BigInt(row.balance))}</td>
          <td>{invoiceStatus(BigInt(row.balance),BigInt(row.paid),row.dueDate,date)}</td>
          <td><Link className={admin.tableLink} href={invoiceHref(row.id)+(BigInt(row.balance)>0n?'#payment-form':'')}>
            {BigInt(row.balance)>0n?'To‘lov kiritish':'Hisobni ochish'}</Link></td>
        </tr>)}
      </EducationTable>:<p className="empty">Filtrga mos hisob-faktura yo‘q.</p>}
      <Pager page={page} count={summary.count} url={pageUrl}/>
    </section>
  </>;
}
async function Payments({f,pageUrl}:{f:Filters;pageUrl:(p:number)=>string}){
  const {rows,count,page,total}=await listFinancePayments(f);
  return <section className="panel"><div className="panel-header"><div><h2>To‘lovlar tarixi</h2><span>{count} ta to‘lov</span></div>
    <span className="date-chip">Jami <strong data-finance-total={total}>{uzMoney(BigInt(total))}</strong></span></div>
    {rows.length?<EducationTable headers={['Sana','O‘quvchi','Kurs','Guruh','Davr','Summa','Usul','Holat']}>
      {rows.map(row=><tr key={row.id} data-payment={row.id}>
        <td><Link className={admin.tableLink} href={invoiceHref(row.invoiceId,row.id)}>{row.paidAt}</Link></td>
        <td>{nameOf(row.invoice.enrollment.student)}</td><td>{row.invoice.enrollment.group.course.name}</td>
        <td>{row.invoice.enrollment.group.name}</td><td><Link className={admin.tableLink} href={invoiceHref(row.invoiceId)}>{row.invoice.period}</Link></td>
        <td>{uzMoney(BigInt(row.amount.toFixed(0)))}</td><td>{statuses[row.method]??row.method}</td>
        <td><span className={'badge '+row.status}>{statuses[row.status]??row.status}</span></td>
      </tr>)}
    </EducationTable>:<p className="empty">Filtrga mos to‘lov yo‘q.</p>}
    <Pager page={page} count={count} url={pageUrl}/>
  </section>;
}
async function Prices({f,pageUrl}:{f:Filters;pageUrl:(p:number)=>string}){
  const {rows,count,page}=await financePrices(f);
  return <section className="panel"><div className="panel-header"><h2>Kurs narxlari</h2><Link className="secondary-button" href="/courses">Kurslar</Link></div>
    {rows.length?<EducationTable headers={['Kurs','Oylik narx','Davomiylik','Guruhlar','Amal']}>{rows.map(row=><tr key={row.id}>
      <td><Link className={admin.tableLink} href={personHref('courses',row.id)}>{row.name}</Link></td>
      <td>{uzMoney(BigInt(row.monthlyPrice.toFixed(0)))}</td><td>{row.duration} oy</td><td>{row._count.groupRecords}</td>
      <td><RecordAction entity="courses" action="edit" label="Kurs narxini tahrirlash" className="icon-button" data={editorData()}
        row={{id:row.id,name:row.name,description:row.description,duration:row.duration,monthlyPrice:row.monthlyPrice.toFixed(0)}}>
        <Pencil size={16}/>
      </RecordAction></td>
    </tr>)}</EducationTable>:<p className="empty">Filtrga mos kurs yo‘q.</p>}
    <Pager page={page} count={count} url={pageUrl}/>
  </section>;
}

export function FinancePage({query}:{query:FinanceQuery}){
  if(typeof query.invoice==='string'&&query.invoice.length<=160){
    return <Invoice id={query.invoice} payment={typeof query.payment==='string'&&query.payment.length<=160?query.payment:undefined}/>;
  }
  const view:View=typeof query.view==='string'&&Object.hasOwn(tabs,query.view)?query.view as View:'invoices';
  const f=financeFilters(query),date=today();
  const scope={branch:f.branch,group:f.group,student:f.student,course:f.course};
  const pageUrl=(p:number)=>href({view,...scope,q:f.q,status:f.status,from:f.from??'',to:f.to??'',p:String(p)});
  return <div className={admin.stack}>
    <div className="page-heading"><div><h1>To‘lovlar</h1><p>Hisob-fakturalar, to‘lovlar va kurs narxlari.</p></div></div>
    <nav className={`${styles.tabs} panel`} aria-label="Moliya bo‘limlari">
      {Object.entries(tabs).map(([key,label])=><Link key={key} href={href({view:key,...scope})} aria-current={key===view?'page':undefined}>{label}</Link>)}
    </nav>
    <section className="panel"><FilterForm view={view} f={f}/></section>
    {view==='history'?<Payments f={f} pageUrl={pageUrl}/>:view==='prices'?<Prices f={f} pageUrl={pageUrl}/>:
      <Invoices key={view} view={view} f={f} pageUrl={pageUrl} date={date}/>}
  </div>;
}
