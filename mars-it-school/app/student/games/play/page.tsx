import Link from 'next/link';
import { ArrowLeft, Brain, ChessKnight, Circle, Grid3x3, Layers3, Puzzle, Radio, Rocket, Shapes } from 'lucide-react';
import { playCatalog, playGames } from '@/lib/play-catalog';
import styles from './play.module.css';

const icons = { memory: Shapes, chess: ChessKnight, checkers: Circle, sudoku: Grid3x3,
  numbers: Puzzle, cards: Layers3, logic: Brain, quiz: Radio };
const colors = ['#b8a6ff','#ffcc91','#f285a5','#82d9ff','#83edbc','#d9b6ff','#e8e77f','#8edbdf'];

export default function PlayCatalogPage() {
  return <div className={styles.surface}><div className={styles.wrap}>
    <header className={styles.top}><Link href="/student/games"><ArrowLeft size={18}/> O‘yin-kulgi</Link><strong>MARS · Play</strong></header>
    <section className={styles.hero}><Rocket size={26}/><h1>Play</h1><p>Strategiya, mantiq va sinf uchun jonli o‘yinlar.</p></section>
    <div className={styles.catalog}>
      {playGames.map((id,index) => {
        const item=playCatalog[id], Icon=icons[id];
        return <article key={id} className={styles.tile} style={{'--card-accent':colors[index]} as React.CSSProperties}>
          <div className={styles.tileArt}><Icon size={44} aria-hidden="true"/></div>
          <div className={styles.tileBody}><h2>{item.name}</h2><p>{item.detail}</p>
            {item.ready ? <Link className={styles.primary} href={`/student/games/play/${id}`}>O‘ynash</Link> : <span className={styles.muted}>Tayyorlanmoqda</span>}
          </div>
        </article>;
      })}
    </div>
  </div></div>;
}
