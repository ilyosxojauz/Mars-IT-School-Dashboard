import { parentPort, workerData } from 'node:worker_threads';
import { compile } from './interpreter.mjs';

const {code,language,tests}=workerData;
function evaluate() {
  let solve;
  try {
    solve=compile(code,language);
  } catch(error) {
    return tests.map(()=>({error:error.message,log:[]}));
  }
  const results=tests.map(args=>solve(args));
  return JSON.stringify(results).length<=110_000?results:
    tests.map(()=>({error:'Chiqish hajmi chegaradan oshdi.',log:[]}));
}
parentPort.postMessage(evaluate());
