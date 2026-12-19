import { randomInt } from 'node:crypto';

function shuffle<T>(list: T[]) {
  for (let index=list.length-1;index>0;index--) {
    const other=randomInt(index+1);
    [list[index],list[other]]=[list[other],list[index]];
  }
  return list;
}

const solvedNumbers=[1,2,3,4,5,6,7,8,0];
export type Numbers = { board: number[]; tries: number };
export function newNumbers(): Numbers {
  const board=[...solvedNumbers];
  let blank=8, last=-1;
  for(let step=0;step<53;step++){
    const neighbors=board.flatMap((_,index)=>index!==last&&adjacent(index,blank)?[index]:[]);
    const next=neighbors[randomInt(neighbors.length)];
    [board[blank],board[next]]=[board[next],board[blank]];
    last=blank;blank=next;
  }
  return {board,tries:0};
}
function adjacent(a:number,b:number){return Math.abs(a%3-b%3)+Math.abs(Math.floor(a/3)-Math.floor(b/3))===1;}
export function slideNumber(state:Numbers, index:number){
  const blank=state.board.indexOf(0);
  if(index<0||index>8||!adjacent(index,blank))return null;
  const board=[...state.board];
  [board[blank],board[index]]=[board[index],board[blank]];
  return {board,tries:state.tries+1};
}
export const numbersSolved = (state:Numbers) => state.board.every((value,index)=>value===solvedNumbers[index]);

export type Sudoku = { clues:number[]; board:number[]; solution:number[]; tries:number };
function candidates(board:number[], position:number){
  const row=Math.floor(position/9),col=position%9;
  const used=new Set<number>();
  for(let i=0;i<9;i++){
    used.add(board[row*9+i]);
    used.add(board[i*9+col]);
    used.add(board[(Math.floor(row/3)*3+Math.floor(i/3))*9+Math.floor(col/3)*3+i%3]);
  }
  return [1,2,3,4,5,6,7,8,9].filter(value=>!used.has(value));
}
function countSolutions(board:number[]):number {
  let position=-1, options:number[]=[];
  for(let index=0;index<81;index++)if(board[index]===0){
    const next=candidates(board,index);
    if(!next.length)return 0;
    if(position<0||next.length<options.length){position=index;options=next;}
    if(options.length===1)break;
  }
  if(position<0)return 1;
  let count=0;
  for(const value of options){
    board[position]=value;count+=countSolutions(board);board[position]=0;
    if(count>=2)break;
  }
  return count;
}
export function newSudoku():Sudoku {
  const digits=shuffle([1,2,3,4,5,6,7,8,9]);
  const axis=()=>shuffle([0,1,2]).flatMap(block=>shuffle([0,1,2]).map(value=>block*3+value));
  const rows=axis(),columns=axis();
  const solution=rows.flatMap(row=>columns.map(col=>digits[(3*row+Math.floor(row/3)+col)%9]));
  const clues=[...solution];
  let removed=0;
  for(const position of shuffle(Array.from({length:81},(_,index)=>index))){
    clues[position]=0;
    if(countSolutions(clues)===1)removed++;
    else clues[position]=solution[position];
    if(removed===44)break;
  }
  return {clues,board:[...clues],solution,tries:0};
}
export function sudokuMove(state:Sudoku,index:number,value:number){
  if(index<0||index>80||state.clues[index]||value<0||value>9||state.board[index]===value)return null;
  const board=[...state.board];board[index]=value;
  return {...state,board,tries:state.tries+1};
}
export const sudokuSolved = (state: Sudoku) => state.board.every((value,index)=>value===state.solution[index]);

export type Spectrum = { hand:number[]; deck:number[]; top:number; tries:number };
function matches(a:number,b:number){return a%9===b%9||Math.floor(a/9)===Math.floor(b/9);}
export function newSpectrum():Spectrum {
  const deck=shuffle(Array.from({length:36},(_,index)=>index));
  const top=deck.pop()!;
  const route: number[]=[];
  let previous=top;
  for(let step=0;step<7;step++){
    const next=deck.findIndex(card=>matches(previous,card));
    if(next<0)break;
    [previous]=deck.splice(next,1);
    route.push(previous);
  }
  if(route.length===7)return {top,hand:shuffle(route),deck,tries:0};
  const unplayed=shuffle([...deck,...route]);
  const hand=unplayed.filter(card=>Math.floor(card/9)===Math.floor(top/9)).slice(0,7);
  return {top,hand,deck:unplayed.filter(card=>!hand.includes(card)),tries:0};
}
export function spectrumMove(state:Spectrum,index:number){
  if(index===-1){
    if(!state.deck.length||state.hand.some(card=>matches(card,state.top)))return null;
    return {...state,deck:state.deck.slice(1),hand:[...state.hand,state.deck[0]],tries:state.tries+1};
  }
  const card=state.hand[index];
  if(card===undefined||!matches(card,state.top))return null;
  return {...state,hand:state.hand.filter((_,i)=>i!==index),top:card,tries:state.tries+1};
}
export const spectrumStuck=(state:Spectrum)=>state.hand.length>0&&!state.deck.length&&!state.hand.some(card=>matches(card,state.top));

const bank = [
  {prompt:'2, 6, 12, 20, …',options:['26','28','30','32'],answer:2},
  {prompt:'AB, BD, DG, GK, …',options:['KP','KO','KQ','LP'],answer:0},
  {prompt:'Barcha ko‘k kublar og‘ir. Bir kub yengil. U ko‘k bo‘lishi mumkinmi?',options:['Ha','Yo‘q','Har doim','Bilish uchun rang kerak'],answer:1},
  {prompt:'A stansiya B dan oldin, B esa C dan oldin. Birinchi stansiya qaysi?',options:['B','C','Aniqlab bo‘lmaydi','A'],answer:3},
  {prompt:'Uch qulfning har biriga ikki xil kod mos. Jami nechta kod kombinatsiyasi bor?',options:['5','6','8','9'],answer:2},
  {prompt:'3, 5, 9, 17, …',options:['21','25','31','33'],answer:3},
  {prompt:'Bitta sayyoh 2 ta chiroq olib yuradi. 4 sayyohning yarmi jami nechta chiroq olib yuradi?',options:['2','4','6','8'],answer:1},
  {prompt:'Har bir qizil token — belgi. Hech bir belgi doira emas. Qizil token doira bo‘la oladimi?',options:['Yo‘q','Ha','Faqat bitta','Aniqlab bo‘lmaydi'],answer:0},
];
export type Logic = { questions:typeof bank; round:number; hits:number; marks:boolean[] };
export const newLogic = ():Logic => ({questions:shuffle([...bank]).slice(0,6),round:0,hits:0,marks:[]});
export function answerLogic(state:Logic,value:number){
  if(!state.questions[state.round]||value<0||value>3)return null;
  const correct=state.questions[state.round].answer===value;
  return {...state,round:state.round+1,hits:state.hits+Number(correct),marks:[...state.marks,correct]};
}
