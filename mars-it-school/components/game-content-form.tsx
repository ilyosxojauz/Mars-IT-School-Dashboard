'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { GameContentInput } from '@/lib/game-content';
import { algoCategories } from '@/lib/algo-catalog';
import { battleCategories } from '@/lib/battle-rules';
import { codeLabels,difficultyLabels,languageLabels,modeLabels } from '@/lib/typing-rules';
import styles from './admin-games.module.css';

type Item=GameContentInput;
function Field({label,children}:{label:string;children:ReactNode}) {
  return <label className="field">{label}{children}</label>;
}
function Select({name,label,items,value}:{name:string;label:string;items:Record<string,string>;value:string}) {
  return <Field label={label}><select name={name} defaultValue={value}>{Object.entries(items).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></Field>;
}
function Text({name,label,value,limit,area=false}:{name:string;label:string;value:string;limit:number;area?:boolean}) {
  return <Field label={label}>{area?<textarea name={name} defaultValue={value} maxLength={limit} rows={3} required/>:
    <input name={name} defaultValue={value} maxLength={limit} required/>}</Field>;
}
export function GameContentForm({item,editing,path}:{item:Item;editing:boolean;path:string}) {
  const router=useRouter();
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [mode,setMode]=useState(item.kind==='typing'?item.data.mode:'words');

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(saving)return;
    const fields=new FormData(event.currentTarget);
    const value=(name:string)=>String(fields.get(name)??'');
    const key=editing?item.key:value('key');
    setSaving(true);
    setStatus('');
    setError('');
    try{
      let data;
      switch(item.kind){
        case 'typing':data={
          prompt:value('prompt'),mode,language:mode==='daily'?'uz':value('language')||item.data.language,
          difficulty:mode==='daily'?'medium':value('difficulty'),code:value('code')||item.data.code,
          step:Number(value('step')||1),date:value('date'),enabled:fields.has('enabled'),
        }; break;
        case 'battle':data={
          category:value('category')||item.data.category,difficulty:value('difficulty')||item.data.difficulty,
          prompt:value('prompt'),options:[1,2,3,4].map(index=>value('option'+index)),correct:Number(value('correct')),
        };break;
        case 'algo':data={
          category:value('category'),title:value('title'),description:value('description'),input:value('input'),
          output:value('output'),level:value('level'),xp:Number(value('xp')),
          params:value('params').split(',').map(param=>param.trim()).filter(Boolean),languages:fields.getAll('languages'),
          examples:JSON.parse(value('examples')),hidden:JSON.parse(value('hidden')),
        };break;
      }
      const res=await fetch('/api/admin/game-content',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({kind:item.kind,key,data})});
      const result=await res.json().catch(()=>null);
      if(!res.ok){setError(result?.error??'Saqlash amalga oshmadi.');return;}
      if(!editing)router.replace(path+'?'+new URLSearchParams({edit:key}));
      else {setStatus('Saqlandi.');router.refresh();}
    }catch(reason){
      setError(reason instanceof SyntaxError?'Test misollari JSON formatida bo‘lishi kerak.':'Saqlash xizmatiga ulanib bo‘lmadi.');
    }finally{setSaving(false);}
  }
  return <form className={styles.form} onSubmit={save}>
    <div className="field-grid">
      {!editing&&<Field label="Identifikator"><input name="key" required maxLength={50} pattern="[a-z0-9][a-z0-9-]{0,49}" placeholder="masalan, orbital-mashq"/></Field>}
      {item.kind==='typing'&&<>
        <Field label="Rejim"><select value={mode} onChange={event=>setMode(event.target.value as typeof mode)}>
          {Object.entries(modeLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></Field>
        {mode==='daily'?<Field label="Musobaqa sanasi"><input type="date" name="date" defaultValue={item.data.date} required/></Field>:<>
          {mode==='code'?<Select name="code" label="Kod tili" value={item.data.code} items={codeLabels}/>:
            <Select name="language" label="Til" value={item.data.language} items={languageLabels}/>}
          <Select name="difficulty" label="Qiyinlik" value={item.data.difficulty} items={difficultyLabels}/>
          {(mode==='course'||mode==='stages')&&<Field label={mode==='course'?'Mashq raqami':'Bosqich raqami'}>
            <input type="number" name="step" min={1} max={mode==='course'?4:8} defaultValue={item.data.step} required/>
          </Field>}
        </>}
        <Text name="prompt" label="Mashq matni" value={item.data.prompt} limit={1500} area/>
        <label className={styles.check}><input type="checkbox" name="enabled" defaultChecked={item.data.enabled}/> Faol</label>
      </>}
      {item.kind==='battle'&&<>
        {editing&&item.key.startsWith('bank-')?<p className={styles.help}>{item.data.category} · {difficultyLabels[item.data.difficulty]}</p>:<>
          <Select name="category" label="Mavzu" value={item.data.category} items={Object.fromEntries(battleCategories.map(key=>[key,key]))}/>
          <Select name="difficulty" label="Qiyinlik" value={item.data.difficulty} items={difficultyLabels}/>
        </>}
        <Text name="prompt" label="Savol" value={item.data.prompt} limit={350} area/>
        {item.data.options.map((option,index)=><Text key={index} name={'option'+(index+1)} value={option} label={'Variant '+(index+1)} limit={160}/>)}
        <Select name="correct" label="To‘g‘ri javob" value={String(item.data.correct)} items={{'0':'Variant 1','1':'Variant 2','2':'Variant 3','3':'Variant 4'}}/>
      </>}
      {item.kind==='algo'&&<>
        <Text name="title" label="Masala nomi" value={item.data.title} limit={160}/>
        <Select name="category" label="Kategoriya" value={item.data.category} items={algoCategories}/>
        <Select name="level" label="Daraja" value={item.data.level} items={{'Boshlang‘ich':'Boshlang‘ich','O‘rta':'O‘rta'}}/>
        <Field label="XP mukofoti"><input type="number" name="xp" min={0} max={1000} defaultValue={item.data.xp} required/></Field>
        <Field label="Ruxsat etilgan tillar">
          <select multiple name="languages" defaultValue={item.data.languages} required><option value="python">Python</option><option value="javascript">JavaScript</option></select>
        </Field>
        <Field label="Funksiya parametrlari (vergul bilan)"><input name="params" defaultValue={item.data.params.join(', ')} maxLength={260}/></Field>
        <Text name="description" label="Masala sharti" value={item.data.description} limit={4000} area/>
        <Text name="input" label="Kiruvchi ma’lumot" value={item.data.input} limit={1500} area/>
        <Text name="output" label="Chiquvchi ma’lumot" value={item.data.output} limit={1500} area/>
        <Field label="Ochiq misollar (JSON)"><textarea className={styles.code} name="examples" rows={6} defaultValue={JSON.stringify(item.data.examples,null,2)} required/></Field>
        <Field label="Yashirin testlar (JSON)"><textarea className={styles.code} name="hidden" rows={6} defaultValue={JSON.stringify(item.data.hidden,null,2)} required/></Field>
      </>}
    </div>
    {item.kind==='algo'&&<p className={styles.help}>Har bir testda <code>args</code> va <code>expected</code> bo‘lsin. Runner jami 9 tagacha testni tekshiradi.</p>}
    {item.kind==='typing'&&mode==='daily'&&<p className={styles.help}>Kunlik musobaqa o‘zbek tilida, o‘rta qiyinlikda va 30 soniya davom etadi. Ishtirokchi boshlaganidan so‘ng sana matni saqlanadi.</p>}
    <div className={styles.actions}><button className="primary-button" disabled={saving}>{saving?'Saqlanmoqda…':'Saqlash'}</button>
      {status&&<span role="status">{status}</span>}
      {error&&<span className="form-error" role="alert">{error}</span>}
    </div>
  </form>;
}
