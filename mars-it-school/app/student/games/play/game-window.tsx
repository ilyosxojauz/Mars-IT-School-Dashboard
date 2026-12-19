'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleHelp, Lock, Trophy } from 'lucide-react';
import type { playSnapshot, PlayAction } from '@/lib/play';
import { playCatalog, type PlayGame } from '@/lib/play-catalog';
import { Playfield } from './playfield';
import styles from './play.module.css';

type Snapshot = Awaited<ReturnType<typeof playSnapshot>>;

export function GameWindow({ game, initial }: { game: PlayGame; initial: Snapshot }) {
  const [data,setData] = useState(initial);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [code,setCode] = useState('');
  const version = useRef(0);
  const sending = useRef(false);
  const activeId = useRef(initial.run?.id);
  const root = useRef<HTMLDivElement>(null);
  const run = data.run;
  const item = playCatalog[game];
  const boardGame = game==='chess'||game==='checkers';
  const update = useCallback(async (signal?: AbortSignal) => {
    const at = version.current;
    if (sending.current) return;
    const query = new URLSearchParams({game,...(activeId.current?{id:activeId.current}:{})});
    const response = await fetch('/api/student/play?'+query,{ cache:'no-store',signal });
    if (!response.ok) return;
    const next: Snapshot = await response.json();
    if (at === version.current && !sending.current) setData(next);
  },[game]);
  useEffect(() => {
    const abort=new AbortController();
    const timer=setInterval(() => { void update(abort.signal).catch(() => undefined); }, 1000);
    return () => { abort.abort();clearInterval(timer); };
  },[update]);
  async function send(payload: PlayAction) {
    if(sending.current)return;
    sending.current=true;
    version.current++;
    setBusy(true);
    setError('');
    try {
      const response=await fetch('/api/student/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const value=await response.json();
      if(!response.ok)throw Error(value.error || 'Amal bajarilmadi.');
      activeId.current=value.run.id;
      setData(current=>({...current,run:value.run}));
    }catch(problem){setError(problem instanceof Error?problem.message:'Ulanishda xato yuz berdi.');}
    finally {sending.current=false;setBusy(false);void update().catch(()=>undefined);}
  }
  useEffect(() => {
    if (data.block && document.fullscreenElement === root.current) void document.exitFullscreen().catch(()=>undefined);
  },[data.block]);
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await root.current?.requestFullscreen?.(); } catch { /* The layout already occupies the viewport. */ }
  }
  return <div className={styles.surface} ref={root}><div className={styles.wrap}>
    <header className={styles.top}><Link href="/student/games/play"><ArrowLeft size={18}/> Chiqish</Link>
      <strong>{item.name}</strong><button className={styles.secondary} type="button" onClick={()=>void fullscreen()}>To‘liq ekran</button></header>
    <section className={styles.panel}>
      <div className={styles.gameHead}><h1>{item.name}</h1><span><Trophy size={18}/> Rekord {data.best ?? '—'}</span></div>
      <details className={styles.rules}><summary><CircleHelp size={17}/> Qoidalar</summary><p>{item.rules}</p></details>
      {data.block ? <div className={styles.lock} role="status"><Lock size={30}/><strong>O‘yin dars uchun yopildi</strong>
        <p>{data.peerBlocked?'Raqibingiz hozir darsda.':data.block.group+' guruhida dars ketmoqda.'} {run&&!run.result?'O‘yin holati saqlandi.':''}</p></div>
        : run?.paused && !run.result ? <div className={styles.lock}><p>Dars tugadi. Saqlangan o‘yinni davom ettiring.</p>
          <button className={styles.primary} type="button" disabled={busy} onClick={()=>void send({action:'resume',id:run.id})}>Davom ettirish</button></div>
          : <>
            {run?.mode==='online'&&run.code&&!run.joined&&!run.result&&<div className={styles.inline} role="status">
              <span>Raqibga yuboring</span><strong className={styles.code}>{run.code}</strong>
              <button className={styles.secondary} type="button" onClick={()=>void navigator.clipboard?.writeText(run.code!).catch(()=>undefined)}>Nusxalash</button>
            </div>}
            {run&&<Playfield key={run.id} run={run} disabled={busy||Boolean(run.result)} send={send}/>}
            {run?.result&&<p className={styles.result} role="status">
              {run.result==='draw'?'Durang':run.result==='abandoned'?'Raqib partiyani yopdi':run.result==='win'||('side' in run&&run.result===run.side)?'G‘alaba':'Mag‘lubiyat'}
              {run.score===null?'':' · '+run.score+' ball'}
            </p>}
            {boardGame ? <div className={styles.stack}>
              {run?.mode==='online'&&run.joined&&!run.result&&<details className={styles.rules}><summary>Yangi partiya</summary><p>Yangi partiya ochilsa joriy partiya yakunlanadi.</p></details>}
              <div className={styles.inline}>
                <button className={styles.primary} type="button" disabled={busy} onClick={()=>void send({action:'start',game,mode:'bot'})}>{run?.mode==='bot'?'Kompyuter bilan qayta boshlash':'Kompyuter bilan boshlash'}</button>
                <button className={styles.secondary} type="button" disabled={busy} onClick={()=>void send({action:'start',game,mode:'online'})}>Yangi o‘quvchi partiyasi</button>
              </div>
              <form className={styles.inline} onSubmit={event=>{event.preventDefault();void send({action:'join',game,code});}}>
                <input aria-label="Partiya kodi" placeholder="Partiya kodi" value={code} maxLength={8} onChange={event=>setCode(event.target.value.toUpperCase())}/>
                <button className={styles.secondary} type="submit" disabled={busy||!/^[A-F0-9]{8}$/.test(code)}>Qo‘shilish</button>
              </form>
            </div> : <button className={styles.primary} type="button" disabled={busy} onClick={()=>void send({action:'start',game})}>{run?'Qayta boshlash':'Boshlash'}</button>}
          </>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </section>
  </div></div>;
}
