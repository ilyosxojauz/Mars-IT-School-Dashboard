import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { algoCategories, algoProblems, type AlgoValue, type Language, type Problem } from './algo-catalog.ts';
import { hiddenAlgoTests } from './algo-tests.ts';
import { battleCategories, battleDifficulties } from './battle-rules.ts';
import { codeLanguages, difficulties, languages, modes, normalizeTyping } from './typing-rules.ts';

const label=(max:number)=>z.string().trim().min(1).max(max);
const textKey=z.string().regex(/^[a-z0-9][a-z0-9-]{0,49}$/).refine(key=>key!=='new');
export const dayKey=z.iso.date();
const gameLanguage=z.enum(['python','javascript']);
const level=z.enum(['Boshlang‘ich','O‘rta']);
const typingSchema=z.object({
  mode:z.enum(modes), language:z.enum(languages), difficulty:z.enum(difficulties), code:z.enum(codeLanguages),
  step:z.number().int().min(1).max(8), date:z.union([z.literal(''),dayKey]),
  prompt:z.string().transform(value=>normalizeTyping(value).replaceAll('\t','    ').trim())
    .pipe(z.string().min(5).max(1500).regex(/^[^\u0000-\u0009\u000b-\u001f\ud800-\udfff]+$/i)),
  enabled:z.boolean(),
}).strict().superRefine((item,ctx)=>{
  if((item.mode==='daily')!==Boolean(item.date))ctx.addIssue({code:'custom',path:['date'],message:'Kunlik musobaqa uchun sanani belgilang.'});
  if(item.mode==='daily'&&(item.language!=='uz'||item.difficulty!=='medium'))ctx.addIssue({code:'custom',path:['language'],message:'Kunlik musobaqa o‘zbek tilida va o‘rta qiyinlikda o‘tadi.'});
  if(item.mode==='course'&&item.step>4)ctx.addIssue({code:'custom',path:['step'],message:'Klaviatura kursi uchun 1–4 oralig‘ini tanlang.'});
});
const battleSchema=z.object({
  category:z.enum(battleCategories),difficulty:z.enum(battleDifficulties),
  prompt:label(350),options:z.array(label(160)).length(4),correct:z.number().int().min(0).max(3),
}).strict().refine(item=>new Set(item.options.map(option=>option.toLowerCase())).size===4,{path:['options'],message:'To‘rtta alohida javob variantini kiriting.'});

const scalar=z.union([z.number().finite(),z.string().max(500),z.boolean(),z.null()]);
const array1=z.array(scalar).max(100);
const array2=z.array(z.union([scalar,array1])).max(100);
const algoValue:z.ZodType<AlgoValue>=z.union([scalar,array1,array2]);
const sample=z.object({args:z.array(algoValue).max(8),expected:algoValue}).strict();
const algoSchema=z.object({
  category:z.enum(Object.keys(algoCategories) as [keyof typeof algoCategories,...(keyof typeof algoCategories)[]]),
  title:label(160),description:label(4000),input:label(1500),output:label(1500),
  params:z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,30}$/)).max(8),
  level,xp:z.number().int().min(0).max(1000),languages:z.array(gameLanguage).min(1).max(2),
  examples:z.array(sample).min(1).max(6),hidden:z.array(sample).min(1).max(8),
}).strict().refine(item=>item.examples.length+item.hidden.length<=9,{path:['hidden'],message:'Runner jami 9 tagacha test qabul qiladi.'})
  .refine(item=>[...item.examples,...item.hidden].every(test=>test.args.length===item.params.length),
    {path:['params'],message:'Har bir test argumentlari parametrlar bilan mos bo‘lsin.'})
  .refine(item=>new Set(item.params).size===item.params.length&&new Set(item.languages).size===item.languages.length,
    {message:'Parametrlar va tillarni takrorlamang.'})
  .refine(item=>[...item.examples,...item.hidden].every(test=>Buffer.byteLength(JSON.stringify(test))<=2000),
    {path:['examples'],message:'Har bir test 2000 baytdan oshmasin.'});

export const gameContentInput=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('typing'),key:textKey,data:typingSchema}).strict(),
  z.object({kind:z.literal('battle'),key:textKey,data:battleSchema}).strict(),
  z.object({kind:z.literal('algo'),key:textKey,data:algoSchema}).strict(),
]);
export type GameContentInput=z.infer<typeof gameContentInput>;
export type GameKind=GameContentInput['kind'];
export type TypingExercise=z.infer<typeof typingSchema>;
export type QuestionItem=z.infer<typeof battleSchema>;
export type AlgoConfig=z.infer<typeof algoSchema>;

export async function contentOf<T>(db:Pick<Prisma.TransactionClient,'gameContent'>,kind:GameKind) {
  const rows=await db.gameContent.findMany({where:{kind},orderBy:{key:'asc'}});
  return rows.map(row=>({key:row.key,data:row.data as T}));
}

export const defaultAlgoLanguages:Language[]=['python','javascript'];
function defaultProblems():{key:string;data:AlgoConfig}[] {
  return algoProblems.map(({id,...problem})=>({key:id,data:{...problem,languages:defaultAlgoLanguages,hidden:hiddenAlgoTests[id]}}));
}
export async function algoBank() {
  const bank=new Map(defaultProblems().map(item=>[item.key,item.data]));
  for(const {key,data} of await contentOf<AlgoConfig>(getPrisma(),'algo'))bank.set(key,data);
  return [...bank].map(([key,data])=>({key,data}));
}
export async function configuredAlgoProblem(id:string) {
  const row=await getPrisma().gameContent.findUnique({where:{kind_key:{kind:'algo',key:id}}});
  return row?row.data as AlgoConfig:defaultProblems().find(item=>item.key===id)?.data;
}
function publicProblem(id:string,data:AlgoConfig):Problem {
  const {category,title,description,input,output,params,level,xp,languages,examples}=data;
  return {id,category,title,description,input,output,params,level,xp,languages,examples};
}
export async function studentAlgoProblems() {
  return (await algoBank()).map(({key,data})=>publicProblem(key,data));
}
export async function studentAlgoProblem(id:string) {
  const data=await configuredAlgoProblem(id);
  return data?publicProblem(id,data):null;
}
export async function lockTypingDay(db:Prisma.TransactionClient,date:string) {
  await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'typing-daily:'+date}))`;
}
