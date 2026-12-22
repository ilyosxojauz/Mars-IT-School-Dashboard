import Link from 'next/link';
import { ArrowUpRight, BrainCircuit, Braces, ChartNoAxesColumnIncreasing, Code2, Layers, ListChecks, Package, Trophy, Workflow } from 'lucide-react';
import { algoOverview } from '@/lib/algo';
import { algoCategories } from '@/lib/algo-catalog';
import { studentAlgoProblems } from '@/lib/game-content';
import { getStudentAccount } from '../data';
import styles from './algo.module.css';

const icons={python: Workflow,javascript: Braces,algorithms: Code2,logic: BrainCircuit,arrays: Layers,functions: ListChecks,business: Package};

export default async function AlgoPage({searchParams}: {searchParams:Promise<{category?:string}>}) {
  const [student,query]=await Promise.all([getStudentAccount(),searchParams]);
  const [{solves,top,mine},algoProblems]=await Promise.all([algoOverview(student.id),studentAlgoProblems()]);
  const accepted=new Set(solves.map(row=>row.problemId));
  const category=query.category&&Object.hasOwn(algoCategories,query.category)?query.category as keyof typeof algoCategories:null;
  const visible=algoProblems.filter(problem=>!category||problem.category===category);
  return <div className={styles.hub}>
    <header className={styles.hero}>
      <div><p><Code2 size={15} aria-hidden/> Dasturlash mashqlari</p><h1>Algo</h1>
        <p>Masalalarni yeching, yechimingizni testlardan o‘tkazing va tajriba to‘plang.</p></div>
      <dl className={styles.heroStats}>
        <div><dt>Yechilgan</dt><dd>{solves.length} <span>/ {algoProblems.length}</span></dd></div>
        <div><dt>Algo XP</dt><dd>{solves.reduce((total,row)=>total+row.xp,0)}</dd></div>
        <div><dt>Reyting</dt><dd>{mine?'#'+mine.rank:'—'}</dd></div>
      </dl>
    </header>

    <div className={styles.hubBody}>
      <section className={styles.problemIndex}>
        <div className={styles.sectionTitle}><h2>Kategoriyalar</h2>{category&&<Link href="/student/algo">Barchasini ko‘rish</Link>}</div>
        <div className={styles.categories}>{Object.entries(algoCategories).map(([key,label])=>{
          const Icon=icons[key as keyof typeof icons];
          const problems=algoProblems.filter(problem=>problem.category===key);
          const solved=problems.filter(problem=>accepted.has(problem.id)).length;
          const percent=Math.round(solved/problems.length*100);
          return <Link key={key} href={'/student/algo?category='+key} scroll={false}
            className={styles.category} aria-current={key===category?'true':undefined}>
            <span className={styles.categoryIcon}><Icon size={20} aria-hidden/></span><strong>{label}</strong>
            <progress max={100} value={percent} aria-label={label+' progressi'} />
            <span>{solved+'/'+problems.length+' yechildi'} <strong>{percent+'%'}</strong></span>
          </Link>;
        })}</div>
        <section className={styles.catalog}><div className={styles.sectionTitle}><h2>{category?algoCategories[category]:'Barcha masalalar'}</h2><span>{visible.length} ta</span></div>
          {visible.map(problem=><Link className={styles.problemRow} key={problem.id} href={'/student/algo/'+problem.id}>
            <div><strong>{problem.title}</strong><span>{algoCategories[problem.category]} · {problem.level}</span></div>
            <span className={accepted.has(problem.id)?styles.accepted:styles.xp}>{accepted.has(problem.id)?'Accepted':'+'+problem.xp+' XP'}</span>
            <ArrowUpRight size={17} aria-hidden/>
          </Link>)}
        </section>
      </section>
      <aside className={styles.rank}><div className={styles.sectionTitle}><h2><Trophy size={20} aria-hidden/> Algo reytingi</h2></div>
        {top.length?<ol>{top.map(row=><li key={row.id} data-self={row.id===student.id}><span>#{row.rank}</span>
          <strong>{row.name+(row.id===student.id?' (siz)':'')}</strong><span>{row.xp+' XP'}</span></li>)}</ol>:
          <div className={styles.empty}><ChartNoAxesColumnIncreasing size={29} aria-hidden/><p>Reyting birinchi qabul qilingan yechimdan keyin boshlanadi.</p></div>}
        {mine&&!top.some(row=>row.id===student.id)&&<p className={styles.mine}>Sizning o‘rningiz #{mine.rank} · {mine.xp} XP</p>}
      </aside>
    </div>
  </div>;
}
