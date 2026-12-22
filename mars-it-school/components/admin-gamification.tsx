import Link from 'next/link';
import { getPrisma } from '@/lib/db';
import { nameOf,personHref } from '@/lib/admin-people';
import { adminRewardsHref,rewardSourceHref } from '@/lib/admin-rewards-links';
import { getCoinHistory,getGamificationOverview,getXpHistory,type RewardEntry } from '@/lib/gamification';
import { achievementProgress,dailyRules,getMonth,xpRules } from '@/lib/gamification-rules';
import { dailyQuestions } from '@/lib/daily-practice';
import { dashboardDay } from '@/lib/admin-operations';
import { leaderboard,rankModes,rankPageSize } from '@/lib/leaderboard';
import { findAlgoProblem } from '@/lib/algo-catalog';
import { today } from '@/lib/entities';
import { AvatarThumb } from '@/app/student/avatar-thumb';
import { LevelProgress } from '@/app/student/gamification-ui';
import { EducationTable } from './education-tracking';
import admin from './admin.module.css';
import people from './people.module.css';
import styles from './finance.module.css';

const tabs={
  coins:'Coin tarixi',xp:'XP tarixi',level:'Level',daily:'Kunlik topshiriqlar',streak:'Streak',achievements:'Yutuqlar',ranking:'Reytinglar',
};
type View=keyof typeof tabs;
type Game=Awaited<ReturnType<typeof getGamificationOverview>>;
export type RewardQuery=Record<string,string|string[]|undefined>;
const value=(input:unknown,max=160)=>typeof input==='string'?input.slice(0,max):'';
const formatted=new Intl.NumberFormat('uz-Latn-UZ');
const sourceLabels:Record<string,string>={
  teacher:'Ustoz mukofoti',homework:'Tekshirilgan ish',daily:'Kunlik topshiriq',streak:'Streak bonusi',purchase:'Mars Shop xaridi',
  refund:'Mars Shop qaytarimi',attendance:'Davomat',lesson:'Dars',battle:'Battle Arena',algo:'Algo',
};
const localDate=new Intl.DateTimeFormat('uz-Latn-UZ',{timeZone:'Asia/Tashkent',dateStyle:'medium'});
function rewardReason(row:RewardEntry){
  return row.source==='algo'?findAlgoProblem(row.sourceId)?.title??row.reason:row.reason;
}
function signed(amount:number){
  return (amount>0?'+':'')+formatted.format(amount);
}
function SlotHeading({view,student,month,date}:{view:View;student:string;month:string;date:string}){
  return <form className={people.filters} action="/gamification">
    <input type="hidden" name="view" value={view}/><input type="hidden" name="student" value={student}/>
    {view==='daily'?<label>Kun<input className="date-chip" type="date" name="date" required defaultValue={date} max={today()}/></label>:
      <label>Oy<input className="date-chip" type="month" name="month" defaultValue={month} required min="2000-01" max={today().slice(0,7)}/></label>}
    <button className="secondary-button">Ko‘rsatish</button>
  </form>;
}
async function History({view,student,query}:{view:'coins'|'xp';student:string;query:RewardQuery}){
  const month=getMonth(value(query.month),today());
  const rows=view==='coins'?await getCoinHistory(student,month.start,month.end):await getXpHistory(student,month.start,month.end);
  const item=rows.find(row=>row.id===value(query.item,240));
  const unit=view==='coins'?'Coin':'XP';
  const battle=item?.source==='battle'?await getPrisma().battlePlayer.findUnique({
    where:{roomId_studentId:{roomId:item.sourceId,studentId:student}},
    select:{outcome:true,score:true,room:{select:{category:true,difficulty:true,code:true}}},
  }):null;
  return <>
    <section className="panel"><div className="panel-header"><h2>{tabs[view]}</h2></div>
      <SlotHeading view={view} student={student} month={month.month} date={today()}/>
      {rows.length?<EducationTable headers={['Sana','Sabab','Manba','Guruh','Miqdor']}>
        {rows.map(row=><tr key={row.id} data-reward-source={row.source} data-reward-amount={row.amount}>
          <td><time dateTime={row.date}>{row.date}</time></td>
          <td><Link className={admin.tableLink} href={rewardSourceHref(row,student,view,month.month)}>{rewardReason(row)}</Link></td>
          <td>{sourceLabels[row.source]??row.source}</td>
          <td>{row.groupId?<Link href={personHref('groups',row.groupId)}>{row.group}</Link>:row.group??'—'}</td>
          <td><strong className={'badge '+(row.amount<0?'ABSENT':'PRESENT')}>{signed(row.amount)} {unit}</strong></td>
        </tr>)}
      </EducationTable>:<p className="empty">Tanlangan oyda yozuv yo‘q.</p>}
    </section>
    {item&&<section className="panel" id="reward-detail"><div className={people.detail}>
      <h2>{rewardReason(item)}</h2>
      <dl className={people.profileMeta}>
        <div><dt>Sana</dt><dd>{item.date}</dd></div>
        <div><dt>Manba</dt><dd>{sourceLabels[item.source]??item.source}</dd></div>
        <div><dt>Miqdor</dt><dd>{signed(item.amount)} {unit}</dd></div>
        {battle&&<><div><dt>Xona kodi</dt><dd>{battle.room.code}</dd></div>
          <div><dt>Murakkablik</dt><dd>{battle.room.difficulty}</dd></div><div><dt>Ball</dt><dd>{battle.score}</dd></div></>}
        {item.source==='algo'&&<div><dt>Masala ID</dt><dd>{item.sourceId}</dd></div>}
      </dl>
    </div></section>}
  </>;
}
function Level({game}:{game:Game}){
  const rows=[
    ['Davomat',game.attendance,game.attendance*xpRules.attendance],['Yakunlangan dars',game.lessons,game.lessons*xpRules.lesson],
    ['Qabul qilingan topshiriq',game.homework,game.homework*xpRules.homework],['Kunlik mashq',game.practice,game.practice*xpRules.practice],
    ['Battle Arena','—',game.battleXp],['Algo','—',game.algoXp],
  ] as const;
  return <section className="panel"><div className="panel-header"><h2>Level va XP</h2></div>
    <div className={people.detail}><LevelProgress game={game}/><p className={people.small}>Har bir daraja uchun {xpRules.levelStep} XP.</p></div>
    <EducationTable headers={['Manba','Bajarilgan','Jami XP']}>{rows.map(([label,count,xp])=><tr key={label}>
      <td>{label}</td><td>{count}</td><td>{xp} XP</td>
    </tr>)}</EducationTable>
  </section>;
}
async function Daily({student,query}:{student:string;query:RewardQuery}){
  const selected=dashboardDay(query.date);
  const date=selected>today()?today():selected;
  const day=await getPrisma().dailyPracticeDay.findUnique({where:{studentId_date:{studentId:student,date}}});
  const completed=day?.completed??[];
  const all=completed.length===dailyRules.taskCount;
  return <section className="panel"><div className="panel-header"><div><h2>Kunlik topshiriqlar</h2><p>{date}</p></div></div>
    <SlotHeading view="daily" student={student} month="" date={date}/>
    <div className={people.detail}>
      <dl className={people.profileMeta}>
        <div><dt>Bajarilgan</dt><dd>{completed.length} / {dailyRules.taskCount}</dd></div>
        <div><dt>Topshiriq mukofoti</dt><dd>{completed.length*dailyRules.taskCoin} Coin · {completed.length*xpRules.practice} XP</dd></div>
        <div><dt>To‘liq kun bonusi</dt><dd>{all?dailyRules.allBonus:0} Coin</dd></div>
        <div><dt>Streak bonusi</dt><dd>{day?.streakBonus??0} Coin</dd></div>
      </dl>
      <progress value={completed.length} max={dailyRules.taskCount} aria-label="Kunlik topshiriqlar progressi"/>
      <p>Har mashq +{dailyRules.taskCoin} Coin va +{xpRules.practice} XP. Uchta mashq bajarilganda +{dailyRules.allBonus} Coin.</p>
    </div>
    <EducationTable headers={['Topshiriq','Holat','Coin','XP']}>{dailyQuestions(date).map((question,slot)=>{
      const done=completed.includes(slot);
      return <tr key={slot}><td>{question.prompt}{slot===2&&<p className={people.small}>Typing Arena orqali ham bajariladi.</p>}</td>
        <td><span className={'badge '+(done?'PRESENT':'')}>{done?'Bajarilgan':'Bajarilmagan'}</span></td>
        <td>{done?dailyRules.taskCoin:0}</td><td>{done?xpRules.practice:0}</td></tr>;
    })}</EducationTable>
  </section>;
}
async function Streak({student,game,query}:{student:string;game:Game;query:RewardQuery}){
  const month=getMonth(value(query.month)||value(query.date).slice(0,7),today());
  const db=getPrisma();
  const [days,shields]=await Promise.all([
    db.dailyPracticeDay.findMany({where:{studentId:student,date:{gte:month.start,lt:month.end}},orderBy:{date:'desc'}}),
    db.coinPurchase.findMany({where:{studentId:student,category:'STREAK',status:'FULFILLED'},
      select:{id:true,purchasedAt:true,consumedAt:true},orderBy:{purchasedAt:'desc'}}),
  ]);
  return <>
    <section className="panel"><div className="panel-header"><h2>Streak</h2></div>
      <SlotHeading view="streak" student={student} month={month.month} date={today()}/>
      <div className={people.detail}>
        <dl className={people.profileMeta}>
          <div><dt>Joriy Streak</dt><dd>{game.streak} kun</dd></div><div><dt>Rekord</dt><dd>{game.longest} kun</dd></div>
          <div><dt>To‘liq kunlar</dt><dd>{game.perfect}</dd></div><div><dt>Mavjud himoya</dt><dd>{shields.filter(item=>!item.consumedAt).length} ta</dd></div>
        </dl><p>Har {dailyRules.streakEvery} ketma-ket to‘liq kun uchun +{dailyRules.streakBonus} Coin.</p>
      </div>
      {days.length?<EducationTable headers={['Sana','Bajarilgan','Streak','Bonus']}>{days.map(day=><tr id={'day-'+day.date} key={day.date}>
        <td><Link className={admin.tableLink} href={adminRewardsHref({view:'daily',student,date:day.date})}>{day.date}</Link></td>
        <td>{day.completed.length} / {dailyRules.taskCount}</td><td>{day.streak} kun</td><td>{day.streakBonus} Coin</td>
      </tr>)}</EducationTable>:<p className="empty">Tanlangan oyda bajarilgan mashq yo‘q.</p>}
    </section>
    <section className="panel"><div className="panel-header"><h2>Streak himoyasi</h2></div>
      {shields.length?<EducationTable headers={['Xarid sanasi','Holat','Ishlatilgan sana']}>{shields.map(shield=><tr key={shield.id}>
        <td><Link className={admin.tableLink} href={'/mars-shop?order='+encodeURIComponent(shield.id)+'#order-'+shield.id}>{localDate.format(shield.purchasedAt)}</Link></td>
        <td>{shield.consumedAt?'Ishlatilgan':'Mavjud'}</td><td>{shield.consumedAt?localDate.format(shield.consumedAt):'—'}</td>
      </tr>)}</EducationTable>:<p className="empty">Streak himoyasi xarid qilinmagan.</p>}
    </section>
  </>;
}
function Achievements({game}:{game:Game}){
  return <section className="panel"><div className="panel-header"><h2>Yutuqlar</h2></div>
    <div className={people.detail}><div className={people.cardGrid}>{achievementProgress(game.achievements).map(item=><div key={item.key}>
      <h3>{item.name}</h3><p>{item.medal}</p><progress value={Math.min(item.value,item.target)} max={item.target} aria-label={item.name}/>
      <p>{item.value} / {item.target} {item.unit}</p>
      <small className={people.small}>{item.nextMedal?'Keyingi mukofot · '+item.nextMedal+' medali':'Oltin pog‘ona ochilgan'}</small>
    </div>)}</div></div>
  </section>;
}
async function Rankings({query,student}:{query:RewardQuery;student:string}){
  const data=await leaderboard(null,{
    mode:value(query.mode),scope:value(query.scope),month:value(query.month),page:value(query.page),period:value(query.period),
  },student||null);
  const pages=Math.max(1,Math.ceil(data.total/rankPageSize));
  const format=rankModes[data.mode];
  const url=(page:number)=>adminRewardsHref({view:'ranking',student,mode:data.mode,scope:data.scope,
    period:data.monthly?'month':'all',month:data.month.month,page:String(page)});
  return <>
    <section className="panel"><div className="panel-header"><div><h2>Reytinglar</h2><p>{format.description}</p></div></div>
      <form className={people.filters} action="/gamification">
        <input type="hidden" name="view" value="ranking"/>{student&&<input type="hidden" name="student" value={student}/>}
        <label>Turi<select name="mode" defaultValue={data.mode}>{Object.entries(rankModes).map(([key,item])=>
          <option key={key} value={key}>{item.label}</option>)}</select></label>
        <label>Qamrov<select name="scope" defaultValue={data.scope}>
          <option value="center">Umumiy markaz</option>
          <optgroup label="Filiallar">{data.branches.map(branch=><option key={branch.id} value={'branch:'+branch.id}>{branch.name}</option>)}</optgroup>
          <optgroup label="Guruhlar">{data.groups.map(group=><option key={group.id} value={'group:'+group.id}>{group.name}</option>)}</optgroup>
        </select></label>
        <label>Davr<select name="period" defaultValue={data.monthly?'month':'all'}>
          <option value="all">Barcha davrlar</option><option value="month">Tanlangan oy</option>
        </select></label>
        <label>Oy<input className="date-chip" type="month" name="month" defaultValue={data.month.month} max={today().slice(0,7)}/></label>
        <button className="secondary-button">Ko‘rsatish</button>
      </form>
      {data.mine&&<div className={people.detail}><p>
        <Link className={admin.tableLink} href={personHref('students',data.mine.id,{tab:'rewards'})}>{nameOf(data.mine)}</Link>
        {' · #'+data.mine.rank+' · '+formatted.format(data.mine.score)+' '+format.unit}
      </p></div>}
    </section>
    {data.top.length>0&&<section className="panel"><div className="panel-header"><h2>Top 3</h2></div>
      <div className={people.detail}><div className={people.cardGrid}>{data.top.slice(0,3).map(row=><div key={row.id} data-position={row.position}>
        <AvatarThumb avatar={row.avatar} size={48}/><p>#{row.rank} · <Link className={admin.tableLink}
          href={personHref('students',row.id,{tab:'rewards'})}>{nameOf(row)}</Link></p><strong>{formatted.format(row.score)} {format.unit}</strong>
      </div>)}</div></div>
    </section>}
    <section className="panel"><div className="panel-header"><h2>Reyting jadvali</h2><span>{data.total} nafar</span></div>
      {data.table.length?<EducationTable headers={['O‘rin','O‘quvchi','Natija']}>{data.table.map(row=><tr key={row.id}
        data-ranked-student={row.id} data-rank-score={row.score}>
        <td>#{row.rank}</td><td><Link className="table-person" href={personHref('students',row.id,{tab:'rewards'})}>
          <AvatarThumb avatar={row.avatar} size={30}/>{nameOf(row)}</Link></td>
        <td>{formatted.format(row.score)} {format.unit}
          {data.mode==='typing'&&' · '+row.tie+'% aniqlik'}{data.mode==='battle'&&' · '+row.tie+' g‘alaba'}</td>
      </tr>)}</EducationTable>:<p className="empty">Mos natija topilmadi.</p>}
      {pages>1&&<nav className="toolbar" aria-label="Sahifalar">
        {data.page>1&&<Link className="secondary-button" href={url(Math.min(data.page-1,pages))}>Oldingi</Link>}
        <span>{data.page} / {pages}</span>{data.page<pages&&<Link className="secondary-button" href={url(data.page+1)}>Keyingi</Link>}
      </nav>}
    </section>
  </>;
}

