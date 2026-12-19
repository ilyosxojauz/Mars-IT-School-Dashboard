'use client';

import { useState } from 'react';
import type { QuizQuestion } from '@/lib/play-quiz';
import { QuizStatus, useQuiz } from '@/app/student/games/play/quiz-client';
import styles from './teacher.module.css';

const blankQuestion=():QuizQuestion=>({prompt:'',options:['','','',''],correct:0});
export function TeacherQuizPanel({groupId}: {groupId:string}) {
  const {room,busy,error,send}=useQuiz(groupId);
  const [title,setTitle]=useState('');
  const [questions,setQuestions]=useState(()=>[blankQuestion()]);
  const [draft,setDraft]=useState(false);
  const ongoing=room&&room.phase!=='finished';
  function change(index:number,patch:Partial<QuizQuestion>) {
    setQuestions(items=>items.map((question,i)=>i===index?{...question,...patch}:question));
  }
  return <div className={styles.quizPanel}>
    <h2>Sinf viktorinasi</h2>
    {room&&<>
      <p>Xona kodi <strong className={styles.quizCode}>{room.code}</strong></p>
      <QuizStatus room={room}/>
      <div className={styles.quizActions}>
        {room.phase==='waiting'&&<button type="button" disabled={busy||!room.scoreboard.length} onClick={()=>void send({action:'start',id:room.id})}>Boshlash</button>}
        {ongoing&&<button type="button" disabled={busy} onClick={()=>void send({action:'close',id:room.id})}>Viktorinani yakunlash</button>}
      </div>
    </>}
    {!ongoing&&!draft&&<button type="button" onClick={()=>setDraft(true)}>Yangi viktorina</button>}
    {!ongoing&&draft&&<form onSubmit={async event=>{event.preventDefault();await send({action:'create',groupId,title,questions});}}>
      <label>Viktorina nomi<input required maxLength={80} value={title} onChange={event=>setTitle(event.target.value)}/></label>
      {questions.map((question,index)=><fieldset key={index}>
        <legend>{index+1}-savol</legend>
        <label>Savol<input required maxLength={180} value={question.prompt} onChange={event=>change(index,{prompt:event.target.value})}/></label>
        <div className={styles.quizChoices}>{question.options.map((option,choice)=><label key={choice}>Javob {choice+1}
          <input required maxLength={100} value={option} onChange={event=>change(index,{options:question.options.map((value,i)=>i===choice?event.target.value:value)})}/></label>)}</div>
        <label>To‘g‘ri javob<select value={question.correct} onChange={event=>change(index,{correct:Number(event.target.value)})}>
          {question.options.map((_,choice)=><option key={choice} value={choice}>Javob {choice+1}</option>)}</select></label>
        {questions.length>1&&<button type="button" onClick={()=>setQuestions(items=>items.filter((_,i)=>i!==index))}>Savolni olib tashlash</button>}
      </fieldset>)}
      <div className={styles.quizActions}>
        <button type="button" disabled={questions.length>=12} onClick={()=>setQuestions(items=>[...items,blankQuestion()])}>Savol qo‘shish</button>
        <button type="submit" disabled={busy}>Xona ochish</button>
      </div>
    </form>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
