import { insert, transaction } from '../lib/db.ts';
import { today } from '../lib/entities.ts';

const first = ['Aziz','Madina','Jasur','Nilufar','Sardor','Sevara','Bekzod','Zarina','Diyor','Laylo','Umid','Asal','Murod','Nargiza','Aziza','Oybek','Shahlo','Said','Malika','Otabek'];
const last = ['Karimov','Tursunova','Raximov','Nazarova','Saidov','Aliyeva','Xolmatov','Usmonova','Rustamov','Qodirova'];
const programs = ['Frontend Development','Python Backend','Grafik dizayn','Robotics','Foundation','Digital Marketing'];
const month = (offset) => {
  const [y,m] = today().split('-').map(Number);
  return new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,7);
};
const previous = month(-6) + '-01';
const person = (i) => ({firstName:first[i],lastName:last[i%10],phone:'+998 90 123 ' + String(2000+i)});
await transaction(async db => {
  if ((await db.query('SELECT "id" FROM "Teacher" LIMIT 1')).length) return;
  for (let i=0;i<5;i++) await insert(db,'teachers',{...person(i),email:'ustoz'+(i+1)+'@mars.example',specialty:programs[i]},'teacher-'+i);
  for (let i=0;i<6;i++) await insert(db,'courses',{name:programs[i],description:'Amaliy mashg‘ulotlar va loyiha asosida ta’lim.',monthlyPrice:(680000+i*40000)*100,duration:4+i%4},'course-'+i);
  for (let i=0;i<12;i++) await insert(db,'parents',{...person(i+5),email:'ota-ona'+(i+1)+'@mars.example'},'parent-'+i);
  for (let i=0;i<8;i++) await insert(db,'groups',{name:['Frontend A','Python A','Design A','Robotics A','Foundation A','Marketing A','Frontend B','Python B'][i],courseId:'course-'+i%6,teacherId:'teacher-'+i%5,schedule:i%2 ? 'Sesh / Pay / Shan · 16:00' : 'Dush / Chor / Jum · 15:00',capacity:12+i%3},'group-'+i);
  for (let i=0;i<20;i++) {
    const group=i%8;
    const joined = i<8 ? previous : month(-5+(i-8)%5)+'-01';
    await insert(db,'students',{...person(i),parentId:'parent-'+i%12,createdAt:joined+' 09:00:00'},'student-'+i);
    await insert(db,'enrollments',{studentId:'student-'+i,groupId:'group-'+group,joinedAt:joined},'enrollment-'+i);
    for (let offset=-5;offset<=0;offset++) {
      const period=month(offset);
      if (period+'-01'<joined) continue;
      const invoice='invoice-'+i+'-'+period;
      const due=(680000+(group%6)*40000)*100;
      await insert(db,'invoices',{enrollmentId:'enrollment-'+i,period,amountDue:due,dueDate:period+'-15'},invoice);
      if ((i+offset+6)%5!==0) {
        const partial=(i+offset+6)%3===0;
        await insert(db,'payments',{invoiceId:invoice,amount:partial ? due/2 : due,paidAt:period+'-01',method:['CASH','CARD','TRANSFER'][i%3],status:'CONFIRMED'});
        if (partial && i%2===0 && offset<0) await insert(db,'payments',{invoiceId:invoice,amount:due/2,paidAt:period+'-02',method:'CARD',status:'CONFIRMED'});
      }
      for (const day of [1,7,14,21]) {
        const date=period+'-'+String(day).padStart(2,'0');
        if (date>today()) continue;
        const key=(i*7+day+offset+8)%13;
        await insert(db,'attendance',{enrollmentId:'enrollment-'+i,date,status:key===0?'ABSENT':key===1?'LATE':'PRESENT'});
      }
    }
  }
});
console.log('Demo ma’lumotlari tayyor.');

