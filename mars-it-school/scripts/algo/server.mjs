import { createServer } from 'node:http';
import { Worker } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const token=process.env.ALGO_RUNNER_TOKEN??readFileSync(join(root,'../../.postgres/algo-runner.token'),'utf8').trim();
if (token.length<40) throw Error('Algo runner token is missing or too short.');
const port=Number(process.env.ALGO_RUNNER_PORT??3017);
let active=0;
const maxJobs=3;

function run(job) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('worker.mjs',import.meta.url),{
      workerData:job,env:{},resourceLimits:{maxOldGenerationSizeMb:32,maxYoungGenerationSizeMb:4,stackSizeMb:2},
    });
    let output, limitError, failure;
    const timer=setTimeout(()=>{
      limitError='Bajarish vaqti chegarasidan oshdi.';
      void worker.terminate();
    },1800);
    worker.on('message',result=>{output=result;});
    worker.on('error',error=>{
      if(error.code==='ERR_WORKER_OUT_OF_MEMORY')limitError='Xotira chegarasidan oshdi.';
      else failure=error;
    });
    worker.on('exit',code=>{
      clearTimeout(timer);
      if(limitError){resolve(job.tests.map(()=>({error:limitError,log:[]})));return;}
      if(failure||code!==0||!output){reject(failure??new Error('Algo worker stopped.'));return;}
      resolve(output);
    });
  });
}
function reply(response,status,data) {
  response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  response.end(JSON.stringify(data));
}
const server=createServer({ requestTimeout:4500,headersTimeout:4500 },async(request,response)=>{
  const auth=Buffer.from(request.headers.authorization??''), expected=Buffer.from('Bearer '+token);
  if(auth.length!==expected.length||!timingSafeEqual(auth,expected)){reply(response,403,{});return;}
  if(request.method==='GET'&&request.url==='/health'){reply(response,200,{ready:true});return;}
  if(request.method!=='POST'||request.url!=='/execute'){reply(response,404,{});return;}
  if(active>=maxJobs){reply(response,503,{});return;}
  active++;
  try {
    const buffers=[];
    let bytes=0;
    for await (const chunk of request){
      bytes+=chunk.length;
      if(bytes>32_000){reply(response,413,{});return;}
      buffers.push(chunk);
    }
    let job;
    try {job=JSON.parse(Buffer.concat(buffers).toString());}catch{reply(response,400,{});return;}
    if(!job||!['python','javascript'].includes(job.language)||typeof job.code!=='string'||!job.code.length||job.code.length>6000
      ||!Array.isArray(job.tests)||job.tests.length<1||job.tests.length>9||job.tests.some(test=>!Array.isArray(test))){
      reply(response,400,{});return;
    }
    reply(response,200,{results:await run(job)});
  } catch {
    if(!response.headersSent)reply(response,503,{});
  } finally {active--;}
});
const probe=await run({language:'python',code:'def solve(value):\n    return value + 1',tests:[[1]]});
if(probe[0]?.output!==2)throw Error('Algo runner could not execute the startup check.');
server.listen(port,'127.0.0.1',()=>console.log('Algo runner listening on 127.0.0.1:'+port));
