import Link from 'next/link';
import { AnnouncementForm,ServiceButton } from '@/components/service-actions';
import { requireRole } from '@/lib/session';
import { getPrisma } from '@/lib/db';
import { communityDate } from '@/lib/community-rules';

export default async function Announcements({searchParams}:{searchParams:Promise<{p?:string}>}){
  await requireRole('ADMIN');
  const query=await searchParams;
  const page=typeof query.p==='string'&&/^\d{1,4}$/.test(query.p)?Math.max(1,Number(query.p)):1;
  const db=getPrisma();
  const [groups,branches,posts]=await Promise.all([
    db.group.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.branch.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.schoolAnnouncement.findMany({orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*20,take:21,
      include:{_count:{select:{recipients:true}}}}),
  ]);
  return <>
    <div className="page-heading"><div><h1>Admin e’lonlari</h1><p>Markaz, filial yoki guruh o‘quvchilariga e’lon yuborish.</p></div></div>
    <section className="panel"><div className="panel-header"><h2>Yangi e’lon</h2></div><AnnouncementForm groups={groups} branches={branches}/></section>
    <section className="panel"><div className="panel-header"><h2>Yuborilgan e’lonlar</h2></div>
      {posts.length?posts.slice(0,20).map(post=><details key={post.id} className="dialog-body">
        <summary>{post.title} · {post.audience} · {post._count.recipients} ta o‘quvchi {post.archivedAt?' · Arxiv':''}</summary>
        <time>{communityDate.format(post.createdAt)}</time><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{post.body}</p>
        {!post.archivedAt&&<ServiceButton path="/api/mail" action={{action:'archive',id:post.id}} buttonClass="secondary-button">Arxivlash</ServiceButton>}
      </details>):<p className="empty">E’lonlar hali yuborilmagan.</p>}
      {(page>1||posts.length>20)&&<nav className="tabs" aria-label="E’lon sahifalari">
        {page>1&&<Link href={'?p='+(page-1)}>Oldingi</Link>}<span>{page}</span>{posts.length>20&&<Link href={'?p='+(page+1)}>Keyingi</Link>}
      </nav>}
    </section>
  </>;
}
