import Link from 'next/link';
import type { ReactNode } from 'react';
import { getPrisma } from '@/lib/db';
import { nameOf,personHref } from '@/lib/admin-people';
import { dashboardDay,activeEnrollments } from '@/lib/admin-operations';
import { algoBank,contentOf,type GameContentInput,type TypingExercise } from '@/lib/game-content';
import { algoRunnerReady } from '@/lib/algo';
import { algoCategories } from '@/lib/algo-catalog';
import { battleBank,type BattleQuestion } from '@/lib/battle-questions';
import { battleCategories,battleDifficulties } from '@/lib/battle-rules';
import { playCatalog,playGames } from '@/lib/play-catalog';
import { quizScore,quizTimeline } from '@/lib/play-quiz';
import { lessonWindowsForDay } from '@/lib/play-schedule';
import { codeLabels,dailyTarget,defaultTypingConfig,difficultyLabels,modeLabels,modes,typingScope,type TypingMode } from '@/lib/typing-rules';
import { createTypingPrompt } from '@/lib/typing-content';
import { EducationTable } from './education-tracking';
import { GameContentForm } from './game-content-form';
import admin from './admin.module.css';
import people from './people.module.css';
import styles from './admin-games.module.css';

const urls={typing:'/typing-arena',battle:'/battle-arena',play:'/play',algo:'/algo'} as const;
export type GamePage=keyof typeof urls;
export type GameQuery=Record<string,string|string[]|undefined>;
const pageSize=15;
const read=(query:GameQuery,key:string)=>typeof query[key]==='string'?query[key].slice(0,150):'';
const pageNumber=(query:GameQuery)=>Math.max(1,Math.min(10000,Number.parseInt(read(query,'p'),10)||1));
const fullDate=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short',hourCycle:'h23'});
const nameSelect={id:true,firstName:true,lastName:true} as const;

