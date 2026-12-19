import { notFound } from 'next/navigation';
import { Overview } from '@/components/overview';
import Link from 'next/link';
import { Management } from '@/components/management';
import { dataset,getPrisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import type { Entity } from '@/lib/entities';
import { AuthForm } from '@/components/auth-form';
import { SettingsForm } from '@/components/settings-form';
import { getSchoolSettings } from '@/lib/settings';
import { AdminAttendance } from '@/components/admin-attendance';
import { AdminCourseProfile,AdminGroupProfile,branchLink,type EducationQuery } from '@/components/admin-education';
import { isPeople,type PeopleQuery } from '@/lib/admin-people';
import { PeopleList } from '@/components/people-list';
import { PeopleProfile } from '@/components/people-profile';

const sections=['courses','groups','payments'];
export default async function Page({params,searchParams}:{
  params:Promise<{section:string}>;searchParams:Promise<PeopleQuery&EducationQuery>;
}) {
  const admin=await requireRole('ADMIN');
  const [{section},query]=await Promise.all([params,searchParams]);
  if(isPeople(section))return typeof query.profile==='string'
    ? <PeopleProfile section={section} id={query.profile} query={query}/>
    : <PeopleList section={section} query={query}/>;
  if(section==='analytics')return <Overview analytics/>;
  if(section==='attendance')return <AdminAttendance group={query.group} date={query.date}/>;
  if(section==='settings')return <>
    <div className="page-heading"><div><h1>Sozlamalar</h1><p>O‘quv markazi va administrator akkaunti.</p></div></div>
    <div className="settings-grid">
      <section className="panel">
        <div className="panel-header"><h2>O‘quv markazi</h2></div>
        <div className="dialog-body"><SettingsForm settings={await getSchoolSettings()}/></div>
      </section>
      <section className="panel">
        <div className="panel-header"><div><h2>Parolni o‘zgartirish</h2><p>{admin.username}</p></div></div>
        <div className="dialog-body"><AuthForm mode="password"/></div>
      </section>
    </div>
  </>;
  if(!sections.includes(section))notFound();
  const entity=section as Entity;
  if(typeof query.profile==='string'){
    if(section==='groups')return <AdminGroupProfile id={query.profile} query={query}/>;
    if(section==='courses')return <AdminCourseProfile id={query.profile} query={query}/>;
  }
  const debt=section==='payments'&&query.view==='debt';
  const data=await dataset();
  const branch=section==='groups'&&typeof query.branch==='string'&&query.branch.length<=160?
    await getPrisma().branch.findUnique({where:{id:query.branch},select:{id:true,name:true}}):null;
  if(branch){
    data.groups=data.groups.filter(group=>group.branchId===branch.id);
    const ids=new Set(data.groups.map(group=>group.id));
    data.enrollments=data.enrollments.filter(row=>ids.has(String(row.groupId)));
  }
  return <>
    {branch&&<div className="tabs"><Link className="secondary-button" href={branchLink(branch.id)}>{branch.name}</Link>
      <Link className="secondary-button" href="/groups">Barcha guruhlar</Link></div>}
    <Management key={[section,debt,branch?.id].join(':')} section={entity} data={data} initialView={debt?'debt':undefined}/>
  </>;
}
