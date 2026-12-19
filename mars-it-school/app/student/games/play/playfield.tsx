'use client';

import { useState } from 'react';
import type { playSnapshot, PlayAction } from '@/lib/play';
import type { BoardMove } from '@/lib/play-board';
import styles from './play.module.css';

type Run = NonNullable<Awaited<ReturnType<typeof playSnapshot>>['run']>;
type Props = { run: Run; disabled: boolean; send: (action: PlayAction) => Promise<void> };
const symbols = ['☀','☾','☄','★','✧','♢','✿','⬡'];
const pieces: Record<string,string> = { K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟',M:'●',D:'♛' };
const names: Record<string,string> = { K:'Shoh',Q:'Farzin',R:'Rux',B:'Fil',N:'Ot',P:'Piyoda',M:'Dona',D:'Damka' };
const colors = ['Marjon','Yalpiz','Osmon','Oltin'];
const cardName = (card:number) => colors[Math.floor(card/9)]+' '+(card%9+1);
const coords = (index:number) => String.fromCharCode(97+index%8)+(8-Math.floor(index/8));

export function Playfield({ run, disabled, send }: Props) {
  const [selected,setSelected] = useState<number | null>(null);
  const [promotion,setPromotion] = useState<NonNullable<BoardMove['promotion']>>('Q');
  const puzzle = (index:number,value?:number) => send({action:'puzzle',id:run.id,index,value});

  switch (run.game) {
    case 'memory': {
      const { cards, matched, turns } = run.state;
      return <><div className={styles.memory} aria-label="Xotira kartalari">{cards.map((card,index)=>
        <button key={index} type="button" data-open={card!==null} data-matched={matched.includes(index)}
          aria-label={card===null?'Yopiq karta '+(index+1):'Karta '+(index+1)+', belgi '+(card+1)}
          disabled={disabled||matched.includes(index)} onClick={()=>void send({action:'flip',id:run.id,index})}>{card===null?'✦':symbols[card]}</button>
      )}</div><p className={styles.muted}>Yurishlar {turns} · Juftlar {matched.length/2}/8</p></>;
    }
    case 'numbers': {
      const { board,tries } = run.state;
      const blank = board.indexOf(0);
      return <><div className={styles.numberGrid} aria-label="Suriladigan raqamlar">{board.map((value,index)=>{
        const neighbor = Math.abs(index%3-blank%3)+Math.abs(Math.floor(index/3)-Math.floor(blank/3))===1;
        return <button key={index} type="button" aria-label={value?value+' raqami':'Bo‘sh katak'} data-blank={!value}
          disabled={disabled||!neighbor} onClick={()=>void puzzle(index)}>{value||''}</button>;
      })}</div><p className={styles.muted}>Yurishlar {tries}</p></>;
    }
    case 'sudoku': {
      const { board,clues,tries } = run.state;
      return <div onKeyDown={event=>{
        const value = event.key==='Backspace'||event.key==='Delete' ? 0 : /^[1-9]$/.test(event.key) ? Number(event.key) : null;
        if(event.target instanceof HTMLButtonElement && selected!==null && value!==null && !disabled && board[selected]!==value) {
          event.preventDefault();void puzzle(selected,value);
        }
      }}>
        <div className={styles.sudoku} aria-label="Sudoku kataklari">{board.map((value,index)=><button key={index} type="button"
          data-selected={selected===index} data-clue={Boolean(clues[index])} disabled={disabled||Boolean(clues[index])}
          aria-label={(Math.floor(index/9)+1)+'-qator, '+(index%9+1)+'-ustun, '+(value||'bo‘sh')}
          onClick={()=>setSelected(index)}>{value||''}</button>)}</div>
        <div className={styles.keypad} aria-label="Raqam tanlang">{[1,2,3,4,5,6,7,8,9,0].map(value=><button key={value} type="button"
          disabled={disabled||selected===null||board[selected]===value} onClick={()=>selected!==null&&void puzzle(selected,value)}>{value||'O‘chir'}</button>)}</div>
        <p className={styles.muted}>Kiritishlar {tries} · To‘ldirilgan kataklar {board.filter(Boolean).length}/81</p>
      </div>;
    }
    case 'cards': {
      const { top,hand,remaining,tries } = run.state;
      const playable = (card:number) => card%9===top%9 || Math.floor(card/9)===Math.floor(top/9);
      return <div className={styles.stack}>
        <p>Ochiq karta <strong className={styles.spectrumCard} data-tone={Math.floor(top/9)}>{cardName(top)}</strong></p>
        <div className={styles.hand} aria-label="Qo‘lingizdagi kartalar">{hand.map((card,index)=><button key={card} type="button"
          className={styles.spectrumCard} data-tone={Math.floor(card/9)} disabled={disabled||!playable(card)}
          onClick={()=>void puzzle(index)}>{cardName(card)}</button>)}</div>
        <button className={styles.secondary} type="button" disabled={disabled||remaining===0||hand.some(playable)} onClick={()=>void puzzle(-1)}>Karta olish · {remaining} ta qoldi</button>
        <p className={styles.muted}>Yurishlar {tries} · Qo‘ldagi kartalar {hand.length}</p>
      </div>;
    }
    case 'logic': {
      const { question,round,total,hits,marks } = run.state;
      return <div className={styles.stack}>
        <p className={styles.muted}>Signal {Math.min(round+1,total)}/{total} · To‘g‘ri javoblar {hits}</p>
        {question&&<><h2>{question.prompt}</h2><div className={styles.options}>{question.options.map((choice,index)=>
          <button key={choice} type="button" className={styles.secondary} disabled={disabled} onClick={()=>void puzzle(0,index)}>{choice}</button>)}</div></>}
        <p aria-label="Javoblar holati">{marks.map((hit,index)=><span className={hit?styles.result:styles.error} key={index}>{hit?' ✓ ':' × '}</span>)}</p>
      </div>;
    }
    case 'chess':
    case 'checkers': {
      const { cells,turn,moves,chain,legal } = run.state;
      const current = chain ?? selected;
      const targets = legal.filter(move=>move.from===current).map(move=>move.to);
      const sources = new Set(legal.map(move=>move.from));
      const order = Array.from({length:64},(_,index)=>run.side==='white'?index:63-index);
      return <div className={styles.stack}>
        <p className={styles.muted}>{run.side==='white'?'Oq':'Qora'} tomon · {run.mode==='bot'?'Kompyuter':run.joined?'O‘quvchi':'Raqib kutilmoqda'}
          {run.result?'':turn===run.side?' · Navbat sizda':' · Raqib navbatida'} · {moves} yurish</p>
        {chain!==null&&turn===run.side&&<p>Shu dona bilan urishni davom ettiring.</p>}
        <div className={styles.board} aria-label={run.game==='chess'?'Shaxmat taxtasi':'Shashka taxtasi'}>{order.map(index=>{
          const piece=cells[index], key=piece.toUpperCase();
          return <button key={index} type="button" data-dark={(Math.floor(index/8)+index%8)%2!==0}
            data-selected={current===index} data-target={targets.includes(index)} data-piece={piece===key?'white':'black'}
            aria-label={coords(index)+(piece?', '+(piece===key?'oq ':'qora ')+(run.game==='checkers'&&key==='K'?'Damka':names[key]):'')}
            disabled={disabled||(!sources.has(index)&&!targets.includes(index))}
            onClick={()=>{
              if(current!==null&&targets.includes(index)) {
                setSelected(null);void send({action:'board',id:run.id,from:current,to:index,...(run.game==='chess'?{promotion}:{})});
              } else setSelected(index===current?null:index);
            }}>{pieces[key]||''}</button>;
        })}</div>
        {run.game==='chess'&&<label className={styles.inline}>Piyoda oxirgi qatorga yetganda
          <select value={promotion} onChange={event=>setPromotion(event.target.value as typeof promotion)}>
            <option value="Q">Farzin</option><option value="R">Rux</option><option value="B">Fil</option><option value="N">Ot</option>
          </select></label>}
      </div>;
    }
  }
}