function href(path:string,query:GameQuery,changes:Record<string,string>){
  const params=new URLSearchParams();
  for(const key of ['mode','category','difficulty','date','scope','game','group','status','edit','room','item','p']){
    const value=changes[key]??read(query,key);
    if(value)params.set(key,value);
  }
  return path+(params.size?'?'+params:'');
}
function StudentName({student}:{student:{id:string;firstName:string;lastName:string}|null}){
  return student?<Link className={admin.tableLink} href={personHref('students',student.id)}>{nameOf(student)}</Link>:'Bot';
}
function Panel({title,actions,children}:{title:string;actions?:ReactNode;children:ReactNode}){
  return <section className="panel"><div className="panel-header"><h2>{title}</h2>{actions}</div>{children}</section>;
}
function Pager({path,query,count}:{path:string;query:GameQuery;count:number}){
  const p=pageNumber(query);
  if(count<=pageSize&&p===1)return null;
  return <nav className={styles.pagination} aria-label="Natijalar sahifalari">
    {p>1&&<Link className="secondary-button" href={href(path,query,{p:String(p-1)})}>Oldingi</Link>}
    <span>{p} / {Math.max(1,Math.ceil(count/pageSize))}</span>
    {p*pageSize<count&&<Link className="secondary-button" href={href(path,query,{p:String(p+1)})}>Keyingi</Link>}
  </nav>;
}
function Filter({label,name,value,options}:{label:string;name:string;value:string;options:readonly (readonly [string,string])[]}){
  return <label>{label}<select name={name} defaultValue={value}><option value="">Barchasi</option>
    {options.map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>;
}
function Editor({kind,path,query,selected,blank}:{kind:'typing'|'battle'|'algo';path:string;query:GameQuery;selected?:GameContentInput;blank:GameContentInput}){
  const editing=Boolean(selected);
  const title=kind==='typing'?'matn':kind==='battle'?'savol':'masala';
  const active=read(query,'edit');
  if(!active)return null;
  if(!editing&&active!=='new')return <p className="empty">Kontent topilmadi.</p>;
  const item=selected??blank;
  return <Panel title={editing?'Tahrirlash · '+item.key:'Yangi '+title} actions={
    <Link className="secondary-button" href={href(path,query,{edit:''})}>Yopish</Link>}>
    <div className={people.detail}><GameContentForm key={editing?item.key:'new'} item={item} editing={editing} path={path}/></div>
  </Panel>;
}
const emptyTyping:GameContentInput={kind:'typing',key:'',data:{mode:'words',language:'uz',difficulty:'medium',code:'javascript',step:1,date:'',prompt:'',enabled:true}};
const emptyBattle:GameContentInput={kind:'battle',key:'',data:{category:'Beginner',difficulty:'easy',prompt:'',options:['','','',''],correct:0}};
const emptyAlgo:GameContentInput={kind:'algo',key:'',data:{category:'python',title:'',description:'',input:'',output:'',
  params:['value'],level:'Boshlang‘ich',xp:15,languages:['python','javascript'],
  examples:[{args:[2],expected:4}],hidden:[{args:[7],expected:14}]}};

async function Typing({query}:{query:GameQuery}){
  const db=getPrisma(),path=urls.typing;
  const rawMode=read(query,'mode') as TypingMode;
  const mode=modes.includes(rawMode)?rawMode:undefined;
  const date=dashboardDay(query.date);
  const scope=read(query,'scope')||(mode==='daily'?typingScope({...defaultTypingConfig,mode},date):typingScope(defaultTypingConfig,date));
  const where={mode,...(mode==='daily'?{dailyDate:date}:{}),finishedAt:{not:null}};
  const [content,runs,count,leaders,daily]=await Promise.all([
    contentOf<TypingExercise>(db,'typing'),
    db.typingRun.findMany({where,skip:(pageNumber(query)-1)*pageSize,take:pageSize,orderBy:[{finishedAt:'desc'},{id:'desc'}],
      select:{id:true,scope:true,mode:true,finishedAt:true,student:{select:nameSelect},wpm:true,accuracy:true,errors:true,dailyCoins:true}}),
    db.typingRun.count({where}),
    db.$queryRaw<{id:string;firstName:string;lastName:string;wpm:number;accuracy:number;errors:number}[]>`
      SELECT student.id, student."firstName", student."lastName", records.wpm, records.accuracy, records.errors
      FROM (SELECT DISTINCT ON ("studentId") "studentId", wpm, accuracy, errors, "finishedAt"
        FROM "TypingRun" WHERE scope=${scope} AND "finishedAt" IS NOT NULL AND wpm>0
        ORDER BY "studentId", wpm DESC, accuracy DESC, errors ASC, "finishedAt" ASC) records
      JOIN "Student" student ON student.id=records."studentId"
      ORDER BY records.wpm DESC, records.accuracy DESC, records.errors ASC, records."finishedAt" ASC, student.id LIMIT 10
    `,
    db.typingRun.findFirst({where:{dailyDate:date},orderBy:{startedAt:'asc'},select:{prompt:true}}),
  ]);
  const chosen=content.find(item=>item.key===read(query,'edit'));
  const dailyContent=content.find(item=>item.data.date===date&&item.data.enabled);
  const dailyPreview=daily?.prompt??dailyContent?.data.prompt??createTypingPrompt({...defaultTypingConfig,mode:'daily'},date);
  const visible=content.filter(item=>!mode||item.data.mode===mode);
  return <>
    <Editor kind="typing" path={path} query={query} selected={chosen&&{kind:'typing',...chosen}} blank={emptyTyping}/>
    <Panel title="Mashq matnlari" actions={<Link className="primary-button" href={href(path,query,{edit:'new'})}>Matn qo‘shish</Link>}>
      <form className={people.filters} action={path}>
        <Filter name="mode" label="Rejim" value={mode??''} options={Object.entries(modeLabels)}/>
        <label>Musobaqa sanasi<input type="date" name="date" defaultValue={date} required/></label>
        <button className="secondary-button">Ko‘rsatish</button>
      </form>
      {visible.length?<EducationTable headers={['Matn','Rejim','Til','Qiyinlik','Sana','Holat']}>
        {visible.map(({key,data})=><tr key={key}>
          <td><Link className={admin.tableLink} href={href(path,query,{edit:key})}>{data.prompt.slice(0,84)}{data.prompt.length>84?'…':''}</Link></td>
          <td>{modeLabels[data.mode]}</td><td>{data.mode==='code'?codeLabels[data.code]:data.language.toUpperCase()}</td>
          <td>{difficultyLabels[data.difficulty]}</td><td>{data.date||'—'}</td><td>{data.enabled?'Faol':'O‘chirilgan'}</td>
        </tr>)}
      </EducationTable>:<p className="empty">Bu rejimda Admin kiritgan matn yo‘q. Student uchun standart mashqlar mavjud.</p>}
    </Panel>
    <Panel title="Kunlik musobaqa" actions={<Link className="secondary-button" href={href(path,query,{mode:'daily',date,scope:'',p:''})}>Kun natijalari</Link>}>
      <div className={people.detail}><p>{date} · 30 soniya · {dailyTarget.wpm}+ WPM · {dailyTarget.accuracy}% aniqlik</p>
        <p className={styles.help}>{daily?'Ishtirok boshlangan · matn saqlangan':dailyContent?'Rejalashtirilgan matn':'Standart matn'} · {dailyPreview.slice(0,165)}{dailyPreview.length>165?'…':''}</p></div>
    </Panel>
    <Panel title="So‘nggi urinishlar">
      {runs.length?<EducationTable headers={['O‘quvchi','Rejim','Sana','WPM','Aniqlik','Xato','Kunlik Coin']}>
        {runs.map(run=><tr key={run.id} data-run-id={run.id}>
          <td><StudentName student={run.student}/></td><td><Link className={admin.tableLink} href={href(path,query,{scope:run.scope})}>{modeLabels[run.mode as TypingMode]}</Link></td>
          <td>{run.finishedAt&&fullDate.format(run.finishedAt)}</td><td>{run.wpm}</td><td>{run.accuracy}%</td><td>{run.errors}</td><td>{run.dailyCoins}</td></tr>)}
      </EducationTable>:<p className="empty">Yakunlangan urinishlar yo‘q.</p>}
      <Pager path={path} query={query} count={count}/>
    </Panel>
    <Panel title="Rekordlar"><p className={people.detail}>{scope}. Boshqa mashq natijalarini ko‘rish uchun urinishdagi rejimni tanlang.</p>
      {leaders.length?<EducationTable headers={['O‘quvchi','WPM','Aniqlik','Xato']}>{leaders.map(leader=><tr key={leader.id}>
        <td><StudentName student={leader}/></td><td>{leader.wpm}</td><td>{leader.accuracy}%</td><td>{leader.errors}</td>
      </tr>)}</EducationTable>:<p className="empty">Bu mashq uchun rekord yo‘q.</p>}
    </Panel>
  </>;
}
 
const outcomes:Record<string,string>={win:'G‘alaba',loss:'Mag‘lubiyat',draw:'Durang'};
const resultNames:Record<string,string>={...outcomes,white:'Oq tomon g‘alabasi',black:'Qora tomon g‘alabasi',abandoned:'Tark etilgan'};
const quizPhases={waiting:'Ishtirokchilar kutilmoqda',countdown:'Boshlanmoqda',question:'Savol ochiq',reveal:'Javob ko‘rsatilmoqda',finished:'Yakunlangan'};
async function Play({query}:{query:GameQuery}){
  const db=getPrisma(),path=urls.play;
  const date=dashboardDay(query.date);
  const game=playGames.find(key=>key===read(query,'game'))??'memory';
  const groups=await db.group.findMany({orderBy:{name:'asc'},select:{id:true,name:true,schedule:true,lessonDurationMinutes:true}});
  const group=groups.find(item=>item.id===read(query,'group'));
  const dayStart=new Date(date+'T00:00:00+05:00');
  const dayEnd=new Date(dayStart.valueOf()+86_400_000);
  const where={game,finishedAt:{not:null},score:{not:null}};
  const quizWhere={groupId:group?.id,...(read(query,'date')?{OR:[
    {createdAt:{gte:dayStart,lt:dayEnd}},{startsAt:{gte:dayStart,lt:dayEnd}},
  ]}:{})};
  const [runs,count,quizzes,enrollments,quizCount]=await Promise.all([
    game==='quiz'?[]:db.playRun.findMany({where,skip:(pageNumber(query)-1)*pageSize,take:pageSize,
      orderBy:[{score:'desc'},{finishedAt:'asc'},{id:'asc'}],select:{id:true,owner:{select:nameSelect},peer:{select:nameSelect},
        mode:true,result:true,score:true,finishedAt:true}}),
    game==='quiz'?0:db.playRun.count({where}),
    db.playQuiz.findMany({where:quizWhere,skip:game==='quiz'?(pageNumber(query)-1)*pageSize:0,take:pageSize,
      orderBy:[{createdAt:'desc'},{id:'desc'}],select:{id:true,code:true,title:true,startsAt:true,closedAt:true,questions:true,
        group:{select:{id:true,name:true,teacher:{select:nameSelect}}},
        seats:{select:{student:{select:nameSelect},answers:true}}}}),
    group?db.enrollment.count({where:{groupId:group.id,...activeEnrollments(date)}}):0,
    game==='quiz'?db.playQuiz.count({where:quizWhere}):0,
  ]);
  const spans=group?lessonWindowsForDay(group,date):[];
  const now=Date.now();
  const playModes:Record<string,string>={online:'Onlayn',bot:'Bot',solo:'Yakka'};
  return <>
    <Panel title="O‘yinlar katalogi">
      <div className={styles.catalog}>{playGames.map(key=><article key={key} data-active={key===game}>
        <h3><Link className={admin.tableLink} aria-current={key===game?'page':undefined}
          href={href(path,query,{game:key,p:''})}>{playCatalog[key].name}</Link></h3>
        <p>{playCatalog[key].rules}</p>
      </article>)}</div>
    </Panel>
    <Panel title="Dars vaqtida o‘yin cheklovi">
      <form className={people.filters} action={path}>
        <input type="hidden" name="game" value={game}/>
        <label>Guruh<select name="group" defaultValue={group?.id??''} required><option value="">Guruhni tanlang</option>
          {groups.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>Sana<input type="date" name="date" defaultValue={date} required/></label>
        <button className="secondary-button">Jadvalni tekshirish</button>
      </form>
      {group?<><div className={people.detail}><Link className={admin.tableLink} href={personHref('groups',group.id)}>{group.name}</Link>
        <p>{group.schedule} · {enrollments} nafar faol a’zo · Asia/Tashkent</p></div>
      {spans.length?<EducationTable headers={['Boshlanish','Tugash','Pauza sababi']}>{spans.map((span,i)=><tr key={i}>
        <td>{fullDate.format(span.start)}</td><td>{fullDate.format(span.until)}</td><td>{group.name+' guruhining jadvaldagi darsi'}</td>
      </tr>)}</EducationTable>:<p className="empty">Tanlangan kunda jadval bo‘yicha cheklov yo‘q.</p>}</>:
        <p className="empty">Pauza vaqtini ko‘rish uchun guruh va sanani tanlang.</p>}
      <div className={people.detail}><p className={styles.help}>Guruh a’zosi yoki raqib darsda bo‘lsa, hordiq o‘yini saqlanadi va pauzaga tushadi. Ustoz boshlagan viktorina davom etadi. Hordiq o‘yinlari uchun Coin berilmaydi.</p></div>
    </Panel>
    {game!=='quiz'&&<Panel title={playCatalog[game].name+' · Rekordlar'}>
      {runs.length?<EducationTable headers={['O‘quvchi','Raqib','Rejim','Sana','Natija','Ball']}>
        {runs.map(run=><tr key={run.id} data-run-id={run.id}><td><StudentName student={run.owner}/></td>
          <td>{run.peer?<StudentName student={run.peer}/>:run.mode==='bot'?'Bot':'—'}</td>
          <td>{playModes[run.mode]??run.mode}</td><td>{run.finishedAt&&fullDate.format(run.finishedAt)}</td>
          <td>{resultNames[run.result??'']??run.result??'—'}</td><td>{run.score}</td></tr>)}
      </EducationTable>:<p className="empty">Bu o‘yin uchun rekordlar yo‘q.</p>}
      <Pager path={path} query={query} count={count}/>
    </Panel>}
    <Panel title="Ustoz ochgan sinf viktorinalari">
      {quizzes.length?<EducationTable headers={['Viktorina','Guruh / ustoz','Kod','Boshlanish','Holat','Ishtirokchi','Eng yuqori ball']}>
        {quizzes.map(quiz=>{
          const phase=quizTimeline(quiz,(quiz.questions as unknown[]).length,now).phase;
          const ranked=phase==='finished'?quiz.seats.filter(seat=>Array.isArray(seat.answers)&&seat.answers.length)
            .map(seat=>({student:seat.student,score:quizScore(seat.answers)})).sort((a,b)=>b.score-a.score):[];
          return <tr key={quiz.id} data-quiz-id={quiz.id}>
            <td>{quiz.title}</td><td><Link className={admin.tableLink} href={personHref('groups',quiz.group.id)}>{quiz.group.name}</Link> · {nameOf(quiz.group.teacher)}</td>
            <td>{quiz.code}</td><td>{quiz.startsAt?fullDate.format(quiz.startsAt):'—'}</td><td>{quizPhases[phase]}</td><td>{quiz.seats.length}</td>
            <td>{ranked.length?<details><summary>{ranked[0].score}</summary><ol>{ranked.map(({student,score})=>
              <li key={student.id}><StudentName student={student}/> · {score}</li>)}</ol></details>:'—'}</td>
          </tr>;
        })}
      </EducationTable>:<p className="empty">Viktorinalar topilmadi.</p>}
      {game==='quiz'&&<Pager path={path} query={query} count={quizCount}/>}
    </Panel>
  </>;
}

async function Algo({query}:{query:GameQuery}){
  const db=getPrisma(),path=urls.algo;
  const raw=read(query,'category'),attempt=read(query,'item');
  const category=Object.hasOwn(algoCategories,raw)?raw as keyof typeof algoCategories:undefined;
  const [bank,ready]=await Promise.all([algoBank(),algoRunnerReady()]);
  const visible=bank.filter(({data})=>!category||data.category===category);
  const selected=bank.find(item=>item.key===read(query,'edit'));
  const where={problemId:attempt?attempt:category?{in:visible.map(item=>item.key)}:undefined};
  const [attempts,count]=await Promise.all([
    db.algoAttempt.findMany({where,skip:(pageNumber(query)-1)*pageSize,take:pageSize,orderBy:[{createdAt:'desc'},{id:'desc'}],
      select:{id:true,problemId:true,student:{select:nameSelect},language:true,status:true,passed:true,total:true,createdAt:true}}),
    db.algoAttempt.count({where}),
  ]);
  const titles=new Map(bank.map(({key,data})=>[key,data.title]));
  return <>
    <Panel title="Kod tekshiruvchi runner">
      <div className={people.detail}><span className={'badge '+(ready?'PRESENT':'ABSENT')}>{ready?'Ishlayapti':'Ulanish mavjud emas'}</span></div>
    </Panel>
    <Editor kind="algo" path={path} query={query} selected={selected&&{kind:'algo',...selected}} blank={emptyAlgo}/>
    <Panel title="Masalalar banki" actions={<Link className="primary-button" href={href(path,query,{edit:'new'})}>Masala qo‘shish</Link>}>
      <form className={people.filters} action={path}>
        <Filter name="category" label="Kategoriya" value={category??''} options={Object.entries(algoCategories)}/>
        <button className="secondary-button">Filtrlash</button>
      </form>
      {visible.length?<EducationTable headers={['Masala','Kategoriya','Tillar','Ochiq / yashirin test','XP','Urinishlar']}>
        {visible.map(({key,data})=><tr key={key} data-problem-id={key}>
          <td><Link className={admin.tableLink} href={href(path,query,{edit:key})}>{data.title}</Link></td>
          <td>{algoCategories[data.category]}</td><td>{data.languages.map(lang=>codeLabels[lang]).join(', ')}</td>
          <td>{data.examples.length} / {data.hidden.length}</td><td>{data.xp}</td>
          <td><Link className={admin.tableLink} href={href(path,query,{item:key,p:''})+'#algo-attempts'}>Ko‘rish</Link></td>
        </tr>)}
      </EducationTable>:<p className="empty">Kategoriyada masala yo‘q.</p>}
    </Panel>
    <div id="algo-attempts"><Panel title={attempt?'Urinishlar · '+(titles.get(attempt)??attempt):'So‘nggi urinishlar'}
      actions={attempt&&<Link className="secondary-button" href={href(path,query,{item:'',p:''})}>Barcha urinishlar</Link>}>
      {attempts.length?<EducationTable headers={['O‘quvchi','Masala','Til','Natija','Testlar','Sana']}>
        {attempts.map(row=><tr key={row.id} data-attempt-id={row.id}><td><StudentName student={row.student}/></td>
          <td><Link className={admin.tableLink} href={href(path,query,{edit:row.problemId})}>{titles.get(row.problemId)??row.problemId}</Link></td>
          <td>{codeLabels[row.language as keyof typeof codeLabels]??row.language}</td><td>{row.status}</td><td>{row.passed} / {row.total}</td>
          <td>{fullDate.format(row.createdAt)}</td></tr>)}
      </EducationTable>:<p className="empty">Topshirilgan urinishlar yo‘q.</p>}
      <Pager path={path} query={query} count={count}/>
    </Panel></div>
  </>;
}

const pages={typing:{title:'Typing Arena',View:Typing},battle:{title:'Battle Arena',View:Battle},play:{title:'Play',View:Play},algo:{title:'Algo',View:Algo}};
export function AdminGame({game,query}:{game:GamePage;query:GameQuery}){
  const {title,View}=pages[game];
  return <div className={admin.stack}>
    <div className="page-heading"><div><h1>{title}</h1><p>O‘yinlar va Algo</p></div></div>
    <View query={query}/>
  </div>;
}

const roomStatuses={WAITING:'Kutilmoqda',RUNNING:'Davom etmoqda',FINISHED:'Yakunlangan',CANCELLED:'Bekor qilingan',ABANDONED:'Tark etilgan'};
async function Battle({query}:{query:GameQuery}){
  const db=getPrisma(),path=urls.battle;
  const rawCategory=read(query,'category'),rawDifficulty=read(query,'difficulty'),rawStatus=read(query,'status');
  const category=battleCategories.find(key=>key===rawCategory);
  const difficulty=battleDifficulties.find(key=>key===rawDifficulty);
  const status=Object.hasOwn(roomStatuses,rawStatus)?rawStatus:undefined;
  const where={category,difficulty,status};
  const roomId=read(query,'room');
  const [bank,rooms,count,room]=await Promise.all([
    battleBank(db),
    db.battleRoom.findMany({where,skip:(pageNumber(query)-1)*pageSize,take:pageSize,orderBy:[{createdAt:'desc'},{id:'desc'}],
      select:{id:true,code:true,category:true,difficulty:true,capacity:true,status:true,createdAt:true,finishedAt:true,_count:{select:{players:true}}}}),
    db.battleRoom.count({where}),
    roomId?db.battleRoom.findUnique({where:{id:roomId},include:{players:{orderBy:[{score:'desc'},{id:'asc'}],include:{student:{select:nameSelect},_count:{select:{answers:true}}}}}}):null,
  ]);
  const selected=bank.find(item=>item.key===read(query,'edit'));
  const visible=bank.filter(({data})=>(!category||data.category===category)&&(!difficulty||data.difficulty===difficulty));
  return <>
    <Editor kind="battle" path={path} query={query} selected={selected&&{kind:'battle',key:selected.key,data:selected.data}} blank={emptyBattle}/>
    <Panel title="Savollar banki" actions={<Link className="primary-button" href={href(path,query,{edit:'new'})}>Savol qo‘shish</Link>}>
      <form className={people.filters} action={path}>
        <Filter name="category" label="Mavzu" value={category??''} options={battleCategories.map(key=>[key,key])}/>
        <Filter name="difficulty" label="Qiyinlik" value={difficulty??''} options={Object.entries(difficultyLabels)}/>
        <Filter name="status" label="Xona holati" value={status??''} options={Object.entries(roomStatuses)}/>
        <button className="secondary-button">Filtrlash</button>
      </form>
      {visible.length?<EducationTable headers={['Savol','Mavzu','Qiyinlik','Variantlar','To‘g‘ri javob']}>
        {visible.map(({key,data})=><tr key={key}><td><Link className={admin.tableLink} href={href(path,query,{edit:key})}>{data.prompt}</Link></td>
          <td>{data.category}</td><td>{difficultyLabels[data.difficulty]}</td><td>{data.options.join(' · ')}</td><td>{data.options[data.correct]}</td></tr>)}
      </EducationTable>:<p className="empty">Savollar topilmadi.</p>}
    </Panel>
    <Panel title="Xonalar va musobaqalar">
      {rooms.length?<EducationTable headers={['Xona','Mavzu','Qiyinlik','O‘yinchilar','Holat','Sana']}>
        {rooms.map(room=><tr key={room.id} data-room-id={room.id}><td><Link className={admin.tableLink} href={href(path,query,{room:room.id})+'#battle-result'}>{room.code}</Link></td>
          <td>{room.category}</td><td>{difficultyLabels[room.difficulty as keyof typeof difficultyLabels]??room.difficulty}</td>
          <td>{room._count.players} / {room.capacity}</td><td>{roomStatuses[room.status as keyof typeof roomStatuses]??room.status}</td>
          <td>{fullDate.format(room.finishedAt??room.createdAt)}</td></tr>)}
      </EducationTable>:<p className="empty">Tanlangan filtrda xonalar yo‘q.</p>}
      <Pager path={path} query={query} count={count}/>
    </Panel>
    {roomId&&<div id="battle-result">
      {!room?<p className="empty">Xona topilmadi.</p>:<Panel title={room.code+' · Natijalar'} actions={<Link className="secondary-button" href={href(path,query,{room:''})}>Yopish</Link>}>
        <EducationTable headers={['Ishtirokchi','Javoblar','Ball','Natija','XP']}>{room.players.map(player=><tr key={player.id}>
          <td><StudentName student={player.student}/></td><td>{player._count.answers}</td><td>{player.score}</td>
          <td>{player.outcome?outcomes[player.outcome]??player.outcome:'—'}</td><td>{player.xp}</td>
        </tr>)}</EducationTable>
        <div className={people.detail}><h3>Xonada ishlatilgan savollar</h3>
          {(room.questions as BattleQuestion[]).map((question,index)=><div key={index}>
            <strong>{question.prompt}</strong><ol className={styles.choices}>{question.options.map((option,i)=>
              <li key={i} data-correct={i===question.correct}>{option}</li>)}</ol>
          </div>)}
        </div>
      </Panel>}
    </div>}
  </>;
}
