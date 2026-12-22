import Link from 'next/link';
import { ArrowLeft, Braces } from 'lucide-react';
import { notFound } from 'next/navigation';
import { algoHistory, algoRunnerReady } from '@/lib/algo';
import { algoCategories } from '@/lib/algo-catalog';
import { studentAlgoProblem } from '@/lib/game-content';
import { getStudentAccount } from '../../data';
import { AlgoEditor } from '../editor';
import styles from '../algo.module.css';

export default async function AlgoProblemPage({params}: {params:Promise<{id:string}>}) {
  const [student,route]=await Promise.all([getStudentAccount(),params]);
  const problem=await studentAlgoProblem(route.id);
  if(!problem)notFound();
  const [history,ready]=await Promise.all([algoHistory(student.id,problem.id),algoRunnerReady()]);
  return <div className={styles.workbench}>
    <Link className={styles.back} href={'/student/algo?category='+problem.category}><ArrowLeft size={18} aria-hidden/> Algo katalogi</Link>
    <div className={styles.workspace}>
      <article className={styles.statement}>
        <p className={styles.problemMeta}><Braces size={16} aria-hidden/> {algoCategories[problem.category]} · {problem.level} · +{problem.xp} XP</p>
        <h1>{problem.title}</h1><p>{problem.description}</p>
        <section><h2>Kiruvchi ma’lumotlar</h2><p>{problem.input}</p></section>
        <section><h2>Chiquvchi ma’lumotlar</h2><p>{problem.output}</p></section>
        <section><h2>Misollar</h2>{problem.examples.map(({args,expected},index)=>
          <div className={styles.example} key={index}><code>solve({args.map(value=>JSON.stringify(value)).join(', ')})</code>
            <span className={styles.exampleArrow} aria-hidden>→</span><code>{JSON.stringify(expected)}</code></div>)}</section>
        <details className={styles.help}><summary>Qo‘llanadigan sintaksis</summary>
          <p>Faqat <code>solve</code> va yordamchi funksiyalar. Qiymatni <code>return</code> orqali qaytaring. Test argumentlari funksiyaga uzatiladi.</p>
          <p>Ikkala tilda hisoblash, massiv, indeks, shart, <code>while</code> va <code>for</code> ishlaydi. JavaScript’da <code>function</code>, <code>for…of</code>, <code>Math.floor</code> va <code>console.log</code>. Python’da <code>def</code>, <code>range</code>, <code>len</code>, <code>sum</code> va <code>print</code>.</p>
          <p>Bu o‘quv muhiti tilning cheklangan qismini ishlatadi. Paketlar, fayl va tarmoq funksiyalari mavjud emas.</p>
        </details>
      </article>
      <AlgoEditor problem={problem} ready={ready} history={history.map(item=>({...item,createdAt:item.createdAt.toISOString()}))}/>
    </div>
  </div>;
}
