'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Code2, Play, Send, Terminal } from 'lucide-react';
import { starterCode, type Language } from '@/lib/algo-catalog';
import type { Problem } from '@/lib/algo-catalog';
import type { algoHistory, judgeAlgo } from '@/lib/algo';
import styles from './algo.module.css';

type History = Omit<Awaited<ReturnType<typeof algoHistory>>[number],'createdAt'> & {createdAt:string};
const languages:Record<Language,string>={python:'Python',javascript:'JavaScript'};
const date=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'});
const syntax=/(#[^\n]*|\/\/[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:def|function|return|const|let|var|if|else|elif|for|of|in|while|break|continue|pass|and|or|not|True|False|None|true|false|null)\b|\b\d+(?:\.\d+)?\b)/g;
function highlight(code:string,language:Language){
  const pattern=language==='python'?new RegExp(syntax.source.replace('|\\/\\/[^\\n]*',''),'g'):new RegExp(syntax.source.replace('#[^\\n]*|',''),'g');
  return code.split(pattern).map((part,index)=>index%2===0?part:<span key={index} data-token={part.startsWith('#')||part.startsWith('//')?'comment':part[0]==='\''||part[0]==='"'?'string':/^\d/.test(part)?'number':'keyword'}>{part}</span>);
}

export function AlgoEditor({problem,ready,history}: {problem:Problem;ready:boolean;history:History[]}) {
  const router=useRouter();
  const preferred=problem.category==='javascript'?'javascript':'python';
  const last=history[0]?.language as Language;
  const first=problem.languages.includes(last)?last:problem.languages.includes(preferred)?preferred:problem.languages[0];
  const [language,setLanguage]=useState<Language>(first);
  const [drafts,setDrafts]=useState(()=>Object.fromEntries((['python','javascript'] as const).map(lang=>
    [lang,history.find(row=>row.language===lang)?.source??starterCode(problem,lang)])));
  const [busy,setBusy]=useState<'run'|'submit'|null>(null);
  const [result,setResult]=useState<Awaited<ReturnType<typeof judgeAlgo>>|null>(null);
  const [error,setError]=useState('');
  const [tab,setTab]=useState<'tests'|'console'|'history'>('tests');
  const lines=useRef<HTMLDivElement>(null), mirror=useRef<HTMLPreElement>(null), editor=useRef<HTMLTextAreaElement>(null);
  const code=drafts[language];
  function change(value:string){setDrafts(current=>({...current,[language]:value.slice(0,6000)}));}
  async function check(action:'run'|'submit'){
    if(busy||!ready||!code.trim())return;
    setBusy(action);setResult(null);setError('');setTab('tests');
    try {
      const response=await fetch('/api/student/algo',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({problemId:problem.id,language,code,action})});
      const value=await response.json();
      if(!response.ok)throw Error(value.error??'Tekshiruv amalga oshmadi.');
      setResult(value);
      if(action==='submit')router.refresh();
    } catch(problem){setError(problem instanceof Error?problem.message:'Tekshiruv amalga oshmadi.');}
    finally {setBusy(null);}
  }
  return <div className={styles.editorStack}>
    <section className={styles.editorCard} aria-label="Code Editor">
      <div className={styles.editorTop}><strong><Code2 size={19} aria-hidden/> Code Editor</strong>
        <select aria-label="Dasturlash tili" value={language} disabled={Boolean(busy)} onChange={event=>{setLanguage(event.target.value as Language);setResult(null);setError('');}}>{problem.languages.map(id=><option key={id} value={id}>{languages[id]}</option>)}</select>
      </div>
      <div className={styles.codeArea}>
        <div className={styles.lines} ref={lines} aria-hidden>{code.split('\n').map((_,index)=><div key={index}>{index+1}</div>)}</div>
        <div className={styles.inputArea}>
          <pre ref={mirror} aria-hidden>{highlight(code,language)}{'\n'}</pre>
          <textarea ref={editor} value={code} maxLength={6000} aria-label="Yechim kodi" spellCheck={false} autoCapitalize="off" autoComplete="off"
            onChange={event=>change(event.target.value)}
            onScroll={event=>{const area=event.currentTarget;if(mirror.current){mirror.current.scrollTop=area.scrollTop;mirror.current.scrollLeft=area.scrollLeft;}if(lines.current)lines.current.scrollTop=area.scrollTop;}}
            onKeyDown={event=>{
              if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();void check('run');return;}
              if(event.key!=='Tab'||event.shiftKey)return;
              event.preventDefault();
              const {selectionStart:start,selectionEnd:end}=event.currentTarget;
              const space=language==='python'?'    ':'  ';
              if(code.length+space.length-(end-start)>6000)return;
              change(code.slice(0,start)+space+code.slice(end));
              requestAnimationFrame(()=>editor.current?.setSelectionRange(start+space.length,start+space.length));
            }}/>
        </div>
      </div>
      <div className={styles.commands}>
        <div><button type="button" onClick={()=>void check('run')} disabled={!ready||Boolean(busy)||!code.trim()}><Play size={16} aria-hidden/> {busy==='run'?'Ishlayapti…':'Run'}</button>
          <button type="button" onClick={()=>void check('submit')} disabled={!ready||Boolean(busy)||!code.trim()}><Send size={15} aria-hidden/> {busy==='submit'?'Tekshirilmoqda…':'Submit'}</button></div>
        <span>{code.length}/6000</span>
      </div>
      {!ready&&<p className={styles.unavailable} role="status">Kod tekshirish muhiti hozir ulanmagan. <button type="button" onClick={()=>router.refresh()}>Qayta tekshirish</button></p>}
    </section>
    <section className={styles.results} aria-label="Kod tekshirish paneli">
      <div className={styles.tabs}>{([['tests','Test Results'],['console','Console'],['history','Urinishlar tarixi']] as const).map(([id,label])=>
        <button type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} key={id}>{label}</button>)}</div>
      {error&&<p className={styles.unavailable} role="alert">{error}</p>}
      {tab==='tests'&&(result?<div className={styles.resultsBody}>
        <p className={result.status==='Accepted'||result.status==='Samples Passed'?styles.accepted:styles.failed} role="status">
          {result.status} · {result.passed}/{result.total} {result.awarded>0?' · +'+result.awarded+' XP':''}</p>
        {result.cases.map((item,index)=><details key={index}><summary>{item.sample?'Misol':'Yashirin test'} {index+1} · {item.status}</summary>
          {item.sample?<dl><dt>Kirish</dt><dd><code>{JSON.stringify(item.args)}</code></dd>
            <dt>Kutilgan</dt><dd><code>{JSON.stringify(item.expected)}</code></dd>
            <dt>Natija</dt><dd><code>{item.error??JSON.stringify(item.output)}</code></dd></dl>:<p>Yashirin testning qiymatlari ko‘rsatilmaydi.</p>}
        </details>)}
      </div>:<p className={styles.resultEmpty}>{busy?'Kod testlardan o‘tkazilmoqda…':'Run bilan misollarni tekshiring. Submit barcha testlarga yuboradi.'}</p>)}
      {tab==='console'&&<div className={styles.resultsBody}><strong><Terminal size={16} aria-hidden/> Misollar chiqishi</strong>
        {result?.cases.some(item=>item.sample&&(item.error||item.log?.length))?
          result.cases.map((item,index)=>item.sample&&(item.error||item.log?.length)?<pre key={index}>{['Misol '+(index+1),...(item.log??[]),...(item.error?[item.error]:[])].join('\n')}</pre>:null):
          <p>Console chiqishi yo‘q.</p>}</div>}
      {tab==='history'&&<div className={styles.resultsBody}>{history.length?<ul className={styles.history}>{history.map(item=>
        <li key={item.id}><span>{item.status==='Accepted'&&<Check size={16} aria-hidden/>}{item.status} · {item.passed}/{item.total}</span>
          <small>{date.format(new Date(item.createdAt))} · {languages[item.language as Language]}</small>
          <button type="button" disabled={Boolean(busy)} onClick={()=>{
            if(!problem.languages.includes(item.language as Language))return;
            setLanguage(item.language as Language);setDrafts(current=>({...current,[item.language]:item.source}));setResult(null);setError('');
          }}>Kodni ochish</button></li>)}</ul>:<p>Hozircha Submit orqali topshirilgan yechimlar yo‘q.</p>}</div>}
    </section>
  </div>;
}
