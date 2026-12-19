import { z } from 'zod';

export const communityId=z.string().min(1).max(80);
const validUrl=(value:string)=>{
  try{const parsed=new URL(value);return parsed.protocol==='https:'&&!parsed.username&&!parsed.password;}catch{return false;}
};
export const projectLink=z.string().trim().max(500).refine(validUrl);
export const optionalLink=z.union([z.literal(''),projectLink]).optional();
export const githubLink=projectLink.refine(value=>{
  if(!validUrl(value))return false;
  const url=new URL(value);
  return url.hostname==='github.com'&&/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url.pathname);
});
export const localDateInput=z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/).transform(value=>{
  const date=new Date(value+'+05:00');
  const original=new Date(date.getTime()+5*3600000);
  if(!Number.isFinite(date.getTime())||original.toISOString().slice(0,value.length)!==value)return null;
  return date;
}).pipe(z.date());

export async function readBounded(request:Request,limit:number) {
  if(Number(request.headers.get('content-length'))>limit||!request.body)return null;
  const reader=request.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.length;
      if(size>limit){void reader.cancel().catch(()=>undefined);return null;}
      chunks.push(value);
    }
  }catch{return null;}
  finally{reader.releaseLock();}
  return Buffer.concat(chunks,size);
}
