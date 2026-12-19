'use client';

import type { ReactNode } from 'react';
import { CommunityButton,CommunityForm,formText } from './community-action';
import { contentStates,eventKinds } from '@/lib/community-rules';

const field='field';
type Teacher={id:string;firstName:string;lastName:string};
type EventItem={id:string;teacherId:string|null;title:string;description:string;location:string;kind:string;capacity:number;
  startsAt:string;endsAt:string;status:string};
type Contest={id:string;title:string;description:string;preparation:string;topics:string[];teamLimit:number;
  opensAt:string;startsAt:string;endsAt:string;status:string};

function Status({value}:{value?:string}){
  return <label className={field}>Holat<select name="status" defaultValue={value??'DRAFT'}>
    {Object.entries(contentStates).map(([id,label])=><option key={id} value={id}>{label}</option>)}
  </select></label>;
}
function AdminForm({children,label,build,reset=false}:{children:ReactNode;label:string;build:(data:FormData)=>object;reset?:boolean}){
  return <CommunityForm admin label={label} build={build} reset={reset} formClass="dialog-body" buttonClass="primary-button">{children}</CommunityForm>;
}
export function AdminEventForm({item,teachers}:{item?:EventItem;teachers:Teacher[]}){
  return <AdminForm label={item?'Tadbirni saqlash':'Tadbir yaratish'} reset={!item}
    build={f=>({action:'event',id:item?.id,teacherId:formText(f,'teacherId'),title:formText(f,'title'),
      description:formText(f,'description'),location:formText(f,'location'),kind:formText(f,'kind'),capacity:Number(f.get('capacity')),
      startsAt:formText(f,'startsAt'),endsAt:formText(f,'endsAt'),status:formText(f,'status')})}>
    <div className="settings-grid">
      <label className={field}>Nomi<input name="title" defaultValue={item?.title} required minLength={3} maxLength={100}/></label>
      <label className={field}>Turi<select name="kind" defaultValue={item?.kind??'EVENT'}>
        {Object.entries(eventKinds).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label className={field}>Manzil<input name="location" defaultValue={item?.location} required minLength={2} maxLength={150}/></label>
      <label className={field}>Ustoz<select name="teacherId" defaultValue={item?.teacherId??''} required><option value="">Ustozni tanlang</option>
        {teachers.map(teacher=><option key={teacher.id} value={teacher.id}>{teacher.firstName+' '+teacher.lastName}</option>)}</select></label>
      <label className={field}>Boshlanish (Toshkent)<input type="datetime-local" step={1} name="startsAt" defaultValue={item?.startsAt} required/></label>
      <label className={field}>Tugash (Toshkent)<input type="datetime-local" step={1} name="endsAt" defaultValue={item?.endsAt} required/></label>
      <label className={field}>Sig‘im<input type="number" name="capacity" min={1} max={10000} defaultValue={item?.capacity} required/></label>
      <Status value={item?.status}/>
    </div>
    <label className={field}>Tavsif<textarea name="description" defaultValue={item?.description} required maxLength={1800}/></label>
  </AdminForm>;
}
export function AdminContestForm({item,finalized=false}:{item?:Contest;finalized?:boolean}){
  return <AdminForm label={item?'Tanlovni saqlash':'Tanlov yaratish'} reset={!item} build={f=>({
    action:'contest',id:item?.id,title:formText(f,'title'),description:formText(f,'description'),preparation:formText(f,'preparation'),
    topics:formText(f,'topics').split('\n').map(value=>value.trim()).filter(Boolean),teamLimit:Number(f.get('teamLimit')),
    opensAt:formText(f,'opensAt'),startsAt:formText(f,'startsAt'),endsAt:formText(f,'endsAt'),status:formText(f,'status'),
  })}>
    <div className="settings-grid">
      <label className={field}>Nomi<input name="title" readOnly={finalized} required minLength={3} maxLength={100} defaultValue={item?.title}/></label>
      <label className={field}>Jamoa a’zolari limiti<input type="number" name="teamLimit" readOnly={finalized} required min={2} max={12} defaultValue={item?.teamLimit??4}/></label>
      <label className={field}>Ro‘yxat ochilishi (Toshkent)<input name="opensAt" type="datetime-local" step={1} readOnly={finalized} required defaultValue={item?.opensAt}/></label>
      <label className={field}>Boshlanish (Toshkent)<input name="startsAt" type="datetime-local" step={1} readOnly={finalized} required defaultValue={item?.startsAt}/></label>
      <label className={field}>Topshirish muddati (Toshkent)<input name="endsAt" type="datetime-local" step={1} readOnly={finalized} required defaultValue={item?.endsAt}/></label>
      <Status value={item?.status}/>
    </div>
    <label className={field}>Tavsif<textarea name="description" readOnly={finalized} defaultValue={item?.description} required maxLength={1800}/></label>
    <label className={field}>Tayyorgarlik<textarea name="preparation" readOnly={finalized} defaultValue={item?.preparation} maxLength={3000}/></label>
    <label className={field}>Mavzular (har biri alohida qatorda)<textarea name="topics" readOnly={finalized} defaultValue={item?.topics.join('\n')} required/></label>
  </AdminForm>;
}
export function GradeProject({contestId,entryId,score,feedback}:{contestId:string;entryId:string;score:number|null;feedback:string|null}){
  return <AdminForm label="Bahoni saqlash" build={f=>({action:'grade',contestId,entryId,score:Number(f.get('score')),feedback:formText(f,'feedback')})}>
    <label className={field}>Ball (0–100)<input name="score" type="number" min={0} max={100} required defaultValue={score??undefined}/></label>
    <label className={field}>Fikr-mulohaza<textarea name="feedback" maxLength={1000} defaultValue={feedback??''}/></label>
  </AdminForm>;
}
export function ModerationButtons({postId,commentId,hidden,reportId}:{postId?:string;commentId?:string;hidden?:boolean;reportId?:string}){
  if(reportId)return <div className="tabs"><CommunityButton admin buttonClass="secondary-button" action={{action:'resolve',reportId,hide:false}}>Shikoyatni yopish</CommunityButton>
    <CommunityButton admin buttonClass="secondary-button" action={{action:'resolve',reportId,hide:true}}>Kontentni yashirish</CommunityButton></div>;
  return <CommunityButton admin buttonClass="secondary-button" action={{action:'moderate',postId,commentId,hidden:!hidden}}>
    {hidden?'Ko‘rsatish':'Yashirish'}
  </CommunityButton>;
}
