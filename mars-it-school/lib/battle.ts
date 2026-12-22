import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { lockWallet } from './gamification.ts';
import { MutationError } from './mutations.ts';
import { battleQuestions, type BattleQuestion } from './battle-questions.ts';
import { answerPoints, battleDurationMs, battleRewards, battleRoundMs, battleTiming, phaseAt,
  type BattleCategory, type BattleDifficulty, type BattleEmote } from './battle-rules.ts';

const roomInclude = {
  players: { orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }], include: {
    student: { select: { id: true, firstName: true, lastName: true } }, answers: true,
  } },
} satisfies Prisma.BattleRoomInclude;
type Tx = Prisma.TransactionClient;
type Room = Prisma.BattleRoomGetPayload<{ include: typeof roomInclude }>;
type Settings = { category: BattleCategory; difficulty: BattleDifficulty };
export type BattleAction =
  | ({ action: 'search' | 'bot' } & Settings)
  | ({ action: 'create'; capacity: 2 | 3 | 4 | 6 | 8 } & Settings)
  | { action: 'join'; code: string }
  | { action: 'answer'; roomId: string; round: number; choice: number }
  | { action: 'invite'; roomId: string; targetId: string }
  | { action: 'react'; roomId: string; reaction: BattleEmote }
  | { action: 'leave'; roomId: string }
  | { action: 'dismiss'; roomId: string };

function tooOld() { return new Date(Date.now() - battleTiming.lobby); }
function botAnswer(room: Room, round: number) {
  const source = room.code.slice(round * 2, round * 2 + 2);
  const seed = Number.parseInt(source, 16) ^ (57 * (round + 1));
  return { delay: 2_700 + seed % 5_300, good: seed % 10 < (room.difficulty === 'hard' ? 8 : room.difficulty === 'medium' ? 6 : 4) };
}

function lockedRoom(db: Tx, id: string) {
  return db.$queryRaw<{ id: string }[]>`SELECT id FROM "BattleRoom" WHERE id = ${id} FOR UPDATE`;
}

function playerPoints(room: Room, player: Room['players'][number], rounds: number) {
  if (player.studentId) return player.answers.reduce((score, answer) => score + (answer.round < rounds ? answer.points : 0), 0);
  return Array.from({ length: rounds }, (_, index) => botAnswer(room, index))
    .reduce((score, answer) => score + (answer.good ? answerPoints(answer.delay) : 0), 0);
}

async function finalizeLocked(db: Tx, room: Room) {
  if (room.status !== 'RUNNING' || !room.startsAt || Date.now() < room.startsAt.valueOf() + battleDurationMs) return room;
  const points = room.players.map(player => playerPoints(room, player, battleTiming.rounds));
  const top = Math.max(...points);
  const tied = points.filter(value => value === top).length > 1;
  for (const [index, player] of room.players.entries()) {
    const score = points[index];
    const outcome = score === top ? tied ? 'draw' : 'win' : 'loss';
    const xp = room.kind !== 'bot' && player.studentId && player.answers.length ? battleRewards[outcome] : 0;
    await db.battlePlayer.update({ where: { id: player.id }, data: { score, outcome, xp } });
  }
  return db.battleRoom.update({ where: { id: room.id }, data: {
    status: 'FINISHED', finishedAt: new Date(room.startsAt.valueOf() + battleDurationMs),
  }, include: roomInclude });
}

async function finalizeRoom(id: string) {
  return getPrisma().$transaction(async db => {
    if (!(await lockedRoom(db, id)).length) return null;
    return finalizeLocked(db, await db.battleRoom.findUniqueOrThrow({ where: { id }, include: roomInclude }));
  });
}

async function existingRoom(db: Tx, studentId: string) {
  const recent = await db.battleRoom.findFirst({
    where: { players: { some: { studentId } }, OR: [
      { status: 'WAITING', createdAt: { gte: tooOld() } }, { status: 'RUNNING' },
    ] }, orderBy: { createdAt: 'desc' }, include: roomInclude,
  });
  if (!recent || recent.status !== 'RUNNING' || !recent.startsAt || Date.now() < recent.startsAt.valueOf() + battleDurationMs) return recent;
  await lockedRoom(db, recent.id);
  await finalizeLocked(db, await db.battleRoom.findUniqueOrThrow({ where: { id: recent.id }, include: roomInclude }));
  return null;
}

async function addPlayer(db: Tx, room: Room, studentId: string) {
  if (room.players.some(player => player.studentId === studentId)) return { roomId: room.id };
  if (room.status !== 'WAITING' || room.createdAt < tooOld() || room.players.length >= room.capacity) {
    throw new MutationError('Xona to‘lgan yoki yopilgan.', 409);
  }
  await db.battlePlayer.create({ data: { roomId: room.id, studentId } });
  await db.battleInvite.deleteMany({ where: { roomId: room.id, studentId } });
  if (room.players.length + 1 === room.capacity) {
    await db.battleRoom.update({ where: { id: room.id }, data: {
      status: 'RUNNING', startsAt: new Date(Date.now() + battleTiming.countdown),
    } });
  }
  return { roomId: room.id };
}

