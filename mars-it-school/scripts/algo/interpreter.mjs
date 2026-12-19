const pattern = /(?:[ \t]+|#[^\n]*|\/\/[^\n]*|"(?:[^"\\]|\\["\\nt])*"|'(?:[^'\\]|\\['\\nt])*'|\d+(?:\.\d+)?|[A-Za-z_]\w*|===|!==|==|!=|<=|>=|\+=|-=|\+\+|--|&&|\|\||[()[\]{},.;:+\-*/%<>=!])/gy;
const boundary = new Set(['newline', ';', '}', 'dedent', 'eof']);
const binary = [
  ['or', '||'], ['and', '&&'], ['==','===','!=','!==','<','<=','>','>='],
  ['+','-'], ['*','/','//','%'],
];
const identifier = /^[A-Za-z_]\w*$/;
const fail = message => { throw new Error(message); };

function tokenize(source, python) {
  const tokens = [], indents = [0];
  const lines = source.replace(/\r\n?/g,'\n').split('\n');
  for (let line = 0; line < lines.length; line++) {
    const raw = lines[line];
    const value = raw.trimStart();
    if (!value || (python ? value.startsWith('#') : value.startsWith('//'))) continue;
    const tabs = raw.slice(0,raw.length-value.length);
    if (python) {
      if (tabs.includes('\t')) fail('Satr '+(line+1)+': chekinish uchun bo‘sh joy ishlating.');
      const indent = tabs.length;
      if (indent > indents.at(-1)) { indents.push(indent); tokens.push(['indent',line+1]); }
      while (indent < indents.at(-1)) { indents.pop(); tokens.push(['dedent',line+1]); }
      if (indent !== indents.at(-1)) fail('Satr '+(line+1)+': chekinish xato.');
    }
    for (let offset=0;offset<value.length;) {
      if ((python && value[offset]==='#') || (!python&&value.startsWith('//',offset))) break;
      pattern.lastIndex=offset;
      let token;
      if (python&&value.startsWith('//',offset)) { token='//';offset+=2; }
      else {
        const match=pattern.exec(value);
        if (!match||match[0].startsWith('#')) fail('Satr '+(line+1)+': belgi qo‘llab-quvvatlanmaydi.');
        token=match[0];offset=pattern.lastIndex;
      }
      if(token.trim())tokens.push([token,line+1]);
      if(tokens.length>1800)fail('Kod juda uzun.');
    }
    tokens.push(['newline',line+1]);
  }
  while(indents.length>1){indents.pop();tokens.push(['dedent',lines.length]);}
  return [...tokens,['eof',lines.length]];
}

class Parser {
  constructor(source, lang) {
    this.python=lang==='python';
    this.tokens=tokenize(source,this.python);
    this.position=0;
    this.depth=0;
  }
  peek() { return this.tokens[this.position][0]; }
  error(message) { fail('Satr '+this.tokens[this.position][1]+': '+message); }
  take() {
    const token=this.peek();
    if(token==='eof')this.error('Kod kutilmaganda tugadi.');
    this.position++;
    return token;
  }
  eat(value) { if(this.peek()!==value)return false;this.take();return true; }
  expect(value) { if(!this.eat(value))this.error(value+' kutilgan.'); }
  newline() { while(this.eat('newline')||this.eat(';')) { /* separators */ } }
  name() {
    if(!identifier.test(this.peek())||boundary.has(this.peek()))this.error('Nom kutilgan.');
    return this.take();
  }
  nested(callback) {
    if(++this.depth>48)this.error('Kod juda chuqur ichma-ich yozilgan.');
    try {return callback();} finally {this.depth--;}
  }
  finish() {
    if(!boundary.has(this.peek()))this.error('Satr oxirida kutilmagan ifoda.');
    this.newline();
  }
  list(end,callback) {
    const values=[];
    if(this.eat(end))return values;
    do {
      values.push(callback());
      if(this.eat(end))return values;
      this.expect(',');
    } while(!this.eat(end));
    return values;
  }
  program() {
    const functions=new Map();
    this.newline();
    while(this.peek()!=='eof'){
      this.expect(this.python?'def':'function');
      const name=this.name();
      this.expect('(');
      const params=this.list(')',()=>this.name());
      if(functions.has(name)||new Set(params).size!==params.length)this.error('Takrorlangan nom.');
      functions.set(name,{params,body:this.block()});
      this.newline();
    }
    if(!functions.has('solve'))this.error('solve funksiyasini yozing.');
    return functions;
  }
  block() {
    return this.nested(()=>{
      if(this.python){ this.expect(':');this.expect('newline');this.expect('indent'); }
      else { this.newline();this.expect('{'); }
      const close=this.python?'dedent':'}', statements=[];
      this.newline();
      while(this.peek()!==close)statements.push(this.statement());
      this.expect(close);
      this.newline();
      return statements;
    });
  }
  branch() {
    const condition=this.expression(), yes=this.block();
    if(this.eat('else')){
      if(!this.python&&this.eat('if'))return ['if',condition,yes,[this.nested(()=>this.branch())]];
      return ['if',condition,yes,this.block()];
    }
    return ['if',condition,yes,this.python&&this.eat('elif')?[this.nested(()=>this.branch())]:[]];
  }
  statement() {
    if(this.eat('if'))return this.branch();
    if(this.eat('while'))return ['while',this.expression(),this.block()];
    if(this.eat('for')){
      if(!this.python){
        this.expect('(');
        if(!this.eat('const'))this.eat('let');
      }
      const name=this.name();
      if(!this.python&&this.peek()==='='){
        const start=this.assignment(['var',name]);
        this.expect(';');
        const check=this.expression();
        this.expect(';');
        const target=this.expression();
        const update=this.assignment(target);
        this.expect(')');
        return ['count',start,check,update,this.block()];
      }
      this.expect(this.python?'in':'of');
      const values=this.expression();
      if(!this.python)this.expect(')');
      return ['for',name,values,this.block()];
    }
    if(this.eat('return')){
      const value=boundary.has(this.peek())?['literal',null]:this.expression();
      this.finish();
      return ['return',value];
    }
    if(this.eat('break')){this.finish();return ['break'];}
    if(this.eat('continue')){this.finish();return ['continue'];}
    if(this.python&&this.eat('pass')){this.finish();return ['empty'];}
    if(!this.python&&!this.eat('const')&&!this.eat('let'))this.eat('var');
    const node=this.expression();
    const result=this.assignment(node);
    this.finish();
    return result;
  }
  assignment(node) {
    const op=this.peek();
    if(!['=','+=','-=','++','--'].includes(op))return ['expr',node];
    if(node[0]!=='var'&&node[0]!=='index')this.error('Qiymat o‘zgaruvchiga yoki massiv katagiga yoziladi.');
    this.take();
    return ['assign',node,op,op==='++'||op==='--'?['literal',1]:this.expression()];
  }
  expression(level=0) {
    if(level===binary.length)return this.nested(()=>this.atom());
    if(this.python&&level===2&&this.eat('not'))return ['unary','not',this.nested(()=>this.expression(2))];
    let left=this.expression(level+1);
    while(binary[level].includes(this.peek()))left=['binary',this.take(),left,this.expression(level+1)];
    return left;
  }
  atom() {
    const token=this.take();
    let node;
    if(['-','+','!'].includes(token))return ['unary',token,this.nested(()=>this.atom())];
    if(token==='('){node=this.expression();this.expect(')');}
    else if(token==='[')node=['array',this.list(']',()=>this.expression())];
    else if(/^\d/.test(token))node=['literal',Number(token)];
    else if(token[0]==='"'||token[0]==="'")node=['literal',token.slice(1,-1).replace(/\\(.)/g,(_,key)=>({n:'\n',t:'\t'})[key]??key)];
    else if(['true','false','null','True','False','None'].includes(token))node=['literal',({true:true,false:false,null:null,True:true,False:false,None:null})[token]];
    else if(identifier.test(token)&&!boundary.has(token))node=['var',token];
    else this.error('Ifoda yaroqsiz.');
    for (;;) {
      if(this.eat('('))node=['call',node,this.list(')',()=>this.expression())];
      else if(this.eat('[')){node=['index',node,this.expression()];this.expect(']');}
      else if(this.eat('.'))node=['field',node,this.name()];
      else break;
    }
    return node;
  }
}

const LIMIT=4096;
const scalar = value => {
  if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)fail('Son chegaradan tashqarida.');
  return value;
};
const array = value => { if(!Array.isArray(value))fail('Massiv kutilgan.');return value; };
const sequence = value => {
  if(typeof value==='string'||Array.isArray(value))return value;
  fail('Massiv yoki matn kutilgan.');
};
function position(list,key,python) {
  if(!Number.isInteger(key))fail('Indeks butun son bo‘lishi kerak.');
  const index=python&&key<0?list.length+key:key;
  if(index<0||index>=list.length)fail('Indeks chegaradan tashqarida.');
  return index;
}

