'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleHelp, Radio, Trophy } from 'lucide-react';
import type { QuizAction, QuizRoom } from '@/lib/play-quiz';
import { playCatalog } from '@/lib/play-catalog';
import styles from './play.module.css';

export function useQuiz(groupId?:string,initialRoomId?:string) {
  const [room,setRoom]=useState<QuizRoom|null>(null);
  const [best,setBest]=useState<number|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const roomId=useRef<string|undefined>(undefined);
  const version=useRef(0);
  const saving=useRef(false);
  const update=useCallback(async(signal?:AbortSignal)=>{
    if(saving.current)return;
    const revision=version.current;
    const query=new URLSearchParams(roomId.current?{id:roomId.current}:groupId?{groupId}:{});
    const response=await fetch('/api/play/quiz?'+query,{signal,cache:'no-store'});
    if(!response.ok){
      if(initialRoomId===roomId.current && (response.status===403||response.status===404)){
        roomId.current=undefined;
      }
      return;
    }
    const data=await response.json();
    if(revision!==version.current||saving.current||signal?.aborted)return;
    setRoom(data.room);setBest(data.best);
  },[groupId,initialRoomId]);
  useEffect(()=>{
    if(!groupId)roomId.current=initialRoomId??sessionStorage.getItem('mars-play-quiz')??undefined;
    const abort=new AbortController();
    const tick=()=>{void update(abort.signal).catch(()=>undefined);};
    tick();
    const timer=setInterval(tick,700);
    return ()=>{abort.abort();clearInterval(timer);};
  },[groupId,initialRoomId,update]);

  async function send(payload:QuizAction) {
    if(saving.current)return;
    saving.current=true;
    version.current++;
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/play/quiz',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data=await response.json();
      if(!response.ok)throw Error(data.error??'Viktorina amali bajarilmadi.');
      roomId.current=data.room.id;
      if(!groupId)sessionStorage.setItem('mars-play-quiz',data.room.id);
      setRoom(data.room);
    }catch(problem){setError(problem instanceof Error?problem.message:'Ulanishda xato yuz berdi.');}
    finally{saving.current=false;setBusy(false);}
  }
  function leave() {
    version.current++;
    sessionStorage.removeItem('mars-play-quiz');
    roomId.current=undefined;
    setRoom(null);setError('');
  }
  return {room,best,error,busy,send,leave};
}

const phases={waiting:'Ustoz boshlashini kuting',countdown:'Boshlanishiga',question:'Javob berish vaqti',reveal:'To‘g‘ri javob',finished:'Yakuniy natija'};
export function QuizStatus({room,busy,onAnswer}: {room:QuizRoom;busy?:boolean;onAnswer?:(round:number,choice:number)=>void}) {
  const seconds=room.endsAt===null?null:Math.max(0,Math.ceil((room.endsAt-room.serverNow)/1000));
  return <>
    <h2>{room.title}</h2>
    <p>{phases[room.phase]} {seconds===null?'':' · '+seconds+' s'}{room.round===null?'':' · Savol '+(room.round+1)+'/'+room.total}</p>
    {room.question&&<div className={styles.stack}><h3>{room.question.prompt}</h3>
      <div className={styles.options}>{room.question.options.map((choice,index)=><button key={index} type="button"
        className={room.question?.correct===index||room.ownChoice===index?styles.primary:styles.secondary}
        aria-pressed={room.ownChoice===index} disabled={!onAnswer||busy||room.phase!=='question'||room.ownChoice!==null}
        onClick={()=>room.round!==null&&onAnswer?.(room.round,index)}>{choice}{room.question?.correct===index?' ✓':''}</button>)}</div>
      {room.phase==='question'&&room.ownChoice!==null&&<p role="status">Javobingiz saqlandi.</p>}
    </div>}
    {room.ownScore!==null&&<p className={styles.result}>Sizning natijangiz · {room.ownScore} ball</p>}
    <div className={styles.stack}><h3>Ishtirokchilar · {room.scoreboard.length}</h3>
      {room.scoreboard.length===0?<p>Hozircha hech kim qo‘shilmagan.</p>:<ol className={styles.scores}>{room.scoreboard.map((row,index)=><li key={index}>
        <span>{row.name}{row.me?' (siz)':''}</span>{row.score!==null&&<strong>{row.score} ball</strong>}</li>)}</ol>}
    </div>
  </>;
}

export function QuizWindow({initialRoomId}:{initialRoomId?:string}) {
  const {room,best,error,busy,send,leave}=useQuiz(undefined,initialRoomId);
  const [code,setCode]=useState('');
  const root=useRef<HTMLDivElement>(null);
  async function fullscreen() {
    try {if(document.fullscreenElement)await document.exitFullscreen();else await root.current?.requestFullscreen?.();}
    catch { /* The game still fills the viewport. */ }
  }
  return <div className={styles.surface} ref={root}><div className={styles.wrap}>
    <header className={styles.top}><Link href="/student/games/play"><ArrowLeft size={18}/> Chiqish</Link>
      <strong><Radio size={18} aria-hidden/> Sinf viktorinasi</strong>
      <button className={styles.secondary} type="button" onClick={()=>void fullscreen()}>To‘liq ekran</button></header>
    <section className={styles.panel}>
      <div className={styles.gameHead}><h1>Sinf viktorinasi</h1><span><Trophy size={18}/> Rekord {best??'—'}</span></div>
      <details className={styles.rules}><summary><CircleHelp size={17}/> Qoidalar</summary><p>{playCatalog.quiz.rules}</p></details>
      {room?<><QuizStatus room={room} busy={busy} onAnswer={(round,choice)=>void send({action:'answer',id:room.id,round,choice})}/>
        <button type="button" className={styles.secondary} disabled={busy} onClick={leave}>{room.phase==='finished'?'Boshqa viktorinaga qo‘shilish':'Xonadan chiqish'}</button></>:
        <form className={styles.inline} onSubmit={event=>{event.preventDefault();void send({action:'join',code});}}>
          <input aria-label="Viktorina kodi" placeholder="Ustoz bergan xona kodi" maxLength={10} value={code} onChange={event=>setCode(event.target.value.toUpperCase().trim())}/>
          <button className={styles.primary} disabled={busy||!/^[A-F0-9]{10}$/.test(code)} type="submit">Qo‘shilish</button>
        </form>}
      {error&&<p className={styles.error} role="alert">{error}</p>}
    </section></div></div>;
}
