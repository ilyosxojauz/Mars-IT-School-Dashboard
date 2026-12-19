import { randomBytes } from 'node:crypto';
import { getPrisma } from './db.ts';
import { lockWallet } from './gamification.ts';
import { MutationError } from './mutations.ts';
import { activeLesson } from './play-schedule.ts';
import { newMemory, flipMemory, publicMemory, type Memory } from './play-memory.ts';
import type { PlayGame } from './play-catalog.ts';
import type { Prisma } from '@prisma/client';
import { answerLogic, newLogic, newNumbers, newSpectrum, newSudoku, numbersSolved, slideNumber, spectrumMove,
  spectrumStuck, sudokuMove, sudokuSolved, type Logic, type Numbers, type Spectrum, type Sudoku } from './play-puzzles.ts';
import { boardMove, botTurn, legalBoardMoves, startBoard, type Board, type BoardGame, type BoardMove } from './play-board.ts';

type Tx = Prisma.TransactionClient;
const subject = (studentId: string) => ({ OR: [{ ownerId: studentId }, { peerId: studentId }] });

export async function playBlock(db: Tx, studentId: string, now = Date.now()) {
  const groups = await db.enrollment.findMany({
    where: { studentId }, select: { joinedAt: true, leftAt: true, group: {
      select: { name: true, schedule: true, lessonDurationMinutes: true },
    } },
  });
  return activeLesson(groups.map(({ group, ...dates }) => ({ ...group, ...dates })), now);
}

async function lockRun(db: Tx, id: string) {
  await db.$queryRaw`SELECT id FROM "PlayRun" WHERE id = ${id} FOR UPDATE`;
}

const findRun = (db: Tx, id: string, studentId: string) =>
  db.playRun.findUnique({ where: { id, ...subject(studentId) } });
type Run = NonNullable<Awaited<ReturnType<typeof findRun>>>;

async function syncRun(db: Tx, run: Run) {
  if (run.finishedAt) return { run, block: null, ownerBlock: null, peerBlock: null };
  const ownerBlock = await playBlock(db, run.ownerId);
  const peerBlock = run.peerId ? await playBlock(db, run.peerId) : null;
  const block = ownerBlock ?? peerBlock;
  if (block && !run.pausedAt) {
    run = await db.playRun.update({ where: { id: run.id }, data: { pausedAt: new Date() } });
  }
  return { run, block, ownerBlock, peerBlock };
}

function present(run: Run, studentId: string) {
  const owner = run.ownerId === studentId;
  const common = { id: run.id, mode: run.mode, code: run.code, owner,
    joined: Boolean(run.peerId), paused: Boolean(run.pausedAt), result: run.result, score: run.score };
  switch (run.game) {
    case 'chess':
    case 'checkers': {
      const board = run.state as unknown as Board;
      const side = owner ? 'white' : 'black';
      return { ...common, game: run.game, side, score: run.result && run.result !== 'abandoned' ?
        run.result === 'draw' ? 40 : run.result === side ? 100 : 0 : null,
      state: { cells: board.cells, turn: board.turn, moves: board.moves, chain: board.chain,
        legal: side === board.turn && !run.finishedAt && (run.mode !== 'online' || run.peerId) ? legalBoardMoves(run.game,board) : [] } };
    }
    case 'sudoku': {
      const { clues, board, tries } = run.state as unknown as Sudoku;
      return { ...common, game: 'sudoku' as const, state: { clues, board, tries } };
    }
    case 'numbers': return { ...common, game: 'numbers' as const, state: run.state as unknown as Numbers };
    case 'cards': {
      const { top, hand, deck, tries } = run.state as unknown as Spectrum;
      return { ...common, game: 'cards' as const, state: { top, hand, remaining: deck.length, tries } };
    }
    case 'logic': {
      const {questions, round, hits, marks}=run.state as unknown as Logic;
      const item=questions[round];
      return { ...common, game: 'logic' as const, state: {
        question: item ? { prompt: item.prompt, options: item.options } : null, round, total:questions.length, hits, marks } };
    }
    default: return { ...common, game: 'memory' as const, state: publicMemory(run.state as unknown as Memory) };
  }
}

