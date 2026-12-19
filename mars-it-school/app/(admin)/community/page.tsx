import Image from 'next/image';
import Link from 'next/link';
import { AdminContestForm,AdminEventForm,GradeProject,ModerationButtons } from '@/components/admin-community';
import { CommunityButton } from '@/components/community-action';
import { getPrisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { communityDate,contentStates,eventKinds,hackPhase,localInput } from '@/lib/community-rules';

const views={blog:'Blog moderatsiyasi',events:'Tadbirlar va to‘garaklar',hack:'Xakatonlar'} as const;
const name=(person:{firstName:string;lastName:string})=>person.firstName+' '+person.lastName;
const person={select:{firstName:true,lastName:true}} as const;

async function Events({offset}:{offset:number}){
  const db=getPrisma();
  const [events,teachers]=await Promise.all([
    db.communityEvent.findMany({orderBy:[{startsAt:'desc'},{id:'asc'}],skip:offset,take:20,
      include:{teacher:person,registrations:{orderBy:{createdAt:'asc'},include:{student:person}}}}),
    db.teacher.findMany({orderBy:{firstName:'asc'},select:{id:true,firstName:true,lastName:true}}),
  ]);
  return <>
    <section className="panel"><div className="panel-header"><h2>Yangi tadbir yoki to‘garak</h2></div><AdminEventForm teachers={teachers}/></section>
    <section className="panel"><div className="panel-header"><h2>Tadbirlar</h2></div>
      {!events.length&&<p className="empty">Tadbir yozuvlari yo‘q.</p>}
      {events.map(item=><details key={item.id} className="dialog-body">
        <summary>{item.title} · {eventKinds[item.kind as keyof typeof eventKinds]} · {contentStates[item.status as keyof typeof contentStates]} · {communityDate.format(item.startsAt)}</summary>
        <AdminEventForm teachers={teachers} item={{...item,startsAt:localInput(item.startsAt),endsAt:localInput(item.endsAt)}}/>
        <div className="dialog-body"><h3>Ro‘yxatdan o‘tganlar · {item.registrations.length}/{item.capacity}</h3>
          {item.registrations.length?<ul>{item.registrations.map(row=><li key={row.studentId}>{name(row.student)}</li>)}</ul>:<p>Hali ro‘yxatdan o‘tganlar yo‘q.</p>}</div>
      </details>)}
    </section>
  </>;
}

async function Contests({offset}:{offset:number}){
  const contests=await getPrisma().hackContest.findMany({orderBy:[{startsAt:'desc'},{id:'asc'}],skip:offset,take:20,
    include:{_count:{select:{participants:true,teams:true}},entries:{orderBy:{submittedAt:'asc'},
      include:{student:person,team:{select:{name:true}},
        certifications:{select:{id:true,revokedAt:true,student:person}}}}}});
  return <>
    <section className="panel"><div className="panel-header"><h2>Yangi xakaton</h2></div><AdminContestForm/></section>
    <section className="panel"><div className="panel-header"><h2>Tanlovlar</h2></div>
      {!contests.length&&<p className="empty">Tanlovlar hali yaratilmagan.</p>}
      {contests.map(item=>{
        const phase=hackPhase(item);
        return <details className="dialog-body" key={item.id}>
          <summary>{item.title} · {contentStates[item.status as keyof typeof contentStates]} · {communityDate.format(item.startsAt)}</summary>
          <AdminContestForm finalized={Boolean(item.resultsAt)}
            item={{...item,opensAt:localInput(item.opensAt),startsAt:localInput(item.startsAt),endsAt:localInput(item.endsAt)}}/>
          <div className="dialog-body"><h3>Topshirilgan loyihalar · {item.entries.length}</h3>
            <p>{item._count.participants} ishtirokchi · {item._count.teams} jamoa</p>
            {item.resultsAt&&<p>Natijalar {communityDate.format(item.resultsAt)} da e’lon qilingan. Sertifikatlar profilga joylandi.</p>}
            {phase==='review'&&item.status==='PUBLISHED'&&item.entries.length>0&&<CommunityButton admin buttonClass="primary-button"
              disabled={item.entries.some(entry=>entry.score===null)} action={{action:'results',contestId:item.id}}>
              Natijalarni e’lon qilish va sertifikat berish</CommunityButton>}
            {item.entries.map(entry=><details key={entry.id} className="dialog-body">
              <summary>{entry.title} · {entry.team?.name??name(entry.student)} · {entry.score??'Baholanmagan'}</summary>
              <p>{entry.topic} · {entry.summary}</p>
              <div className="tabs">{[['GitHub',entry.github],['Demo',entry.demo],['Video',entry.video]].map(([label,url])=>
                url?<a key={label} href={url} rel="noopener noreferrer" target="_blank">{label}</a>:null)}</div>
              {phase==='review'&&<GradeProject contestId={item.id} entryId={entry.id} score={entry.score} feedback={entry.feedback}/>}
              {entry.feedback&&<p>{entry.feedback}</p>}
              {entry.certifications.map(cert=><div className="tabs" key={cert.id}>
                <span>{name(cert.student)} · {cert.revokedAt?'Sertifikat bekor qilingan':'Sertifikat berilgan'}</span>
                {!cert.revokedAt&&<CommunityButton admin buttonClass="secondary-button"
                  action={{action:'revokeCertificate',id:cert.id,contestId:item.id}}>Sertifikatni bekor qilish</CommunityButton>}
              </div>)}
            </details>)}
          </div>
        </details>;
      })}
    </section>
  </>;
}

async function Moderation({offset}:{offset:number}){
  const db=getPrisma();
  const [reports,posts]=await Promise.all([
    db.communityReport.findMany({where:{status:'OPEN'},orderBy:{createdAt:'asc'},take:50,include:{
      reporter:person,post:{select:{title:true,body:true}},comment:{select:{body:true}},
    }}),
    db.communityPost.findMany({orderBy:[{createdAt:'desc'},{id:'asc'}],skip:offset,take:20,include:{
      author:person,image:{select:{postId:true}},
      comments:{orderBy:{createdAt:'asc'},include:{author:person}},
    }}),
  ]);
  return <>
    <section className="panel"><div className="panel-header"><h2>Ochiq shikoyatlar</h2></div>
      {reports.length?reports.map(report=><article className="dialog-body" key={report.id}>
        <h3>{report.commentId?'Izoh':'Post'} · {report.post.title}</h3>
        <p>{name(report.reporter)} · {report.reason}</p><blockquote>{report.comment?.body??report.post.body}</blockquote>
        <ModerationButtons reportId={report.id}/>
      </article>):<p className="empty">Ochiq shikoyatlar yo‘q.</p>}
    </section>
    <section className="panel"><div className="panel-header"><h2>Postlar va izohlar</h2></div>
      {posts.length?posts.map(post=><details className="dialog-body" key={post.id}>
        <summary>{post.title} · {name(post.author)}{post.hidden?' · Yashirilgan':''}</summary>
        <p>{post.body}</p>
        {post.image&&<Image alt={post.title} src={'/api/student/community/image/'+post.id} unoptimized width={260} height={170}/>}
        <ModerationButtons postId={post.id} hidden={post.hidden}/>
        <ul>{post.comments.map(comment=><li key={comment.id} className="dialog-body">
          <p>{comment.parentId?'Javob':'Izoh'} · {name(comment.author)}{comment.hidden?' · Yashirilgan':''}</p>
          <p>{comment.body}</p><ModerationButtons postId={post.id} commentId={comment.id} hidden={comment.hidden}/>
        </li>)}</ul>
      </details>):<p className="empty">Postlar hali yo‘q.</p>}
    </section>
  </>;
}

export default async function AdminCommunity({searchParams}:{searchParams:Promise<{view?:string;p?:string}>}){
  await requireRole('ADMIN');
  const query=await searchParams;
  const view=query.view&&Object.hasOwn(views,query.view)?query.view as keyof typeof views:'blog';
  const page=query.p&&/^\d{1,4}$/.test(query.p)?Math.max(1,Number(query.p)):1;
  const db=getPrisma();
  const total=await (view==='events'?db.communityEvent.count():view==='hack'?db.hackContest.count():db.communityPost.count());
  const maxPage=Math.max(1,Math.ceil(total/20));
  const offset=(page-1)*20;
  return <>
    <div className="page-heading"><div><h1>Hamjamiyat</h1><p>Blog moderatsiyasi, tanlovlar va tadbirlarni boshqarish.</p></div></div>
    <nav className="tabs" aria-label="Hamjamiyat bo‘limlari">{Object.entries(views).map(([id,label])=>
      <Link className="secondary-button" key={id} aria-current={view===id?'page':undefined} href={'/community?view='+id}>{label}</Link>)}</nav>
    {view==='events'?<Events offset={offset}/>:view==='hack'?<Contests offset={offset}/>:<Moderation offset={offset}/>}
    {(page>1||maxPage>1)&&<nav className="tabs" aria-label="Boshqaruv sahifalari">
      {page>1&&<Link href={'?view='+view+'&p='+Math.min(page-1,maxPage)}>Oldingi</Link>}<span>{page} / {maxPage}</span>
      {page<maxPage&&<Link href={'?view='+view+'&p='+(page+1)}>Keyingi</Link>}
    </nav>}
  </>;
}
