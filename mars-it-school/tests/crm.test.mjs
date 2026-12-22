import assert from 'node:assert/strict';
import { after,before,test } from 'node:test';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
const base=process.env.CRM_TEST_URL??'http://127.0.0.1:3000';
const stamp=Date.now();
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

const demo=[
  ['mars.admin',process.env.DEMO_ADMIN_PASSWORD,'/'],
  ['mars.student1',process.env.DEMO_STUDENT1_PASSWORD,'/student/dashboard'],
  ['mars.student2',process.env.DEMO_STUDENT2_PASSWORD,'/student/dashboard']
];
function send(path,body,{cookie,method='POST',origin=base}={}) {
  return fetch(base+path,{method,headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
}
function page(path,cookie) {
  return fetch(base+path,{headers:cookie?{Cookie:cookie}:undefined,redirect:'manual'});
}
function sessionCookie(response) {
  const raw=response.headers.get('set-cookie');
  assert.ok(raw);
  assert.match(raw,/HttpOnly/i);
  assert.match(raw,/SameSite=Strict/i);
  if (base.startsWith('https:')) assert.match(raw,/;\s*Secure/i);
  return raw.split(';')[0];
}
async function login(username,password,next) {
  const response=await send('/api/auth/login',{username,password});
  assert.equal(response.status,200,username);
  if (next) assert.equal((await response.json()).next,next);
  return sessionCookie(response);
}
let admin;
before(async()=>{admin=await login(...demo[0]);});
after(async()=>{
  if (admin) await send('/api/auth/logout',{},{cookie:admin});
  const {getPrisma}=await import('../lib/db.ts');
  await getPrisma().$disconnect();
});

test('all ten admin routes render real page content',async()=>{
  const routes={'/':'Boshqaruv paneli','/teachers':'Ustozlar','/courses':'Kurslar','/parents':'Ota-onalar','/students':'O‘quvchilar','/groups':'Guruhlar','/payments':'To‘lovlar','/attendance':'Davomat','/analytics':'Tushum dinamikasi','/settings':'Sozlamalar'};
  for (const [path,label] of Object.entries(routes)) {
    const res=await page(path,admin);
    assert.equal(res.status,200,path);
    assert.ok((await res.text()).includes(label),path+' missing '+label);
  }
  assert.equal((await page('/missing',admin)).status,404);
});

test('Admin overview links match the five PostgreSQL scopes and search opens Admin profiles', {timeout:90_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {shiftDay}=await import('../lib/gamification-rules.ts');
  const db=getPrisma();
  const marker='AdminScope'+stamp;
  const cleanup=[];
  async function html(path,cookie=admin){
    const response=await page(path,cookie);
    assert.equal(response.status,200,path);
    const content=await response.text();
    assert.match(content,/data-admin-shell=""/,path);
    return content;
  }
  function metric(content,key){
    const match=content.match(new RegExp('<a[^>]*data-metric="'+key+'"[^>]*>[\\s\\S]*?<\\/a>'));
    assert.ok(match,key);
    const href=match[0].match(/ href="([^"]+)"/)?.[1];
    assert.ok(href,key+' href');
    return {href:href.replaceAll('&amp;','&'),value:match[0].match(/data-value="([^"]+)"/)?.[1]};
  }
  try{
    const session=await login(...demo[0]);
    cleanup.push(()=>send('/api/auth/logout',{},{cookie:session}));
    const prior=await html('/',session);
    const course=await db.course.findFirstOrThrow();
    const teacher=await db.teacher.create({data:{firstName:marker,lastName:'Ustoz',phone:'',specialty:'Python',email:''}});
    cleanup.push(()=>db.teacher.delete({where:{id:teacher.id}}));
    const student=await db.student.create({data:{firstName:marker,lastName:'Student',parentId:'parent-0',phone:''}});
    cleanup.push(()=>db.student.delete({where:{id:student.id}}));
    const weekdays=['Yakshanba','Dushanba','Seshanba','Chorshanba','Payshanba','Juma','Shanba'];
    const weekday=weekdays[new Date(today+'T00:00:00Z').getUTCDay()];
    const group=await db.group.create({data:{name:marker+' Guruh',teacherId:teacher.id,courseId:course.id,capacity:5,schedule:weekday+' 10:30'}});
    cleanup.push(()=>db.group.delete({where:{id:group.id}}));
    const enrollment=await db.enrollment.create({data:{studentId:student.id,groupId:group.id,joinedAt:today}});
    cleanup.push(()=>db.enrollment.delete({where:{id:enrollment.id}}));
    const lesson=await db.lesson.create({data:{groupId:group.id,date:today,title:marker+' Dars'}});
    cleanup.push(()=>db.lesson.delete({where:{id:lesson.id}}));
    const extra=await db.supplementalLesson.create({data:{groupId:group.id,title:marker+' Qo‘shimcha',startsAt:new Date(today+'T00:15:00+05:00')}});
    cleanup.push(()=>db.supplementalLesson.delete({where:{id:extra.id}}));
    const afterMidnight=await db.supplementalLesson.create({data:{groupId:group.id,title:marker+' Ertaga',
      startsAt:new Date(shiftDay(today,1)+'T00:00:00+05:00')}});
    cleanup.push(()=>db.supplementalLesson.delete({where:{id:afterMidnight.id}}));
    const invoice=await db.invoice.create({data:{enrollmentId:enrollment.id,period:today.slice(0,7),amountDue:10000,dueDate:today}});
    cleanup.push(()=>db.invoice.delete({where:{id:invoice.id}}));
    await db.payment.createMany({data:[
      {invoiceId:invoice.id,amount:3000,paidAt:today,method:'CARD',status:'CONFIRMED'},
      {invoiceId:invoice.id,amount:2000,paidAt:today,method:'CASH',status:'PENDING'},
    ]});
    cleanup.push(()=>db.payment.deleteMany({where:{invoiceId:invoice.id}}));
    const product=await db.rewardProduct.create({data:{name:marker+' Shop',description:'',price:10,tone:'',category:'PHYSICAL',stock:2}});
    cleanup.push(()=>db.rewardProduct.delete({where:{id:product.id}}));
    const pending=await db.coinPurchase.create({data:{productId:product.id,studentId:student.id,amount:10,category:'PHYSICAL',productName:product.name,status:'PENDING'}});
    const sent=await db.coinPurchase.create({data:{productId:product.id,studentId:student.id,amount:10,category:'PHYSICAL',productName:product.name,status:'FULFILLED'}});
    cleanup.push(()=>db.coinPurchase.deleteMany({where:{id:{in:[pending.id,sent.id]}}}));
    cleanup.push(async()=>{
      const eventIds=(await db.notificationEvent.findMany({where:{objectId:{in:[product.id,pending.id,sent.id]}},select:{id:true}})).map(event=>event.id);
      await db.notification.deleteMany({where:{eventId:{in:eventIds}}});
      await db.notificationEvent.deleteMany({where:{id:{in:eventIds}}});
    });

    const overview=await html('/',session);
    for(const [key,delta] of [['lessons',2],['active',1],['attendance',1],['shop',1]])
      assert.equal(Number(metric(overview,key).value)-Number(metric(prior,key).value),delta,key);
    const debtValue=content=>Number(metric(content,'debt').value?.split(',')[0].replace(/[^0-9]/g,''));
    assert.equal(debtValue(overview)-debtValue(prior),70);
    const lessonList=await html(metric(overview,'lessons').href,session);
    assert.ok(lessonList.includes('data-lesson="'+lesson.id+'"'));
    assert.ok(lessonList.includes('data-lesson="'+extra.id+'"'));
    assert.ok(!lessonList.includes('data-lesson="'+afterMidnight.id+'"'));
    const activeList=await html(metric(overview,'active').href,session);
    assert.ok(activeList.includes('data-record="'+student.id+'"'));
    const attendanceList=await html(metric(overview,'attendance').href,session);
    assert.ok(attendanceList.includes('data-pending-group="'+group.id+'"'));
    const debtList=await html(metric(overview,'debt').href,session);
    assert.ok(debtList.includes('data-record="'+invoice.id+'"')&&debtList.includes('Qarzdor hisoblar'));
    const report=await html('/analytics?month='+today.slice(0,7),session);
    const revenue=report.match(/<a[^>]*data-revenue="(\d+)"[^>]*>/);
    assert.ok(revenue);
    const historyHref=revenue[0].match(/ href="([^"]+)"/)?.[1]?.replaceAll('&amp;','&');
    assert.ok(historyHref);
    assert.ok((await html(historyHref,session)).includes('data-finance-total="'+revenue[1]+'"'));
    const orderList=await html(metric(overview,'shop').href,session);
    assert.ok(orderList.includes('id="order-'+pending.id+'"'));
    assert.ok(!orderList.includes('id="order-'+sent.id+'"'));

    const search='/api/admin/search?q='+encodeURIComponent(marker);
    const results=await (await page(search,session)).json();
    for(const [kind,id] of [['students',student.id],['teachers',teacher.id],['groups',group.id]]){
      assert.ok(results.some(result=>result.kind===kind&&result.id===id),kind);
      const profile=await html('/'+kind+'?profile='+encodeURIComponent(id),session);
      assert.ok(profile.includes('data-profile="'+id+'"')&&profile.includes(marker));
    }
    await db.attendance.create({data:{enrollmentId:enrollment.id,date:today,status:'PRESENT'}});
    cleanup.push(()=>db.attendance.deleteMany({where:{enrollmentId:enrollment.id,date:today}}));
    assert.ok(!(await html(metric(overview,'attendance').href,session)).includes('data-pending-group="'+group.id+'"'));
    const outsider=await login(...demo[1]);
    cleanup.push(()=>send('/api/auth/logout',{},{cookie:outsider}));
    assert.equal((await page(search)).status,401);
    assert.equal((await page(search,outsider)).status,403);
    const restricted=await page('/students?profile='+student.id,outsider);
    assert.equal(restricted.status,307);
    assert.equal(restricted.headers.get('location'),'/student/dashboard');
    for(const path of ['/branches','/community','/mars-shop','/announcements','/notifications']){
      const oldPage=await html(path,session);
      assert.match(oldPage,/<a(?=[^>]*href="\/notifications")(?=[^>]*aria-label="Bildirishnomalar)[^>]*>/);
    }
  }finally{
    for(const remove of cleanup.reverse())await remove();
  }
});

test('PostgreSQL CRUD, relations, unique constraints, capacity and fractional payments',async()=>{
  const cleanup=[];
  async function request(entity,method,data,id,status){
    const response=await send('/api/crm/'+entity,{data,id},{method,cookie:admin});
    const result=await response.json();
    assert.equal(response.status,status,entity+' '+method+' '+JSON.stringify(result));
    if (response.ok && method!=='DELETE') {
      const found=await page('/api/crm/'+entity+'?id='+encodeURIComponent(result.id),admin);
      assert.equal(found.status,200);
      assert.equal((await found.json()).id,result.id);
    }
    return result;
  }
  async function create(entity,data){
    const {id}=await request(entity,'POST',data,undefined,201);
    if(entity!=='enrollments') cleanup.unshift([entity,id]);
    return id;
  }
  const person={firstName:'Sinov'+stamp,lastName:'Oquvchi',phone:'+998901234567',email:''};
  const enrollmentIds=[];
  try {
    const teacher=await create('teachers',{...person,specialty:'Backend'});
    await request('teachers','PATCH',{...person,specialty:'Frontend'},teacher,200);
    assert.ok((await (await page('/teachers',admin)).text()).includes('Sinov'+stamp));
    const parent=await create('parents',person);
    const course=await create('courses',{name:'Sinov '+stamp,description:'',monthlyPrice:'100.30',duration:'4'});
    const group=await create('groups',{name:'Sinov guruh '+stamp,courseId:course,teacherId:teacher,schedule:'Dushanba',capacity:'1'});
    const student=await create('students',{...person,parentId:parent});
    const another=await create('students',{...person,firstName:'Ikkinchi',parentId:parent});
    await request('students','POST',{...person,parentId:'missing'},undefined,409);
    await request('parents','DELETE',{},parent,409);
    await request('courses','DELETE',{},course,409);
    const enrollment=await create('enrollments',{studentId:student,groupId:group,joinedAt:today});
    enrollmentIds.push(enrollment);
    await request('enrollments','PATCH',{studentId:student,groupId:group,joinedAt:today},enrollment,200);
    await request('enrollments','PATCH',{studentId:another,groupId:group,joinedAt:today},enrollment,409);
    await request('enrollments','POST',{studentId:another,groupId:group,joinedAt:today},undefined,409);
    await request('attendance','POST',{enrollmentId:'missing',date:today,status:'PRESENT'},undefined,409);
    const attendance=await create('attendance',{enrollmentId:enrollment,date:today,status:'PRESENT'});
    await request('attendance','PATCH',{enrollmentId:enrollment,date:today,status:'LATE'},attendance,200);
    await request('attendance','POST',{enrollmentId:enrollment,date:today,status:'ABSENT'},undefined,409);
    const invoiceData={enrollmentId:enrollment,period:today.slice(0,7),amountDue:'100.30',dueDate:today};
    const invoice=await create('invoices',invoiceData);
    await request('invoices','POST',invoiceData,undefined,409);
    const payment={invoiceId:invoice,amount:'30.10',paidAt:today,method:'CARD',status:'CONFIRMED'};
    const paymentId=await create('payments',payment);
    await create('payments',{...payment,amount:'70.20'});
    await request('payments','PATCH',{...payment,amount:'30.11'},paymentId,409);
    await request('invoices','PATCH',{...invoiceData,amountDue:'100.29'},invoice,409);
    await request('payments','POST',{...payment,amount:'0.001'},undefined,400);
    await request('enrollments','DELETE',{},enrollment,200);
    assert.equal((await create('enrollments',{studentId:student,groupId:group,joinedAt:today})),enrollment);
  } finally {
    const dependents=new Set(['payments','attendance','invoices']);
    for (const [entity,id] of cleanup.filter(([entity])=>dependents.has(entity))) await request(entity,'DELETE',{},id,200);
    if (enrollmentIds.length) {
      const {transaction,remove}=await import('../lib/db.ts');
      await transaction(async db=>{for (const id of enrollmentIds) await remove(db,'enrollments',id);});
    }
    for (const [entity,id] of cleanup.filter(([entity])=>!dependents.has(entity))) await request(entity,'DELETE',{},id,200);
  }
});

test('Admin Finance reconciles partial payments, idempotent retries, Student balances and notifications', {timeout:125_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {financeDebt}=await import('../lib/finance.ts');
  const {uzMoney}=await import('../lib/entities.ts');
  const {randomUUID}=await import('node:crypto');
  const {setTimeout:delay}=await import('node:timers/promises');
  const db=getPrisma();
  const tag='Finance'+stamp,password='Finance-test.5A';
  const refs={},paymentIds=[],keys=[randomUUID(),randomUUID(),randomUUID()];
  async function write(path,body,status=201,cookie=admin){
    const response=await send(path,body,{cookie});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,350));
    return raw?JSON.parse(raw):null;
  }
  async function html(path,cookie=admin){
    const response=await page(path,cookie);
    assert.equal(response.status,200,path);
    return (await response.text()).replace(/<!--.*?-->/g,'');
  }
  async function notice(cookie,id){
    const cutoff=Date.now()+12_000;
    while(Date.now()<cutoff){
      const response=await page('/api/notifications?category=payments',cookie);
      assert.equal(response.status,200);
      const result=await response.json();
      const found=result.items.find(item=>item.kind==='payment_update'&&item.href==='/student/payments#payment-'+id);
      if(found)return found;
      await delay(220);
    }
    assert.fail('Missing payment notification for '+id);
  }
  const debtPath='/payments?view=debt';
  const debtValue=markup=>markup.match(/data-finance-debt="([^"]+)"/)?.[1];
  const dashboardValue=markup=>markup.match(/data-metric="debt"[^>]*>[\s\S]*?data-value="([^"]+)"/)?.[1];
  try{
    const baseline=BigInt((await financeDebt()).debt);
    const teacher=await db.teacher.findFirstOrThrow({select:{id:true}});
    refs.student=(await write('/api/crm/students',{data:{firstName:tag,lastName:'Sinov',phone:'',
      parentId:'parent-0',username:'finance.student.'+stamp,password}})).id;
    const learner=await login('finance.student.'+stamp,password,'/student/dashboard');
    refs.course=(await write('/api/crm/courses',{data:{name:tag+' Kurs',description:'Sinov narxi',monthlyPrice:'160.00',duration:3}})).id;
    refs.branch=(await db.branch.create({data:{name:tag+' Filial'}})).id;
    refs.group=(await db.group.create({data:{name:tag+' Guruh',branchId:refs.branch,courseId:refs.course,teacherId:teacher.id,
      capacity:4,schedule:'Dushanba 16:00'}})).id;
    refs.enrollment=(await write('/api/crm/enrollments',{data:{studentId:refs.student,groupId:refs.group,joinedAt:today}})).id;
    const period=today.slice(0,7);
    const filter={branch:refs.branch,group:refs.group,student:refs.student,from:today,to:today};
    const options=await html('/payments?'+new URLSearchParams({...filter,view:'invoices'}));
    assert.ok(options.includes(tag+' Kurs')&&options.includes('160 so‘m')&&options.includes('Hisob-faktura yaratish'));
    refs.invoice=(await write('/api/crm/invoices',{data:{enrollmentId:refs.enrollment,period,dueDate:today,amountDue:'100.00'}})).id;
    const invoiceUrl='/payments?invoice='+refs.invoice;
    const initial=await html(invoiceUrl);
    assert.ok(initial.includes('data-invoice-due="10000"')&&initial.includes('data-invoice-paid="0"')&&initial.includes('data-invoice-balance="10000"'));
    assert.equal(debtValue(await html(debtPath)),String(baseline+10000n));

    const first={requestId:keys[0],data:{invoiceId:refs.invoice,amount:'40.25',paidAt:today,method:'CARD',status:'CONFIRMED'}};
    await write('/api/crm/payments',first,403,learner);
    const duplicates=await Promise.all([write('/api/crm/payments',first),write('/api/crm/payments',first)]);
    assert.equal(duplicates[0].id,duplicates[1].id);
    paymentIds.push(duplicates[0].id);
    assert.equal(await db.payment.count({where:{invoiceId:refs.invoice}}),1);
    const amountChanged={...first,data:{...first.data,amount:'40.26'}};
    await write('/api/crm/payments',amountChanged,409);
    const studentPartial=await html('/student/payments',learner);
    assert.ok(studentPartial.includes('data-student-debt="5975"')&&studentPartial.includes('59,75 so‘m'));
    const partial=await html(invoiceUrl);
    assert.ok(partial.includes('data-invoice-paid="4025"')&&partial.includes('data-invoice-balance="5975"'));
    assert.ok((await html(debtPath+'&'+new URLSearchParams({...filter,status:'PARTIAL'}))).includes('data-record="'+refs.invoice+'"'));
    assert.equal(debtValue(await html(debtPath)),String(baseline+5975n));
    assert.equal(dashboardValue(await html('/')),uzMoney(baseline+5975n));
    assert.equal((await notice(learner,paymentIds[0])).title,'To‘lov tasdiqlandi');

    const pending=await write('/api/crm/payments',{requestId:keys[2],data:{...first.data,amount:'5.00',status:'PENDING'}});
    paymentIds.push(pending.id);
    assert.ok((await html('/student/payments',learner)).includes('data-student-debt="5975"'));
    const ending={...first.data,amount:'59.75',method:'CASH'};
    const finish=await fetch(base+'/api/crm/payments',{method:'POST',headers:{Origin:base,Cookie:admin,
      'Content-Type':'application/json','Idempotency-Key':keys[1]},body:JSON.stringify({data:ending})});
    assert.equal(finish.status,201);
    paymentIds.push((await finish.json()).id);
    const replay=await write('/api/crm/payments',{requestId:keys[1],data:ending});
    assert.equal(replay.id,paymentIds[2]);
    const closed=await html(invoiceUrl);
    assert.ok(closed.includes('data-invoice-paid="10000"')&&closed.includes('data-invoice-balance="0"')&&closed.includes('To‘langan'));
    assert.ok((await html('/student/payments',learner)).includes('data-student-debt="0"'));
    assert.ok(!(await html(debtPath+'&'+new URLSearchParams(filter))).includes('data-record="'+refs.invoice+'"'));
    assert.equal(debtValue(await html(debtPath)),String(baseline));
    assert.equal(dashboardValue(await html('/')),uzMoney(baseline));
    assert.equal((await notice(learner,paymentIds[2])).title,'To‘lov tasdiqlandi');
    assert.equal(await db.notificationEvent.count({where:{objectId:paymentIds[0],kind:'payment_update'}}),1);
    assert.equal(await db.notificationEvent.count({where:{objectId:paymentIds[2],kind:'payment_update'}}),1);
    const history=await html('/payments?'+new URLSearchParams({...filter,view:'history',status:'CONFIRMED'}));
    assert.ok(history.includes('data-payment="'+paymentIds[0]+'"')&&history.includes('data-payment="'+paymentIds[2]+'"'));
    assert.ok(!history.includes('data-payment="'+pending.id+'"'));
    await write('/api/crm/payments',{requestId:randomUUID(),data:{...ending,amount:'0.01'}},409);
  }finally{
    await db.paymentRequest.deleteMany({where:{id:{in:keys}}});
    if(refs.invoice){
      const payments=await db.payment.findMany({where:{invoiceId:refs.invoice},select:{id:true}});
      const events=(await db.notificationEvent.findMany({where:{objectId:{in:[refs.invoice,...payments.map(item=>item.id)]}},select:{id:true}})).map(row=>row.id);
      await db.notification.deleteMany({where:{eventId:{in:events}}});
      await db.notificationEvent.deleteMany({where:{id:{in:events}}});
      await db.payment.deleteMany({where:{invoiceId:refs.invoice}});
      await db.invoice.deleteMany({where:{id:refs.invoice}});
    }
    if(refs.enrollment)await db.enrollment.deleteMany({where:{id:refs.enrollment}});
    if(refs.group)await db.group.deleteMany({where:{id:refs.group}});
    if(refs.branch)await db.branch.deleteMany({where:{id:refs.branch}});
    if(refs.course)await db.course.deleteMany({where:{id:refs.course}});
    if(refs.student)await db.student.deleteMany({where:{id:refs.student}});
  }
});