async function makeOrJoin(studentId: string, input: Extract<BattleAction, { action: 'join' | 'search' | 'bot' | 'create' }>) {
  return getPrisma().$transaction(async db => {
    await lockWallet(db, studentId);
    const recent = await existingRoom(db, studentId);
    if (recent) {
      if (input.action === 'join' && recent.code !== input.code) throw new MutationError('Avval joriy xonani tark eting.', 409);
      return { roomId: recent.id };
    }
    if (input.action === 'join') {
      const found = await db.battleRoom.findUnique({ where: { code: input.code }, select: { id: true } });
      if (!found) throw new MutationError('Xona kodi topilmadi.', 404);
      await lockedRoom(db, found.id);
      return addPlayer(db, await db.battleRoom.findUniqueOrThrow({ where: { id: found.id }, include: roomInclude }), studentId);
    }
    if (input.action === 'search') {
      await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`battle:${input.category}:${input.difficulty}`}))`;
      const [found] = await db.$queryRaw<{ id: string }[]>`
        SELECT id FROM "BattleRoom" WHERE kind = 'queue' AND status = 'WAITING'
          AND category = ${input.category} AND difficulty = ${input.difficulty} AND "createdAt" >= ${tooOld()}
        ORDER BY "createdAt" LIMIT 1 FOR UPDATE
      `;
      if (found) return addPlayer(db, await db.battleRoom.findUniqueOrThrow({ where: { id: found.id }, include: roomInclude }), studentId);
    }
    const bot = input.action === 'bot';
    const room = await db.battleRoom.create({
      data: {
        code: randomBytes(5).toString('hex').toUpperCase(),
        category: input.category, difficulty: input.difficulty,
        capacity: input.action === 'create' ? input.capacity : 2,
        kind: bot ? 'bot' : input.action === 'search' ? 'queue' : 'private',
        status: bot ? 'RUNNING' : 'WAITING',
        startsAt: bot ? new Date(Date.now() + battleTiming.countdown) : null,
        questions: await battleQuestions(db,input.category,input.difficulty),
        players: { create: bot ? [{ studentId }, { studentId: null }] : [{ studentId }] },
      }, select: { id: true },
    });
    return { roomId: room.id };
  });
}

function classmateRelation(studentId: string, date: string) {
  const enrolled = { joinedAt: { lte: date }, OR: [{ leftAt: null }, { leftAt: { gte: date } }] };
  return { ...enrolled, group: { enrollmentRecords: { some: { studentId, ...enrolled } } } };
}

export async function actOnBattle(studentId: string, input: BattleAction): Promise<{ roomId?: string; message?: string }> {
  if (!('roomId' in input)) return makeOrJoin(studentId, input);
  return getPrisma().$transaction(async db => {
    if (input.action === 'dismiss') {
      await db.$queryRaw`SELECT set_config('mars.battle_dismiss','yes',true)`;
      await db.battleInvite.deleteMany({ where: { roomId: input.roomId, studentId } });
      return {};
    }
    if (!(await lockedRoom(db, input.roomId)).length) throw new MutationError('Xona topilmadi.', 404);
    const room = await db.battleRoom.findUniqueOrThrow({ where: { id: input.roomId }, include: roomInclude });
    const player = room.players.find(item => item.studentId === studentId);
    if (!player) throw new MutationError('Siz bu xonada emassiz.', 403);
    const now = Date.now();
    if (input.action === 'leave') {
      if (room.status === 'WAITING') {
        await db.battlePlayer.delete({ where: { id: player.id } });
        if (room.players.length === 1) await db.battleRoom.update({ where: { id: room.id }, data: { status: 'CANCELLED' } });
      }
      return {};
    }
    if (input.action === 'invite') {
      if (room.status !== 'WAITING' || room.createdAt < tooOld() || room.kind !== 'private') throw new MutationError('Takliflar faqat ochiq shaxsiy xonada mavjud.', 409);
      if (input.targetId === studentId || room.players.some(item => item.studentId === input.targetId)) throw new MutationError('O‘quvchi allaqachon xonada.');
      const peer = await db.student.findUnique({
        where: { id: input.targetId, enrollmentRecords: { some: classmateRelation(studentId, today()) } }, select: { id: true },
      });
      if (!peer) throw new MutationError('Faol guruhdoshingizni tanlang.', 403);
      await db.$queryRaw`SELECT set_config('mars.notification_actor',coalesce(mars_student_user(${studentId}),''),true)`;
      await db.battleInvite.upsert({ where: { roomId_studentId: { roomId: room.id, studentId: input.targetId } },
        create: { roomId: room.id, studentId: input.targetId }, update: {} });
      return { message: 'Guruhdoshga taklif yuborildi.' };
    }
    if (input.action === 'react') {
      if (room.status !== 'RUNNING' || !room.startsAt || now >= room.startsAt.valueOf() + battleDurationMs) throw new MutationError('Emotsiya faqat musobaqa vaqtida yuboriladi.', 409);
      if (player.reactionAt && now - player.reactionAt.valueOf() < 1_500) throw new MutationError('Keyingi emotsiyagacha biroz kuting.', 429);
      await db.battlePlayer.update({ where: { id: player.id }, data: { reaction: input.reaction, reactionAt: new Date(now) } });
      return {};
    }
    if (!room.startsAt || room.status !== 'RUNNING') throw new MutationError('Musobaqa boshlanmagan yoki tugagan.', 409);
    const current = phaseAt(room.startsAt.valueOf(), now);
    if (current.phase !== 'question' || current.round !== input.round) throw new MutationError('Bu savolga javob berish vaqti yopiq.', 409);
    if (player.answers.some(answer => answer.round === input.round)) throw new MutationError('Bu savolga javob berib bo‘lgansiz.', 409);
    const question = (room.questions as unknown as BattleQuestion[])[input.round];
    const points = input.choice === question.correct ? answerPoints(now - room.startsAt.valueOf() - input.round * battleRoundMs) : 0;
    await db.battleAnswer.create({ data: { playerId: player.id, round: input.round, choice: input.choice, points } });
    return {};
  });
}

export async function getBattleState(studentId: string, id: string) {
  let room = await getPrisma().battleRoom.findUnique({
    where: { id, players: { some: { studentId } } }, include: roomInclude,
  });
  if (!room) return null;
  const now = Date.now();
  if (room.status === 'RUNNING' && room.startsAt && now >= room.startsAt.valueOf() + battleDurationMs) {
    room = await finalizeRoom(room.id);
    if (!room) return null;
  }
  const phase = room.status === 'RUNNING' && room.startsAt ? phaseAt(room.startsAt.valueOf(), now)
    : { phase: room.status === 'FINISHED' ? 'finished' : room.status === 'CANCELLED' || room.createdAt < tooOld() ? 'closed' : 'waiting', round: 0, until: null } as const;
  const question = phase.phase === 'question' || phase.phase === 'reveal'
    ? (room.questions as unknown as BattleQuestion[])[phase.round] : null;
  const scored = phase.phase === 'reveal' ? phase.round + 1 : phase.phase === 'finished' ? battleTiming.rounds : phase.round;
  return {
    id: room.id, code: room.code, category: room.category, difficulty: room.difficulty, kind: room.kind, capacity: room.capacity,
    ...phase, serverNow: now,
    question: question ? { prompt: question.prompt, options: question.options, correct: phase.phase === 'reveal' ? question.correct : null } : null,
    players: room.players.map(player => ({
      id: player.id, self: player.studentId === studentId,
      name: player.student ? `${player.student.firstName} ${player.student.lastName}` : 'Orbita bot',
      score: room.status === 'FINISHED' ? player.score : playerPoints(room, player, scored),
      outcome: player.outcome, xp: player.xp,
      answered: player.studentId ? player.answers.some(answer => answer.round === phase.round)
        : room.startsAt ? now >= room.startsAt.valueOf() + phase.round * battleRoundMs + botAnswer(room, phase.round).delay : false,
      choice: player.studentId === studentId ? player.answers.find(answer => answer.round === phase.round)?.choice ?? null : null,
      reaction: player.reactionAt && now - player.reactionAt.valueOf() < 3_000 ? player.reaction : null,
    })),
  };
}

export async function battleLobby(studentId: string) {
  const db = getPrisma();
  const active = await db.$transaction(tx => existingRoom(tx, studentId));
  const date = today();
  const [peers, invites, history, ranked] = await Promise.all([
    db.student.findMany({ where: { id: { not: studentId }, enrollmentRecords: { some: classmateRelation(studentId, date) } },
      select: { id: true, firstName: true, lastName: true }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }], take: 80 }),
    db.battleInvite.findMany({ where: { studentId, room: { status: 'WAITING', createdAt: { gte: tooOld() } } },
      select: { room: { select: { id: true, code: true, capacity: true, category: true, difficulty: true } } }, take: 20 }),
    db.battlePlayer.findMany({ where: { studentId, room: { status: 'FINISHED' } },
      select: { id: true, score: true, outcome: true, xp: true, room: { select: { category: true, difficulty: true, kind: true, finishedAt: true } } },
      orderBy: { room: { finishedAt: 'desc' } }, take: 12 }),
    db.$queryRaw<{ id: string; firstName: string; lastName: string; xp: number; wins: number }[]>`
      SELECT s.id, s."firstName", s."lastName", sum(p.xp)::integer AS xp,
        (count(*) FILTER (WHERE p.outcome = 'win'))::integer AS wins
      FROM "BattlePlayer" p JOIN "Student" s ON s.id = p."studentId"
      JOIN "BattleRoom" r ON r.id = p."roomId" AND r.kind <> 'bot' AND r.status = 'FINISHED'
      WHERE p.xp > 0 GROUP BY s.id ORDER BY xp DESC, wins DESC, s.id LIMIT 10
    `,
  ]);
  return {
    active: active?.id ?? null, peers: peers.map(person => ({ id: person.id, name: `${person.firstName} ${person.lastName}` })),
    invites: invites.map(item => item.room), history,
    ranking: ranked.map(item => ({ name: `${item.firstName} ${item.lastName}`, xp: item.xp, wins: item.wins, self: item.id === studentId })),
  };
}
