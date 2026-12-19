import Link from 'next/link';
import { AdminBranchForm,AssignBranchForm } from '@/components/admin-rewards';
import { requireRole } from '@/lib/session';
import { getPrisma } from '@/lib/db';

export default async function AdminBranches({searchParams}:{searchParams:Promise<{branch?:string}>}) {
  await requireRole('ADMIN');
  const db=getPrisma();
  const [branches,groups,query]=await Promise.all([
    db.branch.findMany({orderBy:{name:'asc'}}),
    db.group.findMany({orderBy:{name:'asc'},select:{id:true,name:true,branchId:true}}),
    searchParams,
  ]);
  const selected=typeof query.branch==='string'?branches.find(branch=>branch.id===query.branch):undefined;
  const visible=selected?groups.filter(group=>group.branchId===selected.id):groups;
  return <><div className="page-heading"><div><h1>Filiallar</h1>
    <p>Filiallarni yarating va guruhlarni biriktiring.</p></div></div>
    <div className="settings-grid">
      <section className="panel"><div className="panel-header"><h2>Filiallar ro‘yxati</h2></div>
        <AdminBranchForm/>
        {branches.map(branch=><details className="dialog-body" key={branch.id} id={'branch-'+branch.id}
          open={query.branch===branch.id?true:undefined}><summary>{branch.name}</summary>
          <AdminBranchForm key={branch.name} branch={branch}/>
          <Link className="secondary-button" href={'/groups?'+new URLSearchParams({branch:branch.id})}>Filial guruhlari</Link>
        </details>)}
      </section>
      <section className="panel"><div className="panel-header"><h2>{selected?selected.name+' guruhlari':'Guruhlar'}</h2>
        {selected&&<Link className="secondary-button" href="/branches">Barcha guruhlar</Link>}</div>
        {visible.length?visible.map(group=><details className="dialog-body" key={group.id}>
          <summary><Link className="table-person" href={'/groups?profile='+encodeURIComponent(group.id)}>{group.name}</Link></summary>
          <AssignBranchForm key={group.id+':'+group.branchId} group={group} branches={branches}/>
        </details>):<p className="empty">Guruhlar hali yo‘q.</p>}
      </section>
    </div>
  </>;
}