export function compile(source, lang) {
  const functions=new Parser(source,lang).program();
  return args => execute(functions,lang,args);
}

function execute(functions,lang,args) {
  const python=lang==='python';
  let budget=150_000, depth=0, memory=32_768;
  const log=[];
  const tick=(count=1)=>{if((budget-=count)<0)fail('Bajarish vaqti chegarasidan oshdi.');};
  const allocate=(count)=>{if((memory-=count)<0)fail('Xotira chegarasidan oshdi.');};
  function truth(value){return python&&Array.isArray(value)?value.length>0:Boolean(value);}
  function bounded(value,depth=0){
    if(depth>15)fail('Natija juda chuqur.');
    if(typeof value==='number')return scalar(value);
    if(typeof value==='string'){if(value.length>LIMIT)fail('Matn juda uzun.');return value;}
    if(Array.isArray(value)){
      if(value.length>LIMIT)fail('Massiv juda uzun.');
      tick(value.length);allocate(value.length);
      return value.map(item=>bounded(item,depth+1));
    }
    if(value===null||typeof value==='boolean')return value;
    fail('Yaroqsiz natija.');
  }
  function arithmetic(op,a,b){
    if(op==='=='||op==='===')return a===b;
    if(op==='!='||op==='!==')return a!==b;
    if(op==='+'){
      if(typeof a==='string'&&typeof b==='string'){allocate(a.length+b.length);return bounded(a+b);}
      if(python&&Array.isArray(a)&&Array.isArray(b)){allocate(a.length+b.length);return a.concat(b);}
    }
    if(op==='<'||op==='<='||op==='>'||op==='>='){
      if(!(typeof a==='string'&&typeof b==='string')){scalar(a);scalar(b);}
      return op==='<'?a<b:op==='<='?a<=b:op==='>'?a>b:a>=b;
    }
    scalar(a);scalar(b);
    if((op==='/'||op==='//'||op==='%')&&b===0)fail('Nolga bo‘lish.');
    switch(op){
      case '+':return scalar(a+b);
      case '-':return scalar(a-b);
      case '*':return scalar(a*b);
      case '/':return scalar(a/b);
      case '//':return scalar(Math.floor(a/b));
      case '%':return scalar(python?((a%b)+b)%b:a%b);
      default:fail('Operator qo‘llab-quvvatlanmaydi.');
    }
  }
  function builtin(name,values){
    const [first,second,third]=values;
    switch(name){
      case 'len':return sequence(first).length;
      case 'sum':return array(first).reduce((total,item)=>{tick();return arithmetic('+',total,item);},0);
      case 'Math.min':case 'Math.max':case 'min':case 'max': {
        const nums=Array.isArray(first)?first:values;
        tick(nums.length);
        return scalar((name.endsWith('min')?Math.min:Math.max)(...nums.map(scalar)));
      }
      case 'abs':case 'Math.abs':return Math.abs(scalar(first));
      case 'int':case 'Math.trunc':return Math.trunc(scalar(first));
      case 'Math.floor':return Math.floor(scalar(first));
      case 'Math.ceil':return Math.ceil(scalar(first));
      case 'range': {
        const start=second===undefined?0:scalar(first), end=second===undefined?scalar(first):scalar(second);
        const step=third===undefined?1:scalar(third);
        if(![start,end,step].every(Number.isInteger)||!step)fail('range qiymatlari yaroqsiz.');
        const size=Math.max(0,Math.ceil((end-start)/step));
        if(size>LIMIT)fail('range juda uzun.');
        allocate(size);return Array.from({length:size},(_,i)=>start+i*step);
      }
      case 'print':case 'console.log': {
        if(log.length>=16)fail('Console chiqishi juda ko‘p.');
        const line=values.map(value=>JSON.stringify(bounded(value))).join(' ');
        if(line.length>512)fail('Console satri juda uzun.');
        log.push(line);
        return null;
      }
      default:fail('Bu funksiya mavjud emas.');
    }
  }
  function call(target,values,env){
    if(target[0]==='var')return functions.has(target[1])?invoke(target[1],values):builtin(target[1],values);
    if(target[0]!=='field')fail('Faqat nomlangan funksiyalarni chaqirish mumkin.');
    const [,receiver,method]=target;
    if(receiver[0]==='var'&&['Math','console'].includes(receiver[1]))return builtin(receiver[1]+'.'+method,values);
    const list=array(read(receiver,env));
    if(method==='push'||method==='append'){
      if(values.length!==1||Array.isArray(values[0])||list.length>=LIMIT)fail('Massivga faqat bitta oddiy qiymat qo‘shiladi.');
      allocate(1);list.push(values[0]);return python?null:list.length;
    }
    if(method==='pop'){if(!list.length)fail('Massiv bo‘sh.');return list.pop();}
    fail('Massiv metodi qo‘llab-quvvatlanmaydi.');
  }
  function read(node,env){
    tick();
    const [type,a,b,c]=node;
    switch(type){
      case 'literal':return typeof a==='number'?scalar(a):a;
      case 'var':if(env.has(a))return env.get(a);fail(a+' aniqlanmagan.');
      case 'array':allocate(a.length);return a.map(item=>read(item,env));
      case 'field':if(b==='length')return sequence(read(a,env)).length;fail('Maydon qo‘llab-quvvatlanmaydi.');
      case 'index':{const list=sequence(read(a,env));return list[position(list,read(b,env),python)];}
      case 'call':return call(a,b.map(node=>read(node,env)),env);
      case 'unary':{const value=read(b,env);return a==='not'||a==='!'?!truth(value):a==='-'?-scalar(value):scalar(value);}
      case 'binary':{
        const left=read(b,env);
        if(a==='or'||a==='||')return truth(left)?left:read(c,env);
        if(a==='and'||a==='&&')return truth(left)?read(c,env):left;
        return arithmetic(a,left,read(c,env));
      }
      default:fail('Ifoda yaroqsiz.');
    }
  }
  function run(block,env){
    for(const [type,a,b,c,d] of block){
      tick();
      switch(type){
        case 'return':return {type,value:read(a,env)};
        case 'break':case 'continue':return {type};
        case 'expr':read(a,env);break;
        case 'assign': {
          const value=read(c,env);
          const next=old=>b==='='?value:arithmetic(['+=','++'].includes(b)?'+':'-',old,value);
          if(a[0]==='var'){if(!env.has(a[1]))allocate(1);env.set(a[1],next(env.get(a[1])));}
          else {
            const list=array(read(a[1],env)),index=position(list,read(a[2],env),python);
            const entry=next(list[index]);
            if(Array.isArray(entry))fail('Massiv katagiga oddiy qiymat yozing.');
            list[index]=entry;
          }
          break;
        }
        case 'if': {const result=run(truth(read(a,env))?b:c,env);if(result)return result;break;}
        case 'while':case 'count':{
          const counted=type==='count';
          if(counted)run([a],env);
          while(truth(read(counted?b:a,env))){
            tick();
            const result=run(counted?d:b,env);
            if(result?.type==='return')return result;
            if(result?.type==='break')break;
            if(counted)run([c],env);
          }
          break;
        }
        case 'for':{
          for(const item of sequence(read(b,env))){
            tick();env.set(a,item);
            const result=run(c,env);
            if(result?.type==='return')return result;
            if(result?.type==='break')break;
          }
          break;
        }
      }
    }
  }
  function invoke(name,values){
    if(++depth>32)fail('Funksiya chaqiruvlari juda chuqur.');
    const {params,body}=functions.get(name);
    if(params.length!==values.length)fail(name+' argumentlari soni xato.');
    const result=run(body,new Map(params.map((param,i)=>[param,values[i]])));
    depth--;
    if(result&&result.type!=='return')fail('break yoki continue sikl ichida bo‘lishi kerak.');
    return result?.value??null;
  }
  try {return { output:bounded(invoke('solve',bounded(args))),log };}
  catch(error){return {error:error.message,log};}
}
