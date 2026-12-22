import Link from 'next/link';
import { getPrisma } from '@/lib/db';
import { today } from '@/lib/entities';
import { SaveForm } from '@/app/teacher/dashboard/save-form';
import { attendanceHref } from './admin-attendance';
import styles from './admin.module.css';
import education from './education.module.css';

const endpoint='/api/admin/classroom' as const;
type Lesson={id:string;title:string;date:string;notes:string;moduleId:string|null;blockId:string|null};
type Module={id:string;title:string;description:string;blocks:{id:string;title:string}[]};

function LessonFields({modules,lesson,moduleId}:{modules:Module[];lesson?:Lesson;moduleId?:string}){
  const date=today();
  return <div className="field-grid">
    <label className="field">Dars mavzusi<input name="title" required maxLength={160} defaultValue={lesson?.title}/></label>
    <label className="field">Dars sanasi<input name="date" type="date" required defaultValue={lesson?.date??date}
      readOnly={Boolean(lesson&&lesson.date<=date)}/></label>
    <label className="field">Modul yoki blok<select name="placement" defaultValue={lesson?.blockId?'block:'+lesson.blockId:
      lesson?.moduleId?'module:'+lesson.moduleId:moduleId?'module:'+moduleId:''}>
      <option value="">Modulga biriktirilmagan</option>
      {modules.map(module=><optgroup label={module.title} key={module.id}>
        <option value={'module:'+module.id}>{module.title}</option>
        {module.blocks.map(block=><option value={'block:'+block.id} key={block.id}>{block.title}</option>)}
      </optgroup>)}
    </select></label>
    <label className="field">Dars materiali<textarea name="notes" rows={3} maxLength={4000} defaultValue={lesson?.notes??''}/></label>
  </div>;
}
function LessonEditor({groupId,lesson,modules,selected}:{groupId:string;lesson:Lesson;modules:Module[];selected?:string}){
  return <details id={'lesson-'+lesson.id} className={education.target} open={selected===lesson.id||undefined}>
    <summary>{lesson.date} · {lesson.title}</summary>
    <div><SaveForm endpoint={endpoint} action="lesson" context={{groupId,lessonId:lesson.id}}>
      <LessonFields modules={modules} lesson={lesson}/>
      <div><button className="primary-button">Darsni saqlash</button></div>
    </SaveForm><div className={education.links}>
      <Link className={styles.tableLink} href={attendanceHref(groupId,lesson.date)}>Bu dars davomati</Link>
      {lesson.notes.trim()&&<Link className={styles.tableLink} href={'/materials?item='+encodeURIComponent(lesson.id)}>Dars materiali</Link>}
    </div></div>
  </details>;
}

export async function AdminCurriculum({groupId,selected}:{groupId:string;selected?:string}){
  const db=getPrisma();
  const [modules,lessons]=await Promise.all([
    db.courseModule.findMany({where:{groupId},orderBy:{position:'asc'},select:{id:true,title:true,description:true,
      blocks:{orderBy:{position:'asc'},select:{id:true,title:true}}}}),
    db.lesson.findMany({where:{groupId},orderBy:[{date:'desc'},{id:'asc'}],
      select:{id:true,title:true,date:true,notes:true,moduleId:true,blockId:true}}),
  ]);
  const unassigned=lessons.filter(lesson=>!lesson.moduleId);
  const lessonRow=(lesson:Lesson)=><LessonEditor key={lesson.id} groupId={groupId} lesson={lesson} modules={modules} selected={selected}/>;
  return <section className="panel" id="curriculum-admin">
    <div className="panel-header"><div><h2>Kurs dasturi</h2><p>{modules.length} ta modul · {lessons.length} ta dars</p></div></div>
    <div className={education.curriculum}>
      <details><summary>Modul qo‘shish</summary><div>
        <SaveForm endpoint={endpoint} action="module" context={{groupId}} resetOnSave>
          <div className="field-grid">
            <label className="field">Modul nomi<input name="title" required maxLength={160}/></label>
            <label className="field">Tavsif<textarea name="description" rows={2} maxLength={4000}/></label>
          </div><div><button className="primary-button">Modul yaratish</button></div>
        </SaveForm>
      </div></details>
      <details><summary>Dars qo‘shish</summary><div>
        <SaveForm endpoint={endpoint} action="lesson" context={{groupId}} resetOnSave>
          <LessonFields modules={modules}/><div><button className="primary-button">Dars yaratish</button></div>
        </SaveForm>
      </div></details>
      {modules.map(module=>{
        const assigned=lessons.filter(lesson=>lesson.moduleId===module.id);
        return <details key={module.id} id={'module-'+module.id} className={education.target}
          open={(selected===module.id||assigned.some(lesson=>lesson.id===selected))||undefined}>
          <summary>{module.title} <span className={education.sub}>· {assigned.length} ta dars</span></summary>
          <div>
            <details><summary>Modulni tahrirlash</summary><div>
              <SaveForm endpoint={endpoint} action="module" context={{groupId,moduleId:module.id}}>
                <div className="field-grid"><label className="field">Modul nomi<input name="title" defaultValue={module.title} required maxLength={160}/></label>
                  <label className="field">Tavsif<textarea name="description" rows={2} defaultValue={module.description} maxLength={4000}/></label></div>
                <div><button className="primary-button">Modulni saqlash</button></div>
              </SaveForm>
            </div></details>
            <details><summary>Modulga dars qo‘shish</summary><div>
              <SaveForm endpoint={endpoint} action="lesson" context={{groupId}} resetOnSave>
                <LessonFields modules={modules} moduleId={module.id}/><div><button className="primary-button">Dars yaratish</button></div>
              </SaveForm>
            </div></details>
            <details><summary>Blok qo‘shish</summary><div>
              <SaveForm endpoint={endpoint} action="block" context={{groupId,moduleId:module.id}} resetOnSave>
                <label className="field">Blok nomi<input name="title" required maxLength={160}/></label>
                <div><button className="primary-button">Blok yaratish</button></div>
              </SaveForm>
            </div></details>
            {assigned.filter(lesson=>!lesson.blockId).map(lessonRow)}
            {module.blocks.map(block=><details key={block.id} open={assigned.some(lesson=>lesson.blockId===block.id&&lesson.id===selected)||undefined}>
              <summary>{block.title}</summary><div>
                <SaveForm endpoint={endpoint} action="block" context={{groupId,moduleId:module.id,blockId:block.id}}>
                  <label className="field">Blok nomi<input name="title" required maxLength={160} defaultValue={block.title}/></label>
                  <div><button className="secondary-button">Blokni saqlash</button></div>
                </SaveForm>
                {assigned.filter(lesson=>lesson.blockId===block.id).map(lessonRow)}
              </div>
            </details>)}
          </div>
        </details>;
      })}
      {!!unassigned.length&&<details open={unassigned.some(lesson=>lesson.id===selected)||undefined}>
        <summary>Modulsiz darslar · {unassigned.length}</summary><div>{unassigned.map(lessonRow)}</div>
      </details>}
      {!modules.length&&!lessons.length&&<p className="empty">Kurs dasturiga modul yoki dars qo‘shilmagan.</p>}
    </div>
  </section>;
}