test('Admin People profiles link families and enrollment reaches the Teacher and Student accounts', {timeout:125_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const db=getPrisma();
  const marker='People'+stamp,password='People-test.55A';
  const cleanup=[],objects=[];
  async function write(path,data,status=201,method='POST',cookie=admin){
    const response=await send(path,data,{cookie,method});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,350));
    return raw?JSON.parse(raw):null;
  }
  async function html(path,cookie=admin){
    const response=await page(path,cookie);
    assert.equal(response.status,200,path);
    return response.text();
  }
  async function create(entity,data){
    const result=await write('/api/crm/'+entity,{data});
    objects.push(result.id);
    cleanup.push(()=>write('/api/crm/'+entity,{id:result.id},200,'DELETE'));
    return result.id;
  }
  const open=(section,id,extra={})=>'/'+section+'?'+new URLSearchParams({profile:id,...extra});
  try{
    const parent=await create('parents',{firstName:marker,lastName:'Oila',phone:'+998901234567',email:'people@example.com'});
    const student=await create('students',{firstName:marker,lastName:'Birinchi',phone:'+998901234500',parentId:parent});
    const sibling=await create('students',{firstName:marker,lastName:'Ikkinchi',phone:'+998901234501',parentId:parent});
    const teacher=await create('teachers',{firstName:marker,lastName:'Ustoz',phone:'+998901234502',email:'teacher@example.com',specialty:'Python'});
    const studentLogin='people.student.'+stamp,teacherLogin='people.teacher.'+stamp;
    await write('/api/crm/students/account',{id:student,username:studentLogin,password},200,'PATCH');
    await write('/api/crm/teachers/account',{id:teacher,username:teacherLogin,password},200,'PATCH');
    const oldPassword='People-old.23A';
    await write('/api/crm/students/account',{id:student,password:oldPassword},200,'PATCH');
    const invalid=await send('/api/auth/login',{username:studentLogin,password});
    assert.equal(invalid.status,401);
    const learner=await login(studentLogin,oldPassword,'/student/dashboard');
    const mentor=await login(teacherLogin,password,'/teacher/dashboard');
    const course=await db.course.findFirstOrThrow();
    const branch=await db.branch.create({data:{name:marker+' Filial'}});
    cleanup.push(()=>db.branch.delete({where:{id:branch.id}}));
    const groups=[];
    for(const suffix of ['A','B']){
      const group=await db.group.create({data:{name:marker+' Guruh-'+suffix,courseId:course.id,teacherId:teacher,
        branchId:branch.id,capacity:4,schedule:'Dushanba 14:30'}});
      groups.push(group);objects.push(group.id);
      cleanup.push(()=>db.group.delete({where:{id:group.id}}));
    }
    async function enroll(groupId){
      const result=await write('/api/crm/enrollments',{data:{studentId:student,groupId,joinedAt:today}});
      objects.push(result.id);
      cleanup.push(()=>db.enrollment.delete({where:{id:result.id}}));
      return result.id;
    }
    const initial=await enroll(groups[0].id);
    assert.ok(!(await html('/teacher/dashboard?group='+groups[1].id,mentor)).includes(marker+' Birinchi'));
    assert.ok(!(await html('/student/courses',learner)).includes(groups[1].name));
    const enrollment=await enroll(groups[1].id);
    assert.ok((await html('/teacher/dashboard?group='+groups[1].id,mentor)).includes(marker+' Birinchi'));
    assert.ok((await html('/student/courses',learner)).includes(groups[1].name));
    assert.ok((await html('/student/courses/'+enrollment,learner)).includes(groups[1].name));

    const attendance=await db.attendance.create({data:{enrollmentId:initial,date:today,status:'PRESENT'}});
    await db.lessonCoin.create({data:{enrollmentId:initial,date:today,amount:12}});
    cleanup.push(()=>db.attendance.delete({where:{id:attendance.id}}),()=>db.lessonCoin.deleteMany({where:{enrollmentId:initial,date:today}}));
    const task=await db.homework.create({data:{groupId:groups[1].id,title:marker+' Topshiriq',instructions:marker+' Mezoni',maxCoins:7}});
    const certificate=await db.studentCertificate.create({data:{studentId:student,title:marker+' Sertifikat',issuedAt:new Date()}});
    const invoice=await db.invoice.create({data:{enrollmentId:initial,period:today.slice(0,7),amountDue:9400,dueDate:today}});
    const payment=await db.payment.create({data:{invoiceId:invoice.id,amount:2200,paidAt:today,method:'CARD',status:'CONFIRMED'}});
    objects.push(attendance.id,task.id,certificate.id,invoice.id,payment.id);
    cleanup.push(()=>db.homework.delete({where:{id:task.id}}),()=>db.studentCertificate.delete({where:{id:certificate.id}}),
      ()=>db.invoice.delete({where:{id:invoice.id}}),()=>db.payment.delete({where:{id:payment.id}}));
    await write('/api/crm/parents',{id:parent,data:{firstName:marker,lastName:'Oila',phone:'+998901234567',email:'family@example.com'}},200,'PATCH');
    await write('/api/crm/students',{id:sibling,data:{firstName:marker,lastName:'Ikkinchi',phone:'+998901234505',parentId:parent}},200,'PATCH');
    await write('/api/crm/teachers',{id:teacher,data:{firstName:marker,lastName:'Ustoz',phone:'+998901234502',email:'teacher@example.com',specialty:'Frontend'}},200,'PATCH');

    const search=await (await page('/api/admin/search?q='+encodeURIComponent(studentLogin),admin)).json();
    assert.ok(search.some(row=>row.kind==='students'&&row.id===student));
    const overview=await html(open('students',student));
    assert.ok(overview.includes('href="'+open('parents',parent)+'"')&&overview.includes(branch.name));
    assert.ok(overview.includes(groups[0].name)&&overview.includes(groups[1].name)&&overview.includes('Guruhga biriktirish'));
    const family=await html(open('parents',parent));
    assert.ok(family.includes('family@example.com'));
    for(const child of [student,sibling])assert.ok(family.includes('href="'+open('students',child)+'"'));
    assert.ok((await html(open('students',sibling))).includes('+998901234505'));
    const mentorProfile=await html(open('teachers',teacher));
    assert.ok(mentorProfile.includes('Frontend')&&mentorProfile.includes('14:30')&&mentorProfile.includes(groups[1].name));
    for(const [tab,item,needle] of [
      ['parent','',parent],['groups','',enrollment],['attendance',attendance.id,'Davomat tafsiloti'],
      ['homework',task.id,marker+' Mezoni'],['payments',payment.id,'Hisob-faktura tafsiloti'],
      ['rewards','','Coin balansi'],['certificates',certificate.id,marker+' Sertifikat'],
    ]){
      const markup=await html(open('students',student,{tab,item}));
      assert.ok(markup.includes(needle),tab);
    }
    const filtered=await html('/students?'+new URLSearchParams({q:marker,group:groups[1].id,branch:branch.id,status:'active',account:'has'}));
    assert.ok(filtered.includes('data-record="'+student+'"')&&!filtered.includes('data-record="'+sibling+'"'));
    const teacherList=await html('/teachers?'+new URLSearchParams({q:'Frontend',group:groups[1].id,branch:branch.id,account:'has'}));
    assert.ok(teacherList.includes('data-record="'+teacher+'"'));
    const familyList=await html('/parents?'+new URLSearchParams({q:marker+' Ikkinchi',status:'with-children'}));
    assert.ok(familyList.includes('data-record="'+parent+'"'));
    const fixtures=Array.from({length:21},(_,i)=>({firstName:marker+'Page',lastName:'Oila '+String(i).padStart(2,'0'),phone:'+998901234567'}));
    await db.parent.createMany({data:fixtures});
    cleanup.push(()=>db.parent.deleteMany({where:{firstName:marker+'Page'}}));
    const secondPage=await html('/parents?'+new URLSearchParams({q:marker+'Page',p:'2',status:'without-children'}));
    assert.equal(secondPage.split('data-record=').length-1,1);
    assert.ok(secondPage.replace(/<!--.*?-->/g,'').includes('2 / 2 sahifa')&&secondPage.includes('Oila 20'));
    const forbidden=await page(open('parents',parent),learner);
    assert.equal(forbidden.status,307);
    assert.equal((await page('/api/admin/student-photo/'+student,learner)).status,403);
  }finally{
    try{
      const eventIds=(await db.notificationEvent.findMany({where:{objectId:{in:objects}},select:{id:true}})).map(row=>row.id);
      await db.notification.deleteMany({where:{eventId:{in:eventIds}}});
      await db.notificationEvent.deleteMany({where:{id:{in:eventIds}}});
    }finally{
      for(const remove of cleanup.reverse())await remove();
    }
  }
});

test('Admin Education links the curriculum and synchronizes the Teacher roster, Student attendance and next lesson', {timeout:120_000},async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {shiftDay}=await import('../lib/gamification-rules.ts');
  const db=getPrisma();
  const tag='Education'+stamp,password='Education-test.5A';
  const ids={},objects=[];
  const yesterday=shiftDay(today,-1),tomorrow=shiftDay(today,1);
  const weekdays=['Yakshanba','Dushanba','Seshanba','Chorshanba','Payshanba','Juma','Shanba'];
  const weekday=weekdays[new Date(tomorrow+'T00:00:00Z').getUTCDay()];
  async function write(path,data,status=200,method='POST',cookie=admin){
    const response=await send(path,data,{cookie,method});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,350));
    return raw?JSON.parse(raw):null;
  }
  async function html(path,cookie=admin){
    const response=await page(path,cookie);
    assert.equal(response.status,200,path);
    return (await response.text()).replace(/<!--.*?-->/g,'');
  }
  const adminClass=(data,status=200)=>write('/api/admin/classroom',data,status);
  const groupUrl=(params={})=>'/groups?'+new URLSearchParams({profile:ids.group,...params});
  try{
    ids.teacher=(await write('/api/crm/teachers',{data:{firstName:tag,lastName:'Ustoz',phone:'+998901234567',
      email:'',specialty:'Frontend',username:'education.teacher.'+stamp,password}},201)).id;
    ids.student=(await write('/api/crm/students',{data:{firstName:tag,lastName:'O‘quvchi',phone:'',
      parentId:'parent-0',username:'education.student.'+stamp,password}},201)).id;
    ids.course=(await write('/api/crm/courses',{data:{name:tag+' Kursi',description:'Ta’lim sinovi',monthlyPrice:'110.00',duration:4}},201)).id;
    const mentor=await login('education.teacher.'+stamp,password,'/teacher/dashboard');
    const learner=await login('education.student.'+stamp,password,'/student/dashboard');
    const branch=await db.branch.create({data:{name:tag+' Filial'}});
    ids.branch=branch.id;
    const settings={name:tag+' Guruh',courseId:ids.course,teacherId:ids.teacher,schedule:weekday+' 09:10',capacity:6,lessonDurationMinutes:80};
    ids.group=(await write('/api/crm/groups',{data:settings},201)).id;
    await write('/api/admin/shop',{action:'assign',groupId:ids.group,branchId:ids.branch});
    ids.enrollment=(await write('/api/crm/enrollments',{data:{studentId:ids.student,groupId:ids.group,joinedAt:yesterday}},201)).id;
    objects.push(...Object.values(ids));
    assert.ok((await html('/branches?branch='+ids.branch)).includes('href="'+groupUrl()+'"'));
    assert.ok((await html('/groups?branch='+ids.branch)).includes('data-record="'+ids.group+'"'));
    const group=await html(groupUrl());
    assert.ok(group.includes(tag+' Ustoz')&&group.includes(tag+' Kursi')&&group.includes(tag+' Filial'));
    assert.ok(group.includes('data-enrollment="'+ids.enrollment+'"'));

    await adminClass({action:'module',groupId:ids.group,title:tag+' Modul',description:'Boshlang‘ich mavzular'});
    const module=await db.courseModule.findFirstOrThrow({where:{groupId:ids.group}});
    objects.push(module.id);
    await adminClass({action:'module',groupId:ids.group,moduleId:module.id,title:tag+' Yangilangan modul'});
    await adminClass({action:'block',groupId:ids.group,moduleId:module.id,title:tag+' Blok'});
    const block=await db.courseBlock.findFirstOrThrow({where:{groupId:ids.group}});
    objects.push(block.id);
    await adminClass({action:'lesson',groupId:ids.group,date:yesterday,title:tag+' O‘tgan dars',notes:'Tarix',placement:'module:'+module.id});
    await adminClass({action:'lesson',groupId:ids.group,date:today,title:tag+' Bugungi dars',notes:'Davomat sinovi',placement:'block:'+block.id});
    await adminClass({action:'lesson',groupId:ids.group,date:tomorrow,title:tag+' Ertangi dars',notes:'Jadval sinovi',placement:'module:'+module.id});
    const lessons=await db.lesson.findMany({where:{groupId:ids.group}});
    objects.push(...lessons.map(lesson=>lesson.id));
    const past=lessons.find(row=>row.date===yesterday),future=lessons.find(row=>row.date===tomorrow);
    await adminClass({action:'lesson',groupId:ids.group,lessonId:future.id,date:tomorrow,title:tag+' Yangilangan ertangi dars',
      notes:'Yangilangan material',placement:'block:'+block.id});
    await adminClass({action:'lesson',groupId:ids.group,lessonId:past.id,date:shiftDay(today,2),title:'Ko‘chirish',notes:''},409);
    const course=await html('/courses?'+new URLSearchParams({profile:ids.course,group:ids.group,item:future.id}));
    assert.ok(course.includes(tag+' Yangilangan modul')&&course.includes(tag+' Blok')&&course.includes('lesson-'+future.id));
    const before=await html('/student/courses/'+ids.enrollment,learner);
    assert.ok(before.includes('09:10')&&before.includes(tag+' Yangilangan ertangi dars'));
    await write('/api/crm/groups',{id:ids.group,data:{...settings,schedule:weekday+' 16:40'}},200,'PATCH');
    const after=await html('/student/courses/'+ids.enrollment,learner);
    assert.ok(after.includes('16:40')&&!after.includes('09:10')&&after.includes(tag+' Yangilangan ertangi dars'));
    const dashboard=await html('/student/dashboard?group='+ids.group,learner);
    assert.ok(dashboard.includes(tomorrow+'T16:40+05:00'));
    const historical=await html('/daily?'+new URLSearchParams({date:yesterday,group:ids.group}));
    assert.ok(historical.includes('data-lesson="'+past.id+'"')&&historical.includes(tag+' O‘tgan dars')&&!historical.includes('16:40'));
    const daily=await html('/daily?'+new URLSearchParams({date:tomorrow,group:ids.group}));
    assert.ok(daily.includes('data-lesson="'+future.id+'"')&&daily.includes('16:40'));

    const pendingMark='data-enrollment="'+ids.enrollment+'" data-attendance="NONE"';
    const presentMark='data-enrollment="'+ids.enrollment+'" data-attendance="PRESENT"';
    const adminAttendance='/attendance?'+new URLSearchParams({group:ids.group,date:today});
    const teacherAttendance='/teacher/dashboard?'+new URLSearchParams({group:ids.group,date:today});
    assert.ok((await html(adminAttendance)).includes(pendingMark));
    assert.ok((await html(teacherAttendance,mentor)).includes(pendingMark));
    const input={action:'attendance',groupId:ids.group,enrollmentId:ids.enrollment,date:today,status:'PRESENT'};
    await write('/api/admin/classroom',input,403,'POST',mentor);
    await write('/api/teacher/classroom',input,200,'POST',mentor);
    const attendance=await db.attendance.findUniqueOrThrow({where:{enrollmentId_date:{enrollmentId:ids.enrollment,date:today}}});
    objects.push(attendance.id);
    assert.equal(attendance.status,'PRESENT');
    assert.ok((await html(adminAttendance)).includes(presentMark));
    assert.ok((await html(groupUrl({tab:'attendance',date:today}))).includes(presentMark));
    assert.ok((await html('/student/attendance?group='+ids.group,learner)).includes(today+': '+settings.name+': Bor'));
    await adminClass({...input,status:'ABSENT'});
    const changed=await db.attendance.findUniqueOrThrow({where:{enrollmentId_date:{enrollmentId:ids.enrollment,date:today}}});
    assert.equal(changed.id,attendance.id);
    assert.equal(changed.status,'ABSENT');
    assert.ok((await html(teacherAttendance,mentor)).includes('data-attendance="ABSENT"'));
    assert.ok((await html('/student/attendance?group='+ids.group,learner)).includes(today+': '+settings.name+': Yo‘q'));
  }finally{
    if(ids.enrollment)await db.attendance.deleteMany({where:{enrollmentId:ids.enrollment}});
    if(ids.group){
      await db.lesson.deleteMany({where:{groupId:ids.group}});
      await db.enrollment.deleteMany({where:{groupId:ids.group}});
      await db.group.deleteMany({where:{id:ids.group}});
    }
    if(ids.course)await db.course.deleteMany({where:{id:ids.course}});
    if(ids.branch)await db.branch.deleteMany({where:{id:ids.branch}});
    if(ids.student)await db.student.deleteMany({where:{id:ids.student}});
    if(ids.teacher)await db.teacher.deleteMany({where:{id:ids.teacher}});
    const events=(await db.notificationEvent.findMany({where:{objectId:{in:objects}},select:{id:true}})).map(event=>event.id);
    await db.notification.deleteMany({where:{eventId:{in:events}}});
    await db.notificationEvent.deleteMany({where:{id:{in:events}}});
  }
});

