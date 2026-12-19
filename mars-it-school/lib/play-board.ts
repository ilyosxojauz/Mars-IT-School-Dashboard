export type Side = 'white' | 'black';
export type BoardGame = 'chess' | 'checkers';
export type Board = {
  cells: string[]; turn: Side; rights: string; enPassant: number | null; chain: number | null;
  quiet: number; moves: number; history: string[]; result: Side | 'draw' | null;
};
export type BoardMove = { from: number; to: number; promotion?: 'Q'|'R'|'B'|'N' };
const other=(side:Side):Side=>side==='white'?'black':'white';
const who=(piece:string):Side=>piece===piece.toUpperCase()?'white':'black';
const man=(side:Side,piece:string)=>side==='white'?piece:piece.toLowerCase();
const row=(i:number)=>Math.floor(i/8);
const col=(i:number)=>i%8;
const inside=(r:number,c:number)=>r>=0&&r<8&&c>=0&&c<8;
const centerMoves=[-1,0,1].flatMap(r=>[-1,0,1].filter(c=>r||c).map(c=>[r,c]));

function key(state:Board){return state.cells.map(p=>p||'.').join('')+state.turn+state.rights+state.enPassant+state.chain;}
export function startBoard(game:BoardGame):Board {
  const cells=game==='chess'?[...'rnbqkbnrpppppppp',...Array<string>(32).fill(''),...'PPPPPPPPRNBQKBNR']
    :Array.from({length:64},(_,i)=>(row(i)+col(i))%2?(row(i)<3?'m':row(i)>4?'M':''):'');
  const initial:Board={cells,turn:'white',rights:game==='chess'?'KQkq':'',enPassant:null,chain:null,quiet:0,moves:0,history:[],result:null};
  initial.history.push(key(initial));
  return initial;
}

function clearPath(cells:string[],from:number,to:number){
  let r=row(from),c=col(from);
  const dr=Math.sign(row(to)-r),dc=Math.sign(col(to)-c);
  for(r+=dr,c+=dc;r!==row(to)||c!==col(to);r+=dr,c+=dc) if(cells[r*8+c])return false;
  return true;
}

function attack(cells:string[], from:number,to:number) {
  if(from===to)return false;
  const piece=cells[from], dr=row(to)-row(from), dc=col(to)-col(from), a=Math.abs(dr),b=Math.abs(dc);
  switch(piece.toUpperCase()){
    case 'P':return dr===(who(piece)==='white'?-1:1)&&b===1;
    case 'N':return a*b===2;
    case 'K':return a<=1&&b<=1;
    case 'B':return a===b&&clearPath(cells,from,to);
    case 'R':return (!a||!b)&&clearPath(cells,from,to);
    case 'Q':return (!a||!b||a===b)&&clearPath(cells,from,to);
    default:return false;
  }
}
function threatened(cells:string[],at:number,by:Side) {
  return cells.some((piece,index)=>piece&&who(piece)===by&&attack(cells,index,at));
}
export const inCheck=(state:Board,side:Side)=>threatened(state.cells,state.cells.indexOf(man(side,'K')),other(side));

function chessCandidate(state:Board, move:BoardMove):Board|null {
  const {from,to,promotion='Q'}=move;
  const {cells,turn}=state;
  const piece=cells[from], taken=cells[to];
  if(!piece||who(piece)!==turn||from===to||(taken&&(who(taken)===turn||taken.toUpperCase()==='K')))return null;
  const kind=piece.toUpperCase(), dr=row(to)-row(from),dc=col(to)-col(from), direction=turn==='white'?-1:1;
  let captured=taken, rookFrom=-1, rookTo=-1, enPassant:number|null=null, pawnCapture=-1;
  if(kind==='P'){
    if(dc===0&&!taken&&dr===direction) { /* Single advance. */ }
    else if(dc===0&&!taken&&dr===2*direction&&row(from)===(turn==='white'?6:1)&&!cells[from+direction*8])enPassant=from+direction*8;
    else if(Math.abs(dc)===1&&dr===direction&&(taken||to===state.enPassant)){
      if(!taken){pawnCapture=to-direction*8;captured=cells[pawnCapture];if(captured!==man(other(turn),'P'))return null;}
    }else return null;
  }else if(kind==='K'&&dr===0&&Math.abs(dc)===2){
    const castle=man(turn,dc>0?'K':'Q');
    const base=turn==='white'?56:0;
    rookFrom=base+(dc>0?7:0);
    rookTo=from+Math.sign(dc);
    if(from!==base+4||!state.rights.includes(castle)||cells[rookFrom]!==man(turn,'R')||taken
      ||!clearPath(cells,from,rookFrom)||inCheck(state,turn))return null;
    const transit=[...cells];transit[from]='';transit[rookTo]=piece;
    if(threatened(transit,rookTo,other(turn)))return null;
  }else if(!attack(cells,from,to))return null;
  const next=[...cells];next[from]='';next[to]=kind==='P'&&[0,7].includes(row(to))?man(turn,promotion):piece;
  if(rookFrom>=0){next[rookTo]=next[rookFrom];next[rookFrom]='';}
  if(pawnCapture>=0)next[pawnCapture]='';
  const rights=Array.from(state.rights).filter(right=>{
    const home={Q:56,K:63,q:0,k:7}[right];
    return from!==home&&to!==home&&!(kind==='K'&&who(right)===turn);
  }).join('');
  const after={...state,cells:next,turn:other(turn),rights,enPassant,quiet:kind==='P'||captured?0:state.quiet+1,moves:state.moves+1};
  return inCheck(after,turn)?null:after;
}