export async function playSnapshot(studentId: string, game: PlayGame, id?: string) {
  return getPrisma().$transaction(async db => {
    const latest = id ? await findRun(db, id, studentId) : await db.playRun.findFirst({
      where: { AND: [subject(studentId), { OR: [{ result: null }, { result: { not: 'abandoned' } }] }], game },
      orderBy: { updatedAt: 'desc' },
    });
    const record = await db.playRun.aggregate({ where: {
      ...subject(studentId), game, finishedAt: { not: null },
      ...(game === 'chess' || game === 'checkers' ? { AND: [{ OR: [{ ownerId: studentId, result: 'white' }, { peerId: studentId, result: 'black' }, { result: 'draw' }] }] } : {}),
    }, _max: { score: true } });
    if (!latest || latest.game !== game) return { run: null, block: await playBlock(db, studentId), peerBlocked: false, best: record._max.score };
    await lockRun(db, latest.id);
    const current = await findRun(db, latest.id, studentId);
    if (!current) return { run: null, block: await playBlock(db, studentId), peerBlocked: false, best: record._max.score };
    const synced = await syncRun(db, current);
    const owner = current.ownerId === studentId;
    const ownLesson = owner ? synced.ownerBlock : synced.peerBlock;
    const otherLesson = owner ? synced.peerBlock : synced.ownerBlock;
    const peerBlocked = !ownLesson && Boolean(otherLesson);
    const block = ownLesson ?? otherLesson ?? await playBlock(db, studentId);
    return { run: present(synced.run, studentId), block, peerBlocked, best: record._max.score };
  });
}

export type PlayAction = { action: 'start'; game: PlayGame; mode?: 'bot' | 'online' }
  | { action: 'join'; game: BoardGame; code: string }
  | { action: 'resume'; id: string }
  | { action: 'flip'; id: string; index: number }
  | { action: 'puzzle'; id: string; index: number; value?: number }
  | ({ action: 'board'; id: string } & BoardMove);

function puzzleState(game:string) {
  switch(game){
    case 'memory': return newMemory();
    case 'numbers': return newNumbers();
    case 'sudoku': return newSudoku();
    case 'cards': return newSpectrum();
    case 'logic': return newLogic();
    default: throw new MutationError('O‘yin topilmadi.',404);
  }
}