test('teacher account and attendance are restricted to assigned groups',async()=>{
  const {getPrisma,transaction,remove}=await import('../lib/db.ts');
  const {submitHomework}=await import('../lib/classroom.ts');
  const prisma=getPrisma();
  const cleanup=[];
  let classroomGroup;
  let classroomEnrollment;
  let teacherCookie;
  let learnerCookie;
  let outsiderCookie;
  let otherTeacherCookie;
  async function create(entity,data) {
    const res=await send('/api/crm/'+entity,{data},{cookie:admin});
    assert.equal(res.status,201,entity);
    const {id}=await res.json();
    cleanup.unshift([entity,id]);
    return id;
  }
  const username='teacher.'+stamp;
  const password='Teacher-test.42';
  const rotated='Teacher-next.42';
  const person={firstName:'Sinov',lastName:'Ustoz',phone:'+998901234567',email:''};
  const ownName='Sinov biriktirilgan '+stamp;
  const otherName='Sinov boshqa '+stamp;
  try {
    const teacher=await create('teachers',{...person,specialty:'Backend'});
    const another=await create('teachers',{...person,specialty:'Frontend'});
    const account=await send('/api/crm/teachers/account',{id:teacher,username,password},{method:'PATCH',cookie:admin});
    assert.equal(account.status,200);
    const otherAccount=await send('/api/crm/teachers/account',{id:another,username:'otherteacher.'+stamp,password},{method:'PATCH',cookie:admin});
    assert.equal(otherAccount.status,200);
    const courseId=await create('courses',{name:'Sinov kursi '+stamp,description:'',monthlyPrice:'100',duration:'4'});
    const groupData={courseId,schedule:'Dushanba',capacity:'4'};
    const ownGroup=await create('groups',{...groupData,name:ownName,teacherId:teacher});
    classroomGroup=ownGroup;
    const otherGroup=await create('groups',{...groupData,name:otherName,teacherId:another});
    const parentId=await create('parents',person);
    const studentId=await create('students',{...person,firstName:'Davomat',parentId,username:'learner.'+stamp,password});
    const yesterday=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'})
      .format(new Date(Date.now()-86400000));
    const ownEnrollment=await create('enrollments',{studentId,groupId:ownGroup,joinedAt:yesterday});
    classroomEnrollment=ownEnrollment;
    const otherEnrollment=await create('enrollments',{studentId,groupId:otherGroup,joinedAt:today});
    const outsider=await create('students',{...person,firstName:'Boshqa',parentId,username:'outsider.'+stamp,password});
    const otherAttendance=await create('attendance',{enrollmentId:otherEnrollment,date:today,status:'PRESENT'});
    teacherCookie=await login(username,password,'/teacher/dashboard');
    const dashboard=await page('/teacher/dashboard',teacherCookie);
    assert.equal(dashboard.status,200);
    const html=await dashboard.text();
    assert.ok(html.includes(ownName));
    assert.ok(!html.includes(otherName));
    assert.equal((await page('/settings',teacherCookie)).headers.get('location'),'/teacher/dashboard');
    assert.equal((await page('/api/settings',teacherCookie)).status,403);
    assert.equal((await page('/api/crm/parents',teacherCookie)).status,403);
    assert.equal((await page('/student/dashboard',teacherCookie)).headers.get('location'),'/teacher/dashboard');
    assert.equal((await page('/teacher/dashboard',admin)).headers.get('location'),'/');
    const attendance={enrollmentId:ownEnrollment,date:today,status:'LATE'};
    async function write(method,status,data,id) {
      const response=await send('/api/crm/attendance',{data,id},{method,cookie:teacherCookie});
      const result=await response.json();
      assert.equal(response.status,status,method+' '+JSON.stringify(result));
      return result.id;
    }
    await write('POST',404,{...attendance,enrollmentId:otherEnrollment});
    await write('PATCH',404,attendance,otherAttendance);
    await write('DELETE',404,{},otherAttendance);
    const ownAttendance=await write('POST',201,attendance);
    cleanup.unshift(['attendance',ownAttendance]);
    await write('PATCH',404,{...attendance,enrollmentId:otherEnrollment},ownAttendance);
    await write('PATCH',200,{...attendance,status:'PRESENT'},ownAttendance);
    await write('DELETE',200,{},ownAttendance);
    cleanup.shift();

    const url='/teacher/dashboard?group='+ownGroup;
    const attendanceInput={action:'attendance',groupId:ownGroup,enrollmentId:ownEnrollment,date:yesterday,status:'PRESENT'};
    const coinInput={action:'coins',groupId:ownGroup,enrollmentId:ownEnrollment,date:yesterday,amount:8};
    async function classroom(input,status,options={}) {
      const response=await send('/api/teacher/classroom',input,{cookie:teacherCookie,...options});
      assert.equal(response.status,status,input.action+' '+await response.text());
    }
    assert.equal((await page('/teacher/dashboard?group='+otherGroup,teacherCookie)).status,404);
    await classroom(attendanceInput,401,{cookie:undefined});
    await classroom(attendanceInput,403,{cookie:admin});
    await classroom(attendanceInput,403,{origin:'http://localhost:9999'});
    await classroom({...attendanceInput,groupId:otherGroup,enrollmentId:otherEnrollment},404);
    await classroom({...attendanceInput,enrollmentId:otherEnrollment},404);
    await classroom({...coinInput,enrollmentId:otherEnrollment},404);
    await classroom({...coinInput,amount:-1},400);
    await classroom(attendanceInput,200);
    await classroom({...attendanceInput,status:'ABSENT'},200);
    await classroom({...attendanceInput,date:today},200);
    const [past,present]=await Promise.all([yesterday,today].map(date=>prisma.attendance.findUniqueOrThrow({
      where:{enrollmentId_date:{enrollmentId:ownEnrollment,date}}
    })));
    assert.equal(past.status,'ABSENT');
    assert.equal(present.status,'PRESENT');
    assert.match(await (await page(url+'&date='+yesterday,teacherCookie)).text(),/aria-pressed="true"[^>]*>Yo‘q/);

    await Promise.all([classroom(coinInput,200),classroom(coinInput,200)]);
    await classroom({...coinInput,amount:5},200);
    assert.deepEqual(await prisma.lessonCoin.findMany({where:{enrollmentId:ownEnrollment},select:{amount:true}}),[{amount:5}]);
    learnerCookie=await login('learner.'+stamp,password,'/student/dashboard');
    outsiderCookie=await login('outsider.'+stamp,password,'/student/dashboard');
    const coursePath='/student/courses/'+ownEnrollment;
    assert.doesNotMatch(await (await page(coursePath,learnerCookie)).text(),/Dars mavzusi/);
    await classroom({action:'module',groupId:otherGroup,title:'Begona modul'},404);
    await classroom({action:'module',groupId:ownGroup,title:'Kirish moduli'},200);
    const module=await prisma.courseModule.findFirstOrThrow({where:{groupId:ownGroup}});
    await classroom({action:'block',groupId:ownGroup,moduleId:module.id,title:'Amaliy blok'},200);
    const block=await prisma.courseBlock.findFirstOrThrow({where:{moduleId:module.id}});
    await classroom({action:'lesson',groupId:ownGroup,date:yesterday,title:'Dars mavzusi',notes:'Dars izohi',placement:'block:'+block.id},200);
    const published=await prisma.lesson.findUniqueOrThrow({where:{groupId_date:{groupId:ownGroup,date:yesterday}}});
    assert.equal(published.blockId,block.id);
    const coursePage=await page(coursePath,learnerCookie);
    assert.equal(coursePage.status,200);
    assert.match(await coursePage.text(),/Kirish moduli[\s\S]*Amaliy blok[\s\S]*Dars mavzusi/);
    assert.equal((await page(coursePath,outsiderCookie)).status,404);
    assert.equal((await page('/student/lesson/'+published.id,outsiderCookie)).status,404);
    assert.match(await (await page('/student/lesson/'+published.id,learnerCookie)).text(),/Dars izohi/);
    const lessons=await page(url+'&section=lessons&date='+yesterday,teacherCookie);
    assert.equal(lessons.status,200);
    assert.match(await lessons.text(),/Dars mavzusi/);

    const assignment={action:'homework',groupId:ownGroup,title:'Amaliy topshiriq',instructions:'Berilgan mashqni bajaring.',dueDate:today,
      example:'Namunaviy loyiha',criteria:'Talab qilingan natija',maxCoins:10,checklist:'Loyihani tekshiring\nHavolani sinang'};
    await classroom({...assignment,groupId:otherGroup},404);
    await classroom({...assignment,lessonId:published.id},200);
    const homework=await prisma.homework.findFirstOrThrow({where:{groupId:ownGroup}});
    const review={action:'review',groupId:ownGroup,enrollmentId:ownEnrollment,homeworkId:homework.id,grade:86,feedback:'Yaxshi ish',coins:6};
    await classroom(review,404);
    await assert.rejects(submitHomework(outsider,{homeworkId:homework.id,content:'Ruxsatsiz javob',url:'https://example.com/javob'}),{status:404});
    await submitHomework(studentId,{homeworkId:homework.id,content:'Yuborilgan javob',url:'https://example.com/javob'});
    await classroom({...review,enrollmentId:otherEnrollment},404);
    await Promise.all([classroom(review,200),classroom(review,200)]);
    await classroom({...review,grade:95,feedback:'Tekshirildi',coins:7},200);
    const submitted=await prisma.homeworkSubmission.findMany({where:{homeworkId:homework.id}});
    assert.equal(submitted.length,1);
    assert.equal(submitted[0].grade,95);
    assert.equal(submitted[0].feedback,'Tekshirildi');
    assert.equal(submitted[0].coins,7);
    await assert.rejects(submitHomework(studentId,{homeworkId:homework.id,content:'Almashtirish',url:'https://example.com/javob'}),{status:409});
    const homeworkPage=await page(url+'&section=homework',teacherCookie);
    assert.equal(homeworkPage.status,200);
    assert.match(await homeworkPage.text(),/Yuborilgan javob/);
    assert.match(await (await page(url+'&date='+yesterday,teacherCookie)).text(),/Jami (?:<!-- -->)?12/);

    async function studentLearning(payload,status,cookie=learnerCookie) {
      const response=await send('/api/student/learning',payload,{cookie});
      assert.equal(response.status,status,await response.text());
    }
    const lessonHomework=await (await page('/student/lesson/'+published.id,learnerCookie)).text();
    assert.match(lessonHomework,/Namunaviy loyiha/);
    assert.match(lessonHomework,/Talab qilingan natija/);
    await studentLearning({action:'checklist',homeworkId:homework.id,checked:[0]},200);
    await studentLearning({action:'checklist',homeworkId:homework.id,checked:[2]},400);
    await studentLearning({action:'checklist',homeworkId:homework.id,checked:[0]},404,outsiderCookie);
    const checklist=await prisma.homeworkChecklist.findFirstOrThrow({where:{homeworkId:homework.id,enrollmentId:ownEnrollment}});
    assert.deepEqual(checklist.checked,[0]);
    await classroom({...review,coins:11},400);
    await classroom({...review,decision:'RETURNED',feedback:''},400);
    await classroom({...review,decision:'RETURNED',feedback:'Mezonlarni to‘ldiring'},200);
    const returned=await prisma.homeworkSubmission.findUniqueOrThrow({where:{homeworkId_enrollmentId:{homeworkId:homework.id,enrollmentId:ownEnrollment}}});
    assert.equal(returned.coins,0);
    assert.equal(returned.status,'RETURNED');
    await prisma.homework.update({where:{id:homework.id},data:{dueDate:yesterday}});
    await studentLearning({action:'homework',homeworkId:homework.id,content:'Izohning o‘zi'},400);
    await studentLearning({action:'homework',homeworkId:homework.id,content:'x'.repeat(257),url:'https://example.com'},400);

    const fileSize=40*1024*1024;
    const bytes=Buffer.alloc(fileSize);
    bytes.write('MARS file');
    const metadata=Buffer.from(JSON.stringify({homeworkId:homework.id,content:'Yangi urinish',fileName:'Amaliy ish.txt'})).toString('base64');
    const upload=(body)=>fetch(base+'/api/student/learning',{
      method:'PUT',headers:{Origin:base,Cookie:learnerCookie,'Content-Type':'application/octet-stream','X-Homework-Upload':metadata},
      body,signal:AbortSignal.timeout(90_000),
    });
    const fileUpload=await upload(bytes);
    assert.equal(fileUpload.status,200,await fileUpload.text());
    const rejectedSize=await new Promise((resolve,reject)=>{
      const request=(base.startsWith('https:')?httpsRequest:httpRequest)(base+'/api/student/learning',{
        method:'PUT',headers:{Origin:base,Cookie:learnerCookie,'Content-Type':'application/octet-stream',
          'X-Homework-Upload':metadata,'Content-Length':fileSize+1},
      },response=>{response.resume();resolve(response.statusCode);});
      request.setTimeout(8000,()=>request.destroy(new Error('Upload size check timed out')));
      request.on('error',reject);
      request.end();
    });
    assert.equal(rejectedSize,413);
    const attempts=await prisma.homeworkAttempt.findMany({
      where:{homeworkId:homework.id,enrollmentId:ownEnrollment},orderBy:{number:'asc'},
      include:{file:{select:{size:true}}},
    });
    assert.equal(attempts.length,2);
    assert.equal(attempts[0].status,'RETURNED');
    assert.equal(attempts[0].content,'Yuborilgan javob');
    assert.equal(attempts[1].file.size,fileSize);
    const filePath='/api/homework/files/'+attempts[1].id;
    assert.equal((await page(filePath,outsiderCookie)).status,404);
    assert.equal((await page(filePath)).status,401);
    otherTeacherCookie=await login('otherteacher.'+stamp,password,'/teacher/dashboard');
    assert.equal((await page(filePath,otherTeacherCookie)).status,404);
    await classroom({...review,attemptNumber:2},404,{cookie:otherTeacherCookie});
    const download=await page(filePath,teacherCookie);
    assert.equal(download.status,200);
    assert.match(download.headers.get('content-disposition'),/^attachment;/);
    const downloaded=Buffer.from(await download.arrayBuffer());
    assert.equal(downloaded.length,fileSize);
    assert.equal(downloaded.subarray(0,9).toString(),'MARS file');
    const ownDownload=await page(filePath,learnerCookie);
    assert.equal(ownDownload.status,200);
    await ownDownload.body.cancel();
    await classroom({...review,attemptNumber:1},409);
    await Promise.all([classroom({...review,attemptNumber:2,coins:9},200),classroom({...review,attemptNumber:2,coins:9},200)]);
    const finalAward=await prisma.homeworkSubmission.aggregate({where:{homeworkId:homework.id},_sum:{coins:true}});
    assert.equal(finalAward._sum.coins,9);
    const finalHistory=await (await page('/student/work',learnerCookie)).text();
    assert.match(finalHistory,/Oldingi urinishlar/);
    assert.match(finalHistory,/Qabul qilindi/);
    assert.match(finalHistory,/Mezonlarni to‘ldiring/);

    const { getGamificationOverview }=await import('../lib/gamification.ts');
    const { correctDailyAnswer }=await import('../lib/daily-practice.ts');
    const { shiftDay }=await import('../lib/gamification-rules.ts');
    const gameDate=today;
    const walletPath='/student/coins?month='+gameDate.slice(0,7);
    await classroom({...coinInput,amount:20},200);
    const balanceAt20=(await getGamificationOverview(studentId)).wallet.balance;
    await classroom({...coinInput,amount:15},200);
    const balanceAt15=(await getGamificationOverview(studentId)).wallet.balance;
    assert.equal(balanceAt20-balanceAt15,5);
    const walletHistory=(await (await page('/student/coins?month='+yesterday.slice(0,7),learnerCookie)).text()).replaceAll('<!-- -->','');
    assert.match(walletHistory,/Ustoz bergan Coin[\s\S]*\+15 Coin/);
    assert.doesNotMatch(walletHistory,/\+20 Coin/);
    await prisma.dailyPracticeDay.createMany({data:[1,2].map(streak=>({
      studentId,date:shiftDay(gameDate,streak-3),completed:[0,1,2],streak,
    }))});
    const beforePractice=await getGamificationOverview(studentId);
    const sendGame=(payload,cookie=learnerCookie)=>send('/api/student/gamification',payload,{cookie});
    const answers=[0,1,2].map(slot=>[0,1,2].find(answer=>correctDailyAnswer(gameDate,slot,answer)));
    assert.equal((await sendGame({action:'practice',date:gameDate,slot:0,answer:(answers[0]+1)%3})).status,400);
    assert.equal((await sendGame({action:'practice',date:gameDate,slot:0,answer:answers[0],amount:999})).status,400);
    assert.equal((await sendGame({action:'practice',date:shiftDay(gameDate,-1),slot:0,answer:answers[0]})).status,409);
    assert.equal((await sendGame({action:'practice',date:gameDate,slot:0,answer:answers[0]},teacherCookie)).status,403);
    const practice=slot=>sendGame({action:'practice',date:gameDate,slot,answer:answers[slot]});
    for (const response of await Promise.all([practice(0),practice(0),practice(1),practice(2),practice(2)])) {
      assert.equal(response.status,200,await response.text());
    }
    const afterPractice=await getGamificationOverview(studentId);
    assert.equal(afterPractice.wallet.balance-beforePractice.wallet.balance,8);
    assert.equal(afterPractice.xp-beforePractice.xp,15);
    assert.equal(afterPractice.streak,3);
    assert.equal(afterPractice.daily.streakBonus,3);

    const buy=()=>sendGame({action:'purchase',productId:'orbit-avatar'});
    assert.equal((await sendGame({action:'purchase',productId:'orbit-avatar'},outsiderCookie)).status,409);
    for (const response of await Promise.all([buy(),buy()])) assert.equal(response.status,200,await response.text());
    const afterPurchase=await getGamificationOverview(studentId);
    assert.equal(afterPurchase.wallet.balance,afterPractice.wallet.balance-20);
    assert.equal(afterPurchase.xp,afterPractice.xp);
    assert.equal(afterPurchase.avatarTone,'orbit');
    const history=await (await page(walletPath,learnerCookie)).text();
    assert.match(history,/Ketma-ket kunlar bonusi/);
    assert.match(history,/Xarid: Ko‘k orbita/);
    assert.equal((await page('/student/level',learnerCookie)).status,200);
    const attendancePath='/student/attendance?group='+ownGroup+'&month=';
    const calendar=await (await page(attendancePath+gameDate.slice(0,7),learnerCookie)).text();
    assert.match(calendar,/data-state="PRESENT"/);
    assert.ok(calendar.includes(yesterday.slice(0,7)===gameDate.slice(0,7)?'50%':'100%'));
    assert.equal((await page(attendancePath+shiftDay(gameDate.slice(0,7)+'-01',-1).slice(0,7),learnerCookie)).status,200);

    const avatar={character:'astronaut',hat:'cap',suit:'mint',shoes:'cream',accessory:'pack',background:'orbit'};
    const profilePath='/api/student/profile';
    const profileSend=(data,cookie=learnerCookie)=>send(profilePath,data,{cookie});
    assert.equal((await profileSend({action:'avatar',avatar:{...avatar,background:'aurora'}})).status,403);
    assert.equal((await profileSend({action:'avatar',avatar:{...avatar,hat:'unknown'}})).status,400);
    assert.equal((await profileSend({action:'avatar',avatar},teacherCookie)).status,403);
    assert.equal((await profileSend({action:'avatar',avatar})).status,200);
    assert.equal((await profileSend({action:'bio',bio:'Dasturlash va kosmos'},outsiderCookie)).status,200);
    assert.equal((await profileSend({action:'bio',bio:'Kreativ dasturchi'})).status,200);
    const { default:sharp }=await import('sharp');
    const photo=await sharp({create:{width:20,height:20,channels:3,background:'#3157d9'}}).png().toBuffer();
    const uploadPhoto=body=>fetch(base+profilePath,{method:'PUT',headers:{Origin:base,Cookie:learnerCookie,'Content-Type':'application/octet-stream'},body});
    assert.equal((await uploadPhoto(Buffer.from('not an image'))).status,400);
    assert.equal((await uploadPhoto(photo)).status,200);
    assert.equal((await page(profilePath+'/photo',outsiderCookie)).status,404);
    const ownPhoto=await page(profilePath+'/photo',learnerCookie);
    assert.equal(ownPhoto.headers.get('content-type'),'image/webp');
    assert.ok((await ownPhoto.arrayBuffer()).byteLength > 0);
    await prisma.studentCertificate.create({data:{studentId,title:'Backend sinov sertifikati',issuedAt:new Date(),verificationUrl:'https://example.com/certificate'}});
    const profile=await page('/student/profile',learnerCookie);
    assert.equal(profile.status,200);
    const profileHtml=await profile.text();
    assert.match(profileHtml,/Kreativ dasturchi/);
    assert.match(profileHtml,/Backend sinov sertifikati/);
    assert.match(profileHtml,/Yutuqlar/);
    assert.doesNotMatch(await (await page('/student/profile',outsiderCookie)).text(),/Backend sinov sertifikati|Kreativ dasturchi/);
    const imagePath='/api/avatar/astronaut-cap-mint-cream-pack-orbit';
    for (const route of ['/student/dashboard?group='+ownGroup,'/student/ranking','/student/profile']) {
      assert.ok((await (await page(route,learnerCookie)).text()).includes(imagePath),route);
    }
    const thumbnail=await page(imagePath);
    assert.equal(thumbnail.headers.get('content-type'),'image/webp');
    assert.equal((await sharp(Buffer.from(await thumbnail.arrayBuffer())).metadata()).width,96);
    assert.equal((await page('/avatars/astronaut.glb')).status,200);
    assert.equal((await profileSend({action:'remove-photo'})).status,200);
    assert.equal((await page(profilePath+'/photo',learnerCookie)).status,404);

    await classroom({...assignment,lessonId:published.id,title:'Muddati tugagan sinov',dueDate:yesterday},200);
    const overdue=await prisma.homework.findFirstOrThrow({where:{groupId:ownGroup,title:'Muddati tugagan sinov'}});
    await studentLearning({action:'homework',homeworkId:overdue.id,content:'Kech javob',url:'https://example.com'},409);

    await classroom({...assignment,kind:'TEST',lessonId:published.id,title:'Modul testi'},200);
    await classroom({...assignment,kind:'PROJECT',lessonId:published.id,title:'Modul loyihasi'},200);
    const tomorrow=new Date(Date.parse(today+'T12:00:00Z')+86400000).toISOString().slice(0,10);
    await classroom({action:'lesson',groupId:ownGroup,date:tomorrow,title:'Yaqin dars',notes:'Qulflangan material'},200);
    const future=await prisma.lesson.findUniqueOrThrow({where:{groupId_date:{groupId:ownGroup,date:tomorrow}}});
    await classroom({...assignment,lessonId:future.id,title:'Qulflangan topshiriq'},200);
    const locked=await prisma.homework.findFirstOrThrow({where:{lessonId:future.id}});
    const contents=await (await page(coursePath,learnerCookie)).text();
    assert.match(contents,/Modul testi/);
    assert.match(contents,/Modul loyihasi/);
    assert.match(contents,/Yaqin dars/);
    assert.doesNotMatch(contents,/Qulflangan material|Qulflangan topshiriq/);
    assert.equal((await page('/student/lesson/'+future.id,learnerCookie)).status,404);
    assert.doesNotMatch(await (await page('/student/work',learnerCookie)).text(),/Qulflangan topshiriq/);
    assert.equal((await send('/api/student/learning',{action:'homework',homeworkId:locked.id,content:'Sinov',url:'https://example.com'},{cookie:learnerCookie})).status,404);
    assert.equal((await send('/api/student/learning',{action:'homework',homeworkId:homework.id,content:'Sinov',url:'https://example.com'},{cookie:outsiderCookie})).status,404);

    await prisma.enrollment.update({where:{id:ownEnrollment},data:{leftAt:yesterday}});
    assert.match(await (await page('/student/courses',learnerCookie)).text(),/Guruh yakunlangan/);
    assert.equal((await page(coursePath,learnerCookie)).status,200);
    assert.equal((await page('/student/lesson/'+published.id,learnerCookie)).status,404);

    const updated=await send('/api/auth/password',{currentPassword:password,password:rotated},{cookie:teacherCookie});
    assert.equal(updated.status,200);
    assert.equal((await page('/teacher/dashboard',teacherCookie)).headers.get('location'),'/login');
    teacherCookie=sessionCookie(updated);
    assert.equal((await page('/teacher/dashboard',teacherCookie)).status,200);
  } finally {
    if (otherTeacherCookie) await send('/api/auth/logout',{},{cookie:otherTeacherCookie});
    if (learnerCookie) await send('/api/auth/logout',{},{cookie:learnerCookie});
    if (outsiderCookie) await send('/api/auth/logout',{},{cookie:outsiderCookie});
    if (teacherCookie) await send('/api/auth/logout',{},{cookie:teacherCookie});
    if (classroomEnrollment) {
      await prisma.homeworkSubmission.deleteMany({where:{enrollmentId:classroomEnrollment}});
      await prisma.lessonCoin.deleteMany({where:{enrollmentId:classroomEnrollment}});
      await prisma.attendance.deleteMany({where:{enrollmentId:classroomEnrollment}});
    }
    if (classroomGroup) {
      await prisma.homework.deleteMany({where:{groupId:classroomGroup}});
      await prisma.lesson.deleteMany({where:{groupId:classroomGroup}});
    }
    const students=cleanup.filter(([entity])=>entity==='students').map(([,id])=>id);
    const restored=await prisma.coinPurchase.count({where:{studentId:{in:students},productId:'orbit-avatar',status:'FULFILLED'}});
    if(restored)await prisma.rewardProduct.update({where:{id:'orbit-avatar'},data:{stock:{increment:restored}}});
    await transaction(async db=>{for (const [entity,id] of cleanup) await remove(db,entity,id);});
  }
});