export async function AdminGamification({query}:{query:RewardQuery}){
  const raw=value(query.view);
  const view=Object.hasOwn(tabs,raw)?raw as View:'coins';
  const studentId=value(query.student);
  const db=getPrisma();
  const students=view==='ranking'?[]:await db.student.findMany({select:{id:true,firstName:true,lastName:true},
    orderBy:[{lastName:'asc'},{firstName:'asc'},{id:'asc'}]});
  const student=students.find(row=>row.id===studentId);
  const game=view!=='ranking'&&student?await getGamificationOverview(student.id):null;
  return <div className={admin.stack}>
    <div className="page-heading"><div><h1>Coin, XP va reyting</h1></div></div>
    <nav className={`${styles.tabs} panel`} aria-label="Gamifikatsiya bo‘limlari">
      {Object.entries(tabs).map(([key,label])=><Link href={adminRewardsHref({view:key,student:studentId,month:value(query.month)})}
        key={key} aria-current={view===key?'page':undefined}>{label}</Link>)}
    </nav>
    {view!=='ranking'&&<section className="panel">
      <form className={people.filters} action="/gamification">
        <input type="hidden" name="view" value={view}/>
        <label>O‘quvchi<select name="student" required defaultValue={student?.id??''}>
          <option value="">O‘quvchini tanlang</option>{students.map(row=><option value={row.id} key={row.id}>{nameOf(row)}</option>)}
        </select></label><button className="secondary-button">Ochish</button>
        {student&&<Link className={admin.tableLink} href={personHref('students',student.id,{tab:'rewards'})}>O‘quvchi profili</Link>}
      </form>
      {game&&<div className={people.detail}><dl className={styles.totals}>
        <div><dt>Coin balansi</dt><dd data-admin-coin={game.wallet.balance}>{formatted.format(game.wallet.balance)} Coin</dd></div>
        <div><dt>Jami yig‘ilgan Coin</dt><dd data-admin-earned={game.wallet.earned}>{formatted.format(game.wallet.earned)} Coin</dd></div>
        <div><dt>Jami XP</dt><dd data-admin-xp={game.xp}>{formatted.format(game.xp)} XP</dd></div>
        <div><dt>Daraja</dt><dd>{game.level}</dd></div>
      </dl></div>}
    </section>}
    {view==='ranking'?<Rankings query={query} student={studentId}/>:!student||!game?<p className="empty">Ma’lumotni ko‘rish uchun o‘quvchini tanlang.</p>:
      view==='coins'||view==='xp'?<History view={view} student={student.id} query={query}/>:
        view==='level'?<Level game={game}/>:view==='daily'?<Daily student={student.id} query={query}/>:
          view==='streak'?<Streak student={student.id} game={game} query={query}/>:<Achievements game={game}/>}
  </div>;
}
