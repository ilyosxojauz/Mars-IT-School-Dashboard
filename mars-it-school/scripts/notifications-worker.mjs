import { drainNotifications,drainPush,prepareMilestones } from '../lib/notification-dispatch.ts';
import { getPrisma } from '../lib/db.ts';
import { setTimeout as pause } from 'node:timers/promises';
import pg from 'pg';

let running=true;
const lease=new pg.Client({connectionString:process.env.DATABASE_URL});
await lease.connect();
lease.on('error',()=>{running=false;});
const {rows:[worker]}=await lease.query('SELECT pg_try_advisory_lock(941821) AS acquired');
if(!worker.acquired){await lease.end();process.exit(0);}
process.once('SIGTERM',()=>{running=false;});
process.once('SIGINT',()=>{running=false;});
let nextMilestones=0;
try {
  console.log('MARS notification worker started.');
  while(running){
    try{
      await drainNotifications();
      await drainPush();
      if(Date.now()>=nextMilestones){nextMilestones=Date.now()+60_000;await prepareMilestones();}
    }catch(error){console.error('Notification worker:',error instanceof Error?error.message.slice(0,500):String(error));}
    await pause(650);
  }
}finally{await getPrisma().$disconnect();await lease.end();}