test('school settings API validates and persists admin values',async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const res=await page('/api/settings',admin);
  assert.equal(res.status,200);
  const existing=await res.json();
  assert.equal((await page('/api/settings')).status,401);
  assert.equal((await send('/api/settings',{...existing,contactEmail:'bad-email'},{method:'PATCH',cookie:admin})).status,400);
  assert.equal((await send('/api/settings',existing,{method:'PATCH',cookie:admin,origin:'http://localhost:9999'})).status,403);
  const response=await send('/api/settings',existing,{method:'PATCH',cookie:admin});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),existing);
  assert.deepEqual(await getPrisma().schoolSettings.findUnique({where:{id:1},omit:{id:true}}),existing);
});

test('student login, refresh, isolation and logout',async()=>{
  assert.equal((await page('/login')).status,200);
  const denied=await page('/students');
  assert.equal(denied.status,307);
  assert.equal(denied.headers.get('location'),'/login');
  assert.equal((await send('/api/crm/students',{})).status,401);
  assert.equal((await send('/api/auth/login',{username:demo[1][0],password:'wrong-password'})).status,401);
  assert.equal((await send('/api/auth/login',{username:demo[1][0],password:demo[1][1]},{origin:'http://localhost:9999'})).status,403);
  const student1=await login(...demo[1]);
  const student2=await login(...demo[2]);
  try {
    const first=await page('/student/dashboard',student1);
    assert.equal(first.status,200);
    const html=await first.text();
    assert.match(html,/Aziz Karimov/);
    assert.doesNotMatch(html,/Profil menyusi · Madina Tursunova/);
    assert.match(html,/Qarzdorlik/i);
    const courses=await page('/student/courses',student1);
    assert.equal(courses.status,200);
    assert.match(await courses.text(),/Davomat/);
    const payments=await page('/student/payments',student1);
    assert.equal(payments.status,200);
    assert.match(await payments.text(),/Hisob-fakturalar/);
    const refreshed=await page('/student/dashboard?studentId=student-1',student1);
    assert.match(await refreshed.text(),/Aziz Karimov/);
    const second=await page('/student/dashboard',student2);
    const other=await second.text();
    assert.match(other,/Madina Tursunova/);
    assert.doesNotMatch(other,/Profil menyusi · Aziz Karimov/);
    const adminPage=await page('/students',student1);
    assert.equal(adminPage.headers.get('location'),'/student/dashboard');
    assert.equal((await send('/api/crm/students',{},{cookie:student1})).status,403);
    assert.equal((await send('/api/crm/students/account',{id:'student-1',password:'Untrusted-Password!'},{method:'PATCH',cookie:student1})).status,403);
    assert.equal((await page('/student/dashboard',admin)).headers.get('location'),'/');
  } finally {
    const loggedOut=await send('/api/auth/logout',{},{cookie:student1});
    assert.equal(loggedOut.status,200);
    assert.match(loggedOut.headers.get('set-cookie'),/Max-Age=0/i);
    await send('/api/auth/logout',{},{cookie:student2});
  }
  assert.equal((await page('/student/dashboard',student1)).headers.get('location'),'/login');
});

test('admin provisions and resets an account, student rotates its password',async()=>{
  const username='test.'+stamp;
  const password='Initial-test.42';
  const updated='Updated-test.42';
  const reset='Reset-test.42';
  const person={firstName:'Akkaunt',lastName:'Sinovi',phone:'',parentId:'parent-0',username,password};
  const created=await send('/api/crm/students',{data:person},{cookie:admin});
  assert.equal(created.status,201);
  const {id}=await created.json();
  try {
    const session=await login(username,password,'/student/dashboard');
    assert.equal((await send('/api/auth/password',{currentPassword:'wrong-password',password:updated},{cookie:session})).status,400);
    const changed=await send('/api/auth/password',{currentPassword:password,password:updated},{cookie:session});
    assert.equal(changed.status,200);
    const current=sessionCookie(changed);
    assert.equal((await page('/student/dashboard',session)).headers.get('location'),'/login');
    assert.match(await (await page('/student/dashboard',current)).text(),/Akkaunt(?:<!-- -->)? (?:<!-- -->)?Sinovi/);
    assert.equal((await send('/api/auth/login',{username,password})).status,401);
    assert.equal((await send('/api/crm/students/account',{id,password:reset},{cookie:admin,method:'PATCH'})).status,200);
    assert.equal((await page('/student/dashboard',current)).headers.get('location'),'/login');
    assert.equal((await send('/api/auth/login',{username,password:updated})).status,401);
    await login(username,reset,'/student/dashboard');
  } finally {
    assert.equal((await send('/api/crm/students',{id},{cookie:admin,method:'DELETE'})).status,200);
  }
});

test('Typing Arena verifies runs, unlocks stages, ranks students and credits daily practice once',async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {defaultTypingConfig,dailyTarget}=await import('../lib/typing-rules.ts');
  const db=getPrisma();
  const username='arena.'+stamp;
  const password='Arena-test.42';
  const created=await send('/api/crm/students',{data:{
    firstName:'Arena',lastName:'Sinovi',phone:'',parentId:'parent-0',username,password,
  }},{cookie:admin});
  assert.equal(created.status,201);
  const {id}=await created.json();
  let cookie;
  let observer;
  try {
    cookie=await login(username,password,'/student/dashboard');
    const post=(data,session=cookie)=>send('/api/student/typing',data,{cookie:session});
    const request=async (payload,status=200,session=cookie)=>{
      const response=await post(payload,session);
      const result=await response.json();
      assert.equal(response.status,status,payload.action+' '+JSON.stringify(result).slice(0,240));
      return result;
    };
    const path='/student/games/typing-arena';
    assert.equal((await page(path)).headers.get('location'),'/login');
    const arena=await page(path,cookie);
    assert.equal(arena.status,200);
    const html=await arena.text();
    for (const label of ['So‘zlar','Dasturlash kodi','Klaviatura kursi','Bosqichlar','Poyga','Kunlik musobaqa']) {
      assert.ok(html.includes(label),label);
    }
    await request({action:'start',config:defaultTypingConfig},403,admin);
    const start=(overrides={})=>request({action:'start',config:{...defaultTypingConfig,...overrides}});
    await request({action:'start',config:{...defaultTypingConfig,mode:'stages',stage:2}},403);
    const stage=await start({mode:'stages',stage:1,duration:15});
    const moveClock=(run,ms)=>db.typingRun.update({where:{id:run.id},data:{startedAt:new Date(Date.now()-ms)}});
    const type=(text,spacing=90)=>Array.from(text,(letter,index)=>[spacing*(index+1),letter]);
    await request({action:'finish',id:stage.id,events:[]},409);
    await moveClock(stage,10_000);
    const stageScore=await request({action:'finish',id:stage.id,events:type(stage.prompt)});
    assert.equal(stageScore.passed,true);
    assert.equal(stageScore.accuracy,100);
    assert.equal((await start({mode:'stages',stage:2})).config.stage,2);
    const course=await start({mode:'course',language:'ru',drill:1,duration:15});
    assert.match(course.prompt,/фыва/);
    await moveClock(course,12_000);
    assert.equal((await request({action:'finish',id:course.id,events:type(course.prompt)})).passed,true);
    const code=await start({mode:'code',code:'python',difficulty:'hard',duration:60});
    assert.match(code.prompt,/def signal/);
    assert.match((await start({mode:'code',code:'html',duration:120})).prompt,/<article/);
    const race=await start({mode:'race',duration:15,difficulty:'easy'});
    await moveClock(race,10_000);
    assert.equal((await request({action:'finish',id:race.id,events:type(race.prompt)})).raceResult,'win');
    const daily=await start({mode:'daily',language:'en',duration:120});
    const another=await start({mode:'daily'});
    assert.equal(daily.config.duration,30);
    assert.equal(daily.prompt,another.prompt);
    observer=await login(...demo[2]);
    await request({action:'finish',id:daily.id,events:[]},404,observer);
    await moveClock(daily,32_000);
    const trace=type(daily.prompt.slice(0,50));
    await request({action:'finish',id:daily.id,events:[[100,'a'],[1,'b']]},400);
    await request({action:'finish',id:daily.id,events:trace,wpm:999},400);
    const corrected=[[20,'?'],[50,'Backspace'],...trace];
    const dailyScore=await request({action:'finish',id:daily.id,events:corrected});
    assert.equal(dailyScore.wpm,20);
    assert.equal(dailyScore.errors,1);
    assert.equal(dailyScore.accuracy,98);
    assert.equal(dailyScore.dailyCoins,1);
    assert.deepEqual((await request({action:'finish',id:daily.id,events:[]})).wpm,dailyScore.wpm);
    await moveClock(another,32_000);
    assert.equal((await request({action:'finish',id:another.id,events:corrected})).dailyCoins,0);
    const saved=await db.dailyPracticeDay.findFirstOrThrow({where:{studentId:id}});
    assert.deepEqual(saved.completed,[dailyTarget.slot]);
    const overview=await request({action:'overview',config:daily.config});
    assert.equal(overview.best.wpm,20);
    assert.equal(overview.leaders.filter(row=>row.self).length,1);
    assert.ok(overview.leaders.length<=10);
  } finally {
    if (observer) await send('/api/auth/logout',{},{cookie:observer});
    if (cookie) await send('/api/auth/logout',{},{cookie});
    assert.equal((await send('/api/crm/students',{id},{cookie:admin,method:'DELETE'})).status,200);
  }
});


test('Battle Arena plays a live match with two Student accounts over SSE', { timeout: 150_000 }, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {setTimeout:delay}=await import('node:timers/promises');
  const db=getPrisma();
  const ids=[], cookies=[], rooms=[], connections=[];
  const path='/api/student/battle';
  const settings={category:'Python',difficulty:'medium'};
  const bankKey='integration-battle-'+stamp;
  const bankPrompt='Battle admin fixture '+stamp;
  const saveBank=prompt=>send('/api/admin/game-content',{kind:'battle',key:bankKey,
    data:{...settings,prompt,options:['Array','Tuple','List','Map'],correct:2}},{cookie:admin});
  async function battle(data,cookie,expected=200){
    const res=await send(path,data,{cookie});
    const result=await res.json();
    assert.equal(res.status,expected,JSON.stringify(result));
    return result;
  }
  function connect(room,cookie){
    const abort=new AbortController();
    const states=[];
    let error, subscribed=0;
    const pump=async()=>{
      while(!abort.signal.aborted){
        const response=await fetch(base+path+'/'+room,{headers:{Cookie:cookie,Accept:'text/event-stream'},signal:abort.signal});
        assert.equal(response.status,200);
        assert.match(response.headers.get('content-type'),/text\/event-stream/);
        subscribed++;
        const stream=response.body.pipeThrough(new TextDecoderStream());
        let buffer='';
        for await(const piece of stream){
          buffer+=piece;
          let position;
          while((position=buffer.indexOf('\n\n'))>=0){
            const record=buffer.slice(0,position); buffer=buffer.slice(position+2);
            if(record.startsWith('data: ')) states.push(JSON.parse(record.slice(6)));
          }
        }
        if(states.at(-1)?.phase==='finished') return;
      }
    };
    const task=pump().catch(problem=>{if(!abort.signal.aborted)error=problem;});
    connections.push(async()=>{abort.abort(); await task;});
    return {
      reconnects:()=>subscribed,
      async until(condition){
        const deadline=Date.now()+16000;
        while(Date.now()<deadline){
          if(error) throw error;
          const found=states.find(condition);
          if(found)return found;
          await delay(75);
        }
        assert.fail('Expected SSE state. Last: '+JSON.stringify(states.at(-1)));
      },
    };
  }
  let group;
  try {
    for(const serial of [1,2]){
      const username='battle.'+stamp+'.'+serial, password='Battle-test.42';
      const created=await send('/api/crm/students',{data:{firstName:'Orbit',lastName:'Pilot '+serial,phone:'',parentId:'parent-0',username,password}},{cookie:admin});
      assert.equal(created.status,201);
      ids.push((await created.json()).id);
      cookies.push(await login(username,password,'/student/dashboard'));
    }
    const [first,second]=cookies;
    const existing=await db.group.findFirstOrThrow({select:{courseId:true,teacherId:true}});
    group=await db.group.create({data:{...existing,name:'Battle test '+stamp,schedule:'Sinov',capacity:8}});
    await db.enrollment.createMany({data:ids.map(studentId=>({studentId,groupId:group.id,joinedAt:today}))});
    assert.equal((await page('/student/games/battle',first)).status,200);
    assert.equal((await page(path)).status,401);
    assert.equal((await saveBank(bankPrompt)).status,200);
    const pending=await battle({action:'search',...settings},first);
    rooms.push(pending.roomId);
    const firstLive=connect(pending.roomId,first);
    await firstLive.until(state=>state.phase==='waiting');
    assert.equal((await page(path+'/'+pending.roomId,second)).status,404);
    const matched=await battle({action:'search',...settings},second);
    assert.equal(matched.roomId,pending.roomId);
    const secondLive=connect(matched.roomId,second);
    await Promise.all([firstLive.until(s=>s.phase==='countdown'),secondLive.until(s=>s.phase==='countdown')]);
    const storage=await db.battleRoom.findUniqueOrThrow({where:{id:matched.roomId},select:{questions:true}});
    assert.ok(storage.questions.some(question=>question.prompt===bankPrompt&&question.options[question.correct]==='List'));
    for(let round=0;round<4;round++){
      const [a,b]=await Promise.all([firstLive.until(s=>s.phase==='question'&&s.round===round),secondLive.until(s=>s.phase==='question'&&s.round===round)]);
      assert.equal(a.question.correct,null);
      assert.deepEqual(a.question,b.question);
      const correct=storage.questions[round].correct;
      if(round===0){
        await battle({action:'answer',roomId:matched.roomId,round,choice:correct,points:99999},second,400);
        await battle({action:'react',roomId:matched.roomId,reaction:'rocket'},first);
        await secondLive.until(s=>s.players.some(player=>player.reaction==='rocket'));
      }
      await Promise.all([
        battle({action:'answer',roomId:matched.roomId,round,choice:correct},first),
        battle({action:'answer',roomId:matched.roomId,round,choice:(correct+1)%4},second),
      ]);
      await battle({action:'answer',roomId:matched.roomId,round,choice:correct},second,409);
      const reveal=await secondLive.until(s=>s.phase==='reveal'&&s.round===round);
      assert.equal(reveal.question.correct,correct);
    }
    const [winner,loser]=await Promise.all([firstLive.until(s=>s.phase==='finished'),secondLive.until(s=>s.phase==='finished')]);
    assert.equal(winner.players.find(p=>p.self).outcome,'win');
    assert.equal(winner.players.find(p=>p.self).xp,25);
    assert.equal(loser.players.find(p=>p.self).outcome,'loss');
    assert.equal(loser.players.find(p=>p.self).xp,8);
    assert.ok(firstLive.reconnects()>1&&secondLive.reconnects()>1);
    const lobby=await (await page(path,first)).json();
    assert.equal(lobby.history[0].outcome,'win');
    assert.ok(lobby.ranking.some(row=>row.self&&row.xp===25));
    assert.equal((await saveBank('Updated '+bankPrompt)).status,200);
    const history=await db.battleRoom.findUniqueOrThrow({where:{id:matched.roomId},select:{questions:true,status:true}});
    assert.equal(history.status,'FINISHED');
    assert.deepEqual(history.questions,storage.questions);
    const adminResult=await page('/battle-arena?status=FINISHED&room='+matched.roomId,admin);
    assert.equal(adminResult.status,200);
    const resultHtml=await adminResult.text();
    assert.ok(resultHtml.includes('data-room-id="'+matched.roomId+'"'));
    assert.ok(resultHtml.includes('>'+bankPrompt+'</strong>'));
    const {getGamificationOverview}=await import('../lib/gamification.ts');
    assert.equal((await getGamificationOverview(ids[0])).battleXp,25);
    for(const capacity of [3,4,6,8]){
      const created=await battle({action:'create',capacity,...settings},first);
      rooms.push(created.roomId);
      const snapshot=await (await page(path+'/'+created.roomId,first)).json();
      assert.equal(snapshot.capacity,capacity);
      if(capacity===3){
        await battle({action:'invite',roomId:created.roomId,targetId:ids[1]},first);
        const otherLobby=await (await page(path,second)).json();
        assert.ok(otherLobby.invites.some(invite=>invite.id===created.roomId));
        assert.equal((await battle({action:'join',code:snapshot.code},second)).roomId,created.roomId);
        assert.equal((await (await page(path+'/'+created.roomId,second)).json()).players.length,2);
        await battle({action:'leave',roomId:created.roomId},second);
      }
      await battle({action:'leave',roomId:created.roomId},first);
    }
    const bot=await battle({action:'bot',...settings},first);
    rooms.push(bot.roomId);
    assert.ok((await (await page(path+'/'+bot.roomId,first)).json()).players.some(p=>p.name==='Orbita bot'));
    const botRoom=await db.battleRoom.findUniqueOrThrow({where:{id:bot.roomId},select:{questions:true}});
    assert.ok(botRoom.questions.some(question=>question.prompt==='Updated '+bankPrompt));
  }finally{
    await Promise.all(connections.map(close=>close()));
    await db.gameContent.deleteMany({where:{kind:'battle',key:bankKey}});
    await db.battleRoom.deleteMany({where:{id:{in:rooms}}});
    if(group){
      await db.enrollment.deleteMany({where:{groupId:group.id}});
      await db.group.delete({where:{id:group.id}});
    }
    for(const cookie of cookies) await send('/api/auth/logout',{},{cookie});
    for(const id of ids) assert.equal((await send('/api/crm/students',{id},{cookie:admin,method:'DELETE'})).status,200);
  }
});


