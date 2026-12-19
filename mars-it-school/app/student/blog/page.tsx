import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink, FileText } from 'lucide-react';
import { blogFeed } from '@/lib/community-blog';
import { communityDate } from '@/lib/community-rules';
import { readAvatar } from '@/lib/student-avatar';
import { getStudentAccount } from '../data';
import { AvatarThumb } from '../avatar-thumb';
import { BlogCompose,LikePost,ReportContent,WriteComment } from './blog-actions';
import styles from '../community.module.css';

export default async function StudentBlog({searchParams}: {searchParams:Promise<{p?:string;sort?:string;scope?:string;post?:string}>}) {
  const [student,query]=await Promise.all([getStudentAccount(),searchParams]);
  const feed=await blogFeed(student.id,query);
  const pages=Math.max(1,Math.ceil(feed.total/10));
  const href=(p:number,sort=feed.top?'top':'all')=>'/student/blog?'+new URLSearchParams({p:String(p),sort,scope:feed.scope});
  return <div className={styles.stack}>
    <header className={styles.hero}><div><FileText size={22} aria-hidden/><h1>Blog</h1>
      <p>Loyihangiz, foydali fikringiz yoki erishgan natijangizni hamjamiyat bilan ulashing.</p></div></header>
    <BlogCompose groups={feed.groups}/>
    <section className={styles.card}>
      {query.post?<Link className={styles.link} href={href(1)}>Barcha postlarga qaytish</Link>:<>
        <nav className={styles.chips} aria-label="Postlar tartibi">
          <Link href={href(1,'all')} aria-current={!feed.top?'page':undefined}>Barcha postlar</Link>
          <Link href={href(1,'top')} aria-current={feed.top?'page':undefined}>Eng yaxshi postlar</Link>
        </nav>
        <form className={styles.filters}><input type="hidden" name="sort" value={feed.top?'top':'all'}/>
          <label>Qamrov<select name="scope" defaultValue={feed.scope}>
            <option value="">Umumiy markaz</option>
            {feed.filterGroups.length>0&&<optgroup label="Guruhlar">{feed.filterGroups.map(group=><option key={group.id} value={'group:'+group.id}>{group.name}</option>)}</optgroup>}
            {feed.branches.length>0&&<optgroup label="Filiallar">{feed.branches.map(branch=><option key={branch.id} value={'branch:'+branch.id}>{branch.name}</option>)}</optgroup>}
          </select></label><button className={styles.button}>Filtrlash</button>
        </form>
      </>}
    </section>
    {feed.posts.length?feed.posts.map(post=><article key={post.id} className={styles.post}>
      <div className={styles.stack}>
        <div className={styles.author}><AvatarThumb size={39} avatar={readAvatar(post.author.profile?.avatar)}/>
          <strong>{post.author.firstName+' '+post.author.lastName}</strong>
          <span className={styles.meta}>{[post.group?.name,post.group?.branch?.name,communityDate.format(post.createdAt)].filter(Boolean).join(' · ')}</span></div>
        <div><h2><Link href={'/student/blog?post='+post.id}>{post.title}</Link></h2><p className={styles.postBody}>{post.body}</p></div>
        {post.image&&<Image className={styles.postImage} src={'/api/student/community/image/'+post.id} alt={post.title}
          width={1000} height={610} unoptimized/>}
        {post.projectUrl&&<a className={styles.link} href={post.projectUrl} target="_blank" rel="noopener noreferrer">Loyihani ochish <ExternalLink size={15} aria-hidden/></a>}
        <div className={styles.actions}><LikePost id={post.id} liked={Boolean(post.likes.length)} count={post._count.likes}/>
          <ReportContent postId={post.id}/></div>
        <details className={styles.details} open={query.post?true:undefined}>
          <summary>{post._count.comments} ta izoh</summary>
          <ol className={styles.comments}>{post.comments.map(comment=><li key={comment.id} id={'comment-'+comment.id}>
            <strong>{comment.author.firstName+' '+comment.author.lastName}</strong>
            <p className={styles.postBody}>{comment.body}</p>
            <div className={styles.actions}><details><summary>Javob berish</summary><WriteComment postId={post.id} parentId={comment.id}/></details>
              <ReportContent postId={post.id} commentId={comment.id}/></div>
            <ol className={styles.comments}>{comment.replies.map(reply=><li key={reply.id} id={'comment-'+reply.id}>
              <strong>{reply.author.firstName+' '+reply.author.lastName}</strong><p className={styles.postBody}>{reply.body}</p>
              <ReportContent postId={post.id} commentId={reply.id}/>
            </li>)}</ol>
          </li>)}</ol>
          {!query.post&&post.comments.length===8&&<Link className={styles.link} href={'/student/blog?post='+post.id}>Barcha izohlarni ochish</Link>}
          <WriteComment postId={post.id}/>
        </details>
      </div>
    </article>):<div className={styles.card}><p className={styles.empty}>{query.post?'Post topilmadi.':'Bu ko‘rinishda hali post yo‘q.'}</p></div>}
    {!query.post&&pages>1&&<nav className={styles.paging} aria-label="Blog sahifalari">
      {feed.page>1&&<Link href={href(Math.min(pages,feed.page-1))}>Oldingi</Link>}<span>{feed.page} / {pages}</span>
      {feed.page<pages&&<Link href={href(feed.page+1)}>Keyingi</Link>}
    </nav>}
  </div>;
}
