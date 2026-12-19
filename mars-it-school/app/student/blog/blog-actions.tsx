'use client';

import { Flag, Heart } from 'lucide-react';
import { CommunityButton,CommunityForm,formText } from '@/components/community-action';
import styles from '../community.module.css';

export function BlogCompose({groups}:{groups:{id:string;name:string}[]}){
  return <details className={styles.card}>
    <summary>Post yaratish</summary>
    <CommunityForm label="E’lon qilish" build={form=>form} reset formClass={styles.form} buttonClass={styles.primary}>
      <label>Sarlavha<input name="title" required minLength={3} maxLength={100}/></label>
      <label>Matn<textarea name="body" required maxLength={2500}/></label>
      <label>Guruh<select name="groupId"><option value="">Umumiy markaz</option>
        {groups.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Loyiha havolasi<input name="projectUrl" type="url" placeholder="https://…" maxLength={500}/></label>
      <label>Rasm (JPEG, PNG yoki WebP, 4 MB gacha)<input name="image" type="file" accept="image/jpeg,image/png,image/webp"/></label>
    </CommunityForm>
  </details>;
}
export function LikePost({id,liked,count}:{id:string;liked:boolean;count:number}){
  return <CommunityButton pressed={liked} buttonClass={styles.button} action={{action:'like',postId:id,liked:!liked}}>
    <Heart size={16} aria-hidden/> {count} Like
  </CommunityButton>;
}
export function WriteComment({postId,parentId}:{postId:string;parentId?:string}){
  return <CommunityForm label={parentId?'Javob yuborish':'Izoh yozish'} reset formClass={styles.form} buttonClass={styles.button}
    build={form=>({action:'comment',postId,parentId,body:formText(form,'body')})}>
    <label>{parentId?'Javob':'Izoh'}<textarea name="body" required maxLength={800}/></label>
  </CommunityForm>;
}
export function ReportContent({postId,commentId}:{postId:string;commentId?:string}){
  return <details>
    <summary><Flag size={13} aria-hidden/> Shikoyat qilish</summary>
    <CommunityForm label="Shikoyat yuborish" reset formClass={styles.form} buttonClass={styles.button}
      build={form=>({action:'report',postId,commentId,reason:formText(form,'reason')})}>
      <label>Sabab<textarea name="reason" required minLength={5} maxLength={350}/></label>
    </CommunityForm>
  </details>;
}