test('Play games finish, persist records, pause for lessons, and run a group quiz during class', {timeout:240_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {setTimeout:delay}=await import('node:timers/promises');
  const {playGames}=await import('../lib/play-catalog.ts');
  const {boardMove,legalBoardMoves,startBoard}=await import('../lib/play-board.ts');
  const {spectrumMove,spectrumStuck}=await import('../lib/play-puzzles.ts');
  const {getCoinHistory}=await import('../lib/gamification.ts');
  const db=getPrisma();
  const ids=[],cookies=[];
  const play='/api/student/play',quiz='/api/play/quiz';
  const hub='/student/games/play';
  const password='Orbit-play.42';
  let group,teacherId,teacherCookie;
  async function mutate(path,cookie,body,status=200){
    const res=await send(path,body,{cookie});
    const raw=await res.text();
    assert.equal(res.status,status,raw.slice(0,300));
    return raw?JSON.parse(raw):null;
  }
  const action=(cookie,body,status)=>mutate(play,cookie,body,status);
  const snapshot=async(cookie,game,id)=>{
    const res=await page(play+'?'+new URLSearchParams({game,...(id?{id}:{})}),cookie);
    assert.equal(res.status,200);
    return res.json();
  };
  const loadRun=id=>db.playRun.findUniqueOrThrow({where:{id}});
  function lessonNow(){
    const local=new Date(Date.now()+5*60*60_000);
    const start=new Date(local.getTime()-60_000);
    const end=new Date(local.getTime()+20*60_000);
    return ['Yak','Dush','Sesh','Chor','Pay','Jum','Shan'][start.getUTCDay()]+' '+start.toISOString().slice(11,16)+'–'+end.toISOString().slice(11,16);
  }
  try {
    for(const number of [1,2]){
      const username='play.'+stamp+'.'+number;
      const result=await mutate('/api/crm/students',admin,{data:{firstName:'Play',lastName:'Pilot '+number,phone:'',parentId:'parent-0',username,password}},201);
      ids.push(result.id);
      cookies.push(await login(username,password,'/student/dashboard'));
    }
    const [first,second]=cookies;
    const username='play.teacher.'+stamp;
    const teacher=await mutate('/api/crm/teachers',admin,{data:{firstName:'Play',lastName:'Ustoz',phone:'+998901234567',email:'',specialty:'Frontend'}},201);
    teacherId=teacher.id;
    assert.equal((await send('/api/crm/teachers/account',{id:teacherId,username,password},{cookie:admin,method:'PATCH'})).status,200);
    teacherCookie=await login(username,password,'/teacher/dashboard');
    const existing=await db.group.findFirstOrThrow({select:{courseId:true}});
    group=await db.group.create({data:{...existing,teacherId,name:'Play test '+stamp,schedule:'Sinov',capacity:4}});
    await db.enrollment.create({data:{studentId:ids[0],groupId:group.id,joinedAt:'2020-01-01'}});
    const coinBefore=await getCoinHistory(ids[0],'2000-01-01','2100-01-01');

    const catalog=await page(hub,first);
    assert.equal(catalog.status,200);
    const html=await catalog.text();
    for(const game of playGames){
      assert.ok(html.includes(hub+'/'+game),game);
      assert.equal((await page(hub+'/'+game,first)).status,200,game);
    }

    let {run}=await action(first,{action:'start',game:'memory'});
    assert.ok(run.state.cards.every(card=>card===null));
    const memory=(await loadRun(run.id)).state;
    for(let pair=0;pair<8;pair++) for(const [index,value] of memory.deck.entries()) if(value===pair)
      ({run}=await action(first,{action:'flip',id:run.id,index}));
    assert.equal(run.result,'win');
    assert.equal((await snapshot(first,'memory',run.id)).best,920);
    const adminPlay=await page('/play?game=memory',admin);
    assert.equal(adminPlay.status,200);
    assert.ok((await adminPlay.text()).includes('data-run-id="'+run.id+'"'));

    ({run}=await action(first,{action:'start',game:'sudoku'}));
    const sudoku=(await loadRun(run.id)).state;
    assert.equal(run.state.solution,undefined);
    for(const [index,value] of sudoku.clues.entries())if(!value)
      ({run}=await action(first,{action:'puzzle',id:run.id,index,value:sudoku.solution[index]}));
    assert.equal(run.result,'win');
    assert.equal((await snapshot(first,'sudoku')).best,run.score);

    ({run}=await action(first,{action:'start',game:'numbers'}));
    const initial=run.state.board.join('');
    const queue=[initial], routes=new Map([[initial,null]]);
    const target='123456780';
    for(let position=0;position<queue.length&&!routes.has(target);position++){
      const key=queue[position],blank=key.indexOf('0');
      for(let index=0;index<9;index++){
        if(Math.abs(index%3-blank%3)+Math.abs(Math.floor(index/3)-Math.floor(blank/3))!==1)continue;
        const cells=[...key];
        [cells[index],cells[blank]]=[cells[blank],cells[index]];
        const next=cells.join('');
        if(!routes.has(next)){routes.set(next,{prev:key,index});queue.push(next);}
      }
    }
    assert.ok(routes.has(target));
    const solution=[];
    for(let found=target;routes.get(found);){
      const {prev,index}=routes.get(found);solution.unshift(index);found=prev;
    }
    for(const index of solution)({run}=await action(first,{action:'puzzle',id:run.id,index}));
    assert.equal(run.result,'win');
    assert.equal((await snapshot(first,'numbers')).best,run.score);

    ({run}=await action(first,{action:'start',game:'cards'}));
    assert.equal(run.state.deck,undefined);
    function spectrumRoute(state,budget){
      if(!state.hand.length)return [];
      if(spectrumStuck(state)||--budget.remaining<=0)return null;
      for(const index of [...state.hand.keys(),-1]){
        const next=spectrumMove(state,index);
        if(!next)continue;
        const rest=spectrumRoute(next,budget);
        if(rest)return [index,...rest];
      }
      return null;
    }
    let cardRoute;
    for(let attempt=0;attempt<10&&!cardRoute;attempt++){
      if(attempt)({run}=await action(first,{action:'start',game:'cards'}));
      cardRoute=spectrumRoute((await loadRun(run.id)).state,{remaining:20_000});
    }
    assert.ok(cardRoute,'A shuffled deck has a winning route');
    for(const index of cardRoute)({run}=await action(first,{action:'puzzle',id:run.id,index}));
    assert.equal(run.result,'win');
    assert.equal((await snapshot(first,'cards')).best,run.score);

    ({run}=await action(first,{action:'start',game:'logic'}));
    const logic=(await loadRun(run.id)).state;
    assert.equal(run.state.question.answer,undefined);
    for(const question of logic.questions)
      ({run}=await action(first,{action:'puzzle',id:run.id,index:0,value:question.answer}));
    assert.equal(run.result,'win');
    assert.equal((await snapshot(first,'logic')).best,600);

    for(const game of ['chess','checkers']){
      const bot=(await action(first,{action:'start',game,mode:'bot'})).run;
      const botResponse=(await action(first,{action:'board',id:bot.id,...bot.state.legal[0]})).run;
      assert.ok(botResponse.state.moves>=2,game+' bot replies');

      ({run}=await action(first,{action:'start',game,mode:'online'}));
      const id=run.id;
      assert.equal((await snapshot(second,game,id)).run,null);
      assert.equal((await action(second,{action:'join',game,code:run.code})).run.id,id);
      await action(second,{action:'board',id,from:12,to:28},409);
      const moves=[];
      if(game==='chess')moves.push({from:53,to:45},{from:12,to:28},{from:54,to:38},{from:3,to:39});
      else{
        let position=startBoard(game);
        while(!position.result&&moves.length<160){
          const move=legalBoardMoves(game,position)[0];moves.push(move);
          position=boardMove(game,position,move);
        }
        assert.ok(position.result,'Checkers fixture reaches a real result');
      }
      const firstMove=moves.shift();
      ({run}=await action(first,{action:'board',id,...firstMove}));
      if(game==='chess'){
        const before=run.state.cells;
        await db.group.update({where:{id:group.id},data:{schedule:lessonNow()}});
        const [own,other]=await Promise.all([snapshot(first,game,id),snapshot(second,game,id)]);
        assert.equal(own.block.group,group.name);
        assert.equal(other.peerBlocked,true);
        assert.equal(other.run.paused,true);
        assert.deepEqual(own.run.state.cells,before);
        await action(second,{action:'board',id,...moves[0]},409);
        await action(first,{action:'start',game:'memory'},409);
        await db.group.update({where:{id:group.id},data:{schedule:'Sinov'}});
        assert.equal((await snapshot(first,game,id)).run.paused,true);
        ({run}=await action(first,{action:'resume',id}));
        assert.deepEqual(run.state.cells,before);
      }
      for(const move of moves)
        ({run}=await action(run.state.turn==='white'?first:second,{action:'board',id,...move}));
      assert.ok(['white','black','draw'].includes(run.result));
      const winner=run.result==='white'?first:second;
      assert.equal((await snapshot(winner,game,id)).best,run.result==='draw'?40:100);
      if(game==='chess')assert.equal(run.result,'black');
    }

    await db.group.update({where:{id:group.id},data:{schedule:lessonNow()}});
    assert.equal((await page('/teacher/dashboard?group='+group.id+'&section=quiz',teacherCookie)).status,200);
    const room=(await mutate(quiz,teacherCookie,{action:'create',groupId:group.id,title:'Orbita signali',
      questions:[{prompt:'Qaysi raqam juft?',options:['3','6','7','9'],correct:1}]})).room;
    await mutate(quiz,second,{action:'join',code:room.code},403);
    assert.equal((await mutate(quiz,first,{action:'join',code:room.code})).room.phase,'waiting');
    assert.equal((await mutate(quiz,teacherCookie,{action:'start',id:room.id})).room.phase,'countdown');
    const view=async()=>{
      const response=await page(quiz+'?id='+room.id,first);
      assert.equal(response.status,200);
      return response.json();
    };
    async function phase(expected,timeout){
      const until=Date.now()+timeout;
      while(Date.now()<until){
        const state=await view();
        if(state.room.phase===expected)return state;
        await delay(120);
      }
      assert.fail('Missing quiz phase '+expected);
    }
    const live=await phase('question',7000);
    assert.equal(live.room.question.correct,null);
    await mutate(quiz,first,{action:'answer',id:room.id,round:0,choice:1});
    await mutate(quiz,first,{action:'answer',id:room.id,round:0,choice:1},409);
    const final=await phase('finished',20000);
    assert.ok(final.room.ownScore>=100&&final.room.ownScore<=150);
    assert.equal(final.best,final.room.ownScore);
    const seat=await db.playQuizSeat.findUniqueOrThrow({where:{quizId_studentId:{quizId:room.id,studentId:ids[0]}}});
    assert.equal(seat.answers.length,1);
    assert.deepEqual(await getCoinHistory(ids[0],'2000-01-01','2100-01-01'),coinBefore);
    assert.deepEqual(await getCoinHistory(ids[1],'2000-01-01','2100-01-01'),[]);
    const reviewedQuiz=await page('/play?'+new URLSearchParams({group:group.id,date:today,game:'quiz'}),admin);
    assert.equal(reviewedQuiz.status,200);
    const reviewed=await reviewedQuiz.text();
    assert.ok(reviewed.includes(group.name+' guruhining jadvaldagi darsi'));
    assert.ok(reviewed.includes('data-quiz-id="'+room.id+'"'));
    assert.ok(reviewed.includes('Yakunlangan'));
    assert.ok(reviewed.includes('<summary>'+final.room.ownScore+'</summary>'));
  }finally{
    if(group){
      await db.enrollment.deleteMany({where:{groupId:group.id}});
      await db.group.delete({where:{id:group.id}});
    }
    if(teacherCookie) await send('/api/auth/logout',{},{cookie:teacherCookie});
    for(const cookie of cookies)await send('/api/auth/logout',{},{cookie});
    for(const id of ids)await send('/api/crm/students',{id},{cookie:admin,method:'DELETE'});
    if(teacherId)await send('/api/crm/teachers',{id:teacherId},{cookie:admin,method:'DELETE'});
  }
});

test('Algo runs real code, grades hidden tests, persists history and awards XP once', {timeout:90_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {getGamificationOverview}=await import('../lib/gamification.ts');
  const db=getPrisma();
  const username='algo.'+stamp,password='Algo-test.42';
  let studentId,cookie;
  const endpoint='/api/student/algo';
  async function judge(problemId,language,action,code,status=200){
    const response=await send(endpoint,{problemId,language,action,code},{cookie});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,500));
    return JSON.parse(raw);
  }
  try{
    const created=await send('/api/crm/students',{data:{firstName:'Algo',lastName:'Pilot '+stamp,phone:'',parentId:'parent-0',username,password}},{cookie:admin});
    assert.equal(created.status,201);
    studentId=(await created.json()).id;
    cookie=await login(username,password,'/student/dashboard');
    assert.equal((await page('/student/algo',cookie)).status,200);
    const view=await page('/student/algo/sensor-count',cookie);
    assert.equal(view.status,200);
    assert.match(await view.text(),/Code Editor/);
    assert.equal((await send(endpoint,{},{})).status,401);
    assert.equal((await send(endpoint,{problemId:'sensor-count',language:'python',action:'submit',code:'fake',status:'Accepted'},{cookie})).status,400);
    if(base==='http://127.0.0.1:3000')assert.equal((await fetch('http://127.0.0.1:3017/health')).status,403);

    const py='def solve(values, limit):\n    total = 0\n    for value in values:\n        if value >= limit:\n            total += 1\n    print(total)\n    return total';
    const js='function solve(seconds, duration) {\n  const count = Math.floor(seconds / duration);\n  console.log(count);\n  return count;\n}';
    const sample=await judge('sensor-count','python','run',py);
    assert.equal(sample.status,'Samples Passed');
    assert.deepEqual(sample.cases[0].log,['3']);
    assert.equal(await db.algoAttempt.count({where:{studentId}}),0);
    const wrong=await judge('sensor-count','python','submit','def solve(values, limit):\n    if len(values) == 0:\n        return 0\n    return 3');
    assert.equal(wrong.status,'Wrong Answer');
    assert.equal(wrong.cases[0].status,'Passed');
    assert.deepEqual(Object.keys(wrong.cases[2]).sort(),['sample','status']);
    const timeout=await judge('sensor-count','python','run','def solve(values, limit):\n    while True:\n        pass');
    assert.equal(timeout.status,'Runtime Error');
    assert.match(timeout.cases[0].error,/vaqti/);
    const bad=await judge('display-beats','javascript','submit','function solve(seconds, duration) { return globalThis; }');
    assert.equal(bad.status,'Runtime Error');
    const first=await judge('sensor-count','python','submit',py);
    const repeat=await judge('sensor-count','python','submit',py);
    assert.equal(first.status,'Accepted');
    assert.equal(first.awarded,15);
    assert.equal(repeat.awarded,0);
    const javascript=await judge('display-beats','javascript','submit',js);
    assert.equal(javascript.status,'Accepted');
    assert.equal(javascript.awarded,15);
    assert.equal((await getGamificationOverview(studentId)).algoXp,30);
    assert.equal(await db.algoAttempt.count({where:{studentId}}),5);
    assert.equal(await db.algoSolve.count({where:{studentId}}),2);
    const progress=await page('/student/algo?category=python',cookie);
    const html=(await progress.text()).replace(/<!--.*?-->/g,'');
    assert.ok(/<progress[^>]*value="50"/.test(html),'Python category shows 50% progress');
    assert.ok(html.includes('30 XP'),'Algo leaderboard shows earned XP');
    const other=await login(...demo[2]);
    try{
      assert.doesNotMatch(await (await page('/student/algo/sensor-count',other)).text(),/print\(total\)/);
    }finally{await send('/api/auth/logout',{},{cookie:other});}
  }finally{
    if(cookie)await send('/api/auth/logout',{},{cookie});
    if(studentId)await send('/api/crm/students',{id:studentId},{cookie:admin,method:'DELETE'});
  }
});

test('Admin games publish Typing and Algo content and show real Student attempts', {timeout:120_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {defaultTypingConfig}=await import('../lib/typing-rules.ts');
  const {shiftDay}=await import('../lib/gamification-rules.ts');
  const db=getPrisma();
  const username='admin.games.'+stamp,password='Games-test.42';
  const [typingKey,algoKey,dailyKey]=['typing','algo','daily'].map(kind=>'integration-'+kind+'-'+stamp);
  const content='/api/admin/game-content';
  let id,cookie;
  const auth=(path,body,session=admin)=>send(path,body,{cookie:session});
  async function json(path,body,session=admin){
    const response=await auth(path,body,session);
    const raw=await response.text();
    assert.equal(response.status,200,raw.slice(0,500));
    return JSON.parse(raw);
  }
  async function html(path,session=admin){
    const response=await page(path,session);
    assert.equal(response.status,200,path);
    return response.text();
  }
  try{
    const created=await auth('/api/crm/students',{data:{firstName:'GameAdmin',lastName:'Pilot '+stamp,phone:'',parentId:'parent-0',username,password}});
    assert.equal(created.status,201);
    id=(await created.json()).id;
    cookie=await login(username,password,'/student/dashboard');
    for(const path of ['/typing-arena','/battle-arena','/play','/algo']){
      assert.match(await html(path),/data-admin-shell=""/);
      assert.ok([302,307].includes((await page(path,cookie)).status),path);
    }
    const typing={kind:'typing',key:typingKey,data:{mode:'race',language:'en',difficulty:'hard',code:'javascript',
      step:1,date:'',prompt:'Orbital typing fixture '+stamp,enabled:true}};
    assert.equal((await auth(content,typing,cookie)).status,403);
    await json(content,typing);
    assert.ok((await html('/typing-arena?edit='+typingKey)).includes(typing.data.prompt));
    const endpoint='/api/student/typing';
    const config={...defaultTypingConfig,mode:'race',language:'en',difficulty:'hard',duration:15};
    const run=await json(endpoint,{action:'start',config},cookie);
    assert.equal(run.prompt,typing.data.prompt);
    await json(content,{...typing,data:{...typing.data,prompt:'Updated '+typing.data.prompt}});
    const next=await json(endpoint,{action:'start',config},cookie);
    assert.equal(next.prompt,'Updated '+typing.data.prompt);
    await db.typingRun.update({where:{id:run.id},data:{startedAt:new Date(Date.now()-10_000)}});
    const finished=await json(endpoint,{action:'finish',id:run.id,events:Array.from(run.prompt,(key,index)=>[(index+1)*240,key])},cookie);
    assert.equal(finished.accuracy,100);
    assert.ok((await html('/typing-arena?mode=race&scope=race:en:hard:15:0')).includes('data-run-id="'+run.id+'"'));

    const date=shiftDay(today,3);
    const daily={...typing,key:dailyKey,data:{...typing.data,mode:'daily',date,language:'uz',difficulty:'medium',prompt:'Kunlik orbitadagi mashqlar '+stamp}};
    await json(content,daily);
    assert.equal((await auth(content,{...daily,key:'duplicate-'+dailyKey})).status,409);
    assert.ok((await html('/typing-arena?mode=daily&date='+date)).includes(daily.data.prompt));

    const secret='AlgoHiddenFixture'+stamp,title='Admin Algo fixture '+stamp;
    const algo={kind:'algo',key:algoKey,data:{category:'functions',title,description:'Return the first argument.',
      input:'A string.',output:'The same string.',level:'Boshlang‘ich',params:['value'],languages:['python'],
      xp:17,examples:[{args:['hello'],expected:'hello'}],hidden:[{args:[secret],expected:secret}]}};
    await json(content,algo);
    assert.ok((await html('/algo?edit='+algoKey)).includes(secret));
    assert.ok((await html('/student/algo?category=functions',cookie)).includes(title));
    const problem=await html('/student/algo/'+algoKey,cookie);
    assert.ok(problem.includes(title)&&problem.includes('hello'));
    assert.ok(!problem.includes(secret));
    const solve={problemId:algoKey,action:'submit',language:'python',code:'def solve(value):\n    return value'};
    assert.equal((await auth('/api/student/algo',{...solve,language:'javascript'},cookie)).status,400);
    const accepted=await json('/api/student/algo',solve,cookie);
    assert.equal(accepted.status,'Accepted');
    assert.equal(accepted.awarded,17);
    assert.deepEqual(Object.keys(accepted.cases[1]).sort(),['sample','status']);
    assert.ok(!JSON.stringify(accepted).includes(secret));
    const attempt=await db.algoAttempt.findFirstOrThrow({where:{studentId:id,problemId:algoKey}});
    assert.ok((await html('/algo?item='+algoKey)).includes('data-attempt-id="'+attempt.id+'"'));
    await json(content,{...algo,data:{...algo.data,xp:23,hidden:[{args:[secret],expected:'changed'}]}});
    assert.equal((await json('/api/student/algo',solve,cookie)).status,'Wrong Answer');
    assert.equal((await db.algoAttempt.findUniqueOrThrow({where:{id:attempt.id}})).status,'Accepted');
    assert.equal((await db.algoSolve.findFirstOrThrow({where:{studentId:id,problemId:algoKey}})).xp,17);
  }finally{
    await db.gameContent.deleteMany({where:{key:{in:[typingKey,algoKey,dailyKey]}}});
    if(cookie)await send('/api/auth/logout',{},{cookie});
    if(id)assert.equal((await send('/api/crm/students',{id},{cookie:admin,method:'DELETE'})).status,200);
  }
});