export async function mutatePlay(studentId: string, input: PlayAction) {
  return getPrisma().$transaction(async db => {
    if (input.action === 'start') {
      await lockWallet(db, studentId);
      if (await playBlock(db, studentId)) throw new MutationError('Dars vaqtida hordiq o‘yinlari yopiq.', 409);
      const board = input.game === 'chess' || input.game === 'checkers';
      const mode = board ? input.mode ?? 'bot' : 'solo';
      const previous = await db.playRun.findMany({ where: { ...subject(studentId), game:input.game, finishedAt:null },
        orderBy:{id:'asc'},select:{id:true} });
      const open = [];
      for (const match of previous) {
        await lockRun(db,match.id);
        const current=await findRun(db,match.id,studentId);
        if (!current || current.finishedAt) continue;
        if ((await syncRun(db,current)).block) return {blocked:true as const};
        open.push(current.id);
      }
      await db.playRun.updateMany({ where: { id:{in:open} }, data: { finishedAt:new Date(),result:'abandoned' } });
      const run = await db.playRun.create({ data: { ownerId: studentId, game: input.game, mode,
        ...(mode==='online'?{code:randomBytes(4).toString('hex').toUpperCase()}:{}),
        state: board ? startBoard(input.game as BoardGame) : puzzleState(input.game),
      } });
      return { run: present(run, studentId) };
    }
    if (input.action === 'join') {
      await lockWallet(db, studentId);
      if (await playBlock(db, studentId)) throw new MutationError('Dars vaqtida hordiq o‘yinlari yopiq.', 409);
      const open = await db.playRun.findUnique({ where: { code: input.code }, select: { id: true } });
      if (!open) throw new MutationError('Partiya kodi topilmadi.', 404);
      await lockRun(db, open.id);
      const match = await db.playRun.findUniqueOrThrow({ where: { id: open.id } });
      if (match.game!==input.game || match.mode!=='online' || match.finishedAt || (match.peerId && match.peerId!==studentId))
        throw new MutationError('Partiya yopilgan yoki raqib allaqachon qo‘shilgan.',409);
      if (match.ownerId===studentId || match.peerId===studentId) return {run:present(match,studentId)};
      if (await playBlock(db,match.ownerId)) throw new MutationError('Raqibingiz hozir darsda.',409);
      const current = await db.playRun.findFirst({where:{...subject(studentId),game:match.game,
        mode:'online',peerId:{not:null},finishedAt:null},select:{id:true}});
      if (current) throw new MutationError('Avval joriy partiyangizni yakunlang.',409);
      const joined=await db.playRun.update({where:{id:match.id},data:{peerId:studentId}});
      return {run:present(joined,studentId)};
    }
    await lockRun(db, input.id);
    const run = await findRun(db, input.id, studentId);
    if (!run) throw new MutationError('O‘yin topilmadi.', 404);
    if (run.finishedAt) throw new MutationError('O‘yin yakunlangan.', 409);
    const synced = await syncRun(db, run);
    if (synced.block) return { blocked: true as const };
    if (input.action === 'resume') {
      const resumed = await db.playRun.update({ where: { id: run.id }, data: { pausedAt: null } });
      return { run: present(resumed, studentId) };
    }
    if (run.pausedAt) throw new MutationError('O‘yinni davom ettirish tugmasini bosing.', 409);
    let state: Prisma.InputJsonValue | null=null, result:string|null=null, score:number|null=null;
    if (input.action==='flip'&&run.game==='memory') {
      const memory=flipMemory(run.state as unknown as Memory,input.index);
      state=memory;
      if(memory&&memory.matched.length===memory.deck.length){result='win';score=Math.max(1,1000-memory.turns*10);}
    } else if (input.action==='board'&&(run.game==='chess'||run.game==='checkers')) {
      if(run.mode==='online'&&!run.peerId)throw new MutationError('Raqib hali qo‘shilmagan.',409);
      const board=run.state as unknown as Board;
      if(board.turn!==(run.ownerId===studentId?'white':'black'))throw new MutationError('Navbat raqibingizda.',409);
      let moved=boardMove(run.game,board,input);
      if(moved&&run.mode==='bot')moved=botTurn(run.game,moved);
      state=moved;
      if(moved?.result){result=moved.result;score=result==='draw'?40:100;}
    } else if (input.action==='puzzle') {
      const {index,value=0}=input;
      switch(run.game){
        case 'numbers': {
          const moved=slideNumber(run.state as unknown as Numbers,index);state=moved;
          if(moved&&numbersSolved(moved)){result='win';score=Math.max(1,1000-moved.tries*5);}break;
        }
        case 'sudoku': {
          const moved=sudokuMove(run.state as unknown as Sudoku,index,value);state=moved;
          if(moved&&sudokuSolved(moved)){result='win';score=Math.max(1,1000-moved.tries*5);}break;
        }
        case 'cards': {
          const moved=spectrumMove(run.state as unknown as Spectrum,index);state=moved;
          if(moved&&(!moved.hand.length||spectrumStuck(moved))){result=moved.hand.length?'loss':'win';score=result==='win'?Math.max(1,1000-moved.tries*8):0;}break;
        }
        case 'logic': {
          const moved=answerLogic(run.state as unknown as Logic,value);state=moved;
          if(moved&&moved.round===moved.questions.length){result=moved.hits>=4?'win':'loss';score=moved.hits*100;}break;
        }
      }
    }
    if(!state)throw new MutationError('Bu yurish mumkin emas.');
    const saved=await db.playRun.update({where:{id:run.id},data:{state,...(result?{result,score,finishedAt:new Date()}:{})}});
    return { run: present(saved, studentId) };
  });
}
