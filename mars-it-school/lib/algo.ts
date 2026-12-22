import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { getPrisma } from './db.ts';
import { MutationError } from './mutations.ts';
import type { AlgoValue, Language } from './algo-catalog.ts';
import { configuredAlgoProblem } from './game-content.ts';

async function runner() {
  const configured=process.env.ALGO_RUNNER_URL;
  const url=new URL(configured??'http://127.0.0.1:3017');
  if (url.protocol!=='https:' && !(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname))) {
    throw Error('Invalid Algo runner URL.');
  }
  if(url.username||url.password||url.search||url.hash) throw Error('Invalid Algo runner URL.');
  const token=process.env.ALGO_RUNNER_TOKEN??(!configured ? await readFile(join(process.cwd(),'.postgres','algo-runner.token'),'utf8') : '');
  if(token.trim().length<40) throw Error('Algo runner token is missing.');
  return {url,headers:{Authorization:'Bearer '+token.trim()}};
}

export async function algoRunnerReady() {
  try {
    const {url,headers}=await runner();
    const response=await fetch(new URL('/health',url),{headers,signal:AbortSignal.timeout(900),cache:'no-store',redirect:'error'});
    return response.ok&&(await response.json()).ready===true;
  } catch {return false;}
}

export async function algoOverview(studentId:string) {
  const db=getPrisma();
  const [solves,rank]=await Promise.all([
    db.algoSolve.findMany({where:{studentId},select:{problemId:true,xp:true}}),
    db.$queryRaw<{id:string; name:string; xp:number; solved:number; rank:number}[]>`
      WITH totals AS (
        SELECT s."studentId" AS id, p."firstName" || ' ' || p."lastName" AS name,
          SUM(s.xp)::int AS xp, COUNT(*)::int AS solved
        FROM "AlgoSolve" s JOIN "Student" p ON p.id=s."studentId" GROUP BY s."studentId",p.id
      ), ranked AS (
        SELECT *, (RANK() OVER (ORDER BY xp DESC, solved DESC))::int AS rank,
          ROW_NUMBER() OVER (ORDER BY xp DESC, solved DESC, id) AS position FROM totals
      )
      SELECT id, name, xp, solved, rank FROM ranked WHERE position<=10 OR id=${studentId}
      ORDER BY position
    `,
  ]);
  return {solves,top:rank.filter(row=>row.rank<=10).slice(0,10),mine:rank.find(row=>row.id===studentId)??null};
}

export function algoHistory(studentId:string,problemId:string) {
  return getPrisma().algoAttempt.findMany({where:{studentId,problemId},orderBy:{createdAt:'desc'},take:25,
    select:{id:true,language:true,status:true,source:true,passed:true,total:true,createdAt:true}});
}

const workerResult=z.union([
  z.object({output:z.json(),log:z.array(z.string())}).strict(),
  z.object({error:z.string(),log:z.array(z.string())}).strict(),
]);
const active=new Set<string>();
const same=(actual:unknown,expected:AlgoValue):boolean=>Array.isArray(expected)?
  Array.isArray(actual)&&actual.length===expected.length&&expected.every((value,index)=>same(actual[index],value)):actual===expected;

export async function judgeAlgo(studentId:string,problemId:string,language:Language,code:string,submit:boolean) {
  const problem=await configuredAlgoProblem(problemId);
  if(!problem)throw new MutationError('Masala topilmadi.',404);
  if(!problem.languages.includes(language))throw new MutationError('Bu masala uchun tanlangan til mavjud emas.',400);
  if(active.has(studentId))throw new MutationError('Avvalgi tekshiruv hali davom etmoqda.',429);
  active.add(studentId);
  try {
    const tests=submit?[...problem.examples,...problem.hidden]:problem.examples;
    let results;
    try {
      const {url,headers}=await runner();
      const response=await fetch(new URL('/execute',url),{method:'POST',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({code,language,tests:tests.map(item=>item.args)}),signal:AbortSignal.timeout(4500),cache:'no-store',redirect:'error'});
      if(!response.ok)throw Error('Runner refused the job.');
      results=z.object({results:z.array(workerResult).length(tests.length)}).parse(await response.json()).results;
    } catch {
      throw new MutationError('Kod tekshirish muhiti band yoki xizmatga ulanib bo‘lmadi. Qayta urinib ko‘ring.',503);
    }
    const cases=tests.map(({args,expected},index)=>{
      const result=results[index];
      const error='error' in result;
      const status=error?'Runtime Error':same(result.output,expected)?'Passed':'Wrong Answer';
      if(index>=problem.examples.length)return {status,sample:false as const};
      return {status,sample:true as const,args,expected,log:result.log,
        error:error?result.error:undefined,output:error?undefined:result.output};
    });
    const passed=cases.filter(test=>test.status==='Passed').length;
    const status=cases.some(test=>test.status==='Runtime Error')?'Runtime Error':
      passed===tests.length?(submit?'Accepted':'Samples Passed'):'Wrong Answer';
    let awarded=0;
    if(submit)awarded=await getPrisma().$transaction(async db=>{
      await db.algoAttempt.create({data:{studentId,problemId,source:code,language,status,passed,total:tests.length}});
      if(status!=='Accepted')return 0;
      const created=await db.algoSolve.createMany({data:[{studentId,problemId,xp:problem.xp}],skipDuplicates:true});
      return created.count?problem.xp:0;
    });
    return {status,passed,total:tests.length,cases,awarded};
  } finally {active.delete(studentId);}
}