test('Admin gamification and Student share rewards, XP and monthly rankings after Shop spending', {timeout:120_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {randomUUID}=await import('node:crypto');
  const {getGamificationOverview,getCoinHistory,getXpHistory}=await import('../lib/gamification.ts');
  const {getMonth}=await import('../lib/gamification-rules.ts');
  const {correctDailyAnswer}=await import('../lib/daily-practice.ts');
  const db=getPrisma(),refs={},objects=[];
  const tag='RewardAdmin'+stamp,password='Reward-test.52A',month=getMonth(undefined,today);
  async function write(path,data,cookie=admin,status=200){
    const response=await send(path,data,{cookie});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,400));
    return raw?JSON.parse(raw):null;
  }
  async function html(path,cookie=admin){
    const response=await page(path,cookie);
    assert.equal(response.status,200,path);
    return (await response.text()).replace(/<!--.*?-->/g,'').replaceAll('&amp;','&');
  }
  const view=(section,params={})=>'/gamification?'+new URLSearchParams({view:section,student:refs.student,...params});
  const ranking=(mode,scope,selected=month.month)=>view('ranking',{mode,scope,period:'month',month:selected});
  async function snapshot(learner,wallet,xp,earned){
    const [main,profile,student,game]=await Promise.all([
      html(view('coins')),html('/student/profile',learner),
      html('/students?'+new URLSearchParams({profile:refs.student,tab:'rewards'})),
      getGamificationOverview(refs.student),
    ]);
    assert.ok(main.includes('data-admin-coin="'+wallet+'"')&&main.includes('data-admin-xp="'+xp+'"')&&main.includes('data-admin-earned="'+earned+'"'));
    assert.ok(profile.includes('data-header-coin="'+wallet+'"')&&profile.includes('data-header-xp="'+xp+'"'));
    assert.ok(profile.includes('data-profile-coin="'+wallet+'"')&&profile.includes('data-profile-xp="'+xp+'"'));
    assert.ok(student.includes('Coin va XP tafsilotlari'));
    assert.deepEqual([game.wallet.balance,game.xp,game.wallet.earned],[wallet,xp,earned]);
    return main;
  }
  try{
    const teacherName='reward.teacher.'+stamp,studentName='reward.student.'+stamp;
    refs.teacher=(await write('/api/crm/teachers',{data:{firstName:tag,lastName:'Ustoz',phone:'+998901234567',email:'',specialty:'Python',
      username:teacherName,password}},admin,201)).id;
    refs.student=(await write('/api/crm/students',{data:{firstName:tag,lastName:'Student',parentId:'parent-0',phone:'',
      username:studentName,password}},admin,201)).id;
    const [mentor,learner]=await Promise.all([login(teacherName,password,'/teacher/dashboard'),login(studentName,password,'/student/dashboard')]);
    const course=await db.course.findFirstOrThrow({select:{id:true}});
    refs.branch=(await db.branch.create({data:{name:tag+' Filial'}})).id;
    refs.group=(await db.group.create({data:{name:tag+' Guruh',teacherId:refs.teacher,courseId:course.id,
      branchId:refs.branch,capacity:3,schedule:'Dushanba 16:00'}})).id;
    refs.enrollment=(await write('/api/crm/enrollments',{data:{studentId:refs.student,groupId:refs.group,joinedAt:today}},admin,201)).id;
    objects.push(refs.enrollment,refs.group);
    await write('/api/teacher/classroom',{action:'homework',groupId:refs.group,title:tag+' Topshiriq',instructions:'Coin sinovi.',
      dueDate:today,maxCoins:20},mentor);
    refs.task=(await db.homework.findFirstOrThrow({where:{groupId:refs.group}})).id;
    objects.push(refs.task);
    await write('/api/student/learning',{action:'homework',homeworkId:refs.task,content:'Sinov',url:'https://example.org/reward-admin'},learner);
    objects.push((await db.homeworkAttempt.findFirstOrThrow({where:{homeworkId:refs.task}})).id);
    const review={action:'review',groupId:refs.group,enrollmentId:refs.enrollment,homeworkId:refs.task,grade:95,coins:20,feedback:'Coin mukofoti'};
    await write('/api/teacher/classroom',review,mentor);
    const original=(await getCoinHistory(refs.student,month.start,month.end)).find(row=>row.source==='homework');
    assert.equal(original?.amount,20);
    await snapshot(learner,20,20,20);
    await write('/api/teacher/classroom',{...review,coins:15},mentor);
    const updated=(await getCoinHistory(refs.student,month.start,month.end)).filter(row=>row.source==='homework');
    assert.equal(updated.length,1);
    assert.equal(updated[0].id,original.id);
    assert.equal(updated[0].amount,15);
    const detailUrl='/submissions?'+new URLSearchParams({task:refs.task,enrollment:refs.enrollment});
    const history=await snapshot(learner,15,20,15);
    assert.ok(history.includes('data-reward-source="homework" data-reward-amount="15"')&&history.includes('href="'+detailUrl+'"'));
    assert.ok((await html(detailUrl)).includes('data-submission-coins="15"'));
    assert.ok((await html('/student/coins',learner)).includes('+15 Coin'));
    const xp=(await getXpHistory(refs.student,month.start,month.end)).filter(row=>row.source==='homework');
    assert.equal(xp.length,1);
    assert.equal(xp[0].amount,20);
    assert.ok((await html(view('xp'))).includes('href="'+detailUrl+'"'));

    refs.product=(await db.rewardProduct.create({data:{name:tag+' Do‘kon',description:'Sinov',price:7,
      tone:'',category:'PHYSICAL',stock:1}})).id;
    objects.push(refs.product);
    const purchase=await write('/api/student/shop',{action:'purchase',productId:refs.product,price:7,requestId:randomUUID()},learner);
    refs.order=purchase.orderId;objects.push(refs.order);
    const after=await snapshot(learner,8,20,15);
    assert.ok(after.includes('data-reward-source="purchase" data-reward-amount="-7"')&&after.includes('/mars-shop?order='+refs.order));
    const groupScope='group:'+refs.group,branchScope='branch:'+refs.branch;
    assert.ok((await html(ranking('coins',groupScope))).includes('data-ranked-student="'+refs.student+'" data-rank-score="15"'));
    assert.ok((await html(ranking('coins',branchScope))).includes('data-ranked-student="'+refs.student+'" data-rank-score="15"'));
    assert.ok((await html(ranking('xp',branchScope))).includes('data-ranked-student="'+refs.student+'" data-rank-score="20"'));
    assert.ok(!(await html(ranking('coins',groupScope,month.prev))).includes('data-ranked-student="'+refs.student+'"'));
    const studentRanking=await html('/student/ranking?'+new URLSearchParams({mode:'coins',scope:groupScope,month:month.month}),learner);
    assert.ok(studentRanking.includes('15 Coin')&&studentRanking.includes(tag));

    for(let slot=0;slot<3;slot++){
      const answer=[0,1,2].find(choice=>correctDailyAnswer(today,slot,choice));
      await write('/api/student/gamification',{action:'practice',date:today,slot,answer},learner);
    }
    await snapshot(learner,13,35,20);
    assert.ok((await html(view('daily'))).includes('3 / 3'));
    assert.ok((await html(view('streak'))).includes('1 kun'));
    assert.ok((await html(view('level'))).includes('35 XP'));
    const achievements=await html(view('achievements'));
    assert.ok(achievements.includes('Bronza')&&achievements.includes('20 / 100'));
    const blocked=await page(view('coins'),learner);
    assert.equal(blocked.status,307);
  }finally{
    const ids=(await db.notificationEvent.findMany({where:{objectId:{in:objects}},select:{id:true}})).map(row=>row.id);
    await db.notification.deleteMany({where:{eventId:{in:ids}}});
    await db.notificationEvent.deleteMany({where:{id:{in:ids}}});
    if(refs.task){
      await db.homeworkSubmission.deleteMany({where:{homeworkId:refs.task}});
      await db.homework.deleteMany({where:{id:refs.task}});
    }
    if(refs.enrollment)await db.enrollment.deleteMany({where:{id:refs.enrollment}});
    if(refs.group)await db.group.deleteMany({where:{id:refs.group}});
    if(refs.branch)await db.branch.deleteMany({where:{id:refs.branch}});
    if(refs.student)await db.student.deleteMany({where:{id:refs.student}});
    if(refs.product)await db.rewardProduct.deleteMany({where:{id:refs.product}});
    if(refs.teacher)await db.teacher.deleteMany({where:{id:refs.teacher}});
  }
});

test('Leaderboard and Mars Shop use scoped results and atomic inventory, wallet, and orders', {timeout:90_000}, async()=>{
  const {randomUUID}=await import('node:crypto');
  const {getPrisma}=await import('../lib/db.ts');
  const {getGamificationOverview,awardDailySlot}=await import('../lib/gamification.ts');
  const {shiftDay}=await import('../lib/gamification-rules.ts');
  const {leaderboard}=await import('../lib/leaderboard.ts');
  const db=getPrisma(), ids=[], cookies=[], enrollmentIds=[];
  const adminPath='/api/admin/shop', shopPath='/api/student/shop';
  const aliases=['New','Other'];
  let group,branch,product,room,quiz;
  async function expectStatus(path,body,cookie,status=200){
    const response=await send(path,body,{cookie});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,350));
    return raw?JSON.parse(raw):null;
  }
  const buy=(cookie,productId,price,requestId=randomUUID())=>send(shopPath,{action:'purchase',productId,price,requestId},{cookie});
  try{
    for(const alias of aliases){
      const username='shop.'+stamp+'.'+alias,password='Mars-shop.42!';
      const created=await expectStatus('/api/crm/students',{data:{firstName:'Mars',lastName:'Shop '+alias,phone:'',parentId:'parent-0',username,password}},admin,201);
      ids.push(created.id);
      cookies.push(await login(username,password,'/student/dashboard'));
    }
    const [first,second]=cookies;
    const name='Shop test branch '+stamp;
    assert.equal((await buy(first,'orbit-study-planner',10)).status,409);
    await expectStatus(adminPath,{action:'branch',name},first,403);
    await expectStatus(adminPath,{action:'branch',name},admin);
    branch=await db.branch.findUniqueOrThrow({where:{name}});
    const existing=await db.group.findFirstOrThrow({select:{courseId:true,teacherId:true}});
    group=await db.group.create({data:{...existing,name:'Shop test group '+stamp,schedule:'Sinov',capacity:4}});
    await expectStatus(adminPath,{action:'assign',groupId:group.id,branchId:branch.id},admin);
    for(const studentId of ids){
      const enrollment=await db.enrollment.create({data:{studentId,groupId:group.id,joinedAt:'2020-01-01'}});
      enrollmentIds.push(enrollment.id);
      await db.lessonCoin.create({data:{enrollmentId:enrollment.id,date:today,amount:80}});
    }

    await db.algoSolve.create({data:{studentId:ids[0],problemId:'shop-test-xp',xp:100}});
    room=await db.battleRoom.create({data:{code:'SHOP'+stamp,category:'Python',difficulty:'medium',capacity:2,
      kind:'queue',status:'FINISHED',questions:[],finishedAt:new Date(),players:{create:[{studentId:ids[0],outcome:'win',xp:25}]}}});
    await db.typingRun.create({data:{studentId:ids[0],mode:'words',scope:'words:uz',prompt:'sinov',duration:15,
      startedAt:new Date(Date.now()-15000),finishedAt:new Date(),wpm:51,accuracy:97}});
    quiz=await db.playQuiz.create({data:{groupId:group.id,code:'SHOPQUIZ'+stamp,title:'Reyting sinovi',
      questions:[{prompt:'x',options:['a','b','c','d'],correct:0}],startsAt:new Date(Date.now()-20000),
      closedAt:new Date(),seats:{create:{studentId:ids[0],answers:[{round:0,choice:0,score:137}]}}}});
    const metrics={xp:125,coins:80,battle:25,typing:51,contests:137,achievements:2};
    for(const [mode,score] of Object.entries(metrics)){
      const result=await leaderboard(ids[0],{mode,scope:'branch:'+branch.id});
      assert.equal(result.mine.score,score,mode);
      assert.equal(result.mine.rank,1,mode);
      const visit=await page('/student/ranking?'+new URLSearchParams({mode,scope:'group:'+group.id}),first);
      assert.equal(visit.status,200,mode);
      const html=await visit.text();
      assert.ok(html.includes('Top 3 podium')&&html.includes('Top 10')&&html.includes('Sizning o‘rningiz'),mode);
    }

    const productName='Mars testi daftar '+stamp;
    await expectStatus(adminPath,{action:'product',name:productName,price:25,category:'PHYSICAL',tone:'',
      description:'Integratsion sinov mahsuloti',stockDelta:1,active:true,imageUrl:'',deliveryUrl:''},admin);
    product=await db.rewardProduct.findFirstOrThrow({where:{name:productName}});
    assert.equal((await page('/mars-shop',first)).headers.get('location'),'/student/dashboard');
    assert.equal((await page('/mars-shop',admin)).status,200);
    assert.equal((await page('/branches',admin)).status,200);
    assert.equal((await page('/student/shop?category=PHYSICAL',first)).status,200);
    assert.equal((await buy(first,product.id,24)).status,409);
    assert.equal((await page('/api/student/shop/study-planner',first)).status,404);

    const requestIds=[randomUUID(),randomUUID()];
    const responses=await Promise.all(cookies.map((cookie,i)=>buy(cookie,product.id,25,requestIds[i])));
    assert.deepEqual(responses.map(response=>response.status).sort(),[200,409]);
    const winner=responses.findIndex(response=>response.ok);
    const {orderId}=await responses[winner].json();
    const won=ids[winner];
    const winning=cookies[winner];
    const replay=await buy(winning,product.id,25,requestIds[winner]);
    assert.equal(replay.status,200);
    assert.equal((await replay.json()).orderId,orderId);
    assert.equal(await db.coinPurchase.count({where:{productId:product.id}}),1);
    assert.equal((await db.rewardProduct.findUniqueOrThrow({where:{id:product.id}})).stock,0);
    const beforeRefund=await getGamificationOverview(won);
    assert.equal(beforeRefund.wallet.balance,55);
    await expectStatus(adminPath,{action:'order',id:orderId,status:'READY'},winning,403);
    await expectStatus(adminPath,{action:'order',id:orderId,status:'READY'},admin);
    await Promise.all([0,1].map(()=>expectStatus(adminPath,{action:'order',id:orderId,status:'CANCELLED'},admin)));
    const afterRefund=await getGamificationOverview(won);
    assert.equal(afterRefund.wallet.balance,80);
    assert.equal(afterRefund.wallet.earned,80);
    assert.equal(afterRefund.xp,beforeRefund.xp);
    assert.equal((await db.rewardProduct.findUniqueOrThrow({where:{id:product.id}})).stock,1);

    const digital=await buy(first,'orbit-study-planner',10);
    assert.equal(digital.status,200,await digital.text().then(body=>body.slice(0,300)));
    const download=await page('/api/student/shop/study-planner',first);
    assert.equal(download.status,200);
    assert.match(await download.text(),/Orbita haftalik/);
    assert.equal((await page('/api/student/shop/study-planner',second)).status,404);
    const outfit=await buy(first,'violet-suit',30);
    assert.equal(outfit.status,200);
    await expectStatus(shopPath,{action:'equip',productId:'violet-suit'},second,403);
    await expectStatus(shopPath,{action:'equip',productId:'violet-suit'},first);
    assert.equal((await db.studentProfile.findUniqueOrThrow({where:{studentId:ids[0]}})).avatar.suit,'violet');
    assert.equal((await buy(first,'streak-shield',15)).status,200);
    assert.equal((await buy(first,'violet-suit',30)).status,409);
    const shield=await db.coinPurchase.findFirstOrThrow({where:{studentId:ids[0],category:'STREAK'}});
    await db.coinPurchase.update({where:{id:shield.id},data:{purchasedAt:new Date(shiftDay(today,-3)+'T09:00:00Z')}});
    await db.dailyPracticeDay.create({data:{studentId:ids[0],date:shiftDay(today,-2),completed:[0,1,2],streak:4}});
    for(const slot of [0,1,2])await db.$transaction(tx=>awardDailySlot(tx,ids[0],today,slot,()=>true));
    assert.equal((await getGamificationOverview(ids[0])).streak,5);
    assert.ok((await db.coinPurchase.findUniqueOrThrow({where:{id:shield.id}})).consumedAt);
  }finally{
    for(const id of ['orbit-study-planner','violet-suit','streak-shield']){
      const count=await db.coinPurchase.count({where:{studentId:{in:ids},productId:id,status:{not:'CANCELLED'}}});
      if(count)await db.rewardProduct.update({where:{id},data:{stock:{increment:count}}});
    }
    if(quiz)await db.playQuiz.delete({where:{id:quiz.id}});
    if(room)await db.battleRoom.delete({where:{id:room.id}});
    await db.lessonCoin.deleteMany({where:{enrollmentId:{in:enrollmentIds}}});
    await db.enrollment.deleteMany({where:{id:{in:enrollmentIds}}});
    if(group)await db.group.delete({where:{id:group.id}});
    if(branch)await db.branch.delete({where:{id:branch.id}});
    for(const cookie of cookies)await send('/api/auth/logout',{},{cookie});
    for(const id of ids)await send('/api/crm/students',{id},{cookie:admin,method:'DELETE'});
    if(product)await db.rewardProduct.delete({where:{id:product.id}});
  }
});