function checkerMoves(state:Board):BoardMove[] {
  const hits:BoardMove[]=[], steps:BoardMove[]=[];
  for(let from=0;from<64;from++){
    const piece=state.cells[from];
    if(!piece||who(piece)!==state.turn||(state.chain!==null&&state.chain!==from))continue;
    for(const dr of piece.toUpperCase()==='K'?[-1,1]:[state.turn==='white'?-1:1]) for(const dc of [-1,1]){
      const r=row(from)+dr,c=col(from)+dc;
      if(!inside(r,c))continue;
      const mid=r*8+c, neighbor=state.cells[mid];
      if(!neighbor&&state.chain===null)steps.push({from,to:mid});
      if(neighbor&&who(neighbor)!==state.turn&&inside(r+dr,c+dc)&&!state.cells[(r+dr)*8+c+dc])
        hits.push({from,to:(r+dr)*8+c+dc});
    }
  }
  return hits.length?hits:steps;
}

export function legalBoardMoves(game:BoardGame,state:Board):BoardMove[]{
  if(state.result)return [];
  if(game==='checkers')return checkerMoves(state);
  const moves:BoardMove[]=[];
  for(let from=0;from<64;from++){
    if(!state.cells[from]||who(state.cells[from])!==state.turn)continue;
    const offsets=state.cells[from].toUpperCase()==='K'
      ? [...centerMoves,[0,2],[0,-2]].map(([r,c])=>inside(row(from)+r,col(from)+c)?(row(from)+r)*8+col(from)+c:-1).filter(i=>i>=0)
      :Array.from({length:64},(_,i)=>i);
    for(const to of offsets)if(chessCandidate(state,{from,to}))moves.push({from,to});
  }
  return moves;
}

function insufficient(state:Board) {
  const rest=state.cells.flatMap((piece,index)=>piece&&piece.toUpperCase()!=='K'?[{piece:piece.toUpperCase(),square:(row(index)+col(index))%2}]:[]);
  return rest.length===0||(rest.length===1&&['B','N'].includes(rest[0].piece))
    ||(rest.every(item=>item.piece==='B')&&new Set(rest.map(item=>item.square)).size===1);
}

export function boardMove(game:BoardGame,state:Board,move:BoardMove):Board|null {
  if(state.result||!Number.isInteger(move.from)||!Number.isInteger(move.to)||move.from<0||move.from>63||move.to<0||move.to>63)return null;
  let after:Board;
  if(game==='chess'){
    const next=chessCandidate(state,move);
    if(!next)return null;
    after=next;
  }else{
    if(!checkerMoves(state).some(item=>item.from===move.from&&item.to===move.to))return null;
    const cells=[...state.cells], piece=cells[move.from], hit=Math.abs(row(move.to)-row(move.from))===2;
    const crown=piece.toUpperCase()==='M'&&[0,7].includes(row(move.to));
    cells[move.from]='';cells[move.to]=crown?man(state.turn,'K'):piece;
    if(hit)cells[(move.from+move.to)/2]='';
    after={...state,cells,quiet:hit||crown?0:state.quiet+1,moves:state.moves+1,chain:hit&&!crown?move.to:null};
    if(after.chain!==null&&checkerMoves(after).length)return after;
    after={...after,chain:null,turn:other(state.turn)};
  }
  const position=key(after);
  after.history=[...state.history,position];
  if(!legalBoardMoves(game,after).length)after.result=game==='chess'&&!inCheck(after,after.turn)?'draw':other(after.turn);
  else if(after.quiet>=(game==='chess'?100:80)||after.history.filter(item=>item===position).length>=3||(game==='chess'&&insufficient(after)))after.result='draw';
  return after;
}

export function botTurn(game:BoardGame,state:Board){
  let current=state;
  while(!current.result&&current.turn==='black'){
    const moves=legalBoardMoves(game,current);
    if(!moves.length)break;
    const weights:Record<string,number>={Q:9,R:5,B:3,N:3,P:1,K:8,M:1};
    const score=(move:BoardMove)=> (weights[current.cells[move.to].toUpperCase()]??0)*10
      + (game==='checkers'&&Math.abs(row(move.to)-row(move.from))===2?25:0)
      + 7-Math.abs(row(move.to)-3)-Math.abs(col(move.to)-3);
    moves.sort((a,b)=>score(b)-score(a)||a.from-b.from);
    const updated=boardMove(game,current,moves[0]);
    if(!updated)break;
    current=updated;
  }
  return current;
}