test('Community moderates media and replies, limits seats, and publishes hackathon submissions and certificates', {timeout:100_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {localInput}=await import('../lib/community-rules.ts');
  const {leaderboard}=await import('../lib/leaderboard.ts');
  const {default:sharp}=await import('sharp');
  const db=getPrisma(), ids=[], cookies=[];
  let branch,group,event,club,contest;
  const postIds=[];
  const backend='/api/student/community', management='/api/admin/community';
  async function action(path,body,cookie,status=200){
    const response=await send(path,body,{cookie});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,600));
    return raw?JSON.parse(raw):null;
  }
  const student=(cookie,body,status)=>action(backend,body,cookie,status);
  const manager=(body,status)=>action(management,body,admin,status);
  try{
    for(const serial of [1,2,3]){
      const username='community.'+stamp+'.'+serial,password='Community-test.42';
      const row=await action('/api/crm/students',{data:{firstName:'Community',lastName:'Pilot '+serial,
        phone:'',parentId:'parent-0',username,password}},admin,201);
      ids.push(row.id);
      cookies.push(await login(username,password,'/student/dashboard'));
    }
    const [first,second,third]=cookies;
    branch=await db.branch.create({data:{name:'Community filial '+stamp}});
    const meta=await db.group.findFirstOrThrow({select:{teacherId:true,courseId:true}});
    group=await db.group.create({data:{...meta,name:'Community guruh '+stamp,branchId:branch.id,schedule:'Test',capacity:5}});
    await db.enrollment.create({data:{studentId:ids[0],groupId:group.id,joinedAt:'2020-01-01'}});
    assert.equal((await page('/community',first)).headers.get('location'),'/student/dashboard');
    assert.equal((await page('/community',admin)).status,200);
    assert.equal((await page('/community?view=events',admin)).status,200);
    assert.equal((await page('/community?view=hack',admin)).status,200);

    async function publish(title,cookie,includeImage=false,groupId){
      const form=new FormData();
      form.set('title',title);form.set('body','Kosmik loyiha tafsilotlari.');
      form.set('projectUrl','https://github.com/student/project');
      if(groupId)form.set('groupId',groupId);
      if(includeImage){
        const png=await sharp({create:{width:30,height:25,channels:3,background:'#3157D9'}}).png().toBuffer();
        form.set('image',new Blob([Uint8Array.from(png)],{type:'image/png'}),'photo.png');
      }
      return fetch(base+backend,{method:'POST',headers:{Cookie:cookie,Origin:base},body:form});
    }
    assert.equal((await publish('Begona guruh posti',second,false,group.id)).status,403);
    const blogTitle='Orbital loyiha '+stamp;
    const postResponse=await publish(blogTitle,first,true,group.id);
    assert.equal(postResponse.status,201);
    const post=(await postResponse.json()).id;
    postIds.push(post);
    const another=await publish('Boshqa mustaqil loyiha '+stamp,third);
    assert.equal(another.status,201);
    const otherPost=(await another.json()).id;
    postIds.push(otherPost);
    const photo=await page(backend+'/image/'+post,second);
    assert.equal(photo.status,200);
    assert.match(photo.headers.get('content-type'),/image\/webp/);
    assert.equal((await page(backend+'/image/'+post)).status,403);
    for(const scope of ['group:'+group.id,'branch:'+branch.id]){
      const feed=await page('/student/blog?'+new URLSearchParams({scope,sort:'top'}),second);
      assert.equal(feed.status,200);
      const html=await feed.text();
      assert.ok(html.includes(blogTitle));
      assert.ok(!html.includes('Boshqa mustaqil loyiha '+stamp));
    }
    await student(second,{action:'like',postId:post,liked:true});
    await student(second,{action:'like',postId:post,liked:true});
    assert.equal(await db.communityLike.count({where:{postId:post}}),1);
    await student(second,{action:'like',postId:post,liked:false});
    assert.equal(await db.communityLike.count({where:{postId:post}}),0);
    await student(second,{action:'comment',postId:post,body:'Sinov ildiz izohi'});
    const comment=await db.communityComment.findFirstOrThrow({where:{postId:post}});
    await student(first,{action:'comment',postId:otherPost,parentId:comment.id,body:'Noto‘g‘ri javob'},404);
    await student(first,{action:'comment',postId:post,parentId:comment.id,body:'Sinov javobi'});
    assert.equal(await db.communityComment.count({where:{postId:post,parentId:comment.id}}),1);
    await student(third,{action:'report',postId:post,commentId:comment.id,reason:'Izohni tekshirish kerak.'});
    const report=await db.communityReport.findFirstOrThrow({where:{postId:post}});
    await action(management,{action:'resolve',reportId:report.id,hide:true},first,403);
    await manager({action:'resolve',reportId:report.id,hide:true});
    const moderated=await (await page('/student/blog?post='+post,second)).text();
    assert.ok(!moderated.includes('Sinov ildiz izohi')&&!moderated.includes('Sinov javobi'));
    await manager({action:'moderate',postId:post,hidden:true});
    assert.equal((await page(backend+'/image/'+post,second)).status,404);
    assert.equal((await page(backend+'/image/'+post,admin)).status,200);
    await manager({action:'moderate',postId:post,hidden:false});
    assert.equal((await page(backend+'/image/'+post,second)).status,200);

    const future=new Date(Date.now()+3_600_000), futureEnd=new Date(future.getTime()+3_600_000);
    const eventInput={action:'event',title:'Community tadbiri '+stamp,teacherId:meta.teacherId,description:'Yangi tadbir',
      location:'Sinov auditoriyasi',kind:'EVENT',capacity:1,startsAt:localInput(future),endsAt:localInput(futureEnd),status:'PUBLISHED'};
    await manager(eventInput);
    event=await db.communityEvent.findFirstOrThrow({where:{title:eventInput.title}});
    const clubInput={...eventInput,kind:'CLUB',title:'Community to‘garagi '+stamp};
    await manager(clubInput);
    club=await db.communityEvent.findFirstOrThrow({where:{title:clubInput.title}});
    assert.ok((await (await page('/student/events?view=clubs',first)).text()).includes(club.title));
    const slots=await Promise.all([first,second].map(cookie=>send(backend,{action:'event',eventId:event.id,join:true},{cookie})));
    assert.deepEqual(slots.map(response=>response.status).sort(),[200,409]);
    const joined=slots.findIndex(response=>response.ok);
    assert.equal(await db.eventRegistration.count({where:{eventId:event.id}}),1);
    await student(cookies[joined],{action:'event',eventId:event.id,join:false});
    await student(cookies[1-joined],{action:'event',eventId:event.id,join:true});
    await manager({...eventInput,id:event.id,startsAt:localInput(new Date(Date.now()-3_600_000)),endsAt:localInput(new Date(Date.now()-1800000))});
    const past=await page('/student/events?view=past',first);
    assert.equal(past.status,200);
    assert.ok((await past.text()).includes(event.title));
    await student(third,{action:'event',eventId:event.id,join:true},409);

    const title='Community xakatoni '+stamp;
    await manager({action:'contest',title,description:'Markaz tanlovi',preparation:'GitHub repozitoriysini tayyorlang.',
      topics:['Kosmos'],teamLimit:2,opensAt:localInput(new Date(Date.now()-3600000)),
      startsAt:localInput(future),endsAt:localInput(futureEnd),status:'PUBLISHED'});
    contest=await db.hackContest.findFirstOrThrow({where:{title}});
    assert.equal((await page('/student/hackathon',first)).status,200);
    const baseProject={action:'submit',contestId:contest.id,title:'Orbita jamoasi',summary:'Ishlaydigan loyiha tavsifi',
      topic:'Kosmos',github:'https://github.com/student/space',demo:'https://example.com/demo',video:'https://example.com/video'};
    await student(first,baseProject,409);
    await student(first,{action:'team',contestId:contest.id,name:'Orbita sinov jamoasi'});
    const team=await db.hackTeam.findFirstOrThrow({where:{contestId:contest.id}});
    const join={action:'join',contestId:contest.id,code:team.code};
    const challenges=await Promise.all([second,third].map(cookie=>send(backend,join,{cookie})));
    assert.deepEqual(challenges.map(response=>response.status).sort(),[200,409]);
    const teammate=challenges.findIndex(response=>response.ok)+1;
    const solo=teammate===1?2:1;
    const outsiderView=await page('/student/hackathon/'+contest.id,cookies[solo]);
    assert.equal(outsiderView.status,200);
    assert.ok(!(await outsiderView.text()).includes(team.code));
    const ownView=await (await page('/student/hackathon/'+contest.id,first)).text();
    assert.ok(ownView.includes(team.code));
    await student(cookies[solo],{action:'solo',contestId:contest.id});

    await db.hackContest.update({where:{id:contest.id},data:{startsAt:new Date(Date.now()-60_000)}});
    await student(cookies[teammate],baseProject,403);
    await student(first,{...baseProject,github:'not-a-valid-url'},400);
    await student(first,baseProject);
    await student(cookies[solo],{...baseProject,title:'Yakka start loyihasi'});
    const hiddenGallery=await (await page('/student/hackathon/'+contest.id,cookies[solo])).text();
    assert.ok(!hiddenGallery.includes('Orbita jamoasi'));
    await db.hackContest.update({where:{id:contest.id},data:{endsAt:new Date(Date.now()-1000)}});
    await student(first,baseProject,409);
    const gallery=await (await page('/student/hackathon/'+contest.id,first)).text();
    assert.ok(gallery.includes('Orbita jamoasi')&&gallery.includes('Yakka start loyihasi'));
    await manager({action:'results',contestId:contest.id},409);
    for(const entry of await db.hackEntry.findMany({where:{contestId:contest.id}})){
      await manager({action:'grade',contestId:contest.id,entryId:entry.id,score:entry.teamId?92:79,feedback:'Natija tasdiqlandi.'});
    }
    await manager({action:'results',contestId:contest.id});
    await manager({action:'results',contestId:contest.id});
    const members=await db.studentCertificate.findMany({where:{hackEntry:{contestId:contest.id}}});
    assert.equal(members.length,3);
    const myCert=members.find(item=>item.studentId===ids[0]);
    assert.equal((await page(myCert.verificationUrl,first)).status,200);
    assert.equal((await page(myCert.verificationUrl,cookies[solo])).status,404);
    const results=await (await page('/student/hackathon/'+contest.id,first)).text();
    assert.ok(results.includes('92')&&results.includes('Natija tasdiqlandi.'));
    const rank=await leaderboard(ids[0],{mode:'contests',scope:'group:'+group.id});
    assert.equal(rank.mine.score,92);
    const final=await db.hackContest.findUniqueOrThrow({where:{id:contest.id}});
    await manager({action:'contest',id:contest.id,title:final.title,description:final.description,preparation:final.preparation,
      topics:final.topics,teamLimit:final.teamLimit,opensAt:localInput(final.opensAt),startsAt:localInput(final.startsAt),
      endsAt:localInput(final.endsAt),status:'ARCHIVED'});
    assert.equal((await page('/student/hackathon/'+contest.id,first)).status,404);
    assert.equal((await page(myCert.verificationUrl,first)).status,200);
    assert.equal((await leaderboard(ids[0],{mode:'contests',scope:'group:'+group.id})).mine.score,92);
  }finally{
    await db.communityPost.deleteMany({where:{id:{in:postIds}}});
    if(contest){
      await db.studentCertificate.deleteMany({where:{hackEntry:{contestId:contest.id}}});
      await db.hackParticipant.deleteMany({where:{contestId:contest.id}});
      await db.hackContest.delete({where:{id:contest.id}});
    }
    for(const item of [event,club])if(item)await db.communityEvent.delete({where:{id:item.id}});
    if(group){
      await db.enrollment.deleteMany({where:{groupId:group.id}});
      await db.group.delete({where:{id:group.id}});
    }
    if(branch)await db.branch.delete({where:{id:branch.id}});
    for(const cookie of cookies)await send('/api/auth/logout',{},{cookie});
    await db.student.deleteMany({where:{id:{in:ids},user:{username:{startsWith:'community.'+stamp+'.'}}}});
  }
});

test('Student services isolate private files and mail, show real payments and generate notices', {timeout:110_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {studentNotices}=await import('../lib/student-notices.ts');
  const {shiftDay}=await import('../lib/gamification-rules.ts');
  const db=getPrisma(),students=[],cookies=[];
  const tag='Service test '+stamp, password='Service-test.42';
  let teacher,teacherCookie,group,enrollment,invoice,event,announcement;
  const work='/api/student/work', mail='/api/mail', notices='/api/student/notices';
  async function request(path,body,cookie,status=200,method='POST'){
    const response=await send(path,body,{cookie,method});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,450));
    return raw?JSON.parse(raw):null;
  }
  async function read(path,cookie,status=200){
    const response=await page(path,cookie);
    assert.equal(response.status,status,path);
    return response;
  }
  try{
    const staff='service.teacher.'+stamp;
    teacher=(await request('/api/crm/teachers',{data:{firstName:'Xizmat',lastName:'Ustoz',phone:'+998901234567',email:'',specialty:'Frontend'}},admin,201)).id;
    await request('/api/crm/teachers/account',{id:teacher,username:staff,password},admin,200,'PATCH');
    teacherCookie=await login(staff,password,'/teacher/dashboard');
    for(const serial of [1,2]){
      const username='service.student.'+stamp+'.'+serial;
      students.push((await request('/api/crm/students',{data:{firstName:'Xizmat',lastName:'Sinov '+serial,parentId:'parent-0',phone:'',
        username,password}},admin,201)).id);
      cookies.push(await login(username,password,'/student/dashboard'));
    }
    const [first,second]=cookies;
    const course=await db.course.findFirstOrThrow({select:{id:true,name:true}});
    group=await db.group.create({data:{name:tag,courseId:course.id,teacherId:teacher,schedule:'Sinov',capacity:5}});
    enrollment=await db.enrollment.create({data:{studentId:students[0],groupId:group.id,joinedAt:'2020-01-01'}});
    const tUser=await db.user.findUniqueOrThrow({where:{teacherId:teacher}});
    const [sUser,other]=await Promise.all(students.map(studentId=>db.user.findUniqueOrThrow({where:{studentId}})));

    await read('/student/work',first);
    const fileContent='Shaxsiy disk sinov baytlari.';
    const upload=await fetch(base+work,{method:'POST',headers:{Cookie:first,Origin:base,'Content-Type':'application/octet-stream',
      'X-File-Name':encodeURIComponent('orbita-shaxsiy.txt')},body:fileContent});
    assert.equal(upload.status,201,await upload.clone().text());
    const {id:file}=await upload.json();
    const downloaded=await read(work+'/files/'+file,first);
    assert.equal(await downloaded.text(),fileContent);
    assert.match(downloaded.headers.get('content-disposition'),/orbita-shaxsiy.txt/);
    await read(work+'/files/'+file,second,404);
    await read(work+'/files/'+file,teacherCookie,403);
    await request(work,{action:'remove',id:file,source:'disk'},second,404);
    const disk=await (await read('/student/work?view=disk&q=orbita',first)).text();
    assert.ok(disk.includes('orbita-shaxsiy.txt')&&disk.includes('200.0 MB'));
    const excluded=await (await read('/student/work?view=disk&q=missing-no-matches',first)).text();
    assert.ok(!excluded.includes('orbita-shaxsiy.txt'));
    await request(work,{action:'portfolio',title:'Mening mustaqil loyiham',description:'Shaxsiy tavsif',url:'https://github.com/student/project'},first);
    assert.ok((await (await read('/student/work?view=portfolio',first)).text()).includes('Mening mustaqil loyiham'));
    assert.ok(!(await (await read('/student/work?view=portfolio',second)).text()).includes('Mening mustaqil loyiham'));

    const mod=await db.courseModule.create({data:{groupId:group.id,title:'Sinov o‘quv moduli',position:1}});
    const block=await db.courseBlock.create({data:{groupId:group.id,moduleId:mod.id,title:'Sinov rejasi bloki',position:1}});
    await request('/api/teacher/classroom',{action:'lesson',groupId:group.id,date:today,title:'Yangi xizmat darsi',
      notes:'Dars materiali',placement:'block:'+block.id},teacherCookie);
    const lesson=await db.lesson.findFirstOrThrow({where:{groupId:group.id}});
    assert.ok((await (await read('/student/work?view=plan',first)).text()).includes('Sinov rejasi bloki'));
    await request('/api/teacher/classroom',{action:'homework',groupId:group.id,lessonId:lesson.id,title:'Yangi xizmat vazifasi',
      instructions:'Vazifani bajaring.',dueDate:today,maxCoins:10},teacherCookie);
    const homework=await db.homework.findFirstOrThrow({where:{groupId:group.id}});
    const assignmentUpload=await fetch(base+'/api/student/learning',{method:'PUT',headers:{Cookie:first,Origin:base,
      'Content-Type':'application/octet-stream','X-Homework-Upload':Buffer.from(JSON.stringify({
        homeworkId:homework.id,fileName:'orbita-vazifa.txt',content:'Yuborilgan izoh',
      })).toString('base64')},body:'Homework file'});
    assert.equal(assignmentUpload.status,200,await assignmentUpload.text());
    await request('/api/teacher/classroom',{action:'review',groupId:group.id,enrollmentId:enrollment.id,homeworkId:homework.id,
      grade:91,feedback:'Sinov ustoz izohi.',coins:7},teacherCookie);
    const attempt=await db.homeworkAttempt.findFirstOrThrow({where:{enrollmentId:enrollment.id}});
    assert.ok((await (await read('/student/work?view=history',first)).text()).includes('Sinov ustoz izohi.'));
    assert.ok((await (await read('/student/work?view=files&q=orbita',first)).text()).includes('orbita-vazifa.txt'));
    await read('/api/homework/files/'+attempt.id,second,404);
    assert.equal(await (await read('/api/homework/files/'+attempt.id,teacherCookie)).text(),'Homework file');

    invoice=(await request('/api/crm/invoices',{data:{enrollmentId:enrollment.id,period:today.slice(0,7),
      amountDue:'100.00',dueDate:shiftDay(today,2)}},admin,201)).id;
    await request('/api/crm/payments',{data:{invoiceId:invoice,amount:'25.00',paidAt:today,method:'CARD',status:'CONFIRMED'}},admin,201);
    await request('/api/crm/payments',{data:{invoiceId:invoice,amount:'10.00',paidAt:today,method:'CASH',status:'PENDING'}},admin,201);
    const payments=(await (await read('/student/payments',first)).text()).replace(/<!--.*?-->/g,'');
    assert.match(payments,/25 so‘m/);
    assert.match(payments,/75 so‘m/);
    assert.ok(payments.includes(course.name));
    const otherPayments=await (await read('/student/payments',second)).text();
    assert.ok(!otherPayments.includes(tag));
    await request('/api/crm/payments',{data:{invoiceId:invoice,amount:'75.00',paidAt:today,method:'CARD',status:'CONFIRMED'}},first,403);

    await request(mail,{action:'send',peerId:tUser.id,body:'Begona o‘quvchi xabari'},second,403);
    const direct=await request(mail,{action:'send',peerId:tUser.id,body:'Maxfiy o‘quvchi xabari'},first,201);
    await request(mail,{action:'read',type:'direct',id:direct.id},second,404);
    await request(mail,{action:'read',type:'direct',id:direct.id},first,404);
    const teacherThread=await (await read('/teacher/mail?peer='+sUser.id,teacherCookie)).text();
    assert.ok(teacherThread.includes('Maxfiy o‘quvchi xabari'));
    await request(mail,{action:'read',type:'direct',id:direct.id},teacherCookie);
    assert.ok((await db.directMessage.findUniqueOrThrow({where:{id:direct.id}})).readAt);
    const reply=await request(mail,{action:'send',peerId:sUser.id,body:'Ustozning maxfiy javobi'},teacherCookie,201);
    const outsiderThread=await (await read('/student/mail?peer='+tUser.id,second)).text();
    assert.ok(!outsiderThread.includes('Ustozning maxfiy javobi'));
    await request(mail,{action:'send',peerId:other.id,body:'Bog‘lanmagan xabar'},teacherCookie,403);

    await read('/announcements',admin);
    const publish={action:'announce',title:'Guruhga yopiq e’lon',body:'Faqat biriktirilgan o‘quvchi uchun.',
      audience:'group',targetId:group.id};
    await request(mail,publish,teacherCookie,403);
    const post=await request(mail,publish,admin,201);
    announcement=post.id;
    assert.equal(post.delivered,1);
    const ownerAnnouncements=await (await read('/student/mail?view=announcements',first)).text();
    assert.ok(ownerAnnouncements.includes(publish.title));
    assert.ok(!(await (await read('/student/mail?view=announcements',second)).text()).includes(publish.title));
    await request(mail,{action:'read',type:'announcement',id:post.id},second,404);
    const incoming=await (await read(notices,first)).json();
    assert.equal(incoming.mail,2);
    await request(mail,{action:'read',type:'direct',id:reply.id},first);
    await request(mail,{action:'read',type:'announcement',id:post.id},first);
    assert.equal((await (await read(notices,first)).json()).mail,0);

    event=await db.communityEvent.create({data:{title:'Bildirishnoma sinov tadbiri',description:'Sinov',kind:'EVENT',
      location:'Sinov joyi',capacity:1,startsAt:new Date(Date.now()+3600000),endsAt:new Date(Date.now()+7200000),
      status:'PUBLISHED',teacherId:teacher}});
    const kinds=['lesson','homework','grade','coin','feedback','event','payment'];
    let all=await studentNotices(students[0],100);
    const noticeDeadline=Date.now()+8000;
    while(Date.now()<noticeDeadline&&kinds.some(kind=>!all.items.some(item=>item.kind===kind))){
      await new Promise(resolve=>setTimeout(resolve,250));
      all=await studentNotices(students[0],100);
    }
    for(const kind of kinds)
      assert.ok(all.items.some(item=>item.kind===kind),kind);
    const firstNotice=all.items.find(item=>item.kind==='grade');
    await request(notices,{key:firstNotice.key},second,404);
    await request(notices,{key:firstNotice.key},first);
    assert.ok((await studentNotices(students[0],100)).items.find(item=>item.key===firstNotice.key).read);
    await request(notices,{},first);
    assert.equal((await (await read(notices,first)).json()).unread,0);
    assert.ok((await (await read('/student/notices',first)).text()).includes(event.title));
    await request(mail,{action:'archive',id:post.id},admin);
    assert.ok(!(await (await read('/student/mail?view=announcements',first)).text()).includes(publish.title));

    await db.enrollment.update({where:{id:enrollment.id},data:{leftAt:shiftDay(today,-1)}});
    await request(mail,{action:'send',peerId:tUser.id,body:'Yakunlangan guruh xabari'},first,403);
    assert.ok((await (await read('/student/mail?peer='+tUser.id,first)).text()).includes('Ustozning maxfiy javobi'));
    await request(work,{action:'remove',id:file,source:'disk'},first);
    await read(work+'/files/'+file,first,404);
  }finally{
    if(announcement)await db.schoolAnnouncement.deleteMany({where:{id:announcement}});
    if(event)await db.communityEvent.deleteMany({where:{id:event.id}});
    if(invoice){
      await db.payment.deleteMany({where:{invoiceId:invoice}});
      await db.invoice.deleteMany({where:{id:invoice}});
    }
    if(enrollment){
      await db.homeworkSubmission.deleteMany({where:{enrollmentId:enrollment.id}});
      await db.enrollment.deleteMany({where:{id:enrollment.id}});
    }
    if(group){
      await db.homework.deleteMany({where:{groupId:group.id}});
      await db.lesson.deleteMany({where:{groupId:group.id}});
      await db.group.deleteMany({where:{id:group.id}});
    }
    await db.student.deleteMany({where:{id:{in:students},user:{username:{startsWith:'service.student.'+stamp+'.'}}}});
    if(teacher)await db.teacher.deleteMany({where:{id:teacher,user:{username:'service.teacher.'+stamp}}});
  }
});

test('Notification SSE delivers committed module events, isolates accounts and resumes missed notifications', {timeout:150_000}, async()=>{
  const {getPrisma}=await import('../lib/db.ts');
  const {setTimeout:delay}=await import('node:timers/promises');
  const {randomUUID}=await import('node:crypto');
  const {localInput}=await import('../lib/community-rules.ts');
  const {shiftDay}=await import('../lib/gamification-rules.ts');
  const {getGamificationOverview}=await import('../lib/gamification.ts');
  const db=getPrisma(), ids=[], users=[], sessions=[], streams=[], objects=[];
  const tag='Realtime test '+stamp,password='Notice-test.42';
  let teacher,group,enrollment,product,homework,invoice,event,contest,post,branch,lesson,certificate;
  async function mutate(path,body,cookie,status=200,method='POST'){
    const response=await send(path,body,{cookie,method});
    const raw=await response.text();
    assert.equal(response.status,status,raw.slice(0,350));
    return raw?JSON.parse(raw):null;
  }
  async function adminPage(path){
    const response=await page(path,admin);
    assert.equal(response.status,200,path);
    return (await response.text()).replace(/<!--.*?-->/g,'');
  }
  async function connect(cookie,cursor){
    const controller=new AbortController();streams.push(controller);
    const history=[];
    let last=cursor??'0';
    const open=async resume=>{
      const headers={Cookie:cookie,Accept:'text/event-stream',...(resume?{'Last-Event-ID':resume}:{})};
      const response=await fetch(base+'/api/notifications/stream',{headers,signal:controller.signal});
      assert.equal(response.status,200);
      assert.match(response.headers.get('content-type'),/text\/event-stream/);
      return response;
    };
    let response=await open(cursor);
    const listen=(async()=>{
      while(!controller.signal.aborted){
        let buffer='';
        for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
          buffer+=chunk;
          let stop;
          while((stop=buffer.indexOf('\n\n'))!==-1){
            const frame=buffer.slice(0,stop);buffer=buffer.slice(stop+2);
            const line=frame.split('\n').find(value=>value.startsWith('data: '));
            if(line){const data=JSON.parse(line.slice(6));history.push(data);last=data.cursor;}
          }
        }
        if(controller.signal.aborted)break;
        response=await open(last);
      }
    })().catch(error=>{if(!controller.signal.aborted)throw error;});
    listen.catch(()=>undefined);
    return {cursor:()=>last,stop:()=>controller.abort(),history,
      async until(test,ms=12000){
        const end=Date.now()+ms;
        while(Date.now()<end){
          for(const state of history){const found=test(state);if(found)return found;}
          await delay(60);
        }
        assert.fail('Missing live notice. '+JSON.stringify(history.at(-1)).slice(0,800));
      }};
  }
  const has=(kind,object)=>state=>[...state.changes,...state.items].find(item=>item.kind===kind&&(!object||item.href?.includes(object)));
  try {
    const username='notify.teacher.'+stamp;
    teacher=(await mutate('/api/crm/teachers',{data:{firstName:'Realtime',lastName:'Ustoz',phone:'+998901234567',email:'',specialty:'Frontend'}},admin,201)).id;
    await mutate('/api/crm/teachers/account',{id:teacher,username,password},admin,200,'PATCH');
    const mentor=await login(username,password,'/teacher/dashboard');
    for(const number of [1,2]){
      const loginName='notify.student.'+stamp+'.'+number;
      ids.push((await mutate('/api/crm/students',{data:{firstName:'Realtime',lastName:'Sinov '+number,parentId:'parent-0',phone:'',username:loginName,password}},admin,201)).id);
      sessions.push(await login(loginName,password,'/student/dashboard'));
    }
    const [first,second]=sessions;
    for(const studentId of ids)users.push(await db.user.findUniqueOrThrow({where:{studentId},select:{id:true}}));
    const course=await db.course.findFirstOrThrow({select:{id:true}});
    branch=await db.branch.create({data:{name:tag+' filial'}});
    group=await db.group.create({data:{name:tag,teacherId:teacher,courseId:course.id,branchId:branch.id,capacity:5,schedule:'Sinov'}});
    enrollment=await db.enrollment.create({data:{studentId:ids[0],groupId:group.id,joinedAt:'2020-01-01'}});
    objects.push(enrollment.id,group.id);
    const a=await connect(first), b=await connect(second), t=await connect(mentor);
    await Promise.all([a,b,t].map(stream=>stream.until(state=>state)));
    const form=new FormData();
    form.set('title',tag);form.set('body','Xabarnoma sinovi.');
    const created=await fetch(base+'/api/student/community',{method:'POST',headers:{Cookie:first,Origin:base},body:form});
    assert.equal(created.status,201);
    post=(await created.json()).id;objects.push(post);
    await mutate('/api/student/community',{action:'like',postId:post,liked:true},first);
    await mutate('/api/student/community',{action:'like',postId:post,liked:true},second);
    const like=await a.until(has('like',post));
    assert.equal(like.sender.name,'Realtime Sinov 2');
    assert.ok(like.sender.avatar?.startsWith('/api/avatar/'));
    await mutate('/api/student/community',{action:'like',postId:post,liked:false},second);
    await mutate('/api/student/community',{action:'like',postId:post,liked:true},second);
    const likes=await db.notification.findMany({where:{objectId:post,kind:'like'}});
    assert.equal(likes.length,1);
    await mutate('/api/notifications',{action:'read',id:like.id},second,404);
    await mutate('/api/notifications',{action:'read',id:like.id},first);
    await a.until(state=>state.items.some(item=>item.id===like.id&&item.readAt));
    await mutate('/api/student/community',{action:'comment',postId:post,body:'Realtime izoh'},second);
    const comment=await db.communityComment.findFirstOrThrow({where:{postId:post}});
    objects.push(comment.id);
    await a.until(has('comment',comment.id));
    await mutate('/api/student/community',{action:'comment',postId:post,parentId:comment.id,body:'Realtime javob'},first);
    const reply=await db.communityComment.findFirstOrThrow({where:{parentId:comment.id}});
    objects.push(reply.id);
    await b.until(has('reply',reply.id));

    const savedCursor=a.cursor();a.stop();
    await mutate('/api/teacher/classroom',{action:'lesson',groupId:group.id,date:today,title:tag+' Material',
      notes:'Loyiha hujjati https://example.com/materials'},mentor);
    lesson=await db.lesson.findFirstOrThrow({where:{groupId:group.id}});
    objects.push(lesson.id);
    await mutate('/api/teacher/classroom',{action:'homework',groupId:group.id,title:'Realtime topshiriq',
      instructions:'Notification Service sinovi.',dueDate:today,maxCoins:20,kind:'PROJECT',lessonId:lesson.id},mentor);
    homework=await db.homework.findFirstOrThrow({where:{groupId:group.id}});objects.push(homework.id);
    // Reconnection is a new authenticated HTTP stream using the prior stream cursor.
    const resumed=await connect(first,savedCursor);
    await resumed.until(state=>state.changes.find(item=>item.kind==='homework'&&item.href?.includes(homework.id)));
    const scope={branch:branch.id,course:course.id,group:group.id,teacher,from:today,to:today};
    const missing=await adminPage('/assignments?'+new URLSearchParams({...scope,kind:'PROJECT',status:'MISSING'}));
    assert.ok(missing.includes('data-assignment="'+homework.id+'"'));
    const task=await adminPage('/assignments?item='+homework.id);
    assert.ok(task.includes('Notification Service sinovi.')&&task.includes('https://example.com/materials')&&task.includes('data-work-status="MISSING"'));
    const materials=await adminPage('/materials?'+new URLSearchParams({...scope,q:tag+' Material'}));
    assert.ok(materials.includes('/materials?item='+lesson.id));
    await mutate('/api/student/learning',{action:'homework',homeworkId:homework.id,content:'Sinov',url:'https://example.com/realtime'},first);
    const attempt=await db.homeworkAttempt.findFirstOrThrow({where:{homeworkId:homework.id}});objects.push(attempt.id);
    await t.until(has('homework_submission',homework.id));
    await mutate('/api/teacher/classroom',{action:'review',groupId:group.id,enrollmentId:enrollment.id,homeworkId:homework.id,
      grade:48,coins:0,decision:'RETURNED',feedback:'Birinchi urinishni to‘ldiring'},mentor);
    await resumed.until(has('grade',attempt.id));
    const upload=await fetch(base+'/api/student/learning',{method:'PUT',headers:{Cookie:first,Origin:base,
      'Content-Type':'application/octet-stream','X-Homework-Upload':Buffer.from(JSON.stringify({homeworkId:homework.id,
        fileName:'realtime-portfolio.txt',content:'Ikkinchi urinish'})).toString('base64')},body:'Teacher reviewed file'});
    assert.equal(upload.status,200,await upload.text());
    const finalAttempt=await db.homeworkAttempt.findFirstOrThrow({where:{homeworkId:homework.id,number:2}});
    objects.push(finalAttempt.id);
    await mutate('/api/teacher/classroom',{action:'review',groupId:group.id,enrollmentId:enrollment.id,homeworkId:homework.id,
      attemptNumber:2,grade:91,coins:15,feedback:'Realtime baho izohi'},mentor);
    await resumed.until(has('grade',finalAttempt.id));
    await resumed.until(state=>[...state.changes,...state.items].find(item=>item.kind==='coin'&&item.body.includes('+15 Coin')));
    const update={action:'review',groupId:group.id,enrollmentId:enrollment.id,homeworkId:homework.id,
      attemptNumber:2,grade:86,coins:12,feedback:'Yangilangan ustoz izohi'};
    await mutate('/api/teacher/classroom',update,mentor);
    await resumed.until(state=>[...state.changes,...state.items].find(item=>item.kind==='grade'&&item.body.includes('86 ball')));
    await resumed.until(state=>[...state.changes,...state.items].find(item=>item.kind==='coin'&&item.body.includes('-3 Coin')));
    await mutate('/api/teacher/classroom',update,mentor);
    assert.equal((await getGamificationOverview(ids[0])).wallet.balance,12);
    assert.equal(await db.notificationEvent.count({where:{objectId:finalAttempt.id,kind:'coin'}}),2);
    const submitted=await adminPage('/submissions?'+new URLSearchParams({...scope,status:'ACCEPTED'}));
    assert.ok(submitted.includes('Realtime topshiriq'));
    const detail=await adminPage('/submissions?'+new URLSearchParams({task:homework.id,enrollment:enrollment.id}));
    assert.ok(detail.includes('data-submission-grade="86"')&&detail.includes('data-submission-coins="12"'));
    assert.ok(detail.includes('data-attempt="1"')&&detail.includes('data-attempt="2"')&&detail.includes('Yangilangan ustoz izohi'));
    assert.ok(detail.includes('https://example.com/realtime')&&detail.includes('realtime-portfolio.txt'));
    assert.equal(await (await page('/api/homework/files/'+finalAttempt.id,admin)).text(),'Teacher reviewed file');
    const profile=await adminPage('/students?'+new URLSearchParams({profile:ids[0],tab:'portfolio'}));
    assert.ok(profile.includes('Realtime topshiriq')&&profile.includes('Qabul qilingan loyiha ishi'));
    const disk=await db.studentDiskFile.create({data:{studentId:ids[0],name:'private-realtime.txt',size:1,data:Buffer.from('x')}});
    assert.equal((await page('/api/student/work/files/'+disk.id,admin)).status,403);
    assert.equal((await page('/api/student/work/files/'+disk.id,mentor)).status,403);
    assert.equal((await page('/api/student/work/files/'+disk.id,second)).status,404);

    const certificateInput={action:'issue',courseId:course.id,studentId:ids[0],title:tag+' Kurs sertifikati',verificationUrl:''};
    await mutate('/api/admin/certificates',certificateInput,mentor,403);
    await mutate('/api/admin/certificates',{...certificateInput,studentId:ids[1]},admin,409);
    certificate=await mutate('/api/admin/certificates',certificateInput,admin,201);
    objects.push(certificate.id);
    await mutate('/api/admin/certificates',certificateInput,admin,409);
    await resumed.until(state=>[...state.changes,...state.items].find(item=>item.kind==='certificate'&&item.body.includes(certificateInput.title)));
    const studentProfile=await (await page('/student/profile',first)).text();
    const certificatePath='/student/certificates/'+certificate.id;
    assert.ok(studentProfile.includes('href="'+certificatePath+'"'));
    assert.equal((await page(certificatePath,first)).status,200);
    assert.equal((await page(certificatePath,second)).status,404);
    const editedTitle=tag+' Yangilangan sertifikat';
    await mutate('/api/admin/certificates',{action:'edit',id:certificate.id,title:editedTitle,verificationUrl:''},admin);
    assert.ok((await adminPage('/certificates?item='+certificate.id)).includes(editedTitle));
    await mutate('/api/admin/certificates',{action:'revoke',id:certificate.id},admin);
    await resumed.until(state=>[...state.changes,...state.items].find(item=>item.kind==='certificate_revoked'&&item.body.includes(editedTitle)));
    assert.equal((await page(certificatePath,first)).status,404);
    await assert.rejects(db.$transaction(async tx=>{
      await tx.lessonCoin.create({data:{enrollmentId:enrollment.id,date:today,amount:99}});
      throw Error('rollback-test');
    }),/rollback-test/);
    assert.equal(await db.notificationEvent.count({where:{id:{startsWith:'coin:teacher:'+enrollment.id}}}),0);

    product=await db.rewardProduct.create({data:{name:tag,description:'Stock test',price:10,tone:'',category:'PHYSICAL',stock:1}});
    objects.push(product.id);
    const purchase=await mutate('/api/student/shop',{action:'purchase',productId:product.id,price:10,requestId:randomUUID()},first);
    objects.push(purchase.orderId);
    await mutate('/api/admin/shop',{action:'order',id:purchase.orderId,status:'READY'},admin);
    await resumed.until(has('order_status',purchase.orderId));

    const announcementId=randomUUID();
    const announcement={action:'announce',requestId:announcementId,audience:'user',target:users[0].id,title:tag+' scheduled',
      body:'Scheduled realtime verification',priority:'HIGH',when:localInput(new Date(Date.now()+6000))};
    await mutate('/api/notifications',announcement,admin);
    await mutate('/api/notifications',announcement,admin);
    await resumed.until(state=>[...state.changes,...state.items].find(item=>item.kind==='admin_announcement'&&item.title===announcement.title));
    assert.equal(await db.notification.count({where:{recipientId:users[0].id,title:announcement.title}}),1);
    const message=await mutate('/api/mail',{action:'send',peerId:users[0].id,body:'Xususiy xabar testi.'},mentor,201);
    objects.push(message.id);
    await resumed.until(has('message',message.id));
    const outside=await (await page('/api/notifications',second)).json();
    assert.ok(!outside.items.some(item=>item.href?.includes(message.id)));

    invoice=(await mutate('/api/crm/invoices',{data:{enrollmentId:enrollment.id,period:today.slice(0,7),amountDue:'100.00',dueDate:shiftDay(today,2)}},admin,201)).id;
    objects.push(invoice);
    const payment=(await mutate('/api/crm/payments',{data:{invoiceId:invoice,amount:'15.00',paidAt:today,method:'CARD',status:'CONFIRMED'}},admin,201)).id;
    objects.push(payment);
    await resumed.until(has('payment_update',payment));

    // Stage real schedules a few seconds before their actual reminder offsets.
    event=await db.communityEvent.create({data:{title:tag+' event',description:'Test',kind:'EVENT',location:'Sinov',capacity:3,
      teacherId:teacher,status:'PUBLISHED',startsAt:new Date(Date.now()+3606500),endsAt:new Date(Date.now()+7200000)}});
    objects.push(event.id);
    await mutate('/api/student/community',{action:'event',eventId:event.id,join:true},first);
    contest=await db.hackContest.create({data:{title:tag+' hack',description:'Test',preparation:'Test',topics:['Test'],
      teamLimit:2,opensAt:new Date(Date.now()-1000),startsAt:new Date(Date.now()+3606500),endsAt:new Date(Date.now()+7200000),status:'PUBLISHED'}});
    objects.push(contest.id);
    await mutate('/api/student/community',{action:'solo',contestId:contest.id},first);
    await Promise.all([resumed.until(has('event_reminder',event.id),15000),resumed.until(has('hack_reminder',contest.id),15000)]);
  }finally{
    for(const stream of streams)stream.abort();
    const related=await db.notificationEvent.findMany({where:{OR:[{objectId:{in:objects}},{title:{startsWith:tag}},{senderId:{in:users.map(u=>u.id)}}]},select:{id:true}});
    await db.notification.deleteMany({where:{eventId:{in:related.map(item=>item.id)}}});
    await db.notificationEvent.deleteMany({where:{id:{in:related.map(item=>item.id)}}});
    if(event)await db.communityEvent.deleteMany({where:{id:event.id}});
    if(contest){await db.hackParticipant.deleteMany({where:{contestId:contest.id}});await db.hackContest.deleteMany({where:{id:contest.id}});}
    if(invoice){await db.payment.deleteMany({where:{invoiceId:invoice}});await db.invoice.deleteMany({where:{id:invoice}});}
    if(post)await db.communityPost.deleteMany({where:{id:post}});
    if(homework){await db.homeworkSubmission.deleteMany({where:{homeworkId:homework.id}});await db.homework.deleteMany({where:{id:homework.id}});}
    if(lesson)await db.lesson.deleteMany({where:{id:lesson.id}});
    if(enrollment){await db.lessonCoin.deleteMany({where:{enrollmentId:enrollment.id}});await db.enrollment.deleteMany({where:{id:enrollment.id}});}
    if(group)await db.group.deleteMany({where:{id:group.id}});
    if(branch)await db.branch.deleteMany({where:{id:branch.id}});
    await db.student.deleteMany({where:{id:{in:ids}}});
    if(product)await db.rewardProduct.deleteMany({where:{id:product.id}});
    if(teacher)await db.teacher.deleteMany({where:{id:teacher}});
  }
});
